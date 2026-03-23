import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.js';
import {
  getEnvironmentsByTeam, getEnvironmentById, createEnvironment, getTeamOrgId,
} from '../db/queries/environments.js';
import { getResourcesByEnvironment, createResource, softDeleteResource, getResourceById } from '../db/queries/resources.js';
import { createOperation, getOperationsByEnvironment } from '../db/queries/operations.js';
import { auditLog } from '../lib/audit.js';

const CreateEnvironmentSchema = z.object({
  name: z.string().min(1).max(64),
  tier: z.enum(['dev', 'staging', 'prod']),
  providerAccountId: z.string().uuid(),
  requireApproval: z.boolean().optional(),
});

const CreateResourceSchema = z.object({
  name: z.string().min(1).max(128),
  kind: z.enum(['compute', 'database', 'network', 'storage', 'k8s', 'queue', 'cdn']),
  tags: z.record(z.string()).optional().default({}),
  spec: z.discriminatedUnion('mode', [
    z.object({
      mode: z.literal('profile'),
      profile: z.string(),
      cloud: z.enum(['aws', 'gcp', 'azure', 'aliyun']),
      region: z.string(),
    }),
    z.object({
      mode: z.literal('explicit'),
      cloud: z.enum(['aws', 'gcp', 'azure', 'aliyun']),
      region: z.string(),
      provider: z.record(z.unknown()),
    }),
  ]),
});

function paginationParams(query: Record<string, string | string[] | undefined>) {
  const limit = Math.min(Number(query['limit'] ?? 20), 100);
  const after = typeof query['after'] === 'string' ? query['after'] : undefined;
  return { limit, after };
}

export async function environmentRoutes(app: FastifyInstance): Promise<void> {
  // ── Team environments ────────────────────────────────────────────────────────

  app.get('/teams/:teamId/environments', { preHandler: authenticate }, async (req, reply) => {
    const { teamId } = req.params as { teamId: string };
    const envs = await getEnvironmentsByTeam(teamId);
    return reply.send({ data: envs.map(e => ({
      id: e.id, teamId: e.teamId, name: e.name, tier: e.tier,
      providerAccountId: e.providerAccountId, gitRepoUrl: e.gitRepoUrl,
      requireApproval: e.requireApproval,
    })) });
  });

  app.post('/teams/:teamId/environments', { preHandler: authenticate }, async (req, reply) => {
    const { teamId } = req.params as { teamId: string };
    const parsed = CreateEnvironmentSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: { code: 'VALIDATION_ERROR', message: 'Invalid input', details: parsed.error.format() } });
    }
    const d = parsed.data;
    const env = await createEnvironment({
      teamId,
      name: d.name,
      tier: d.tier,
      providerAccountId: d.providerAccountId,
      requireApproval: d.requireApproval ?? d.tier === 'prod',
    });
    await auditLog({ actorId: req.user.sub, action: 'environment.create', resourceType: 'environment', resourceId: env.id });
    return reply.status(201).send({ data: env });
  });

  // ── Single environment ───────────────────────────────────────────────────────

  app.get('/environments/:envId', { preHandler: authenticate }, async (req, reply) => {
    const { envId } = req.params as { envId: string };
    const env = await getEnvironmentById(envId);
    if (!env) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Environment not found' } });
    return reply.send({ data: {
      id: env.id, teamId: env.teamId, name: env.name, tier: env.tier,
      providerAccountId: env.providerAccountId, gitRepoUrl: env.gitRepoUrl,
      requireApproval: env.requireApproval,
    } });
  });

  // ── Resources ────────────────────────────────────────────────────────────────

  app.get('/environments/:envId/resources', { preHandler: authenticate }, async (req, reply) => {
    const { envId } = req.params as { envId: string };
    const resources = await getResourcesByEnvironment(envId);
    return reply.send({ data: resources.map(r => ({
      id: r.id, environmentId: r.environmentId, kind: r.kind, name: r.name,
      tags: r.tags, spec: r.spec, desiredState: r.desiredState, state: r.actualState
        ? { exists: true, raw: r.actualState, fetchedAt: r.updatedAt }
        : undefined,
      createdBy: r.createdBy, createdAt: r.createdAt, updatedAt: r.updatedAt,
    })) });
  });

  app.post('/environments/:envId/resources', { preHandler: authenticate }, async (req, reply) => {
    const { envId } = req.params as { envId: string };
    const env = await getEnvironmentById(envId);
    if (!env) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Environment not found' } });

    const parsed = CreateResourceSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: { code: 'VALIDATION_ERROR', message: 'Invalid input', details: parsed.error.format() } });
    }
    const d = parsed.data;

    const resource = await createResource({
      environmentId: envId,
      kind: d.kind,
      name: d.name,
      tags: d.tags,
      spec: d.spec as Record<string, unknown>,
      createdBy: req.user.sub,
    });

    // Queue deploy operation — worker will pick it up
    const op = await createOperation({
      type: 'deploy',
      environmentId: envId,
      resourceIds: [resource.id],
      triggeredBy: req.user.sub,
    });

    await auditLog({
      actorId: req.user.sub, action: 'resource.create',
      resourceType: 'resource', resourceId: resource.id,
    });

    return reply.status(202).send({ data: { operationId: op.id } });
  });

  app.delete('/environments/:envId/resources/:resourceId', { preHandler: authenticate }, async (req, reply) => {
    const { envId, resourceId } = req.params as { envId: string; resourceId: string };
    const resource = await getResourceById(resourceId);
    if (!resource || resource.environmentId !== envId) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Resource not found' } });
    }

    const op = await createOperation({
      type: 'destroy',
      environmentId: envId,
      resourceIds: [resourceId],
      triggeredBy: req.user.sub,
    });

    await softDeleteResource(resourceId, req.user.sub);
    await auditLog({
      actorId: req.user.sub, action: 'resource.destroy',
      resourceType: 'resource', resourceId,
    });

    return reply.status(202).send({ data: { operationId: op.id } });
  });

  // ── Environment-level operations ─────────────────────────────────────────────

  for (const type of ['plan', 'apply', 'rollback', 'drift-check', 'promote'] as const) {
    app.post(`/environments/:envId/${type}`, { preHandler: authenticate }, async (req, reply) => {
      const { envId } = req.params as { envId: string };
      const env = await getEnvironmentById(envId);
      if (!env) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Environment not found' } });

      const resources = await getResourcesByEnvironment(envId);
      const op = await createOperation({
        type,
        environmentId: envId,
        resourceIds: resources.map(r => r.id),
        triggeredBy: req.user.sub,
      });

      return reply.status(202).send({ data: { operationId: op.id } });
    });
  }

  // ── Operations list for an environment ────────────────────────────────────────

  app.get('/environments/:envId/operations', { preHandler: authenticate }, async (req, reply) => {
    const { envId } = req.params as { envId: string };
    const { limit, after } = paginationParams(req.query as Record<string, string>);
    const ops = await getOperationsByEnvironment(envId, limit, after);
    const cursor = ops.length === limit ? ops[ops.length - 1]?.id : undefined;
    return reply.send({ data: ops, meta: { cursor } });
  });
}

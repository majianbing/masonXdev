import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.js';
import { getProviderAccountsByOrg, createProviderAccount } from '../db/queries/providers.js';
import { auditLog } from '../lib/audit.js';

const CreateProviderSchema = z.object({
  cloud: z.enum(['aws', 'gcp', 'azure', 'aliyun']),
  name: z.string().min(1).max(128),
  region: z.string().min(1),
  credentialType: z.enum(['access_key', 'role_arn', 'service_account']),
  // In production, credentials would be sent separately and stored in Vault.
  // For phase 1 dev testing, we accept a placeholder and store a dummy vault ref.
  credential: z.record(z.string()).optional(),
});

export async function providerRoutes(app: FastifyInstance): Promise<void> {
  app.get('/provider-accounts', { preHandler: authenticate }, async (req, reply) => {
    if (req.user.role !== 'org:admin') {
      return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'Requires org:admin role' } });
    }
    const accounts = await getProviderAccountsByOrg(req.user.orgId);
    return reply.send({
      data: accounts.map(a => ({
        id: a.id,
        orgId: a.orgId,
        cloud: a.cloud,
        name: a.name,
        region: a.region,
        credentialType: a.credentialType,
        hasCredential: !!a.credentialRef,
        lastRotatedAt: a.lastRotatedAt,
      })),
    });
  });

  app.post('/provider-accounts', { preHandler: authenticate }, async (req, reply) => {
    if (req.user.role !== 'org:admin') {
      return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'Requires org:admin role' } });
    }
    const parsed = CreateProviderSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: { code: 'VALIDATION_ERROR', message: 'Invalid input', details: parsed.error.format() } });
    }
    const d = parsed.data;
    // In production: store credentials via @mxdev/vault and use returned path as credentialRef
    const credentialRef = `secret/mxdev/${req.user.orgId}/${d.cloud}-${d.name}`;
    const account = await createProviderAccount({
      orgId: req.user.orgId,
      cloud: d.cloud,
      name: d.name,
      region: d.region,
      credentialRef,
      credentialType: d.credentialType,
    });

    await auditLog({
      actorId: req.user.sub, action: 'provider-account.create',
      resourceType: 'provider-account', resourceId: account.id,
      ipAddress: req.ip,
    });

    return reply.status(201).send({
      data: {
        id: account.id, orgId: account.orgId, cloud: account.cloud,
        name: account.name, region: account.region,
        credentialType: account.credentialType, hasCredential: true,
      },
    });
  });
}

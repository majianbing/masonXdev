import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { signToken } from '../lib/jwt.js';
import { getUserById, getUserByEmailAnyOrg } from '../db/queries/users.js';
import { db } from '../db/client.js';
import { authenticate } from '../middleware/auth.js';
import { auditLog } from '../lib/audit.js';

const DevLoginSchema = z.object({
  email: z.string().email(),
});

export async function authRoutes(app: FastifyInstance): Promise<void> {
  // Dev-only login — takes an email, returns a JWT for that seeded user.
  // In production this would be replaced by OIDC/SAML SSO callback.
  app.post('/auth/dev-login', async (req, reply) => {
    const parsed = DevLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'Invalid request', details: parsed.error.format() },
      });
    }

    const user = await getUserByEmailAnyOrg(parsed.data.email);
    if (!user) {
      return reply.status(404).send({
        error: { code: 'USER_NOT_FOUND', message: `No user found for email: ${parsed.data.email}` },
      });
    }

    const token = await signToken({
      sub: user.id,
      email: user.email,
      role: user.role,
      orgId: user.orgId,
    });

    const ua = req.headers['user-agent'];
    await auditLog({
      actorId: user.id,
      action: 'login',
      resourceType: 'user',
      resourceId: user.id,
      ipAddress: req.ip,
      ...(ua !== undefined ? { userAgent: ua } : {}),
    });

    return reply.send({ data: { token, user: { id: user.id, email: user.email, role: user.role } } });
  });

  // GET /api/v1/me
  app.get('/me', { preHandler: authenticate }, async (req, reply) => {
    const user = await getUserById(req.user.sub);
    if (!user) {
      return reply.status(404).send({ error: { code: 'USER_NOT_FOUND', message: 'User not found' } });
    }
    // Include the user's primary team id for the dashboard
    const membership = await db<{ teamId: string; role: string }[]>`
      SELECT team_id AS "teamId", role FROM team_memberships WHERE user_id = ${user.id} LIMIT 1
    `;
    const primaryTeam = membership[0];
    return reply.send({
      data: {
        id: user.id,
        orgId: user.orgId,
        email: user.email,
        name: user.name,
        role: user.role,
        teamId: primaryTeam?.teamId,
        teamRole: primaryTeam?.role,
      },
    });
  });
}

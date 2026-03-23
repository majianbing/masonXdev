import type { FastifyInstance } from 'fastify';
import { authenticate } from '../middleware/auth.js';
import { db } from '../db/client.js';

export async function auditRoutes(app: FastifyInstance): Promise<void> {
  app.get('/audit-log', { preHandler: authenticate }, async (req, reply) => {
    if (req.user.role !== 'org:admin') {
      return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'Requires org:admin role' } });
    }

    const query = req.query as Record<string, string>;
    const limit = Math.min(Number(query['limit'] ?? 50), 200);
    const after = query['after'];

    let entries;
    if (after) {
      entries = await db`
        SELECT id, actor_id AS "actorId", action, resource_type AS "resourceType",
               resource_id AS "resourceId", ip_address AS "ipAddress",
               user_agent AS "userAgent", payload, timestamp
        FROM audit_log
        WHERE timestamp < (SELECT timestamp FROM audit_log WHERE id = ${after})
        ORDER BY timestamp DESC LIMIT ${limit}
      `;
    } else {
      entries = await db`
        SELECT id, actor_id AS "actorId", action, resource_type AS "resourceType",
               resource_id AS "resourceId", ip_address AS "ipAddress",
               user_agent AS "userAgent", payload, timestamp
        FROM audit_log
        ORDER BY timestamp DESC LIMIT ${limit}
      `;
    }

    const cursor = entries.length === limit ? entries[entries.length - 1]?.id : undefined;
    return reply.send({ data: entries, meta: { cursor } });
  });
}

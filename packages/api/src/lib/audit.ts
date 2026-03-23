import { db } from '../db/client.js';

interface AuditParams {
  actorId: string;
  action: string;
  resourceType: string;
  resourceId: string;
  ipAddress?: string;
  userAgent?: string;
  payload?: Record<string, unknown>;
}

export async function auditLog(p: AuditParams): Promise<void> {
  await db`
    INSERT INTO audit_log (actor_id, action, resource_type, resource_id, ip_address, user_agent, payload)
    VALUES (
      ${p.actorId},
      ${p.action},
      ${p.resourceType},
      ${p.resourceId},
      ${p.ipAddress ?? null},
      ${p.userAgent ?? null},
      ${db.json((p.payload ?? {}) as never)}
    )
  `;
}

import { db } from '../client.js';

export interface DbResource {
  id: string;
  environmentId: string;
  kind: string;
  name: string;
  tags: Record<string, string>;
  spec: Record<string, unknown>;
  desiredState: Record<string, unknown> | null;
  actualState: Record<string, unknown> | null;
  driftDetectedAt: Date | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export async function getResourcesByEnvironment(envId: string): Promise<DbResource[]> {
  return db<DbResource[]>`
    SELECT id, environment_id AS "environmentId", kind, name, tags,
           spec, desired_state AS "desiredState", actual_state AS "actualState",
           drift_detected_at AS "driftDetectedAt",
           created_by AS "createdBy", created_at AS "createdAt", updated_at AS "updatedAt"
    FROM resources
    WHERE environment_id = ${envId} AND deleted_at IS NULL
    ORDER BY created_at ASC
  `;
}

export async function getResourceById(id: string): Promise<DbResource | null> {
  const rows = await db<DbResource[]>`
    SELECT id, environment_id AS "environmentId", kind, name, tags,
           spec, desired_state AS "desiredState", actual_state AS "actualState",
           drift_detected_at AS "driftDetectedAt",
           created_by AS "createdBy", created_at AS "createdAt", updated_at AS "updatedAt"
    FROM resources WHERE id = ${id} AND deleted_at IS NULL
  `;
  return rows[0] ?? null;
}

export async function createResource(params: {
  environmentId: string;
  kind: string;
  name: string;
  tags: Record<string, string>;
  spec: Record<string, unknown>;
  createdBy: string;
}): Promise<DbResource> {
  const rows = await db<DbResource[]>`
    INSERT INTO resources (environment_id, kind, name, tags, spec, created_by)
    VALUES (
      ${params.environmentId}, ${params.kind}, ${params.name},
      ${db.json(params.tags as never)}, ${db.json(params.spec as never)}, ${params.createdBy}
    )
    RETURNING id, environment_id AS "environmentId", kind, name, tags,
              spec, desired_state AS "desiredState", actual_state AS "actualState",
              drift_detected_at AS "driftDetectedAt",
              created_by AS "createdBy", created_at AS "createdAt", updated_at AS "updatedAt"
  `;
  return rows[0]!;
}

export async function softDeleteResource(id: string, deletedBy: string): Promise<void> {
  await db`
    UPDATE resources SET deleted_at = NOW(), deleted_by = ${deletedBy}
    WHERE id = ${id} AND deleted_at IS NULL
  `;
}

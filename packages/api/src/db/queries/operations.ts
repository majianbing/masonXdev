import { db } from '../client.js';

export interface DbOperation {
  id: string;
  type: string;
  status: string;
  environmentId: string;
  resourceIds: string[];
  triggeredBy: string;
  approvedBy: string | null;
  costEstimate: Record<string, unknown> | null;
  planSummary: Record<string, unknown> | null;
  gitCommit: string | null;
  startedAt: Date | null;
  completedAt: Date | null;
  failureReason: string | null;
  createdAt: Date;
}

export interface DbOperationEvent {
  id: string;
  operationId: string;
  type: string;
  payload: Record<string, unknown>;
  timestamp: Date;
}

export async function createOperation(params: {
  type: string;
  environmentId: string;
  resourceIds: string[];
  triggeredBy: string;
}): Promise<DbOperation> {
  const rows = await db<DbOperation[]>`
    INSERT INTO operations (type, environment_id, resource_ids, triggered_by, started_at)
    VALUES (${params.type}, ${params.environmentId}, ${params.resourceIds}, ${params.triggeredBy}, NOW())
    RETURNING
      id, type, status, environment_id AS "environmentId", resource_ids AS "resourceIds",
      triggered_by AS "triggeredBy", approved_by AS "approvedBy",
      cost_estimate AS "costEstimate", plan_summary AS "planSummary",
      git_commit AS "gitCommit", started_at AS "startedAt", completed_at AS "completedAt",
      failure_reason AS "failureReason", created_at AS "createdAt"
  `;
  return rows[0]!;
}

export async function getOperationById(id: string): Promise<DbOperation | null> {
  const rows = await db<DbOperation[]>`
    SELECT
      id, type, status, environment_id AS "environmentId", resource_ids AS "resourceIds",
      triggered_by AS "triggeredBy", approved_by AS "approvedBy",
      cost_estimate AS "costEstimate", plan_summary AS "planSummary",
      git_commit AS "gitCommit", started_at AS "startedAt", completed_at AS "completedAt",
      failure_reason AS "failureReason", created_at AS "createdAt"
    FROM operations WHERE id = ${id}
  `;
  return rows[0] ?? null;
}

export async function getOperationsByEnvironment(
  envId: string,
  limit: number,
  after?: string,
): Promise<DbOperation[]> {
  if (after) {
    return db<DbOperation[]>`
      SELECT
        id, type, status, environment_id AS "environmentId", resource_ids AS "resourceIds",
        triggered_by AS "triggeredBy", approved_by AS "approvedBy",
        cost_estimate AS "costEstimate", plan_summary AS "planSummary",
        git_commit AS "gitCommit", started_at AS "startedAt", completed_at AS "completedAt",
        failure_reason AS "failureReason", created_at AS "createdAt"
      FROM operations
      WHERE environment_id = ${envId}
        AND created_at < (SELECT created_at FROM operations WHERE id = ${after})
      ORDER BY created_at DESC LIMIT ${limit}
    `;
  }
  return db<DbOperation[]>`
    SELECT
      id, type, status, environment_id AS "environmentId", resource_ids AS "resourceIds",
      triggered_by AS "triggeredBy", approved_by AS "approvedBy",
      cost_estimate AS "costEstimate", plan_summary AS "planSummary",
      git_commit AS "gitCommit", started_at AS "startedAt", completed_at AS "completedAt",
      failure_reason AS "failureReason", created_at AS "createdAt"
    FROM operations WHERE environment_id = ${envId}
    ORDER BY created_at DESC LIMIT ${limit}
  `;
}

export async function getAllOperations(limit: number, after?: string): Promise<DbOperation[]> {
  if (after) {
    return db<DbOperation[]>`
      SELECT
        id, type, status, environment_id AS "environmentId", resource_ids AS "resourceIds",
        triggered_by AS "triggeredBy", approved_by AS "approvedBy",
        cost_estimate AS "costEstimate", plan_summary AS "planSummary",
        git_commit AS "gitCommit", started_at AS "startedAt", completed_at AS "completedAt",
        failure_reason AS "failureReason", created_at AS "createdAt"
      FROM operations
      WHERE created_at < (SELECT created_at FROM operations WHERE id = ${after})
      ORDER BY created_at DESC LIMIT ${limit}
    `;
  }
  return db<DbOperation[]>`
    SELECT
      id, type, status, environment_id AS "environmentId", resource_ids AS "resourceIds",
      triggered_by AS "triggeredBy", approved_by AS "approvedBy",
      cost_estimate AS "costEstimate", plan_summary AS "planSummary",
      git_commit AS "gitCommit", started_at AS "startedAt", completed_at AS "completedAt",
      failure_reason AS "failureReason", created_at AS "createdAt"
    FROM operations
    ORDER BY created_at DESC LIMIT ${limit}
  `;
}

export async function updateOperationStatus(
  id: string,
  status: string,
  extra: {
    approvedBy?: string;
    failureReason?: string;
    completedAt?: boolean;
    planSummary?: Record<string, unknown>;
    costEstimate?: Record<string, unknown>;
  } = {},
): Promise<void> {
  await db`
    UPDATE operations SET
      status = ${status},
      approved_by     = COALESCE(${extra.approvedBy ?? null}, approved_by),
      failure_reason  = COALESCE(${extra.failureReason ?? null}, failure_reason),
      plan_summary    = COALESCE(${extra.planSummary ? db.json(extra.planSummary as never) : null}, plan_summary),
      cost_estimate   = COALESCE(${extra.costEstimate ? db.json(extra.costEstimate as never) : null}, cost_estimate),
      completed_at    = CASE WHEN ${extra.completedAt ?? false} THEN NOW() ELSE completed_at END
    WHERE id = ${id}
  `;
}

export async function insertOperationEvent(params: {
  operationId: string;
  type: string;
  payload: Record<string, unknown>;
}): Promise<void> {
  await db`
    INSERT INTO operation_events (operation_id, type, payload)
    VALUES (${params.operationId}, ${params.type}, ${db.json(params.payload as never)})
  `;
}

export async function getOperationEvents(operationId: string): Promise<DbOperationEvent[]> {
  return db<DbOperationEvent[]>`
    SELECT id, operation_id AS "operationId", type, payload, timestamp
    FROM operation_events
    WHERE operation_id = ${operationId}
    ORDER BY timestamp ASC
  `;
}

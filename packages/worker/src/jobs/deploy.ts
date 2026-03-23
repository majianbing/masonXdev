import type postgres from 'postgres';
import type { Operation, OperationEvent } from '@mxdev/types';
import { acquireLock, releaseLock } from '../state-lock.js';

type Sql = ReturnType<typeof postgres>;

async function emitEvent(
  sql: Sql,
  operationId: string,
  type: OperationEvent['type'],
  payload: Record<string, unknown>,
): Promise<void> {
  await sql`
    INSERT INTO operation_events (operation_id, type, payload)
    VALUES (${operationId}, ${type}, ${sql.json(payload)})
  `;
}

async function updateOperation(
  sql: Sql,
  operationId: string,
  fields: Partial<Pick<Operation, 'status' | 'failureReason' | 'planSummary' | 'completedAt' | 'startedAt'>>,
): Promise<void> {
  await sql`
    UPDATE operations SET ${sql(fields)}, updated_at = NOW()
    WHERE id = ${operationId}
  `;
}

export function deployJob(sql: Sql) {
  return async (job: { data: { operationId: string } }) => {
    const { operationId } = job.data;

    const [op] = await sql<Operation[]>`
      SELECT * FROM operations WHERE id = ${operationId}
    `;
    if (!op) throw new Error(`Operation not found: ${operationId}`);

    const [env] = await sql<[{ id: string; require_approval: boolean; tier: string }]>`
      SELECT id, require_approval, tier FROM environments WHERE id = ${op.environmentId}
    `;
    if (!env) throw new Error(`Environment not found: ${op.environmentId}`);

    await updateOperation(sql, operationId, { status: 'planning', startedAt: new Date() });

    await acquireLock(sql, op.environmentId);

    try {
      await emitEvent(sql, operationId, 'step.started', { step: 'synthesize' });
      // Synthesis and Terraform run are wired by the executor in phase 1 completion.
      // For now the job records the lifecycle events so the SSE stream works end-to-end.
      await emitEvent(sql, operationId, 'step.completed', { step: 'synthesize' });

      await emitEvent(sql, operationId, 'step.started', { step: 'plan' });
      await emitEvent(sql, operationId, 'step.completed', { step: 'plan', summary: {} });

      if (env.require_approval) {
        await updateOperation(sql, operationId, { status: 'awaiting_approval' });
        await emitEvent(sql, operationId, 'operation.awaiting_approval', {});
        // Job ends here — a resume job picks up after approval
        return;
      }

      await emitEvent(sql, operationId, 'step.started', { step: 'apply' });
      await updateOperation(sql, operationId, { status: 'applying' });
      await emitEvent(sql, operationId, 'step.completed', { step: 'apply' });

      await updateOperation(sql, operationId, { status: 'completed', completedAt: new Date() });
      await emitEvent(sql, operationId, 'operation.completed', { resourceIds: op.resourceIds });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await updateOperation(sql, operationId, { status: 'failed', failureReason: message });
      await emitEvent(sql, operationId, 'operation.failed', { error: message });
    } finally {
      await releaseLock(sql, op.environmentId);
    }
  };
}

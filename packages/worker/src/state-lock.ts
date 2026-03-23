import type postgres from 'postgres';

type Sql = ReturnType<typeof postgres>;

function envIdToLockKey(environmentId: string): bigint {
  let hash = 5381n;
  for (const char of environmentId) {
    hash = ((hash << 5n) + hash + BigInt(char.codePointAt(0) ?? 0)) & 0xFFFFFFFFFFFFFFFFn;
  }
  return hash & 0x7FFFFFFFFFFFFFFFn;
}

export async function acquireLock(sql: Sql, environmentId: string): Promise<void> {
  const key = envIdToLockKey(environmentId);
  const [row] = await sql<[{ acquired: boolean }]>`
    SELECT pg_try_advisory_lock(${key}::bigint) AS acquired
  `;
  if (!row?.acquired) {
    throw Object.assign(new Error('Environment is locked by another operation'), {
      code: 'OPERATION_IN_PROGRESS',
      environmentId,
    });
  }
}

export async function releaseLock(sql: Sql, environmentId: string): Promise<void> {
  const key = envIdToLockKey(environmentId);
  await sql`SELECT pg_advisory_unlock(${key}::bigint)`;
}

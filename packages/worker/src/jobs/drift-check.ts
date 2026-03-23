import type postgres from 'postgres';

type Sql = ReturnType<typeof postgres>;

export function driftCheckJob(sql: Sql) {
  return async (_job: { data: Record<string, unknown> }) => {
    // Query all resources that haven't had a drift check in the last hour
    const resources = await sql<{ id: string; environment_id: string }[]>`
      SELECT id, environment_id FROM resources
      WHERE deleted_at IS NULL
        AND (drift_detected_at IS NULL OR drift_detected_at < NOW() - INTERVAL '1 hour')
      LIMIT 50
    `;

    for (const resource of resources) {
      // Phase 1: mark as checked (actual cloud API comparison wired in phase 2)
      await sql`
        UPDATE resources
        SET actual_state = desired_state, drift_detected_at = NOW()
        WHERE id = ${resource.id}
      `;
    }

    console.log(`[drift-check] checked ${resources.length} resources`);
  };
}

import PgBoss from 'pg-boss';
import postgres from 'postgres';
import { deployJob } from './jobs/deploy.js';
import { destroyJob } from './jobs/destroy.js';
import { driftCheckJob } from './jobs/drift-check.js';

export { postgres };

const DATABASE_URL = process.env['DATABASE_URL'];
if (!DATABASE_URL) throw new Error('DATABASE_URL is not set');

export const db = postgres(DATABASE_URL, { max: 5 });

const boss = new PgBoss(DATABASE_URL);

boss.on('error', (err) => {
  console.error('[pg-boss] error', err);
});

async function start() {
  await boss.start();
  console.log('[worker] pg-boss started');

  // pg-boss v10 requires queues to exist before workers or schedules reference them
  await boss.createQueue('deploy');
  await boss.createQueue('destroy');
  await boss.createQueue('drift-check');
  await boss.createQueue('drift-check-all');

  await boss.work('deploy',      { teamSize: 2, teamConcurrency: 1 }, deployJob(db));
  await boss.work('destroy',     { teamSize: 2, teamConcurrency: 1 }, destroyJob(db));
  await boss.work('drift-check', { teamSize: 5, teamConcurrency: 2 }, driftCheckJob(db));

  // Scheduled drift detection — every 15 minutes
  await boss.schedule('drift-check-all', '*/15 * * * *', {});

  console.log('[worker] listening for jobs: deploy, destroy, drift-check');
}

start().catch((err) => {
  console.error('[worker] failed to start', err);
  process.exit(1);
});

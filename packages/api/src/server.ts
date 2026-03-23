import Fastify from 'fastify';
import cors from '@fastify/cors';
import { authRoutes } from './routes/auth.js';
import { environmentRoutes } from './routes/environments.js';
import { operationRoutes } from './routes/operations.js';
import { providerRoutes } from './routes/providers.js';
import { auditRoutes } from './routes/audit.js';

const PORT = Number(process.env['PORT'] ?? 3001);
const HOST = process.env['HOST'] ?? '0.0.0.0';
const API_PREFIX = '/api/v1';

async function start() {
  const app = Fastify({
    logger: { level: process.env['LOG_LEVEL'] ?? 'info' },
    // Increase body limit for large Terraform specs
    bodyLimit: 1_048_576,
  });

  await app.register(cors, {
    origin: process.env['CORS_ORIGIN'] ?? 'http://localhost:3000',
    credentials: true,
  });

  // Health check — no auth required
  app.get('/healthz', async () => ({ ok: true, ts: new Date().toISOString() }));

  // All API routes under /api/v1
  await app.register(async (v1) => {
    await v1.register(authRoutes);
    await v1.register(environmentRoutes);
    await v1.register(operationRoutes);
    await v1.register(providerRoutes);
    await v1.register(auditRoutes);
  }, { prefix: API_PREFIX });

  // 404 handler
  app.setNotFoundHandler((_req, reply) => {
    void reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
  });

  // Global error handler
  app.setErrorHandler((err, _req, reply) => {
    app.log.error(err);
    const status = (err as { statusCode?: number }).statusCode ?? 500;
    void reply.status(status).send({
      error: { code: 'INTERNAL_ERROR', message: err.message },
    });
  });

  await app.listen({ port: PORT, host: HOST });
  app.log.info(`API listening on ${HOST}:${PORT}`);
}

start().catch((err) => {
  console.error(err);
  process.exit(1);
});

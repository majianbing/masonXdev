import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { authenticate } from '../middleware/auth.js';
import {
  getOperationById, getAllOperations, getOperationEvents, updateOperationStatus,
} from '../db/queries/operations.js';
import { auditLog } from '../lib/audit.js';
import { db } from '../db/client.js';

function paginationParams(query: Record<string, string | string[] | undefined>) {
  const limit = Math.min(Number(query['limit'] ?? 20), 100);
  const after = typeof query['after'] === 'string' ? query['after'] : undefined;
  return { limit, after };
}

export async function operationRoutes(app: FastifyInstance): Promise<void> {
  // GET /api/v1/operations — global list
  app.get('/operations', { preHandler: authenticate }, async (req, reply) => {
    const { limit, after } = paginationParams(req.query as Record<string, string>);
    const ops = await getAllOperations(limit, after);
    const cursor = ops.length === limit ? ops[ops.length - 1]?.id : undefined;
    return reply.send({ data: ops, meta: { cursor } });
  });

  // GET /api/v1/operations/:id
  app.get('/operations/:id', { preHandler: authenticate }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const op = await getOperationById(id);
    if (!op) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Operation not found' } });
    return reply.send({ data: op });
  });

  // GET /api/v1/operations/:id/events — SSE live stream
  app.get('/operations/:id/events', { preHandler: authenticate }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = req.params as { id: string };
    const op = await getOperationById(id);
    if (!op) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Operation not found' } });
    }

    // Replay existing events first, then poll for new ones
    const existingEvents = await getOperationEvents(id);

    // Set SSE headers
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    const send = (event: Record<string, unknown>) => {
      reply.raw.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    // Replay historical events
    for (const evt of existingEvents) {
      send({ id: evt.id, operationId: evt.operationId, type: evt.type, payload: evt.payload, timestamp: evt.timestamp });
    }

    const TERMINAL = new Set(['completed', 'failed', 'rolled_back']);
    if (TERMINAL.has(op.status)) {
      reply.raw.end();
      return reply;
    }

    // Poll operation_events for new rows every 500ms
    let lastTimestamp = existingEvents.length > 0
      ? existingEvents[existingEvents.length - 1]!.timestamp
      : new Date(0);

    const poll = setInterval(async () => {
      try {
        const newEvents = await db<Array<{
          id: string; operationId: string; type: string;
          payload: Record<string, unknown>; timestamp: Date;
        }>>`
          SELECT id, operation_id AS "operationId", type, payload, timestamp
          FROM operation_events
          WHERE operation_id = ${id} AND timestamp > ${lastTimestamp}
          ORDER BY timestamp ASC
        `;

        for (const evt of newEvents) {
          send({ id: evt.id, operationId: evt.operationId, type: evt.type, payload: evt.payload, timestamp: evt.timestamp });
          lastTimestamp = evt.timestamp;

          if (evt.type === 'operation.completed' || evt.type === 'operation.failed') {
            clearInterval(poll);
            reply.raw.end();
            return;
          }
        }
      } catch {
        clearInterval(poll);
        reply.raw.end();
      }
    }, 500);

    // Clean up if client disconnects
    req.raw.on('close', () => clearInterval(poll));

    return reply;
  });

  // POST /api/v1/operations/:id/approve
  app.post('/operations/:id/approve', { preHandler: authenticate }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const op = await getOperationById(id);
    if (!op) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Operation not found' } });
    if (op.status !== 'awaiting_approval') {
      return reply.status(409).send({ error: { code: 'INVALID_STATE', message: `Operation is in state: ${op.status}` } });
    }
    if (req.user.role !== 'org:admin' && req.user.role !== 'team:admin') {
      return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'Requires team:admin or org:admin role' } });
    }

    await updateOperationStatus(id, 'applying', { approvedBy: req.user.sub });

    await auditLog({
      actorId: req.user.sub, action: 'operation.approve',
      resourceType: 'operation', resourceId: id,
      ipAddress: req.ip,
    });

    const updated = await getOperationById(id);
    return reply.send({ data: updated });
  });

  // POST /api/v1/operations/:id/reject
  app.post('/operations/:id/reject', { preHandler: authenticate }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const op = await getOperationById(id);
    if (!op) return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Operation not found' } });
    if (op.status !== 'awaiting_approval') {
      return reply.status(409).send({ error: { code: 'INVALID_STATE', message: `Operation is in state: ${op.status}` } });
    }
    if (req.user.role !== 'org:admin' && req.user.role !== 'team:admin') {
      return reply.status(403).send({ error: { code: 'FORBIDDEN', message: 'Requires team:admin or org:admin role' } });
    }

    const body = req.body as { reason?: string } | undefined;
    await updateOperationStatus(id, 'failed', { failureReason: body?.reason ?? 'Rejected by admin', completedAt: true });

    await auditLog({
      actorId: req.user.sub, action: 'operation.reject',
      resourceType: 'operation', resourceId: id,
      ipAddress: req.ip,
    });

    const updated = await getOperationById(id);
    return reply.send({ data: updated });
  });
}

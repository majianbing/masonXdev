import type { FastifyRequest, FastifyReply } from 'fastify';
import { verifyToken, type JwtPayload } from '../lib/jwt.js';

// Augment FastifyRequest to carry the verified user
declare module 'fastify' {
  interface FastifyRequest {
    user: JwtPayload;
  }
}

export async function authenticate(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const header = req.headers.authorization;
  // Also support ?token= for SSE clients (EventSource can't set headers)
  const queryToken = (req.query as Record<string, string>)['token'];
  const raw = header?.startsWith('Bearer ') ? header.slice(7) : queryToken;

  if (!raw) {
    await reply.status(401).send({ error: { code: 'UNAUTHORIZED', message: 'Missing token' } });
    return;
  }

  try {
    req.user = await verifyToken(raw);
  } catch {
    await reply.status(401).send({ error: { code: 'UNAUTHORIZED', message: 'Invalid or expired token' } });
  }
}

import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AuthService, AuthUser } from './services/auth.js';
import { forbidden, unauthorized } from './domain/errors.js';

export interface AuthedRequest extends FastifyRequest {
  authUser?: AuthUser;
}

export function ok(reply: FastifyReply, data: unknown, meta?: unknown, status = 200) {
  return reply.code(status).send({ success: true, data, ...(meta ? { meta } : {}) });
}

export function paginate<T>(items: T[], total: number, page: number, pageSize: number) {
  return { items, total, page, pageSize, hasMore: page * pageSize < total };
}

export function makeAuthHooks(auth: AuthService) {
  async function requireAuth(req: AuthedRequest) {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw unauthorized();
    const token = header.slice(7);
    const { userId } = await auth.verifyAccessToken(token);
    const user = await auth.getUserById(userId);
    if (user.status !== 'active') throw unauthorized('Account is not active');
    req.authUser = user;
  }

  async function requireAdmin(req: AuthedRequest) {
    await requireAuth(req);
    if (req.authUser?.role !== 'admin') throw forbidden('Administrator access required');
    // Optional second gate: when ADMIN_EMAILS is configured, only those accounts
    // may use admin operations, even if another account somehow holds the role.
    // Read at call time so tests and deployments can change it without a restart.
    const allowed = (process.env.ADMIN_EMAILS ?? '')
      .split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
    if (allowed.length && !allowed.includes((req.authUser?.email ?? '').toLowerCase())) {
      throw forbidden('Administrator access required');
    }
  }

  async function optionalAuth(req: AuthedRequest) {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) return;
    try {
      const { userId } = await auth.verifyAccessToken(header.slice(7));
      req.authUser = await auth.getUserById(userId);
    } catch {
      // Public endpoints remain available with an invalid token.
    }
  }

  return { requireAuth, requireAdmin, optionalAuth };
}

export function user(req: AuthedRequest): AuthUser {
  if (!req.authUser) throw unauthorized();
  return req.authUser;
}

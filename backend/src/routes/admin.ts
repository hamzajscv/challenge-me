import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import { ok, user, type AuthedRequest } from '../http.js';
import type { Services } from '../services/index.js';

const ChallengeSchema = z.object({
  categoryId: z.string(),
  subcategoryId: z.string().nullable().optional(),
  templateId: z.string().uuid().nullable().optional(),
  title: z.string().min(6),
  description: z.string().min(20),
  instructions: z.string().min(40),
  objective: z.string().min(8),
  scenario: z.string().optional(),
  constraints: z.array(z.unknown()).optional(),
  difficulty: z.number().int().min(1).max(5),
  basePoints: z.number().int().min(0).optional(),
  submissionType: z.enum(['quiz', 'text', 'image', 'video', 'file', 'structured']),
  submissionSpec: z.record(z.unknown()).optional(),
  scoringRules: z.record(z.unknown()).optional(),
  evaluationCriteria: z.array(z.string()).min(2),
  tags: z.array(z.string()).optional(),
  coverImageUrl: z.string().url().max(1000).nullable().optional(),
  referenceImages: z.array(z.string().url()).max(8).optional(),
  conceptKey: z.string().min(3),
  language: z.string().optional(),
  source: z.enum(['curated', 'generated', 'admin']).optional(),
  versionOf: z.string().uuid().nullable().optional(),
  status: z.enum(['draft', 'published', 'review']).optional(),
});

export function registerAdminRoutes(app: FastifyInstance, services: Services, hooks: ReturnType<typeof import('../http.js').makeAuthHooks>) {
  app.get('/admin/users', { onRequest: hooks.requireAdmin, schema: { tags: ['Admin'], querystring: z.object({ q: z.string().optional(), limit: z.coerce.number().int().max(100).optional() }) } }, async (req, reply) => {
    const q = (req.query as any).q ?? '';
    const limit = (req.query as any).limit ?? 50;
    const { rows } = await services.db.query<any>(
      `SELECT id, username, display_name, email, role, status, created_at, last_active_at
       FROM users WHERE username_lower LIKE $1 OR email_lower LIKE $1 ORDER BY created_at DESC LIMIT $2`, [`%${q.toLowerCase()}%`, limit],
    );
    return ok(reply, { users: rows });
  });

  app.post('/admin/users/:id/status', { onRequest: hooks.requireAdmin, schema: { tags: ['Admin'], params: z.object({ id: z.string().uuid() }), body: z.object({ status: z.enum(['active', 'suspended']), reason: z.string().min(3) }) } }, async (req: AuthedRequest, reply) => {
    const body = req.body as { status: 'active' | 'suspended'; reason: string };
    return ok(reply, await services.engagement.setUserStatus((req.params as { id: string }).id, body.status, user(req).id, body.reason));
  });

  app.post('/admin/users/:id/reset-password', { onRequest: hooks.requireAdmin, schema: { tags: ['Admin'], params: z.object({ id: z.string().uuid() }), body: z.object({ newPassword: z.string().min(10) }) } }, async (req: AuthedRequest, reply) => {
    const targetId = (req.params as { id: string }).id;
    const result = await services.auth.adminResetPassword(targetId, (req.body as any).newPassword);
    await services.db.query(
      `INSERT INTO admin_audit_log(actor_id,action,target_type,target_id) VALUES ($1,'reset_user_password','user',$2)`,
      [user(req).id, targetId],
    );
    return ok(reply, result);
  });

  app.get('/admin/challenges', { onRequest: hooks.requireAdmin, schema: { tags: ['Admin'], querystring: z.object({ status: z.string().optional(), limit: z.coerce.number().int().max(100).optional() }) } }, async (req, reply) => {
    const q = req.query as any;
    const { rows } = await services.db.query<any>(
      `SELECT id, title, category_id, status, difficulty, submission_type, version, created_at
       FROM challenges WHERE ($1::text IS NULL OR status=$1) ORDER BY created_at DESC LIMIT $2`, [q.status ?? null, q.limit ?? 50],
    );
    return ok(reply, { challenges: rows });
  });

  app.post('/admin/challenges', { onRequest: hooks.requireAdmin, schema: { tags: ['Admin'], body: ChallengeSchema } }, async (req: AuthedRequest, reply) => {
    return ok(reply, await services.challenges.addChallenge({ ...(req.body as any), createdBy: user(req).id }), undefined, 201);
  });

  app.post('/admin/challenges/:id/archive', { onRequest: hooks.requireAdmin, schema: { tags: ['Admin'], params: z.object({ id: z.string().uuid() }) } }, async (req: AuthedRequest, reply) => {
    await services.challenges.archiveChallenge((req.params as { id: string }).id, user(req).id);
    return ok(reply, { archived: true });
  });

  app.post('/admin/categories', { onRequest: hooks.requireAdmin, schema: { tags: ['Admin'], body: z.object({
    id: z.string().min(2).max(40).regex(/^[a-z0-9-]+$/), name: z.string().min(2), nameFr: z.string().optional(),
    nameAr: z.string().optional(), description: z.string().optional(), icon: z.string().optional(),
    sortOrder: z.number().int().optional(), active: z.boolean().optional(),
  }) } }, async (req, reply) => {
    return ok(reply, await services.challenges.adminUpsertCategory(req.body as any));
  });

  app.post('/admin/generate', { onRequest: hooks.requireAdmin, schema: { tags: ['Admin'], body: z.object({
    categoryId: z.string(), subcategoryId: z.string().optional(), difficulty: z.number().int().min(1).max(5).optional(),
    providerId: z.string().optional(),
  }) } }, async (req, reply) => {
    return ok(reply, { results: await services.challenges.generateAndReview(req.body as any) });
  });

  app.get('/admin/review', { onRequest: hooks.requireAdmin, schema: { tags: ['Admin'] } }, async (req, reply) => {
    return ok(reply, { challenges: await services.challenges.listForReview() });
  });

  app.post('/admin/review/:id/publish', { onRequest: hooks.requireAdmin, schema: { tags: ['Admin'], params: z.object({ id: z.string().uuid() }) } }, async (req: AuthedRequest, reply) => {
    await services.challenges.publish((req.params as { id: string }).id, user(req).id);
    return ok(reply, { published: true });
  });

  app.post('/admin/competitions', { onRequest: hooks.requireAdmin, schema: { tags: ['Admin'], body: z.object({
    kind: z.enum(['daily', 'weekly', 'monthly', 'event']), title: z.string().min(4), description: z.string().optional(),
    startsAt: z.string(), endsAt: z.string(), scoringRules: z.record(z.unknown()).optional(),
    eligibleCategories: z.array(z.string()).optional(), challengeIds: z.array(z.string().uuid()).optional(),
  }) } }, async (req: AuthedRequest, reply) => {
    return ok(reply, await services.competitions.create(req.body as any, user(req).id), undefined, 201);
  });

  app.post('/admin/competitions/:id/finalize', { onRequest: hooks.requireAdmin, schema: { tags: ['Admin'], params: z.object({ id: z.string().uuid() }) } }, async (req: AuthedRequest, reply) => {
    return ok(reply, await services.competitions.finalize((req.params as { id: string }).id, user(req).id));
  });

  app.get('/admin/submissions', { onRequest: hooks.requireAdmin, schema: { tags: ['Admin'], querystring: z.object({ status: z.string().optional(), limit: z.coerce.number().int().max(100).optional() }) } }, async (req, reply) => {
    const q = req.query as any;
    const { rows } = await services.db.query<any>(
      `SELECT s.id, s.user_id, u.username, s.challenge_id, c.title, s.kind, s.status, s.score, s.submitted_at, s.content
       FROM submissions s JOIN users u ON u.id=s.user_id JOIN challenges c ON c.id=s.challenge_id
       WHERE ($1::text IS NULL OR s.status=$1) ORDER BY s.submitted_at DESC LIMIT $2`, [q.status ?? null, q.limit ?? 50],
    );
    return ok(reply, { submissions: rows });
  });

  app.post('/admin/submissions/:id/evaluate', { onRequest: hooks.requireAdmin, schema: { tags: ['Admin'], params: z.object({ id: z.string().uuid() }), body: z.object({ score: z.number().min(0).max(1), note: z.string().max(500).default('') }) } }, async (req: AuthedRequest, reply) => {
    const body = req.body as { score: number; note: string };
    return ok(reply, await services.scoring.evaluateSubmission(user(req).id, (req.params as { id: string }).id, body.score, body.note));
  });

  app.post('/admin/submissions/:id/hide', { onRequest: hooks.requireAdmin, schema: { tags: ['Admin'], params: z.object({ id: z.string().uuid() }), body: z.object({ reason: z.string().min(3) }) } }, async (req: AuthedRequest, reply) => {
    return ok(reply, await services.engagement.hideSubmission((req.params as { id: string }).id, user(req).id, (req.body as any).reason));
  });

  app.get('/admin/rewards', { onRequest: hooks.requireAdmin, schema: { tags: ['Admin'] } }, async (req, reply) => {
    return ok(reply, { competitions: await services.rewards.list() });
  });

  app.post('/admin/rewards', { onRequest: hooks.requireAdmin, schema: { tags: ['Admin'], body: z.object({
    competitionId: z.string().uuid(), title: z.string().min(4), totalBudgetMinor: z.number().int().positive(),
    currency: z.string().min(3).max(8).optional(), rules: z.string().optional(),
    allocations: z.array(z.object({ position: z.number().int().positive(), amountMinor: z.number().int().positive() })).min(1),
  }) } }, async (req: AuthedRequest, reply) => {
    return ok(reply, await services.rewards.create(req.body as any, user(req).id), undefined, 201);
  });

  app.post('/admin/rewards/:id/publish', { onRequest: hooks.requireAdmin, schema: { tags: ['Admin'], params: z.object({ id: z.string().uuid() }) } }, async (req: AuthedRequest, reply) => {
    return ok(reply, await services.rewards.publish((req.params as { id: string }).id, user(req).id));
  });

  app.post('/admin/rewards/:id/approve', { onRequest: hooks.requireAdmin, schema: { tags: ['Admin'], params: z.object({ id: z.string().uuid() }) } }, async (req: AuthedRequest, reply) => {
    return ok(reply, await services.rewards.approveWinners((req.params as { id: string }).id, user(req).id));
  });

  app.post('/admin/rewards/awards/:id/payment', { onRequest: hooks.requireAdmin, schema: { tags: ['Admin'], params: z.object({ id: z.string().uuid() }), body: z.object({ reference: z.string().min(3), note: z.string().optional() }) } }, async (req: AuthedRequest, reply) => {
    return ok(reply, await services.rewards.recordPayment({ awardId: (req.params as { id: string }).id, ...(req.body as any) }, user(req).id), undefined, 201);
  });

  app.post('/admin/rewards/awards/:id/pay', { onRequest: hooks.requireAdmin, schema: { tags: ['Admin'], params: z.object({ id: z.string().uuid() }) } }, async (req: AuthedRequest, reply) => {
    return ok(reply, await services.rewards.markPaid((req.params as { id: string }).id, user(req).id));
  });

  app.get('/admin/reports', { onRequest: hooks.requireAdmin, schema: { tags: ['Admin'], querystring: z.object({ status: z.string().optional() }) } }, async (req, reply) => {
    return ok(reply, { reports: await services.engagement.reports((req.query as any).status) });
  });

  app.post('/admin/reports/:id/resolve', { onRequest: hooks.requireAdmin, schema: { tags: ['Admin'], params: z.object({ id: z.string().uuid() }), body: z.object({
    action: z.enum(['resolved', 'dismissed', 'reviewing']), note: z.string().default(''),
  }) } }, async (req: AuthedRequest, reply) => {
    const body = req.body as any;
    return ok(reply, await services.engagement.resolveReport((req.params as { id: string }).id, user(req).id, body.action, body.note));
  });

  app.get('/admin/analytics', { onRequest: hooks.requireAdmin, schema: { tags: ['Admin'] } }, async (_req, reply) => {
    return ok(reply, await services.engagement.analytics());
  });

  app.get('/admin/audit', { onRequest: hooks.requireAdmin, schema: { tags: ['Admin'], querystring: z.object({ limit: z.coerce.number().int().max(200).optional() }) } }, async (req, reply) => {
    const { rows } = await services.db.query<any>(
      `SELECT a.id, a.action, a.target_type, a.target_id, a.details, a.created_at, u.username AS actor
       FROM admin_audit_log a JOIN users u ON u.id=a.actor_id ORDER BY a.created_at DESC LIMIT $1`, [(req.query as any).limit ?? 100],
    );
    return ok(reply, { entries: rows });
  });
}

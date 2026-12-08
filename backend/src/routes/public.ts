import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import { ok, type AuthedRequest, user } from '../http.js';
import type { Services } from '../services/index.js';
import { badRequest } from '../domain/errors.js';

const RegisterSchema = z.object({
  username: z.string().min(3).max(24).regex(/^[a-zA-Z0-9_]+$/),
  email: z.string().email(),
  password: z.string().min(10),
  displayName: z.string().min(2).max(60).optional(),
});
const LoginSchema = z.object({ emailOrUsername: z.string().min(2), password: z.string().min(1) });
const RefreshSchema = z.object({ refreshToken: z.string().min(10) });

export function registerPublicRoutes(app: FastifyInstance, services: Services, hooks: ReturnType<typeof import('../http.js').makeAuthHooks>) {
  app.post('/auth/register', { config: { rateLimit: { max: 20, timeWindow: '15 minutes' } }, schema: { tags: ['Auth'], body: RegisterSchema } }, async (req, reply) => {
    const result = await services.auth.register(RegisterSchema.parse(req.body) as any);
    await services.engagement.evaluateAchievements(result.user.id);
    return ok(reply, result, undefined, 201);
  });

  app.post('/auth/login', { config: { rateLimit: { max: 20, timeWindow: '15 minutes' } }, schema: { tags: ['Auth'], body: LoginSchema } }, async (req, reply) => {
    return ok(reply, await services.auth.login(LoginSchema.parse(req.body).emailOrUsername, LoginSchema.parse(req.body).password));
  });

  app.post('/auth/refresh', { schema: { tags: ['Auth'], body: RefreshSchema } }, async (req, reply) => {
    return ok(reply, await services.auth.refresh(RefreshSchema.parse(req.body).refreshToken));
  });

  app.post('/auth/logout', async (req: AuthedRequest, reply) => {
    const body = z.object({ refreshToken: z.string().optional() }).safeParse(req.body ?? {});
    await services.auth.logout(body.success ? body.data.refreshToken : undefined);
    return ok(reply, { loggedOut: true });
  });

  app.get('/categories', { schema: { tags: ['Categories'] } }, async (_req, reply) => {
    return ok(reply, { categories: await services.challenges.listCategories() });
  });

  app.get('/challenges', { onRequest: hooks.requireAuth, schema: { tags: ['Challenges'], querystring: z.object({
    categoryId: z.string().optional(), difficulty: z.coerce.number().int().min(1).max(5).optional(),
    submissionType: z.string().optional(), limit: z.coerce.number().int().min(1).max(48).optional(),
    cursor: z.string().optional(), competitionId: z.string().uuid().optional(),
  }) } }, async (req: AuthedRequest, reply) => {
    const q = req.query as any;
    const result = await services.challenges.discover({
      userId: user(req).id, categoryId: q.categoryId, difficulty: q.difficulty,
      submissionType: q.submissionType, limit: q.limit, cursor: q.cursor, competitionId: q.competitionId,
    });
    return ok(reply, result);
  });

  app.get('/challenges/:id', { onRequest: hooks.optionalAuth, schema: { tags: ['Challenges'], params: z.object({ id: z.string().uuid() }) } }, async (req: AuthedRequest, reply) => {
    const { id } = req.params as { id: string };
    const challenge = await services.challenges.getChallenge(id);
    if (!challenge || challenge.status !== 'published') throw badRequest('Challenge is not available');
    if (req.authUser) await services.challenges.historyEvent(req.authUser.id, id, 'opened');
    const data = services.challenges.publicChallenge(challenge);
    if (challenge.submission_type === 'quiz' && req.authUser) {
      (data as any).questions = await services.challenges.quizQuestions(challenge);
    }
    return ok(reply, { challenge: data });
  });

  app.get('/competitions', { schema: { tags: ['Competitions'], querystring: z.object({ status: z.string().optional() }) } }, async (req, reply) => {
    const { status } = req.query as { status?: string };
    return ok(reply, { competitions: await services.competitions.list(status) });
  });

  app.get('/competitions/:id', { schema: { tags: ['Competitions'], params: z.object({ id: z.string().uuid() }) } }, async (req, reply) => {
    return ok(reply, { competition: await services.competitions.get((req.params as { id: string }).id) });
  });

  app.get('/leaderboard', { onRequest: hooks.optionalAuth, schema: { tags: ['Leaderboard'], querystring: z.object({
    type: z.enum(['weekly', 'monthly', 'allTime', 'category', 'competition']),
    categoryId: z.string().optional(), competitionId: z.string().uuid().optional(),
  }) } }, async (req: AuthedRequest, reply) => {
    const q = req.query as any;
    const board = await services.competitions.leaderboard(q.type, { categoryId: q.categoryId, competitionId: q.competitionId });
    let myRank = null;
    if (req.authUser) myRank = await services.competitions.myRank(q.type, req.authUser.id, { categoryId: q.categoryId, competitionId: q.competitionId });
    return ok(reply, { ...board, myRank });
  });

  app.get('/rewards', { schema: { tags: ['Rewards'] } }, async (req, reply) => {
    // Draft rewards are admin-only and never exposed publicly.
    const list = await services.rewards.list();
    return ok(reply, { competitions: list.filter((r) => r.status !== 'draft') });
  });
}

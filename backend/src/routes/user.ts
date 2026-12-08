import crypto from 'node:crypto';
import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import { ok, user, type AuthedRequest } from '../http.js';
import type { Services } from '../services/index.js';
import { notFound } from '../domain/errors.js';
import { config } from '../config.js';

const SubmitSchema = z.object({
  kind: z.enum(['quiz', 'text', 'file', 'structured']),
  content: z.record(z.unknown()),
  competitionId: z.string().uuid().optional(),
  mediaIds: z.array(z.string().uuid()).optional(),
}).strict(); // Reject unexpected fields such as clientScore / score / points.

export function registerUserRoutes(app: FastifyInstance, services: Services, hooks: ReturnType<typeof import('../http.js').makeAuthHooks>) {
  app.post('/auth/change-password', { onRequest: hooks.requireAuth, schema: { tags: ['Auth'], body: z.object({
    currentPassword: z.string().min(1), newPassword: z.string().min(10),
  }) } }, async (req: AuthedRequest, reply) => {
    const body = req.body as { currentPassword: string; newPassword: string };
    const result = await services.auth.changePassword(user(req).id, body.currentPassword, body.newPassword);
    return ok(reply, { ...result, message: 'Password changed. Sign in again with the new password.' });
  });

  app.get('/me', { onRequest: hooks.requireAuth, schema: { tags: ['Profile'] } }, async (req: AuthedRequest, reply) => {
    const u = user(req);
    const stats = await services.scoring.statistics(u.id);
    const { rows } = await services.db.query<any>('SELECT bio, country, locale FROM users WHERE id=$1', [u.id]);
    return ok(reply, { user: { ...u, bio: rows[0].bio, country: rows[0].country, locale: rows[0].locale }, stats });
  });

  app.patch('/me', { onRequest: hooks.requireAuth, schema: { tags: ['Profile'], body: z.object({
    displayName: z.string().min(2).max(60).optional(), bio: z.string().max(500).optional(),
    country: z.string().max(60).optional(), locale: z.enum(['en', 'fr', 'ar']).optional(),
    avatarUrl: z.string().url().max(500).nullable().optional(),
  }) } }, async (req: AuthedRequest, reply) => {
    const input = req.body as any;
    const keys = Object.keys(input).filter((k) => input[k] !== undefined);
    if (!keys.length) return ok(reply, { updated: false });
    const columns: Record<string, string> = { displayName: 'display_name', bio: 'bio', country: 'country', locale: 'locale', avatarUrl: 'avatar_url' };
    const sets = keys.map((k, i) => `${columns[k]}=$${i + 2}`).join(',');
    await services.db.query(`UPDATE users SET ${sets}, updated_at=now() WHERE id=$1`, [user(req).id, ...keys.map((k) => input[k])]);
    return ok(reply, { updated: true });
  });

  app.delete('/me', { onRequest: hooks.requireAuth, schema: { tags: ['Profile'] } }, async (req: AuthedRequest, reply) => {
    const u = user(req);
    const suffix = crypto.randomBytes(6).toString('hex');
    await services.db.query(
      `UPDATE users SET status='deleted', username=$2, username_lower=$3, email=$4, email_lower=$5,
       password_hash=$6, avatar_url=NULL, updated_at=now() WHERE id=$1`,
      [u.id, `deleted_${suffix}`, `deleted_${suffix}`, `deleted-${suffix}@deleted.invalid`, `deleted-${suffix}@deleted.invalid`,
        crypto.randomBytes(32).toString('hex')],
    );
    await services.db.query('UPDATE refresh_tokens SET revoked_at=now() WHERE user_id=$1', [u.id]);
    return ok(reply, { deleted: true });
  });

  app.get('/users/:username', { preHandler: hooks.optionalAuth, schema: { tags: ['Profile'], params: z.object({ username: z.string() }) } }, async (req, reply) => {
    const { username } = req.params as { username: string };
    const { rows } = await services.db.query<any>(
      `SELECT id, username, display_name, avatar_url, bio, country, created_at, status FROM users WHERE username_lower=$1`, [username.toLowerCase()],
    );
    const row = rows[0];
    if (!row || row.status !== 'active') throw notFound('Profile not found');
    const stats = await services.scoring.statistics(row.id);
    const achievements = await services.db.query<any>(
      `SELECT a.id, a.name, a.icon, ua.unlocked_at FROM user_achievements ua JOIN achievements a ON a.id=ua.achievement_id
       WHERE ua.user_id=$1 ORDER BY ua.unlocked_at DESC LIMIT 10`, [row.id],
    );
    // Email and other private fields are never selected.
    return ok(reply, { profile: {
      username: row.username, displayName: row.display_name, avatarUrl: row.avatar_url, bio: row.bio,
      country: row.country, joinedAt: row.created_at, points: stats.total_points,
      completedChallenges: stats.completed_challenges, achievements: achievements.rows,
    } });
  });

  app.get('/me/history', { onRequest: hooks.requireAuth, schema: { tags: ['History'], querystring: z.object({ limit: z.coerce.number().int().max(200).optional() }) } }, async (req: AuthedRequest, reply) => {
    const limit = (req.query as any).limit ?? 100;
    const { rows } = await services.db.query<any>(
      `SELECT h.id, h.event, h.created_at, c.id AS challenge_id, c.title, c.category_id
       FROM user_challenge_history h JOIN challenges c ON c.id=h.challenge_id
       WHERE h.user_id=$1 ORDER BY h.created_at DESC LIMIT $2`, [user(req).id, limit],
    );
    return ok(reply, { history: rows });
  });

  app.get('/me/points', { onRequest: hooks.requireAuth, schema: { tags: ['Points'] } }, async (req: AuthedRequest, reply) => {
    return ok(reply, { balance: await services.scoring.balance(user(req).id), transactions: await services.scoring.pointHistory(user(req).id) });
  });

  app.get('/me/submissions', { onRequest: hooks.requireAuth, schema: { tags: ['Submissions'] } }, async (req: AuthedRequest, reply) => {
    return ok(reply, { submissions: await services.scoring.mySubmissions(user(req).id) });
  });

  app.get('/me/awards', { onRequest: hooks.requireAuth, schema: { tags: ['Rewards'] } }, async (req: AuthedRequest, reply) => {
    return ok(reply, { awards: await services.rewards.myAwards(user(req).id) });
  });

  app.get('/me/rank', { onRequest: hooks.requireAuth, schema: { tags: ['Leaderboard'], querystring: z.object({
    type: z.enum(['weekly', 'monthly', 'allTime', 'category', 'competition']),
    categoryId: z.string().optional(), competitionId: z.string().uuid().optional(),
  }) } }, async (req: AuthedRequest, reply) => {
    const q = req.query as any;
    return ok(reply, await services.competitions.myRank(q.type, user(req).id, { categoryId: q.categoryId, competitionId: q.competitionId }));
  });

  app.get('/achievements', { onRequest: hooks.requireAuth, schema: { tags: ['Achievements'] } }, async (req: AuthedRequest, reply) => {
    return ok(reply, { achievements: await services.engagement.listAchievements(user(req).id) });
  });

  app.post('/challenges/:id/open', { onRequest: hooks.requireAuth, schema: { tags: ['Challenges'], params: z.object({ id: z.string().uuid() }) } }, async (req: AuthedRequest, reply) => {
    await services.challenges.historyEvent(user(req).id, (req.params as { id: string }).id, 'opened');
    return ok(reply, { recorded: true });
  });

  app.post('/challenges/:id/start', { onRequest: hooks.requireAuth, schema: { tags: ['Challenges'], params: z.object({ id: z.string().uuid() }), body: z.object({ competitionId: z.string().uuid().optional() }).optional() } }, async (req: AuthedRequest, reply) => {
    const body = (req.body ?? {}) as any;
    return ok(reply, await services.scoring.startChallenge(user(req).id, (req.params as { id: string }).id, body.competitionId));
  });

  app.post('/challenges/:id/progress', { onRequest: hooks.requireAuth, schema: { tags: ['Challenges'], params: z.object({ id: z.string().uuid() }), body: z.record(z.unknown()) } }, async (req: AuthedRequest, reply) => {
    return ok(reply, { progress: await services.scoring.saveProgress(user(req).id, (req.params as { id: string }).id, req.body as Record<string, unknown>) });
  });

  app.post('/challenges/:id/submit', { onRequest: hooks.requireAuth, schema: { tags: ['Submissions'], params: z.object({ id: z.string().uuid() }), body: SubmitSchema } }, async (req: AuthedRequest, reply) => {
    const body = req.body as z.infer<typeof SubmitSchema>;
    const result = await services.scoring.submit(user(req).id, {
      challengeId: (req.params as { id: string }).id, kind: body.kind, content: body.content,
      competitionId: body.competitionId, mediaIds: body.mediaIds,
    });
    const unlocked = await services.engagement.evaluateAchievements(user(req).id);
    return ok(reply, { ...result, unlockedAchievements: unlocked });
  });

  app.post('/challenges/:id/skip', { onRequest: hooks.requireAuth, schema: { tags: ['Challenges'], params: z.object({ id: z.string().uuid() }) } }, async (req: AuthedRequest, reply) => {
    await services.challenges.historyEvent(user(req).id, (req.params as { id: string }).id, 'skipped');
    return ok(reply, { skipped: true });
  });

  app.post('/media', { onRequest: hooks.requireAuth, schema: { tags: ['Media'] } }, async (req: AuthedRequest, reply) => {
    const part = await req.file();
    if (!part) throw new Error('No file provided');
    const buffer = await part.toBuffer();
    const result = await services.scoring.uploadMedia(user(req).id, {
      buffer, mimeType: part.mimetype, filename: part.filename,
    }, config.maxUploadBytes);
    return ok(reply, result, undefined, 201);
  });

  app.get('/media/:id', { onRequest: hooks.requireAuth, schema: { tags: ['Media'], params: z.object({ id: z.string().uuid() }) } }, async (req: AuthedRequest, reply) => {
    const media = await services.scoring.getMediaForUser((req.params as { id: string }).id, user(req).id, user(req).role === 'admin');
    const fs = await import('node:fs/promises');
    const buffer = await fs.readFile(media.storage_path);
    return reply.header('Content-Type', media.mime_type).header('Cache-Control', 'private, max-age=3600').send(buffer);
  });

  app.get('/notifications', { onRequest: hooks.requireAuth, schema: { tags: ['Notifications'], querystring: z.object({ limit: z.coerce.number().int().max(100).optional() }) } }, async (req: AuthedRequest, reply) => {
    const limit = (req.query as any).limit ?? 50;
    return ok(reply, { notifications: await services.engagement.notifications(user(req).id, limit), unread: await services.engagement.unreadCount(user(req).id) });
  });

  app.get('/notifications/unread-count', { onRequest: hooks.requireAuth, schema: { tags: ['Notifications'] } }, async (req: AuthedRequest, reply) => {
    return ok(reply, { unread: await services.engagement.unreadCount(user(req).id) });
  });

  app.post('/notifications/:id/read', { onRequest: hooks.requireAuth, schema: { tags: ['Notifications'], params: z.object({ id: z.string().uuid() }) } }, async (req: AuthedRequest, reply) => {
    await services.engagement.markRead(user(req).id, (req.params as { id: string }).id);
    return ok(reply, { read: true });
  });

  app.post('/notifications/read-all', { onRequest: hooks.requireAuth, schema: { tags: ['Notifications'] } }, async (req: AuthedRequest, reply) => {
    await services.engagement.markAllRead(user(req).id);
    return ok(reply, { read: true });
  });

  app.get('/notification-preferences', { onRequest: hooks.requireAuth, schema: { tags: ['Notifications'] } }, async (req: AuthedRequest, reply) => {
    return ok(reply, await services.engagement.preferences(user(req).id));
  });

  app.put('/notification-preferences', { onRequest: hooks.requireAuth, schema: { tags: ['Notifications'], body: z.object({
    inApp: z.boolean().optional(), push: z.boolean().optional(), email: z.boolean().optional(), types: z.record(z.boolean()).optional(),
  }) } }, async (req: AuthedRequest, reply) => {
    return ok(reply, await services.engagement.updatePreferences(user(req).id, req.body as any));
  });

  app.post('/reports', { onRequest: hooks.requireAuth, schema: { tags: ['Moderation'], body: z.object({
    targetType: z.enum(['user', 'submission', 'challenge']), targetId: z.string(),
    reason: z.string().min(3).max(200), details: z.string().max(1000).optional(),
  }) } }, async (req: AuthedRequest, reply) => {
    return ok(reply, await services.engagement.createReport({ ...(req.body as any), reporterId: user(req).id }), undefined, 201);
  });

  app.post('/competitions/:id/join', { onRequest: hooks.requireAuth, schema: { tags: ['Competitions'], params: z.object({ id: z.string().uuid() }) } }, async (req: AuthedRequest, reply) => {
    return ok(reply, await services.competitions.join((req.params as { id: string }).id, user(req).id));
  });

  app.get('/competitions/:id/challenges', { onRequest: hooks.requireAuth, schema: { tags: ['Competitions'], params: z.object({ id: z.string().uuid() }), querystring: z.object({ limit: z.coerce.number().int().max(48).optional() }) } }, async (req: AuthedRequest, reply) => {
    const limit = (req.query as any).limit ?? 12;
    return ok(reply, { challenges: await services.competitions.eligibleChallenges((req.params as { id: string }).id, user(req).id, limit) });
  });
}

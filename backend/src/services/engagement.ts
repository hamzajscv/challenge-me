import type { Db } from '../db/index.js';
import { badRequest, conflict, forbidden, notFound } from '../domain/errors.js';

export const ACHIEVEMENT_DEFINITIONS = [
  { id: 'first_challenge', name: 'First Challenge', nameFr: 'Premier Défi', nameAr: 'أول تحدٍ', description: 'Complete your first challenge.', icon: 'trophy', criteria: { type: 'completions', threshold: 1 }, rewardPoints: 25 },
  { id: 'first_submission', name: 'First Submission', nameFr: 'Première Soumission', nameAr: 'أول مشاركة', description: 'Submit work for the first time.', icon: 'upload', criteria: { type: 'submissions', threshold: 1 }, rewardPoints: 15 },
  { id: 'ten_challenges', name: 'Ten Challenges', nameFr: 'Dix Défis', nameAr: 'عشرة تحديات', description: 'Complete ten challenges.', icon: 'medal', criteria: { type: 'completions', threshold: 10 }, rewardPoints: 100 },
  { id: 'fifty_challenges', name: 'Fifty Challenges', nameFr: 'Cinquante Défis', nameAr: 'خمسون تحدياً', description: 'Complete fifty challenges.', icon: 'medal', criteria: { type: 'completions', threshold: 50 }, rewardPoints: 400 },
  { id: 'hundred_challenges', name: 'Centurion', nameFr: 'Centurion', nameAr: 'المئوي', description: 'Complete one hundred challenges.', icon: 'crown', criteria: { type: 'completions', threshold: 100 }, rewardPoints: 1000 },
  { id: 'perfect_score', name: 'Perfect Score', nameFr: 'Score Parfait', nameAr: 'درجة كاملة', description: 'Score 100% on an evaluated challenge.', icon: 'star', criteria: { type: 'perfect_score', threshold: 1 }, rewardPoints: 60 },
  { id: 'top_ten', name: 'Top 10', nameFr: 'Top 10', nameAr: 'أفضل 10', description: 'Finish in the top 10 of a competition.', icon: 'podium', criteria: { type: 'rank', threshold: 10 }, rewardPoints: 120 },
  { id: 'weekly_champion', name: 'Weekly Champion', nameFr: 'Champion de la Semaine', nameAr: 'بطل الأسبوع', description: 'Win a weekly competition.', icon: 'crown', criteria: { type: 'champion', kind: 'weekly', threshold: 1 }, rewardPoints: 300 },
  { id: 'monthly_champion', name: 'Monthly Champion', nameFr: 'Champion du Mois', nameAr: 'بطل الشهر', description: 'Win a monthly competition.', icon: 'crown', criteria: { type: 'champion', kind: 'monthly', threshold: 1 }, rewardPoints: 800 },
  { id: 'category_specialist', name: 'Category Specialist', nameFr: 'Spécialiste Catégorie', nameAr: 'أخصائي فئة', description: 'Complete 15 challenges in one category.', icon: 'target', criteria: { type: 'category_completions', threshold: 15 }, rewardPoints: 200 },
  { id: 'consistent_participant', name: 'Consistent Participant', nameFr: 'Participant Régulier', nameAr: 'مشارك منتظم', description: 'Complete challenges on seven different days.', icon: 'calendar', criteria: { type: 'active_days', threshold: 7 }, rewardPoints: 180 },
  { id: 'creative_master', name: 'Creative Master', nameFr: 'Maître Créatif', nameAr: 'مبدع متميز', description: 'Complete 20 creative challenges.', icon: 'palette', criteria: { type: 'creative_completions', threshold: 20 }, rewardPoints: 250 },
  { id: 'logic_expert', name: 'Logic Expert', nameFr: 'Expert en Logique', nameAr: 'خبير المنطق', description: 'Complete 10 logic challenges.', icon: 'brain', criteria: { type: 'logic_completions', threshold: 10 }, rewardPoints: 200 },
];

export function createEngagementService(db: Db, awardPoints: (input: any) => Promise<{ awarded: boolean; transactionId?: string }>) {
  async function seedAchievements() {
    for (const a of ACHIEVEMENT_DEFINITIONS) {
      await db.query(
        `INSERT INTO achievements(id,name,name_fr,name_ar,description,icon,criteria,reward_points)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, name_fr=EXCLUDED.name_fr, name_ar=EXCLUDED.name_ar,
           description=EXCLUDED.description, icon=EXCLUDED.icon, criteria=EXCLUDED.criteria, reward_points=EXCLUDED.reward_points`,
        [a.id, a.name, a.nameFr, a.nameAr, a.description, a.icon, JSON.stringify(a.criteria), a.rewardPoints],
      );
    }
  }

  async function evaluateAchievements(userId: string): Promise<any[]> {
    const { rows: stats } = await db.query<any>(
      `SELECT
        (SELECT count(*)::int FROM participations WHERE user_id=$1 AND status='completed') AS completions,
        (SELECT count(*)::int FROM submissions WHERE user_id=$1) AS submissions,
        (SELECT count(*)::int FROM evaluations e JOIN submissions s ON s.id=e.submission_id WHERE s.user_id=$1 AND e.score>=1) AS perfect,
        (SELECT count(DISTINCT date_trunc('day',completed_at))::int FROM participations WHERE user_id=$1 AND status='completed') AS active_days,
        (SELECT count(*)::int FROM participations pa JOIN challenges c ON c.id=pa.challenge_id
          WHERE pa.user_id=$1 AND pa.status='completed' AND c.submission_type IN ('image','text','video','file')) AS creative,
        (SELECT count(*)::int FROM participations pa JOIN challenges c ON c.id=pa.challenge_id
          WHERE pa.user_id=$1 AND pa.status='completed' AND c.category_id IN ('intelligence','strategy')) AS logic`,
      [userId],
    );
    const s = stats[0];
    const { rows: categoryMax } = await db.query<any>(
      `SELECT COALESCE(max(c)::int,0)::int AS c FROM (
         SELECT count(*)::int AS c FROM participations pa JOIN challenges ch ON ch.id=pa.challenge_id
         WHERE pa.user_id=$1 AND pa.status='completed' GROUP BY ch.category_id) t`, [userId],
    );
    // Rank achievements are derived from frozen snapshots in which the user appears.
    const { rows: rankRows } = await db.query<any>(
      `SELECT c.kind, (e.value->>'rank')::int AS rank
       FROM leaderboard_snapshots sn JOIN competitions c ON c.id=sn.competition_id,
            jsonb_array_elements(sn.entries::jsonb) e
       WHERE e.value->>'userId' = $1`, [userId],
    );
    const bestRank = rankRows.length ? Math.min(...rankRows.map((r) => Number(r.rank))) : 9999;
    const bestKindRank: Record<string, number> = {};
    for (const r of rankRows) bestKindRank[r.kind] = Math.min(bestKindRank[r.kind] ?? 9999, Number(r.rank));

    const { rows: defs } = await db.query<any>('SELECT * FROM achievements WHERE active');
    const unlocked: any[] = [];
    for (const def of defs) {
      const c = def.criteria;
      const value = c.type === 'completions' ? s.completions
        : c.type === 'submissions' ? s.submissions
        : c.type === 'perfect_score' ? s.perfect
        : c.type === 'active_days' ? s.active_days
        : c.type === 'creative_completions' ? s.creative
        : c.type === 'logic_completions' ? s.logic
        : c.type === 'category_completions' ? categoryMax[0].c
        : c.type === 'rank' ? (bestRank <= c.threshold ? 1 : 0)
        : c.type === 'champion' ? (bestKindRank[c.kind] === 1 ? 1 : 0)
        : 0;
      if (value < c.threshold) continue;
      try {
        const { rows } = await db.query<any>(
          `INSERT INTO user_achievements(user_id,achievement_id) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING unlocked_at`,
          [userId, def.id],
        );
        if (!rows[0]) continue;
        let txId: string | null = null;
        if (def.reward_points > 0) {
          const awarded = await awardPoints({
            userId, amount: def.reward_points, reason: 'achievement', referenceType: 'achievement',
            referenceId: def.id, idempotencyKey: `achievement:${userId}:${def.id}`,
          });
          if (awarded.awarded) txId = awarded.transactionId ?? null;
        }
        await db.query('UPDATE user_achievements SET points_transaction_id=$3 WHERE user_id=$1 AND achievement_id=$2', [userId, def.id, txId]);
        await db.query(
          `INSERT INTO notifications(user_id,type,title,body,data) VALUES ($1,'achievement','Achievement unlocked',$2,$3)`,
          [userId, def.name, JSON.stringify({ achievementId: def.id })],
        );
        unlocked.push({ id: def.id, name: def.name, description: def.description, icon: def.icon, rewardPoints: def.reward_points });
      } catch (e: any) {
        if (!String(e?.message).includes('user_achievements')) throw e;
      }
    }
    return unlocked;
  }

  async function listAchievements(userId: string) {
    const { rows } = await db.query<any>(
      `SELECT a.id, a.name, a.name_fr, a.name_ar, a.description, a.icon, a.reward_points, a.criteria,
              ua.unlocked_at, ua.points_transaction_id
       FROM achievements a LEFT JOIN user_achievements ua ON ua.achievement_id=a.id AND ua.user_id=$1
       WHERE a.active ORDER BY a.reward_points ASC`, [userId],
    );
    return rows.map((r) => ({
      id: r.id, name: r.name, nameFr: r.name_fr, nameAr: r.name_ar, description: r.description,
      icon: r.icon, rewardPoints: r.reward_points, criteria: r.criteria,
      unlocked: Boolean(r.unlocked_at), unlockedAt: r.unlocked_at ?? null,
    }));
  }

  async function notifications(userId: string, limit = 50) {
    const { rows } = await db.query<any>(
      `SELECT id,type,title,body,data,read_at,created_at FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT $2`,
      [userId, limit],
    );
    return rows.map((r) => ({ ...r, read: Boolean(r.read_at) }));
  }

  async function unreadCount(userId: string) {
    const { rows } = await db.query<any>('SELECT count(*)::int AS c FROM notifications WHERE user_id=$1 AND read_at IS NULL', [userId]);
    return Number(rows[0].c);
  }

  async function markRead(userId: string, id: string) {
    const { rows } = await db.query<any>(
      `UPDATE notifications SET read_at=now() WHERE id=$1 AND user_id=$2 RETURNING id`, [id, userId],
    );
    if (!rows[0]) throw notFound('Notification not found');
  }

  async function markAllRead(userId: string) {
    await db.query('UPDATE notifications SET read_at=now() WHERE user_id=$1 AND read_at IS NULL', [userId]);
  }

  async function preferences(userId: string) {
    const { rows } = await db.query<any>('SELECT * FROM notification_preferences WHERE user_id=$1', [userId]);
    return rows[0] ?? { in_app_enabled: true, push_enabled: false, email_enabled: false, types: {} };
  }

  async function updatePreferences(userId: string, input: { inApp?: boolean; push?: boolean; email?: boolean; types?: Record<string, boolean> }) {
    await db.query(
      `INSERT INTO notification_preferences(user_id,in_app_enabled,push_enabled,email_enabled,types)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (user_id) DO UPDATE SET in_app_enabled=EXCLUDED.in_app_enabled, push_enabled=EXCLUDED.push_enabled,
         email_enabled=EXCLUDED.email_enabled, types=EXCLUDED.types`,
      [userId, input.inApp ?? true, input.push ?? false, input.email ?? false, JSON.stringify(input.types ?? {})],
    );
    return preferences(userId);
  }

  async function createReport(input: { reporterId: string; targetType: string; targetId: string; reason: string; details?: string }) {
    if (!input.reason.trim()) throw badRequest('A reason is required');
    const { rows } = await db.query<any>(
      `INSERT INTO user_reports(reporter_id,target_type,target_id,reason,details) VALUES ($1,$2,$3,$4,$5) RETURNING id,status,created_at`,
      [input.reporterId, input.targetType, input.targetId, input.reason.trim(), input.details ?? ''],
    );
    return rows[0];
  }

  async function reports(status?: string) {
    const { rows } = await db.query<any>(
      `SELECT r.*, u.username AS reporter_username FROM user_reports r JOIN users u ON u.id=r.reporter_id
       WHERE ($1::text IS NULL OR r.status=$1) ORDER BY r.created_at DESC LIMIT 100`, [status ?? null],
    );
    return rows;
  }

  async function resolveReport(reportId: string, adminId: string, action: 'resolved' | 'dismissed' | 'reviewing', note: string) {
    return db.transaction(async (tx) => {
      const { rows } = await tx.query<any>('UPDATE user_reports SET status=$2, resolved_at=now(), resolver_id=$3 WHERE id=$1 RETURNING *',
        [reportId, action, adminId]);
      if (!rows[0]) throw notFound('Report not found');
      await tx.query(`INSERT INTO moderation_actions(report_id,actor_id,action,target_type,target_id,reason)
        VALUES ($1,$2,$3,$4,$5,$6)`, [reportId, adminId, action, rows[0].target_type, rows[0].target_id, note]);
      await tx.query(`INSERT INTO admin_audit_log(actor_id,action,target_type,target_id,details) VALUES ($1,'resolve_report','report',$2,$3)`,
        [adminId, reportId, JSON.stringify({ action, note })]);
      return rows[0];
    });
  }

  async function setUserStatus(userId: string, status: 'active' | 'suspended', adminId: string, reason: string) {
    if (!['active', 'suspended'].includes(status)) throw badRequest('Invalid status');
    const { rows } = await db.query<any>('UPDATE users SET status=$2, updated_at=now() WHERE id=$1 RETURNING id, status', [userId, status]);
    if (!rows[0]) throw notFound('User not found');
    await db.query(`INSERT INTO moderation_actions(actor_id,action,target_type,target_id,reason) VALUES ($1,$2,'user',$3,$4)`,
      [adminId, status === 'suspended' ? 'suspend_user' : 'restore_user', userId, reason]);
    await db.query(`INSERT INTO admin_audit_log(actor_id,action,target_type,target_id,details) VALUES ($1,$2,'user',$3,$4)`,
      [adminId, status === 'suspended' ? 'suspend_user' : 'restore_user', userId, JSON.stringify({ reason })]);
    return rows[0];
  }

  async function hideSubmission(submissionId: string, adminId: string, reason: string) {
    const { rows } = await db.query<any>('UPDATE submissions SET hidden=true WHERE id=$1 RETURNING id', [submissionId]);
    if (!rows[0]) throw notFound('Submission not found');
    await db.query(`INSERT INTO moderation_actions(actor_id,action,target_type,target_id,reason) VALUES ($1,'hide_submission','submission',$2,$3)`,
      [adminId, submissionId, reason]);
    await db.query(`INSERT INTO admin_audit_log(actor_id,action,target_type,target_id,details) VALUES ($1,'hide_submission','submission',$2,$3)`,
      [adminId, submissionId, JSON.stringify({ reason })]);
    return { hidden: true };
  }

  async function analytics() {
    const { rows } = await db.query<any>(
      `SELECT
        (SELECT count(*)::int FROM users WHERE status='active') AS total_users,
        (SELECT count(*)::int FROM users WHERE last_active_at > now() - interval '30 days') AS active_users_30d,
        (SELECT count(*)::int FROM users WHERE created_at > now() - interval '7 days') AS new_users_7d,
        (SELECT count(*)::int FROM challenges WHERE status='published') AS published_challenges,
        (SELECT count(*)::int FROM user_challenge_history WHERE event='shown') AS challenge_views,
        (SELECT count(*)::int FROM user_challenge_history WHERE event='started') AS challenge_starts,
        (SELECT count(*)::int FROM user_challenge_history WHERE event='completed') AS challenge_completions,
        (SELECT count(*)::int FROM submissions) AS submissions,
        (SELECT count(*)::int FROM competitions) AS competitions,
        (SELECT count(*)::int FROM reward_competitions) AS reward_competitions,
        (SELECT COALESCE(avg(amount),0)::numeric FROM point_transactions) AS avg_points,
        (SELECT count(*)::int FROM notifications) AS notifications`,
    );
    const categories = await db.query<any>(
      `SELECT c.id, c.name, count(h.id)::int AS views FROM categories c
       LEFT JOIN challenges ch ON ch.category_id=c.id
       LEFT JOIN user_challenge_history h ON h.challenge_id=ch.id AND h.event='shown'
       GROUP BY c.id, c.name ORDER BY views DESC`,
    );
    return { ...rows[0], categories: categories.rows };
  }

  return {
    seedAchievements, evaluateAchievements, listAchievements, notifications, unreadCount, markRead, markAllRead,
    preferences, updatePreferences, createReport, reports, resolveReport, setUserStatus, hideSubmission, analytics,
  };
}

export type EngagementService = ReturnType<typeof createEngagementService>;

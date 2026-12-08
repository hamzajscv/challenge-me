import type { Db } from '../db/index.js';
import { badRequest, conflict, forbidden, notFound } from '../domain/errors.js';

export interface CompetitionInput {
  kind: 'daily' | 'weekly' | 'monthly' | 'event';
  title: string;
  description?: string;
  startsAt: string;
  endsAt: string;
  scoringRules?: Record<string, unknown>;
  eligibleCategories?: string[];
  challengeIds?: string[];
}

export function createCompetitionService(db: Db) {
  async function syncStatuses() {
    await db.query(
      `UPDATE competitions SET status='active' WHERE status='upcoming' AND starts_at <= now() AND ends_at > now()`,
    );
    await db.query(
      `UPDATE competitions SET status='finalizing' WHERE status='active' AND ends_at <= now()`,
    );
  }

  async function create(input: CompetitionInput, adminId: string) {
    const starts = new Date(input.startsAt);
    const ends = new Date(input.endsAt);
    if (!Number.isFinite(starts.getTime()) || !Number.isFinite(ends.getTime()) || ends <= starts) {
      throw badRequest('Competition dates are invalid');
    }
    if (input.title.trim().length < 4) throw badRequest('Competition title is too short');
    return db.transaction(async (tx) => {
      const { rows } = await tx.query<any>(
        `INSERT INTO competitions(kind,title,description,starts_at,ends_at,scoring_rules,eligible_categories,created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [input.kind, input.title.trim(), input.description ?? '', starts, ends,
          JSON.stringify(input.scoringRules ?? {}), JSON.stringify(input.eligibleCategories ?? []), adminId],
      );
      const competition = rows[0];
      for (const id of input.challengeIds ?? []) {
        const check = await tx.query('SELECT 1 FROM challenges WHERE id=$1 AND status=$2', [id, 'published']);
        if (!check.rows[0]) throw badRequest(`Challenge ${id} is not published`);
        await tx.query('INSERT INTO competition_challenges(competition_id,challenge_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [competition.id, id]);
      }
      await tx.query(`INSERT INTO admin_audit_log(actor_id,action,target_type,target_id,details)
        VALUES ($1,'create_competition','competition',$2,$3)`, [adminId, competition.id, JSON.stringify(input)]);
      return dto(competition);
    });
  }

  function dto(row: any) {
    return {
      id: row.id, kind: row.kind, title: row.title, description: row.description,
      startsAt: row.starts_at instanceof Date ? row.starts_at.toISOString() : row.starts_at,
      endsAt: row.ends_at instanceof Date ? row.ends_at.toISOString() : row.ends_at,
      status: row.status, eligibleCategories: row.eligible_categories ?? [],
      scoringRules: row.scoring_rules ?? {},
      serverTime: new Date().toISOString(),
    };
  }

  async function list(status?: string) {
    await syncStatuses();
    const { rows } = await db.query<any>(
      `SELECT * FROM competitions WHERE ($1::text IS NULL OR status=$1) ORDER BY starts_at DESC LIMIT 100`, [status ?? null],
    );
    return rows.map(dto);
  }

  async function get(id: string) {
    await syncStatuses();
    const { rows } = await db.query<any>('SELECT * FROM competitions WHERE id=$1', [id]);
    if (!rows[0]) throw notFound('Competition not found');
    const challenges = await db.query<any>(
      `SELECT c.id, c.title FROM competition_challenges cc JOIN challenges c ON c.id=cc.challenge_id WHERE cc.competition_id=$1`, [id],
    );
    return { ...dto(rows[0]), challenges: challenges.rows };
  }

  async function eligibleChallenges(id: string, userId: string, limit = 12) {
    const comp = await get(id);
    if (comp.status !== 'active') throw conflict('Competition is not active');
    const { rows } = await db.query<any>(
      `SELECT c.* FROM competition_challenges cc JOIN challenges c ON c.id=cc.challenge_id
       WHERE cc.competition_id=$1 AND c.status='published' AND (c.expires_at IS NULL OR c.expires_at > now())
       AND c.id NOT IN (SELECT challenge_id FROM user_challenge_history WHERE user_id=$2 AND event='shown')
       ORDER BY c.created_at DESC LIMIT $3`, [id, userId, limit],
    );
    if (rows.length) {
      await db.transaction(async (tx) => {
        for (const row of rows) {
          await tx.query(`INSERT INTO user_challenge_history(user_id,challenge_id,event,competition_id)
            VALUES ($1,$2,'shown',$3) ON CONFLICT DO NOTHING`, [userId, row.id, id]);
        }
      });
    }
    return rows;
  }

  interface RankEntry {
    userId: string; username: string; displayName: string; avatarUrl: string | null;
    points: number; completions: number; rank: number;
  }

  async function computeRankings(competitionId: string, competition: any, executor: Db = db): Promise<RankEntry[]> {
    void competition;
    const { rows } = await executor.query<any>(
      `SELECT u.id AS user_id, u.username, u.display_name, u.avatar_url,
              COALESCE((SELECT SUM(p.amount)::int FROM point_transactions p WHERE p.user_id=u.id AND p.competition_id=$1),0) AS points,
              COALESCE((SELECT count(*)::int FROM participations pa WHERE pa.user_id=u.id AND pa.competition_id=$1 AND pa.status='completed'),0) AS completions,
              (SELECT MIN(pa.completed_at) FROM participations pa WHERE pa.user_id=u.id AND pa.competition_id=$1 AND pa.status='completed') AS earliest
       FROM competition_participants cp JOIN users u ON u.id=cp.user_id
       WHERE cp.competition_id=$1 AND u.status='active'
       ORDER BY points DESC, completions DESC, earliest ASC NULLS LAST, u.username ASC`, [competitionId],
    );
    // Tie handling: points -> completions -> earliest completion -> username.
    return rows.map((r, i) => ({
      userId: r.user_id, username: r.username, displayName: r.display_name, avatarUrl: r.avatar_url,
      points: Number(r.points), completions: Number(r.completions), rank: i + 1,
    }));
  }

  async function finalize(competitionId: string, adminId: string) {
    await syncStatuses();
    const { rows } = await db.query<any>('SELECT * FROM competitions WHERE id=$1', [competitionId]);
    const comp = rows[0];
    if (!comp) throw notFound('Competition not found');
    if (comp.status === 'finalized') {
      const snap = await db.query<any>('SELECT entries FROM leaderboard_snapshots WHERE competition_id=$1', [competitionId]);
      return { finalized: false, alreadyFinalized: true, entries: snap.rows[0]?.entries ?? [] };
    }
    if (new Date(comp.ends_at) > new Date()) throw conflict('Competition has not ended yet');
    return db.transaction(async (tx) => {
      const entries = await computeRankings(competitionId, comp, tx);
      const suspicious = await tx.query<any>(
        `SELECT user_id, count(*)::int AS c FROM submissions
         WHERE competition_id=$1 AND submitted_at > now() - interval '2 minutes' GROUP BY user_id HAVING count(*) > 8`,
        [competitionId],
      );
      await tx.query(
        `INSERT INTO leaderboard_snapshots(competition_id,period,entries,frozen) VALUES ($1,$2,$3,true)
         ON CONFLICT (competition_id) DO NOTHING`, [competitionId, comp.kind, JSON.stringify(entries)],
      );
      await tx.query(`UPDATE competitions SET status='finalized', finalized_at=now() WHERE id=$1`, [competitionId]);
      await tx.query(`INSERT INTO admin_audit_log(actor_id,action,target_type,target_id,details)
        VALUES ($1,'finalize_competition','competition',$2,$3)`,
      [adminId, competitionId, JSON.stringify({ winners: entries.slice(0, 10), suspicious: suspicious.rows })]);
      return { finalized: true, alreadyFinalized: false, entries };
    });
  }

  async function leaderboard(type: 'weekly' | 'monthly' | 'allTime' | 'category' | 'competition', options: { categoryId?: string; competitionId?: string; userId?: string } = {}) {
    if (type === 'competition') {
      if (!options.competitionId) throw badRequest('competitionId is required');
      const comp = await db.query<any>('SELECT status, kind FROM competitions WHERE id=$1', [options.competitionId]);
      if (!comp.rows[0]) throw notFound('Competition not found');
      if (comp.rows[0].status === 'finalized') {
        const snap = await db.query<any>('SELECT entries, computed_at FROM leaderboard_snapshots WHERE competition_id=$1', [options.competitionId]);
        return { scope: 'finalized', entries: snap.rows[0]?.entries ?? [], computedAt: snap.rows[0]?.computed_at ?? null };
      }
      return { scope: 'live', entries: await computeRankings(options.competitionId, comp.rows[0]), computedAt: new Date().toISOString() };
    }
    if (type === 'weekly' || type === 'monthly') {
      await syncStatuses();
      const kind = type;
      const { rows } = await db.query<any>(
        `SELECT id FROM competitions WHERE kind=$1 ORDER BY starts_at DESC LIMIT 1`, [kind],
      );
      if (rows[0]) {
        const snap = await db.query<any>('SELECT entries FROM leaderboard_snapshots WHERE competition_id=$1', [rows[0].id]);
        const comp = await db.query<any>('SELECT status FROM competitions WHERE id=$1', [rows[0].id]);
        if (snap.rows[0] && comp.rows[0]?.status === 'finalized') {
          return { scope: 'finalized', entries: snap.rows[0].entries, computedAt: new Date().toISOString() };
        }
        return { scope: 'live', entries: await computeRankings(rows[0].id, { kind }), computedAt: new Date().toISOString() };
      }
    }
    const interval = type === 'weekly' ? "interval '7 days'" : type === 'monthly' ? "interval '30 days'" : "interval '100 years'";
    const params: unknown[] = [];
    let p = 1;
    let categoryJoin = '';
    let where = `p.created_at > now() - ${interval}`;
    if (type === 'category' && options.categoryId) {
      categoryJoin = 'JOIN challenges c ON c.id=p.reference_id AND p.reference_type=$2';
      params.push('submission'); p++;
      where += ` AND c.category_id = $${p++}`;
      params.push(options.categoryId);
    }
    const { rows } = await db.query<any>(
      `SELECT u.id AS user_id, u.username, u.display_name, u.avatar_url,
              SUM(p.amount)::int AS points,
              (SELECT count(*)::int FROM participations pa WHERE pa.user_id=u.id AND pa.status='completed') AS completions
       FROM point_transactions p JOIN users u ON u.id=p.user_id ${categoryJoin}
       WHERE ${where} AND u.status='active'
       GROUP BY u.id, u.username, u.display_name, u.avatar_url
       ORDER BY points DESC, completions DESC, u.username ASC LIMIT 500`, params,
    );
    const entries = rows.map((r, i) => ({
      userId: r.user_id, username: r.username, displayName: r.display_name, avatarUrl: r.avatar_url,
      points: Number(r.points), completions: Number(r.completions), rank: i + 1,
    }));
    return { scope: 'live', entries, computedAt: new Date().toISOString() };
  }

  async function myRank(type: 'weekly' | 'monthly' | 'allTime' | 'category' | 'competition', userId: string, options: { categoryId?: string; competitionId?: string } = {}) {
    const board = await leaderboard(type, { ...options, userId });
    const index = board.entries.findIndex((e: any) => e.userId === userId);
    return { rank: index >= 0 ? index + 1 : null, total: board.entries.length, entry: index >= 0 ? board.entries[index] : null, scope: board.scope };
  }

  async function join(competitionId: string, userId: string) {
    await syncStatuses();
    const { rows } = await db.query<any>('SELECT status FROM competitions WHERE id=$1', [competitionId]);
    if (!rows[0]) throw notFound('Competition not found');
    if (rows[0].status !== 'active') throw conflict('Registration is only open for active competitions');
    await db.query('INSERT INTO competition_participants(competition_id,user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [competitionId, userId]);
    return { joined: true };
  }

  return { create, list, get, eligibleChallenges, finalize, leaderboard, myRank, join, syncStatuses };
}

export type CompetitionService = ReturnType<typeof createCompetitionService>;

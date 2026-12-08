import type { Db } from '../db/index.js';
import { badRequest, conflict, notFound } from '../domain/errors.js';

export function createRewardService(db: Db) {
  function dto(row: any) {
    return {
      id: row.id, competitionId: row.competition_id, title: row.title,
      totalBudgetMinor: Number(row.total_budget_minor), currency: row.currency,
      status: row.status, rules: row.rules,
      createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
      publishedAt: row.published_at instanceof Date ? row.published_at.toISOString() : row.published_at,
      approvedAt: row.approved_at instanceof Date ? row.approved_at.toISOString() : row.approved_at,
    };
  }

  async function create(input: {
    competitionId: string; title: string; totalBudgetMinor: number; currency?: string;
    rules?: string; allocations: { position: number; amountMinor: number }[];
  }, adminId: string) {
    if (!Number.isInteger(input.totalBudgetMinor) || input.totalBudgetMinor <= 0) throw badRequest('Budget must be a positive integer in minor units');
    if (!input.allocations?.length) throw badRequest('At least one winner allocation is required');
    const sum = input.allocations.reduce((a, b) => a + b.amountMinor, 0);
    if (sum > input.totalBudgetMinor) throw badRequest('Allocation total exceeds the prize budget');
    const positions = input.allocations.map((a) => a.position);
    if (new Set(positions).size !== positions.length || positions.some((p) => p < 1)) throw badRequest('Winner positions must be unique and positive');
    return db.transaction(async (tx) => {
      const { rows } = await tx.query<any>(
        `INSERT INTO reward_competitions(competition_id,title,total_budget_minor,currency,rules,created_by)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
        [input.competitionId, input.title, input.totalBudgetMinor, input.currency ?? 'MAD', input.rules ?? '', adminId],
      );
      for (const a of input.allocations) {
        await tx.query(`INSERT INTO reward_allocations(reward_competition_id,position,amount_minor) VALUES ($1,$2,$3)`,
          [rows[0].id, a.position, a.amountMinor]);
      }
      await tx.query(`INSERT INTO admin_audit_log(actor_id,action,target_type,target_id,details)
        VALUES ($1,'create_reward_competition','reward_competition',$2,$3)`, [adminId, rows[0].id, JSON.stringify(input)]);
      return dto(rows[0]);
    });
  }

  async function publish(id: string, adminId: string) {
    const { rows } = await db.query<any>(
      `UPDATE reward_competitions SET status='published', published_at=now() WHERE id=$1 AND status='draft' RETURNING *`, [id],
    );
    if (!rows[0]) throw notFound('Draft reward competition not found');
    await db.query(`INSERT INTO admin_audit_log(actor_id,action,target_type,target_id) VALUES ($1,'publish_reward','reward_competition',$2)`, [adminId, id]);
    return dto(rows[0]);
  }

  async function list(status?: string) {
    const { rows } = await db.query<any>(
      `SELECT r.*, c.title AS competition_title, c.status AS competition_status, c.ends_at
       FROM reward_competitions r JOIN competitions c ON c.id=r.competition_id
       WHERE ($1::text IS NULL OR r.status=$1) ORDER BY r.created_at DESC LIMIT 100`, [status ?? null],
    );
    const out: any[] = [];
    for (const r of rows) {
      const alloc = await db.query<any>('SELECT position, amount_minor FROM reward_allocations WHERE reward_competition_id=$1 ORDER BY position', [r.id]);
      const awards = await db.query<any>('SELECT id, user_id, position, amount_minor, status FROM reward_awards WHERE reward_competition_id=$1 ORDER BY position', [r.id]);
      out.push({ ...dto(r), competitionTitle: r.competition_title, competitionStatus: r.competition_status,
        allocations: alloc.rows, awards: awards.rows });
    }
    return out;
  }

  async function approveWinners(id: string, adminId: string) {
    return db.transaction(async (tx) => {
      const { rows } = await tx.query<any>('SELECT * FROM reward_competitions WHERE id=$1 FOR UPDATE', [id]);
      const reward = rows[0];
      if (!reward) throw notFound('Reward competition not found');
      if (!['published', 'approved'].includes(reward.status)) throw conflict('Reward competition must be published before approving winners');
      const existing = await tx.query<any>('SELECT * FROM reward_awards WHERE reward_competition_id=$1 ORDER BY position', [id]);
      if (existing.rows.length) return { approved: false, alreadyApproved: true, awards: existing.rows };
      const comp = await tx.query<any>('SELECT status FROM competitions WHERE id=$1', [reward.competition_id]);
      if (comp.rows[0]?.status !== 'finalized') throw conflict('Competition results must be finalized before approving winners');
      const snap = await tx.query<any>('SELECT entries, frozen FROM leaderboard_snapshots WHERE competition_id=$1', [reward.competition_id]);
      if (!snap.rows[0]?.frozen) throw conflict('Final leaderboard snapshot is not available');
      const allocations = await tx.query<any>('SELECT * FROM reward_allocations WHERE reward_competition_id=$1 ORDER BY position', [id]);
      const entries = snap.rows[0].entries as any[];
      const awards: any[] = [];
      for (const a of allocations.rows) {
        const entry = entries.find((e) => e.rank === a.position);
        if (!entry) continue;
        const inserted = await tx.query<any>(
          `INSERT INTO reward_awards(reward_competition_id,user_id,position,amount_minor,status,approved_by,approved_at)
           VALUES ($1,$2,$3,$4,'approved',$5,now()) RETURNING *`,
          [id, entry.userId, a.position, a.amount_minor, adminId],
        );
        awards.push(inserted.rows[0]);
      }
      await tx.query(`UPDATE reward_competitions SET status='approved', approved_at=now() WHERE id=$1`, [id]);
      await tx.query(`INSERT INTO admin_audit_log(actor_id,action,target_type,target_id,details)
        VALUES ($1,'approve_winners','reward_competition',$2,$3)`, [adminId, id, JSON.stringify(awards)]);
      return { approved: true, alreadyApproved: false, awards };
    });
  }

  async function recordPayment(input: { awardId: string; reference: string; note?: string }, adminId: string) {
    if (!input.reference.trim()) throw badRequest('A real payment reference is required');
    return db.transaction(async (tx) => {
      const { rows } = await tx.query<any>(
        `SELECT a.*, r.currency FROM reward_awards a JOIN reward_competitions r ON r.id=a.reward_competition_id WHERE a.id=$1 FOR UPDATE`, [input.awardId],
      );
      const award = rows[0];
      if (!award) throw notFound('Award not found');
      if (award.status === 'paid') throw conflict('Award is already marked paid');
      const existing = await tx.query<any>('SELECT id FROM payment_records WHERE reward_award_id=$1', [input.awardId]);
      if (existing.rows[0]) throw conflict('A payment record already exists for this award');
      const { rows: rec } = await tx.query<any>(
        `INSERT INTO payment_records(reward_award_id,amount_minor,currency,reference,method,status,note,recorded_by)
         VALUES ($1,$2,$3,$4,'manual','recorded',$5,$6) RETURNING *`,
        [input.awardId, award.amount_minor, award.currency, input.reference.trim(), input.note ?? '', adminId],
      );
      await tx.query(`INSERT INTO admin_audit_log(actor_id,action,target_type,target_id,details)
        VALUES ($1,'record_payment','reward_award',$2,$3)`, [adminId, input.awardId, JSON.stringify({ reference: input.reference })]);
      return { id: rec[0].id, status: 'recorded', message: 'Payment recorded. Award is NOT marked paid until explicitly confirmed.' };
    });
  }

  async function markPaid(awardId: string, adminId: string) {
    return db.transaction(async (tx) => {
      const { rows } = await tx.query<any>('SELECT * FROM reward_awards WHERE id=$1 FOR UPDATE', [awardId]);
      const award = rows[0];
      if (!award) throw notFound('Award not found');
      if (award.status === 'paid') throw conflict('Award is already marked paid');
      if (award.status !== 'approved') throw conflict('Only approved awards can be marked paid');
      const payment = await tx.query<any>('SELECT * FROM payment_records WHERE reward_award_id=$1 AND status=$2', [awardId, 'recorded']);
      if (!payment.rows[0]) throw badRequest('Record the actual payment reference before marking this award paid');
      await tx.query(`UPDATE payment_records SET status='paid', paid_at=now() WHERE id=$1`, [payment.rows[0].id]);
      await tx.query(`UPDATE reward_awards SET status='paid', paid_at=now(), payment_record_id=$1 WHERE id=$2`, [payment.rows[0].id, awardId]);
      const remains = await tx.query<any>(
        `SELECT count(*)::int AS c FROM reward_awards WHERE reward_competition_id=$1 AND status <> 'paid'`, [award.reward_competition_id],
      );
      if (remains.rows[0].c === 0) await tx.query(`UPDATE reward_competitions SET status='paid' WHERE id=$1`, [award.reward_competition_id]);
      await tx.query(`INSERT INTO admin_audit_log(actor_id,action,target_type,target_id) VALUES ($1,'mark_paid','reward_award',$2)`, [adminId, awardId]);
      return { status: 'paid', paymentRecordId: payment.rows[0].id };
    });
  }

  async function myAwards(userId: string) {
    const { rows } = await db.query<any>(
      `SELECT a.id, a.position, a.amount_minor, a.status, a.approved_at, a.paid_at,
              r.title, r.currency, c.title AS competition_title
       FROM reward_awards a JOIN reward_competitions r ON r.id=a.reward_competition_id
       JOIN competitions c ON c.id=r.competition_id
       WHERE a.user_id=$1 ORDER BY a.approved_at DESC NULLS LAST LIMIT 50`, [userId],
    );
    return rows.map((r) => ({
      ...r, amountMinor: Number(r.amount_minor), isPaid: r.status === 'paid',
    }));
  }

  return { create, publish, list, approveWinners, recordPayment, markPaid, myAwards };
}

export type RewardService = ReturnType<typeof createRewardService>;

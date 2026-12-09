import crypto from 'node:crypto';
import type { Db } from '../db/index.js';
import { badRequest, conflict, forbidden, notFound } from '../domain/errors.js';
import { DIFFICULTY_MULTIPLIER } from './challenges.js';
import { config } from '../config.js';

function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && Boolean(url.hostname);
  } catch {
    return false;
  }
}

export interface SubmitInput {
  challengeId: string;
  competitionId?: string | null;
  kind: 'quiz' | 'text' | 'file' | 'structured';
  content: Record<string, unknown>;
  mediaIds?: string[];
  clientScore?: number; // never trusted
}

export function createScoringService(db: Db) {
  async function awardPoints(input: {
    userId: string; amount: number; reason: string; referenceType: string; referenceId: string;
    idempotencyKey: string; competitionId?: string | null;
  }, executor: Db = db): Promise<{ awarded: boolean; transactionId?: string }> {
    if (input.amount === 0) return { awarded: false };
    try {
      const { rows } = await executor.query<any>(
        `INSERT INTO point_transactions(user_id, amount, reason, reference_type, reference_id, idempotency_key, competition_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (idempotency_key) DO NOTHING RETURNING id`,
        [input.userId, input.amount, input.reason, input.referenceType, input.referenceId, input.idempotencyKey, input.competitionId ?? null],
      );
      return rows[0] ? { awarded: true, transactionId: rows[0].id } : { awarded: false };
    } catch (e: any) {
      if (String(e?.message).includes('idempotency_key')) return { awarded: false };
      throw e;
    }
  }

  async function balance(userId: string): Promise<number> {
    const { rows } = await db.query<any>('SELECT COALESCE(SUM(amount),0)::int AS total FROM point_transactions WHERE user_id=$1', [userId]);
    return Number(rows[0].total);
  }

  async function statistics(userId: string) {
    const { rows } = await db.query<any>(
      `SELECT
        (SELECT COALESCE(SUM(amount),0)::int FROM point_transactions WHERE user_id=$1) AS total_points,
        (SELECT count(*)::int FROM participations WHERE user_id=$1 AND status='completed') AS completed_challenges,
        (SELECT count(*)::int FROM user_achievements WHERE user_id=$1) AS achievements,
        (SELECT count(*)::int FROM submissions WHERE user_id=$1) AS submissions`,
      [userId],
    );
    return rows[0];
  }

  async function startChallenge(userId: string, challengeId: string, competitionId?: string | null) {
    const { rows: chRows } = await db.query<any>('SELECT * FROM challenges WHERE id=$1', [challengeId]);
    const ch = chRows[0];
    if (!ch || ch.status !== 'published') throw notFound('Challenge is not available');
    if (ch.expires_at && new Date(ch.expires_at) <= new Date()) throw conflict('Challenge has expired');
    if (competitionId) {
      const { rows } = await db.query<any>(
        `SELECT 1 FROM competition_challenges WHERE competition_id=$1 AND challenge_id=$2`, [competitionId, challengeId],
      );
      if (!rows[0]) throw badRequest('Challenge is not eligible for this competition');
      const { rows: comp } = await db.query<any>('SELECT status, starts_at, ends_at FROM competitions WHERE id=$1', [competitionId]);
      if (!comp[0] || comp[0].status !== 'active') throw conflict('Competition is not active');
      const now = new Date();
      if (now < new Date(comp[0].starts_at) || now > new Date(comp[0].ends_at)) throw conflict('Competition submission window is closed');
    }
    const { rows } = await db.query<any>(
      `INSERT INTO participations(user_id, challenge_id, competition_id, progress)
       VALUES ($1,$2,$3,'{}'::jsonb)
       ON CONFLICT (user_id, challenge_id) DO UPDATE SET
         status = CASE WHEN participations.status='started' THEN 'started' ELSE participations.status END
       RETURNING *`,
      [userId, challengeId, competitionId ?? null],
    );
    await db.query(
      `INSERT INTO user_challenge_history(user_id,challenge_id,event,competition_id) VALUES ($1,$2,'started',$3)
       ON CONFLICT DO NOTHING`, [userId, challengeId, competitionId ?? null],
    );
    return { participationId: rows[0].id, status: rows[0].status, startedAt: rows[0].started_at };
  }

  async function saveProgress(userId: string, challengeId: string, progress: Record<string, unknown>) {
    const { rows } = await db.query<any>(
      `UPDATE participations SET progress = $3 WHERE user_id=$1 AND challenge_id=$2 RETURNING progress`,
      [userId, challengeId, JSON.stringify(progress)],
    );
    if (!rows[0]) throw notFound('Start the challenge before saving progress');
    return rows[0].progress;
  }

  function evaluateQuiz(challenge: any, answers: Record<string, unknown>) {
    const questions = (challenge.scoring_rules?.questions ?? []) as any[];
    let correct = 0;
    const detail: any[] = [];
    for (const q of questions) {
      const given = answers[q.id];
      const ok = q.kind === 'truefalse' ? String(given) === String(q.answer) : Number(given) === Number(q.correctIndex);
      if (ok) correct++;
      detail.push({ questionId: q.id, correct: ok });
    }
    const score = questions.length ? correct / questions.length : 0;
    return { score, correct, total: questions.length, detail };
  }

  async function submit(userId: string, input: SubmitInput) {
    if (!input.content || typeof input.content !== 'object') throw badRequest('Submission content is required');
    if (input.clientScore !== undefined) throw badRequest('Client-supplied scores are not accepted');
    const { rows: chRows } = await db.query<any>('SELECT * FROM challenges WHERE id=$1', [input.challengeId]);
    const ch = chRows[0];
    if (!ch || ch.status !== 'published') throw notFound('Challenge is not available');
    if (ch.expires_at && new Date(ch.expires_at) <= new Date()) throw conflict('Challenge deadline has passed');

    // submission_spec.format can describe richer formats than submission_type alone.
    const format = typeof ch.submission_spec?.format === 'string' ? ch.submission_spec.format : undefined;
    if (format === 'external_link') {
      if (input.kind !== 'text') throw badRequest('Expected submission type: text');
      const link = typeof input.content.link === 'string' ? input.content.link.trim() : '';
      if (!link || !isHttpsUrl(link)) throw badRequest('A valid https:// link is required');
    } else if (format === 'multiple_images') {
      if (input.kind !== 'file') throw badRequest('Expected submission type: file');
      const count = input.mediaIds?.length ?? 0;
      if (count < 2 || count > 8) throw badRequest('Between 2 and 8 images are required');
    } else if (format === 'score_evidence') {
      if (input.kind !== 'file') throw badRequest('Expected submission type: file');
      if (!input.mediaIds?.length) throw badRequest('At least one evidence file is required');
      const note = input.content.scoreNote;
      if (typeof note !== 'string' || !note.trim()) throw badRequest('A score note is required');
    } else {
      const accepted: string[] = ch.submission_type === 'image' || ch.submission_type === 'video'
        ? ['file'] : [ch.submission_type];
      if (ch.submission_type === 'quiz') accepted.push('structured');
      if (!accepted.includes(input.kind)) throw badRequest(`Expected submission type: ${ch.submission_type}`);
    }

    return db.transaction(async (tx) => {
      const { rows: existing } = await tx.query<any>(
        `SELECT id, status FROM submissions WHERE user_id=$1 AND challenge_id=$2 ORDER BY attempt DESC LIMIT 1`,
        [userId, input.challengeId],
      );
      const resubmitAllowed = Boolean(ch.submission_spec?.allowResubmission);
      if (existing[0] && !resubmitAllowed) throw conflict('You have already submitted this challenge');
      const attempt = 1 + (await tx.query<any>(
        `SELECT COALESCE(MAX(attempt),0)::int AS a FROM submissions WHERE user_id=$1 AND challenge_id=$2`, [userId, input.challengeId],
      )).rows[0].a;

      if (input.mediaIds?.length) {
        const check = await tx.query<any>(
          `SELECT id FROM submission_media WHERE id IN (SELECT jsonb_array_elements_text($1::jsonb)::uuid) AND user_id=$2 AND status='uploaded'`,
          [JSON.stringify(input.mediaIds), userId],
        );
        if (check.rows.length !== input.mediaIds.length) throw badRequest('One or more media files are invalid or not owned by you');
      }

      const { rows: subRows } = await tx.query<any>(
        `INSERT INTO submissions(user_id, challenge_id, competition_id, attempt, kind, content, status)
         VALUES ($1,$2,$3,$4,$5,$6,'pending') RETURNING *`,
        [userId, input.challengeId, input.competitionId ?? null, attempt, input.kind, JSON.stringify(input.content)],
      );
      const submission = subRows[0];

      if (input.mediaIds?.length) {
        await tx.query(`UPDATE submission_media SET submission_id=$1 WHERE id IN (SELECT jsonb_array_elements_text($2::jsonb)::uuid) AND user_id=$3`,
          [submission.id, JSON.stringify(input.mediaIds), userId]);
      }

      const isAuto = ch.submission_type === 'quiz' || input.kind === 'structured' && ch.submission_type === 'quiz';
      let evaluation: any = null;
      let pointsAwarded = 0;
      if (isAuto) {
        evaluation = evaluateQuiz(ch, (input.content.answers ?? input.content) as Record<string, unknown>);
        const multiplier = DIFFICULTY_MULTIPLIER[ch.difficulty] ?? 1;
        const base = Number(ch.base_points);
        const perfectBonus = evaluation.score === 1 ? Math.round(base * 0.2) : 0;
        pointsAwarded = Math.round(base * multiplier * (0.35 + 0.65 * evaluation.score)) + perfectBonus;
        await tx.query(
          `UPDATE submissions SET status='evaluated', score=$2, evaluation=$3 WHERE id=$1`,
          [submission.id, evaluation.score, JSON.stringify(evaluation)],
        );
        await tx.query(
          `INSERT INTO evaluations(submission_id,evaluator,score,breakdown,passed) VALUES ($1,'server-quiz',$2,$3,$4)`,
          [submission.id, evaluation.score, JSON.stringify(evaluation), evaluation.score >= 0.6],
        );
        const awarded = await awardPoints({
          userId, amount: pointsAwarded, reason: 'challenge_completed', referenceType: 'submission',
          referenceId: submission.id, idempotencyKey: `submission:${submission.id}`, competitionId: input.competitionId ?? null,
        }, tx);
        if (!awarded && pointsAwarded > 0) throw new Error('Point award idempotency failure');
      }

      await tx.query(
        `INSERT INTO participations(user_id,challenge_id,competition_id,status,submitted_at,completed_at,score,points_awarded)
         VALUES ($1,$2,$3,$4,now(),$5,$6,$7)
         ON CONFLICT (user_id, challenge_id) DO UPDATE SET
           status=EXCLUDED.status, submitted_at=EXCLUDED.submitted_at,
           completed_at=CASE WHEN $4='completed' THEN now() ELSE participations.completed_at END,
           score=COALESCE(EXCLUDED.score, participations.score),
           points_awarded=participations.points_awarded + EXCLUDED.points_awarded`,
        [userId, input.challengeId, input.competitionId ?? null, isAuto ? 'completed' : 'submitted',
          isAuto ? new Date() : null, evaluation?.score ?? null, pointsAwarded],
      );
      for (const event of isAuto ? ['submitted', 'completed'] : ['submitted']) {
        await tx.query(
          `INSERT INTO user_challenge_history(user_id,challenge_id,event,competition_id) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
          [userId, input.challengeId, event, input.competitionId ?? null],
        );
      }
      if (input.competitionId) {
        await tx.query(
          `INSERT INTO competition_participants(competition_id,user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`,
          [input.competitionId, userId],
        );
      }
      await tx.query(
        `INSERT INTO notifications(user_id,type,title,body,data) VALUES ($1,$2,$3,$4,$5)`,
        [userId, isAuto ? 'submission_result' : 'submission_received',
          isAuto ? 'Challenge evaluated' : 'Submission received',
          isAuto ? `You earned ${pointsAwarded} points.` : 'Your submission is queued for review.',
          JSON.stringify({ submissionId: submission.id, challengeId: input.challengeId })],
      );
      return {
        submissionId: submission.id,
        status: isAuto ? 'evaluated' : 'pending',
        score: evaluation?.score ?? null,
        pointsAwarded,
        message: isAuto ? 'Evaluated automatically' : 'Awaiting administrator review; no points awarded yet',
      };
    });
  }

  async function evaluateSubmission(adminId: string, submissionId: string, score: number, note: string) {
    if (!Number.isFinite(score) || score < 0 || score > 1) throw badRequest('Score must be between 0 and 1');
    return db.transaction(async (tx) => {
      const { rows } = await tx.query<any>(
        `SELECT s.*, c.base_points, c.difficulty, c.title FROM submissions s JOIN challenges c ON c.id=s.challenge_id WHERE s.id=$1`,
        [submissionId],
      );
      const sub = rows[0];
      if (!sub) throw notFound('Submission not found');
      if (sub.status === 'evaluated') throw conflict('Submission is already evaluated');
      const multiplier = DIFFICULTY_MULTIPLIER[sub.difficulty] ?? 1;
      const points = Math.round(Number(sub.base_points) * multiplier * score);
      await tx.query(`UPDATE submissions SET status='evaluated', score=$2, evaluation=$3 WHERE id=$1`,
        [submissionId, score, JSON.stringify({ note, evaluator: adminId })]);
      await tx.query(`INSERT INTO evaluations(submission_id,evaluator,score,breakdown,passed) VALUES ($1,'admin',$2,$3,$4)`,
        [submissionId, score, JSON.stringify({ note }), score >= 0.6]);
      const awarded = await awardPoints({
        userId: sub.user_id, amount: points, reason: 'challenge_evaluated', referenceType: 'submission',
        referenceId: submissionId, idempotencyKey: `submission:${submissionId}`, competitionId: sub.competition_id,
      }, tx);
      await tx.query(
        `UPDATE participations SET status='completed', completed_at=now(), score=$2, points_awarded=points_awarded+$3
         WHERE user_id=$1 AND challenge_id=$4`, [sub.user_id, score, awarded.awarded ? points : 0, sub.challenge_id],
      );
      await tx.query(
        `INSERT INTO user_challenge_history(user_id,challenge_id,event,competition_id) VALUES ($1,$2,'completed',$3) ON CONFLICT DO NOTHING`,
        [sub.user_id, sub.challenge_id, sub.competition_id],
      );
      await tx.query(`INSERT INTO admin_audit_log(actor_id,action,target_type,target_id,details)
        VALUES ($1,'evaluate_submission','submission',$2,$3)`, [adminId, submissionId, JSON.stringify({ score, note })]);
      await tx.query(`INSERT INTO notifications(user_id,type,title,body,data) VALUES ($1,'submission_result','Submission evaluated',$2,$3)`,
        [sub.user_id, `You earned ${awarded.awarded ? points : 0} points for ${sub.title}.`, JSON.stringify({ submissionId })]);
      return { pointsAwarded: awarded.awarded ? points : 0, score };
    });
  }

  async function mySubmissions(userId: string, limit = 30) {
    const { rows } = await db.query<any>(
      `SELECT s.id, s.challenge_id, c.title, s.kind, s.status, s.score, s.submitted_at, s.evaluation
       FROM submissions s JOIN challenges c ON c.id=s.challenge_id
       WHERE s.user_id=$1 AND s.hidden=false ORDER BY s.submitted_at DESC LIMIT $2`, [userId, limit],
    );
    return rows;
  }

  async function pointHistory(userId: string, limit = 50) {
    const { rows } = await db.query<any>(
      `SELECT id, amount, reason, reference_type, reference_id, competition_id, created_at
       FROM point_transactions WHERE user_id=$1 ORDER BY created_at DESC LIMIT $2`, [userId, limit],
    );
    return rows;
  }

  async function uploadMedia(userId: string, file: { buffer: Buffer; mimeType: string; filename: string }, maxBytes: number) {
    const allowed: Record<string, string> = {
      'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp',
      'application/pdf': 'pdf', 'video/mp4': 'mp4', 'text/plain': 'txt',
    };
    const ext = allowed[file.mimeType];
    if (!ext) throw badRequest('Unsupported file type');
    if (file.buffer.length > maxBytes) throw badRequest(`File exceeds the ${Math.round(maxBytes / 1024 / 1024)} MB limit`);
    if (file.buffer.length === 0) throw badRequest('File is empty');
    const id = crypto.randomUUID();
    const path = `${config.mediaDir}/${userId}-${id}.${ext}`;
    const fs = await import('node:fs/promises');
    await fs.mkdir(config.mediaDir, { recursive: true });
    await fs.writeFile(path, file.buffer, { mode: 0o600 });
    const { rows } = await db.query<any>(
      `INSERT INTO submission_media(id,user_id,storage_path,mime_type,size_bytes,status) VALUES ($1,$2,$3,$4,$5,'uploaded') RETURNING id,created_at`,
      [id, userId, path, file.mimeType, file.buffer.length],
    );
    return { id: rows[0].id, mimeType: file.mimeType, sizeBytes: file.buffer.length, status: 'uploaded' };
  }

  async function getMediaForUser(mediaId: string, userId: string, isAdmin: boolean) {
    const { rows } = await db.query<any>('SELECT * FROM submission_media WHERE id=$1', [mediaId]);
    if (!rows[0]) throw notFound('Media not found');
    if (!isAdmin && rows[0].user_id !== userId) throw forbidden('Not your media');
    return rows[0];
  }

  return {
    awardPoints, balance, statistics, startChallenge, saveProgress, submit, evaluateSubmission,
    mySubmissions, pointHistory, uploadMedia, getMediaForUser,
  };
}

export type ScoringService = ReturnType<typeof createScoringService>;

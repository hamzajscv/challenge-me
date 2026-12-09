import crypto from 'node:crypto';
import type { Db } from '../db/index.js';
import { badRequest, conflict, notFound } from '../domain/errors.js';
import { detectDuplicate, normalizeText, normalizeTitle, semanticFingerprint, tokenize, type ComparableChallenge } from '../domain/text.js';

export interface ChallengeInput {
  categoryId: string;
  subcategoryId?: string | null;
  templateId?: string | null;
  title: string;
  description: string;
  instructions: string;
  objective: string;
  scenario?: string;
  constraints?: unknown[];
  difficulty: number;
  basePoints?: number;
  submissionType: 'quiz' | 'text' | 'image' | 'video' | 'file' | 'structured';
  submissionSpec?: Record<string, unknown>;
  scoringRules?: Record<string, unknown>;
  evaluationCriteria?: string[];
  tags?: string[];
  coverImageUrl?: string;
  referenceImages?: string[];
  conceptKey: string;
  language?: string;
  source?: 'curated' | 'generated' | 'admin';
  versionOf?: string | null;
  visibleFrom?: Date | null;
  expiresAt?: Date | null;
  createdBy?: string | null;
  status?: 'draft' | 'published' | 'review';
}

export interface GenerationProvider {
  readonly id: string;
  generate(input: { categoryId: string; subcategoryId?: string; difficulty?: number; excludeConcepts: string[] }): Promise<ChallengeInput[]>;
}

export const DIFFICULTY_MULTIPLIER: Record<number, number> = { 1: 1, 2: 1.25, 3: 1.6, 4: 2.1, 5: 2.8 };

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && Boolean(url.hostname);
  } catch {
    return false;
  }
}

export function validateChallengeQuality(input: ChallengeInput): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!input.title || input.title.trim().length < 6) errors.push('Title is too short');
  if (!input.description || input.description.trim().length < 20) errors.push('Description is too short');
  if (!input.instructions || input.instructions.trim().length < 40) errors.push('Instructions must be at least 40 characters');
  if (!input.objective || input.objective.trim().length < 8) errors.push('Objective is missing');
  if (!input.conceptKey || input.conceptKey.trim().length < 3) errors.push('Concept key is missing');
  if (input.coverImageUrl != null) {
    if (input.coverImageUrl.length > 1000) errors.push('Cover image URL is too long');
    else if (!isHttpUrl(input.coverImageUrl)) errors.push('Cover image must be a valid URL');
  }
  if (input.referenceImages !== undefined) {
    if (input.referenceImages.length > 8) errors.push('At most 8 reference images are allowed');
    if (input.referenceImages.some((url) => typeof url !== 'string' || url.length > 1000 || !isHttpUrl(url))) {
      errors.push('Reference images must be valid URLs (max 1000 characters each)');
    }
  }
  if (!Number.isInteger(input.difficulty) || input.difficulty < 1 || input.difficulty > 5) errors.push('Difficulty must be 1-5');
  if (!(input.evaluationCriteria?.length >= 2)) errors.push('At least two evaluation criteria are required');
  if (input.submissionType === 'quiz') {
    const questions = (input.scoringRules?.questions as any[]) ?? [];
    if (questions.length < 1) errors.push('Quiz must contain at least one question');
    if (questions.some((q) => q?.correctIndex === undefined || !Number.isInteger(q.correctIndex) || !Array.isArray(q.options) || q.options.length < 2 || q.correctIndex < 0 || q.correctIndex >= q.options.length)) {
      errors.push('Quiz questions require options and a correct answer');
    }
  }
  if (input.expiresAt && input.visibleFrom && input.expiresAt <= input.visibleFrom) errors.push('Deadline must be after publication');
  return { valid: errors.length === 0, errors };
}

export function createChallengeEngine(db: Db) {
  function comparable(row: any): ComparableChallenge {
    const data = row.fingerprint_data ?? {};
    return {
      id: row.id,
      title: row.title,
      instructions: row.instructions,
      objective: row.objective,
      conceptKey: row.concept_key,
      semanticFingerprint: row.semantic_fingerprint,
      categoryId: row.category_id,
      subcategoryId: row.subcategory_id,
      submissionType: row.submission_type,
      tokens: data.tokens ?? tokenize(`${row.title} ${row.concept_key}`),
    };
  }

  async function checkDuplicates(input: ChallengeInput) {
    const fp = semanticFingerprint(input);
    const conceptKey = normalizeText(input.conceptKey);
    // Candidate comparison set: same concept, same category, or similar title fingerprints.
    const { rows } = await db.query<any>(
      `SELECT id, title, instructions, objective, concept_key, semantic_fingerprint, category_id, subcategory_id, submission_type, fingerprint_data
       FROM challenges
       WHERE status <> 'archived'
         AND (concept_key = $1 OR category_id = $2 OR semantic_fingerprint = $3)`,
      [conceptKey, input.categoryId, fp],
    );
    const candidate: ComparableChallenge = {
      title: input.title,
      instructions: input.instructions,
      objective: input.objective,
      conceptKey,
      semanticFingerprint: fp,
      categoryId: input.categoryId,
      subcategoryId: input.subcategoryId ?? null,
      submissionType: input.submissionType,
    };
    return { result: detectDuplicate(candidate, rows.map(comparable)), rows, conceptKey, fp };
  }

  async function addChallenge(input: ChallengeInput): Promise<{ id: string; duplicate?: boolean; reason?: string }> {
    const quality = validateChallengeQuality(input);
    if (!quality.valid) throw badRequest('Challenge failed quality validation: ' + quality.errors.join('; '));
    const dup = await checkDuplicates(input);
    if (dup.result.duplicate && !input.versionOf) {
      throw conflict(`Challenge rejected as a repetition (${dup.result.reason})`, { similarity: dup.result.similarity });
    }
    const tokens = tokenize(`${input.title} ${input.conceptKey}`);
    const basePoints = input.basePoints ?? ({ 1: 25, 2: 50, 3: 90, 4: 150, 5: 240 } as Record<number, number>)[input.difficulty];
    return db.transaction(async (tx) => {
      let version = 1;
      let previousId = input.versionOf ?? null;
      if (previousId) {
        const prev = await tx.query<any>('SELECT * FROM challenges WHERE id = $1', [previousId]);
        if (!prev.rows[0]) throw notFound('Challenge version target not found');
        version = prev.rows[0].version + 1;
        await tx.query(`INSERT INTO challenge_versions(challenge_id, version, snapshot) VALUES ($1,$2,$3)`,
          [previousId, prev.rows[0].version, JSON.stringify(prev.rows[0])]);
        await tx.query(`UPDATE challenges SET status='archived', updated_at=now() WHERE id=$1`, [previousId]);
      }
      const { rows } = await tx.query<any>(
        `INSERT INTO challenges(
          category_id, subcategory_id, template_id, title, title_normalized, description, instructions, objective, scenario,
          constraints, difficulty, base_points, submission_type, submission_spec, scoring_rules, evaluation_criteria, tags,
          cover_image_url, reference_images,
          semantic_fingerprint, concept_key, fingerprint_data, language, translation_group, source, version, status,
          visible_from, expires_at, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30)
         RETURNING id`,
        [
          input.categoryId, input.subcategoryId ?? null, input.templateId ?? null, input.title.trim(),
          normalizeTitle(input.title), input.description.trim(), input.instructions.trim(), input.objective.trim(),
          input.scenario ?? '', JSON.stringify(input.constraints ?? []), input.difficulty, basePoints, input.submissionType,
          JSON.stringify(input.submissionSpec ?? {}), JSON.stringify(input.scoringRules ?? {}),
          JSON.stringify(input.evaluationCriteria ?? []), JSON.stringify(input.tags ?? []),
          input.coverImageUrl ?? null, JSON.stringify(input.referenceImages ?? []),
          dup.fp, dup.conceptKey, JSON.stringify({ tokens }), input.language ?? 'en', null,
          input.source ?? 'curated', version, input.status ?? 'published', input.visibleFrom ?? new Date(),
          input.expiresAt ?? null, input.createdBy ?? null,
        ],
      );
      const id = rows[0].id;
      await tx.query(
        `INSERT INTO challenge_fingerprints(challenge_id, semantic_fingerprint, title_normalized, instructions_normalized, concept_key, tokens)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [id, dup.fp, normalizeTitle(input.title), normalizeText(input.instructions), dup.conceptKey, JSON.stringify(tokens)],
      );
      return { id };
    });
  }

  async function getChallenge(id: string) {
    const { rows } = await db.query<any>('SELECT * FROM challenges WHERE id = $1', [id]);
    return rows[0] ?? null;
  }

  /** Public-safe DTO: never exposes scoring answers or server-only metadata. */
  function publicChallenge(row: any, statusForUser: string | null = null) {
    return {
      id: row.id,
      categoryId: row.category_id,
      subcategoryId: row.subcategory_id,
      title: row.title,
      description: row.description,
      instructions: row.instructions,
      objective: row.objective,
      scenario: row.scenario,
      constraints: row.constraints ?? [],
      difficulty: row.difficulty,
      basePoints: row.base_points,
      submissionType: row.submission_type,
      submissionSpec: row.submission_spec ?? {},
      evaluationCriteria: row.evaluation_criteria ?? [],
      tags: row.tags ?? [],
      coverImageUrl: row.cover_image_url ?? null,
      referenceImages: row.reference_images ?? [],
      language: row.language,
      version: row.version,
      expiresAt: row.expires_at instanceof Date ? row.expires_at.toISOString() : row.expires_at,
      status: statusForUser ?? 'new',
    };
  }

  async function quizQuestions(row: any) {
    const questions = (row.scoring_rules?.questions ?? []) as any[];
    return questions.map((q) => ({
      id: q.id,
      prompt: q.prompt,
      options: q.options,
      timeLimitSeconds: q.timeLimitSeconds ?? null,
      kind: q.kind ?? 'single',
    }));
  }

  async function historyEvent(userId: string, challengeId: string, event: string, competitionId?: string | null) {
    await db.query(
      `INSERT INTO user_challenge_history(user_id, challenge_id, event, competition_id)
       VALUES ($1,$2,$3,$4) ON CONFLICT (user_id, challenge_id, event) DO NOTHING`,
      [userId, challengeId, event, competitionId ?? null],
    );
    await db.query(
      `INSERT INTO analytics_events(user_id, event, target_type, target_id) VALUES ($1,$2,'challenge',$3)`,
      [userId, `challenge_${event}`, challengeId],
    );
  }

  interface DiscoveryOptions {
    userId: string;
    categoryId?: string;
    difficulty?: number;
    submissionType?: string;
    limit?: number;
    cursor?: string;
    competitionId?: string;
  }

  async function discover(options: DiscoveryOptions) {
    const limit = Math.min(Math.max(options.limit ?? 12, 1), 48);
    const crossCategory = options.categoryId ? ', (SELECT 1)' : '';
    void crossCategory;
    const excludeSeen = `
      AND c.semantic_fingerprint NOT IN (
        SELECT ch.semantic_fingerprint FROM user_challenge_history h
        JOIN challenges ch ON ch.id = h.challenge_id
        WHERE h.user_id = $1 AND h.event = 'shown'
      )
      AND c.title_normalized NOT IN (
        SELECT ch.title_normalized FROM user_challenge_history h
        JOIN challenges ch ON ch.id = h.challenge_id
        WHERE h.user_id = $1 AND h.event = 'shown'
      )`;

    async function run(categoryFilter: string | null) {
      const params: unknown[] = [options.userId];
      let p = 2;
      const where: string[] = [`c.status = 'published'`, `(c.expires_at IS NULL OR c.expires_at > now())`, `c.visible_from <= now()`];
      if (categoryFilter) { where.push(`c.category_id = $${p++}`); params.push(categoryFilter); }
      if (options.difficulty) { where.push(`c.difficulty = $${p++}`); params.push(options.difficulty); }
      if (options.submissionType) { where.push(`c.submission_type = $${p++}`); params.push(options.submissionType); }
      if (options.cursor) { where.push(`(c.created_at, c.id) < ($${p++}::timestamptz, $${p++}::uuid)`); params.push(options.cursor.split('|')[0], options.cursor.split('|')[1]); }
      params.push(limit);
      const { rows } = await db.query<any>(
        `SELECT c.* FROM challenges c
         WHERE ${where.join(' AND ')} ${excludeSeen}
         ORDER BY c.created_at DESC, c.id DESC LIMIT $${p}`,
        params,
      );
      return rows;
    }

    let rows = await run(options.categoryId ?? null);
    let searchedOtherCategories = false;
    if (rows.length < limit && options.categoryId) {
      searchedOtherCategories = true;
      const more = await run(null);
      const ids = new Set(rows.map((r) => r.id));
      rows = [...rows, ...more.filter((r) => !ids.has(r.id))].slice(0, limit);
    }

    // Local semantic safety net: compare against the most recent seen challenges.
    const { rows: seen } = await db.query<any>(
      `SELECT c.title, c.objective, c.instructions, c.concept_key, c.fingerprint_data
       FROM user_challenge_history h JOIN challenges c ON c.id = h.challenge_id
       WHERE h.user_id = $1 AND h.event = 'shown' ORDER BY h.created_at DESC LIMIT 500`, [options.userId],
    );
    const seenComparables = seen.map((r) => comparable({ ...r, semantic_fingerprint: undefined }));
    rows = rows.filter((row) => !detectDuplicate(comparable(row), seenComparables).duplicate);

    if (!rows.length) {
      return {
        challenges: [], nextCursor: null, searchedOtherCategories,
        notice: { code: 'NO_UNIQUE_CHALLENGE', message: 'No unseen challenge is available right now. Try another category or check back after the next content update.' },
      };
    }
    // History is recorded at presentation time (server transaction).
    await db.transaction(async (tx) => {
      for (const row of rows) {
        await tx.query(
          `INSERT INTO user_challenge_history(user_id, challenge_id, event, competition_id)
           VALUES ($1,$2,'shown',$3) ON CONFLICT DO NOTHING`,
          [options.userId, row.id, options.competitionId ?? null],
        );
        await tx.query(
          `INSERT INTO analytics_events(user_id, event, target_type, target_id) VALUES ($1,'challenge_shown','challenge',$2)`,
          [options.userId, row.id],
        );
      }
    });
    const last = rows[rows.length - 1];
    return {
      challenges: rows.map((r) => publicChallenge(r)),
      nextCursor: rows.length === limit ? `${last.created_at instanceof Date ? last.created_at.toISOString() : last.created_at}|${last.id}` : null,
      searchedOtherCategories,
      notice: null,
    };
  }

  async function listCategories() {
    const { rows } = await db.query<any>(
      `SELECT c.*, (SELECT count(*)::int FROM challenges ch WHERE ch.category_id = c.id AND ch.status='published'
         AND (ch.expires_at IS NULL OR ch.expires_at > now())) AS challenge_count,
       (SELECT json_agg(json_build_object('id',s.id,'name',s.name,'nameFr',s.name_fr,'nameAr',s.name_ar) ORDER BY s.sort_order)
          FROM subcategories s WHERE s.category_id = c.id AND s.active) AS subcategories
       FROM categories c WHERE c.active ORDER BY c.sort_order, c.name`,
    );
    return rows.map((r) => ({
      id: r.id, name: r.name, nameFr: r.name_fr, nameAr: r.name_ar, description: r.description,
      icon: r.icon, challengeCount: r.challenge_count, subcategories: r.subcategories ?? [],
    }));
  }

  async function adminUpsertCategory(input: { id: string; name: string; nameFr?: string; nameAr?: string; description?: string; icon?: string; sortOrder?: number; active?: boolean }) {
    const { rows } = await db.query<any>(
      `INSERT INTO categories(id,name,name_fr,name_ar,description,icon,sort_order,active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, name_fr=EXCLUDED.name_fr, name_ar=EXCLUDED.name_ar,
         description=EXCLUDED.description, icon=EXCLUDED.icon, sort_order=EXCLUDED.sort_order, active=EXCLUDED.active, updated_at=now()
       RETURNING *`,
      [input.id, input.name, input.nameFr ?? null, input.nameAr ?? null, input.description ?? '', input.icon ?? 'sparkles', input.sortOrder ?? 0, input.active ?? true],
    );
    return rows[0];
  }

  async function archiveChallenge(id: string, actorId: string) {
    const { rows } = await db.query<any>('UPDATE challenges SET status=$2, updated_at=now() WHERE id=$1 RETURNING id', [id, 'archived']);
    if (!rows[0]) throw notFound('Challenge not found');
    await db.query(`INSERT INTO admin_audit_log(actor_id,action,target_type,target_id) VALUES ($1,'archive_challenge','challenge',$2)`, [actorId, id]);
  }

  async function registerProvider(provider: GenerationProvider) {
    providers.push(provider);
  }
  const providers: GenerationProvider[] = [];

  async function generateAndReview(input: { categoryId: string; subcategoryId?: string; difficulty?: number; providerId?: string }) {
    const provider = providers.find((p) => p.id === (input.providerId ?? 'structured-v1'));
    if (!provider) throw badRequest('Generation provider not found');
    const { rows: seenConcepts } = await db.query<any>(
      `SELECT DISTINCT concept_key FROM challenges WHERE category_id = $1`, [input.categoryId],
    );
    const candidates = await provider.generate({
      categoryId: input.categoryId,
      subcategoryId: input.subcategoryId,
      difficulty: input.difficulty,
      excludeConcepts: seenConcepts.map((r) => r.concept_key),
    });
    const results: { title: string; status: string; reason?: string; id?: string }[] = [];
    for (const candidate of candidates) {
      const quality = validateChallengeQuality(candidate);
      if (!quality.valid) { results.push({ title: candidate.title, status: 'rejected', reason: quality.errors.join('; ') }); continue; }
      const dup = await checkDuplicates(candidate);
      if (dup.result.duplicate) { results.push({ title: candidate.title, status: 'rejected', reason: dup.result.reason }); continue; }
      const created = await addChallenge({ ...candidate, status: 'review', source: 'generated' });
      results.push({ title: candidate.title, status: 'review', id: created.id });
    }
    return results;
  }

  async function listForReview() {
    const { rows } = await db.query<any>(
      `SELECT c.* FROM challenges c WHERE c.status = 'review' ORDER BY c.created_at DESC LIMIT 100`,
    );
    return rows.map((r) => publicChallenge(r));
  }

  async function publish(id: string, actorId: string) {
    const { rows } = await db.query<any>(
      `UPDATE challenges SET status='published', updated_at=now() WHERE id=$1 AND status='review' RETURNING id`, [id],
    );
    if (!rows[0]) throw notFound('Challenge in review not found');
    await db.query(`INSERT INTO admin_audit_log(actor_id,action,target_type,target_id) VALUES ($1,'publish_challenge','challenge',$2)`, [actorId, id]);
  }

  return {
    addChallenge, getChallenge, publicChallenge, quizQuestions, historyEvent, discover,
    listCategories, adminUpsertCategory, archiveChallenge, checkDuplicates,
    registerProvider, generateAndReview, listForReview, publish,
  };
}

export type ChallengeEngine = ReturnType<typeof createChallengeEngine>;

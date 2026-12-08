import { config } from '../config.js';
import type { Db } from '../db/index.js';
import type { ChallengeEngine } from '../services/challenges.js';
import type { AuthService } from '../services/auth.js';
import type { EngagementService } from '../services/engagement.js';
import { CATEGORIES, seedChallenges } from './catalog.js';
import { QUIZ_BANK } from './quizBank.js';
import { structuredProvider } from './generator.js';

function weekWindow(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() - day + 1);
  const start = new Date(d);
  const end = new Date(d);
  end.setUTCDate(end.getUTCDate() + 6);
  end.setUTCHours(23, 59, 59, 999);
  return { start, end };
}

function monthWindow(now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999));
  return { start, end };
}

export interface SeedReport {
  categories: number;
  challengesAdded: number;
  challengesSkipped: number;
  achievements: number;
  competitions: number;
  adminCreated: boolean;
}

export async function seedAll(db: Db, engine: ChallengeEngine, auth: AuthService, engagement: EngagementService): Promise<SeedReport> {
  for (const c of CATEGORIES) {
    await engine.adminUpsertCategory({
      id: c.id, name: c.name, nameFr: c.nameFr, nameAr: c.nameAr,
      description: c.description, icon: c.icon, sortOrder: c.order, active: true,
    });
    for (const [id, name] of c.subcategories) {
      await db.query(
        `INSERT INTO subcategories(id,category_id,name,sort_order) VALUES ($1,$2,$3,0)
         ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, category_id=EXCLUDED.category_id`, [id, c.id, name],
      );
    }
  }

  let challengesAdded = 0;
  let challengesSkipped = 0;
  for (const challenge of seedChallenges()) {
    if (challenge.submissionType === 'quiz') {
      const questions = QUIZ_BANK[challenge.conceptKey] ?? [];
      if (!questions.length) { challengesSkipped++; continue; }
      challenge.scoringRules = { questions };
      challenge.submissionSpec = { questionCount: questions.length, timed: false };
    }
    try {
      await engine.addChallenge(challenge);
      challengesAdded++;
    } catch (e: any) {
      if (String(e?.code) === 'CONFLICT' || String(e?.message).includes('repetition')) challengesSkipped++;
      else throw e;
    }
  }

  await engagement.seedAchievements();
  engine.registerProvider(structuredProvider);

  let adminCreated = false;
  if (config.adminEmail && config.adminPassword) {
    await auth.createAdmin(config.adminEmail, config.adminPassword, config.adminDisplayName);
    adminCreated = true;
  }

  let competitions = 0;
  const windows = [
    { kind: 'weekly' as const, title: 'Weekly Championship', ...weekWindow() },
    { kind: 'monthly' as const, title: 'Monthly Championship', ...monthWindow() },
  ];
  for (const w of windows) {
    const { rows } = await db.query<any>('SELECT id FROM competitions WHERE kind=$1 AND title=$2', [w.kind, w.title]);
    if (rows[0]) continue;
    const { rows: inserted } = await db.query<any>(
      `INSERT INTO competitions(kind,title,description,starts_at,ends_at,scoring_rules,eligible_categories)
       VALUES ($1,$2,$3,$4,$5,'{}'::jsonb,'[]'::jsonb) RETURNING id`,
      [w.kind, w.title, w.kind === 'weekly' ? 'Compete across all categories during this week.' : 'Compete across all categories during this month.', w.start, w.end],
    );
    const published = await db.query<any>(`SELECT id FROM challenges WHERE status='published' LIMIT 60`);
    for (const ch of published.rows) {
      await db.query('INSERT INTO competition_challenges(competition_id,challenge_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [inserted[0].id, ch.id]);
    }
    competitions++;
  }
  const { rows: ach } = await db.query<any>('SELECT count(*)::int AS c FROM achievements');
  return { categories: CATEGORIES.length, challengesAdded, challengesSkipped, achievements: ach[0].c, competitions, adminCreated };
}

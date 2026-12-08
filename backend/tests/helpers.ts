import { createPgliteDb, migrate } from '../src/db/index.js';
import { buildApp } from '../src/app.js';
import type { ChallengeInput } from '../src/services/challenges.js';
import { structuredProvider } from '../src/seed/generator.js';

export interface TestHarness {
  app: Awaited<ReturnType<typeof buildApp>>['app'];
  services: Awaited<ReturnType<typeof buildApp>>['services'];
  db: Awaited<ReturnType<typeof buildApp>>['db'];
  adminToken: string;
  close(): Promise<void>;
}

const QUIZ = (id: string, answer: number, prompt: string): ChallengeInput => ({
  categoryId: 'knowledge', subcategoryId: 'trivia', title: `Quiz challenge about ${id}`,
  description: `A short verified-answer quiz about ${id} for automated testing.`,
  objective: `Recall a verified fact about ${id}`,
  instructions: `Read the question about ${id} carefully and select the single correct option from the choices provided.`,
  difficulty: 2, submissionType: 'quiz', evaluationCriteria: ['Correct answer', 'Consistent reasoning'],
  conceptKey: `test:quiz:${id}`, source: 'curated',
  scoringRules: { questions: [{ id: 'q1', prompt, options: ['alpha', 'beta', 'gamma'], correctIndex: answer }] },
});

export async function makeHarness(): Promise<TestHarness> {
  const db = createPgliteDb(':memory:');
  await migrate(db);
  const built = await buildApp(db, { seed: false });
  const { services } = built;
  await services.challenges.adminUpsertCategory({ id: 'knowledge', name: 'General Knowledge', sortOrder: 1 });
  await services.challenges.adminUpsertCategory({ id: 'creativity', name: 'Creativity', sortOrder: 2 });
  for (const [id, categoryId, name] of [
    ['trivia', 'knowledge', 'Trivia'], ['logo-concepts', 'creativity', 'Logo Concepts'],
    ['poster-creation', 'creativity', 'Poster Creation'],
  ]) {
    await db.query('INSERT INTO subcategories(id,category_id,name) VALUES ($1,$2,$3) ON CONFLICT (id) DO NOTHING', [id, categoryId, name]);
  }
  await services.engagement.seedAchievements();
  services.challenges.registerProvider(structuredProvider);

  const inputs: ChallengeInput[] = [
    QUIZ('rivers', 0, 'Which river flows through Paris?'),
    QUIZ('capitals', 1, 'Which city is the capital of Japan?'),
    QUIZ('orbits', 2, 'Which planet is closest to the Sun?'),
    {
      categoryId: 'creativity', subcategoryId: 'logo-concepts', title: 'Design a logo for a coffee brand',
      description: 'Create an original minimal logo for a fictional neighborhood coffee brand.',
      objective: 'Design a memorable coffee brand logo',
      instructions: 'Create one original logo for a coffee brand using at most two colors and one symbol. Submit a clean image and explain your choice in two sentences.',
      difficulty: 3, submissionType: 'image', evaluationCriteria: ['Clarity', 'Originality', 'Fit'],
      conceptKey: 'test:logo:coffee', source: 'curated',
    },
    {
      categoryId: 'creativity', subcategoryId: 'poster-creation', title: 'Poster for a night market',
      description: 'Design an event poster for a fictional night market with strong visual hierarchy.',
      objective: 'Communicate a night market event in one poster',
      instructions: 'Design a portrait poster for a night market including a headline, date placeholder, and one dominant visual idea. Keep text minimal and readable at a distance.',
      difficulty: 2, submissionType: 'image', evaluationCriteria: ['Hierarchy', 'Readability', 'Originality'],
      conceptKey: 'test:poster:market', source: 'curated',
    },
  ];
  for (const input of inputs) await services.challenges.addChallenge(input);

  const admin = await services.auth.createAdmin('admin@test.local', 'Test-Password-12345', 'Test Owner');
  const adminSession = await services.auth.login('admin@test.local', 'Test-Password-12345');
  return {
    ...built,
    adminToken: adminSession.session.accessToken,
    close: async () => { await built.app.close(); await db.close(); },
    ...{ admin },
  };
}

export async function registerUser(harness: TestHarness, username: string) {
  const response = await harness.app.inject({
    method: 'POST', url: '/api/v1/auth/register',
    payload: { username, email: `${username}@test.local`, password: 'User-Password-12345', displayName: username },
  });
  if (response.statusCode !== 201) throw new Error(`register failed: ${response.body}`);
  return response.json().data as { user: any; session: { accessToken: string; refreshToken: string } };
}

export function bearer(token: string) { return { authorization: `Bearer ${token}` }; }

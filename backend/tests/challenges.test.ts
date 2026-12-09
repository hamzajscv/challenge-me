import test from 'node:test';
import assert from 'node:assert/strict';
import { makeHarness, registerUser, bearer } from './helpers.js';

async function shownIds(h: any, token: string, limit = 2) {
  const res = await h.app.inject({ method: 'GET', url: `/api/v1/challenges?limit=${limit}`, headers: bearer(token) });
  assert.equal(res.statusCode, 200, res.body);
  return (res.json().data.challenges as any[]).map((c) => c.id);
}

test('discovery never repeats a presented challenge and history is per-user', async () => {
  const h = await makeHarness();
  try {
    const a = await registerUser(h, 'alice');
    const b = await registerUser(h, 'bob');
    const first = await shownIds(h, a.session.accessToken, 2);
    assert.equal(first.length, 2);
    const second = await shownIds(h, a.session.accessToken, 5);
    assert.ok(second.length > 0);
    for (const id of first) assert.ok(!second.includes(id), `Challenge ${id} was shown twice`);

    // Re-login (new session) must not reset the permanent per-user history.
    const relogin = await h.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: {
      emailOrUsername: 'alice', password: 'User-Password-12345',
    } });
    const afterLogin = await shownIds(h, relogin.json().data.session.accessToken, 5);
    for (const id of first) assert.ok(!afterLogin.includes(id), 'History was lost after login');

    // A different user keeps an independent history and can see those challenges.
    const bobFirst = await shownIds(h, b.session.accessToken, 5);
    assert.ok(bobFirst.some((id) => first.includes(id)), 'Users must have independent histories');

    const history = await h.app.inject({ method: 'GET', url: '/api/v1/me/history', headers: bearer(a.session.accessToken) });
    assert.equal(history.statusCode, 200);
    const shown = history.json().data.history.filter((x: any) => x.event === 'shown');
    for (const id of first) assert.ok(shown.some((x: any) => x.challenge_id === id), 'Shown event missing');
  } finally { await h.close(); }
});

test('semantic, title, instruction and fingerprint duplicates are rejected at creation', async () => {
  const h = await makeHarness();
  try {
    const { rows } = await h.services.db.query<any>("SELECT * FROM challenges WHERE title LIKE 'Design a logo for a coffee brand%'");
    const original = rows[0];
    const base = {
      categoryId: 'creativity', subcategoryId: 'logo-concepts', description: 'A detailed design brief for a fictional coffee brand identity.',
      instructions: 'Create one original logo for a coffee brand using at most two colors and one symbol. Submit a clean image and explain your choice in two sentences.',
      objective: 'Design a memorable coffee brand logo', difficulty: 3, submissionType: 'image' as const,
      evaluationCriteria: ['Clarity', 'Originality', 'Fit'], conceptKey: 'test:logo:coffee', source: 'admin' as const,
    };
    const near = await h.app.inject({ method: 'POST', url: '/api/v1/admin/challenges', headers: bearer(h.adminToken), payload: {
      ...base, title: 'Create a logo for a coffee company',
    } });
    assert.equal(near.statusCode, 409, near.body);
    assert.ok(String(near.json().error.message).includes('repetition'));

    const reorderedTitle = await h.app.inject({ method: 'POST', url: '/api/v1/admin/challenges', headers: bearer(h.adminToken), payload: {
      ...base, title: 'Coffee brand a logo for Design', conceptKey: 'test:logo:coffee-different',
    } });
    assert.equal(reorderedTitle.statusCode, 409, reorderedTitle.body);

    const identicalInstructions = await h.app.inject({ method: 'POST', url: '/api/v1/admin/challenges', headers: bearer(h.adminToken), payload: {
      ...base, title: 'A completely different headline', conceptKey: 'test:logo:something-else',
    } });
    assert.equal(identicalInstructions.statusCode, 409, identicalInstructions.body);

    const unique = await h.app.inject({ method: 'POST', url: '/api/v1/admin/challenges', headers: bearer(h.adminToken), payload: {
      ...base, title: 'Packaging concept for a tea brand',
      instructions: 'Design a tea packaging concept with a different silhouette and a seasonal color palette. Explain the unboxing sequence in three sentences.',
      objective: 'Design seasonal tea packaging', conceptKey: 'test:packaging:tea',
    } });
    assert.equal(unique.statusCode, 201, unique.body);

    const stillThere = await h.services.challenges.getChallenge(original.id);
    assert.equal(stillThere.title, 'Design a logo for a coffee brand');
  } finally { await h.close(); }
});

test('archived challenges remain in history and are not discovered', async () => {
  const h = await makeHarness();
  try {
    const u = await registerUser(h, 'carol');
    const ids = await shownIds(h, u.session.accessToken, 1);
    const archive = await h.app.inject({ method: 'POST', url: `/api/v1/admin/challenges/${ids[0]}/archive`, headers: bearer(h.adminToken) });
    assert.equal(archive.statusCode, 200, archive.body);
    const history = await h.app.inject({ method: 'GET', url: '/api/v1/me/history', headers: bearer(u.session.accessToken) });
    assert.ok(history.json().data.history.some((x: any) => x.challenge_id === ids[0] && x.event === 'shown'));
    const detail = await h.app.inject({ method: 'GET', url: `/api/v1/challenges/${ids[0]}`, headers: bearer(u.session.accessToken) });
    assert.equal(detail.statusCode, 400);
  } finally { await h.close(); }
});

test('challenge visual content is exposed in discovery and detail', async () => {
  const h = await makeHarness();
  try {
    const coverImageUrl = 'https://cdn.example.com/covers/summer-fair.png';
    const referenceImages = ['https://cdn.example.com/refs/one.png', 'https://cdn.example.com/refs/two.png'];
    const created = await h.services.challenges.addChallenge({
      categoryId: 'creativity', subcategoryId: 'poster-creation',
      title: 'Cover image challenge for a summer fair',
      description: 'A visual challenge used to verify that cover art and reference images round-trip through the API.',
      objective: 'Verify visual content is returned',
      instructions: 'Open the challenge and confirm the cover image and reference images are present in the payload.',
      difficulty: 2, submissionType: 'image', evaluationCriteria: ['Clarity', 'Relevance'],
      conceptKey: 'test:cover:summer-fair', source: 'curated',
      coverImageUrl, referenceImages,
    });
    const u = await registerUser(h, 'coveruser');
    const list = await h.app.inject({ method: 'GET', url: '/api/v1/challenges?limit=48', headers: bearer(u.session.accessToken) });
    assert.equal(list.statusCode, 200, list.body);
    const discovered = (list.json().data.challenges as any[]).find((c) => c.id === created.id);
    assert.ok(discovered, 'Created challenge was not discovered');
    assert.equal(discovered.coverImageUrl, coverImageUrl);
    assert.deepEqual(discovered.referenceImages, referenceImages);

    const detail = await h.app.inject({ method: 'GET', url: `/api/v1/challenges/${created.id}`, headers: bearer(u.session.accessToken) });
    assert.equal(detail.statusCode, 200, detail.body);
    assert.equal(detail.json().data.challenge.coverImageUrl, coverImageUrl);
    assert.deepEqual(detail.json().data.challenge.referenceImages, referenceImages);
  } finally { await h.close(); }
});

test('generated candidates are validated, deduplicated and held for review', async () => {
  const h = await makeHarness();
  try {
    const gen = await h.app.inject({ method: 'POST', url: '/api/v1/admin/generate', headers: bearer(h.adminToken),
      payload: { categoryId: 'creativity', difficulty: 3 } });
    assert.equal(gen.statusCode, 200, gen.body);
    const results = gen.json().data.results as any[];
    assert.ok(results.length > 0);
    assert.ok(results.every((r) => ['review', 'rejected'].includes(r.status)));
    const review = await h.app.inject({ method: 'GET', url: '/api/v1/admin/review', headers: bearer(h.adminToken) });
    assert.equal(review.statusCode, 200);
    assert.ok(review.json().data.challenges.length <= results.length);
  } finally { await h.close(); }
});

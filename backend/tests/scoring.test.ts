import test from 'node:test';
import assert from 'node:assert/strict';
import { makeHarness, registerUser, bearer } from './helpers.js';

async function challengeId(h: any, titleFragment: string) {
  const { rows } = await h.services.db.query<any>('SELECT id FROM challenges WHERE title LIKE $1 LIMIT 1', [`%${titleFragment}%`]);
  assert.ok(rows[0], `Challenge ${titleFragment} not found`);
  return rows[0].id as string;
}

test('quiz submissions are graded server-side and points are awarded exactly once', async () => {
  const h = await makeHarness();
  try {
    const u = await registerUser(h, 'dave');
    const id = await challengeId(h, 'Quiz challenge about rivers');
    const started = await h.app.inject({ method: 'POST', url: `/api/v1/challenges/${id}/start`, headers: bearer(u.session.accessToken), payload: {} });
    assert.equal(started.statusCode, 200, started.body);

    const submitted = await h.app.inject({ method: 'POST', url: `/api/v1/challenges/${id}/submit`, headers: bearer(u.session.accessToken),
      payload: { kind: 'quiz', content: { answers: { q1: 0 } } } });
    assert.equal(submitted.statusCode, 200, submitted.body);
    const result = submitted.json().data;
    assert.equal(result.status, 'evaluated');
    assert.equal(result.score, 1);
    assert.ok(result.pointsAwarded > 0);

    const duplicate = await h.app.inject({ method: 'POST', url: `/api/v1/challenges/${id}/submit`, headers: bearer(u.session.accessToken),
      payload: { kind: 'quiz', content: { answers: { q1: 0 } } } });
    assert.equal(duplicate.statusCode, 409);

    const ledger = await h.app.inject({ method: 'GET', url: '/api/v1/me/points', headers: bearer(u.session.accessToken) });
    const txs = ledger.json().data.transactions.filter((t: any) => t.reference_type === 'submission');
    assert.equal(txs.length, 1, 'Duplicate point award detected');
    assert.ok(ledger.json().data.balance >= result.pointsAwarded, 'Points were not credited');
  } finally { await h.close(); }
});

test('client-supplied scores are rejected; wrong answers earn reduced points', async () => {
  const h = await makeHarness();
  try {
    const u = await registerUser(h, 'erin');
    const id = await challengeId(h, 'Quiz challenge about capitals');
    const cheat = await h.app.inject({ method: 'POST', url: `/api/v1/challenges/${id}/submit`, headers: bearer(u.session.accessToken),
      payload: { kind: 'quiz', content: { answers: { q1: 1 } }, clientScore: 1 } });
    assert.equal(cheat.statusCode, 400, cheat.body);

    const real = await h.app.inject({ method: 'POST', url: `/api/v1/challenges/${id}/submit`, headers: bearer(u.session.accessToken),
      payload: { kind: 'quiz', content: { answers: { q1: 1 } } } });
    assert.equal(real.statusCode, 200, real.body);
    assert.equal(real.json().data.score, 1);
  } finally { await h.close(); }
});

test('creative submissions stay pending until an administrator evaluates them', async () => {
  const h = await makeHarness();
  try {
    const u = await registerUser(h, 'frank');
    const id = await challengeId(h, 'Design a logo for a coffee brand');
    const submit = await h.app.inject({ method: 'POST', url: `/api/v1/challenges/${id}/submit`, headers: bearer(u.session.accessToken),
      payload: { kind: 'file', content: { note: 'My original logo concept' } } });
    assert.equal(submit.statusCode, 200, submit.body);
    const submissionId = submit.json().data.submissionId;
    assert.equal(submit.json().data.status, 'pending');
    assert.equal(submit.json().data.pointsAwarded, 0);

    const before = await h.app.inject({ method: 'GET', url: '/api/v1/me/points', headers: bearer(u.session.accessToken) });
    const balanceBefore = before.json().data.balance;
    assert.equal(before.json().data.transactions.filter((t: any) => t.reference_type === 'submission').length, 0);

    const evaluated = await h.app.inject({ method: 'POST', url: `/api/v1/admin/submissions/${submissionId}/evaluate`,
      headers: bearer(h.adminToken), payload: { score: 0.8, note: 'Strong concept' } });
    assert.equal(evaluated.statusCode, 200, evaluated.body);
    assert.ok(evaluated.json().data.pointsAwarded > 0);

    const repeat = await h.app.inject({ method: 'POST', url: `/api/v1/admin/submissions/${submissionId}/evaluate`,
      headers: bearer(h.adminToken), payload: { score: 1, note: 'Changing result' } });
    assert.equal(repeat.statusCode, 409);

    const after = await h.app.inject({ method: 'GET', url: '/api/v1/me/points', headers: bearer(u.session.accessToken) });
    assert.equal(after.json().data.balance, balanceBefore + evaluated.json().data.pointsAwarded);
  } finally { await h.close(); }
});

test('achievements unlock once and award points once', async () => {
  const h = await makeHarness();
  try {
    const u = await registerUser(h, 'gina');
    const id = await challengeId(h, 'Quiz challenge about rivers');
    await h.app.inject({ method: 'POST', url: `/api/v1/challenges/${id}/submit`, headers: bearer(u.session.accessToken),
      payload: { kind: 'quiz', content: { answers: { q1: 0 } } } });
    const achievements = await h.app.inject({ method: 'GET', url: '/api/v1/achievements', headers: bearer(u.session.accessToken) });
    const first = achievements.json().data.achievements.find((a: any) => a.id === 'first_challenge');
    assert.ok(first?.unlocked, 'first_challenge achievement did not unlock');
    const ledger = await h.app.inject({ method: 'GET', url: '/api/v1/me/points', headers: bearer(u.session.accessToken) });
    const achievementTxs = ledger.json().data.transactions.filter((t: any) => t.reference_type === 'achievement');
    assert.ok(achievementTxs.length >= 1);
    assert.equal(new Set(achievementTxs.map((t: any) => t.reference_id)).size, achievementTxs.length, 'An achievement was rewarded twice');
    await h.services.engagement.evaluateAchievements(u.user.id);
    const again = await h.app.inject({ method: 'GET', url: '/api/v1/me/points', headers: bearer(u.session.accessToken) });
    const laterTxs = again.json().data.transactions.filter((t: any) => t.reference_type === 'achievement');
    assert.equal(laterTxs.length, achievementTxs.length, 'Repeat evaluation awarded duplicate achievement points');
    assert.equal(new Set(laterTxs.map((t: any) => t.reference_id)).size, laterTxs.length);
  } finally { await h.close(); }
});

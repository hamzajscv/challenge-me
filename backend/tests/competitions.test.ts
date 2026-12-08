import test from 'node:test';
import assert from 'node:assert/strict';
import { makeHarness, registerUser, bearer } from './helpers.js';

async function quizId(h: any) {
  const { rows } = await h.services.db.query<any>("SELECT id FROM challenges WHERE title LIKE 'Quiz challenge about rivers%' LIMIT 1");
  return rows[0].id as string;
}

test('weekly competition uses server time, ranks participants and freezes final results', async () => {
  const h = await makeHarness();
  try {
    const a = await registerUser(h, 'hana');
    const b = await registerUser(h, 'ivan');
    const challenge = await quizId(h);
    const now = Date.now();
    const created = await h.app.inject({ method: 'POST', url: '/api/v1/admin/competitions', headers: bearer(h.adminToken), payload: {
      kind: 'weekly', title: 'Automated Weekly Cup', description: 'Test competition',
      startsAt: new Date(now - 60_000).toISOString(), endsAt: new Date(now + 3_600_000).toISOString(),
      challengeIds: [challenge],
    } });
    assert.equal(created.statusCode, 201, created.body);
    const competitionId = created.json().data.id;

    const list = await h.app.inject({ method: 'GET', url: '/api/v1/competitions' });
    const comp = list.json().data.competitions.find((c: any) => c.id === competitionId);
    assert.equal(comp.status, 'active', 'Server time did not activate competition');

    const joined = await h.app.inject({ method: 'POST', url: `/api/v1/competitions/${competitionId}/join`, headers: bearer(a.session.accessToken) });
    assert.equal(joined.statusCode, 200, joined.body);

    const submitted = await h.app.inject({ method: 'POST', url: `/api/v1/challenges/${challenge}/submit`, headers: bearer(a.session.accessToken),
      payload: { kind: 'quiz', content: { answers: { q1: 0 } }, competitionId } });
    assert.equal(submitted.statusCode, 200, submitted.body);
    const ledger = await h.app.inject({ method: 'GET', url: '/api/v1/me/points', headers: bearer(a.session.accessToken) });
    assert.ok(ledger.json().data.transactions.some((t: any) => t.competition_id === competitionId));

    const live = await h.app.inject({ method: 'GET', url: `/api/v1/leaderboard?type=competition&competitionId=${competitionId}` });
    assert.equal(live.json().data.scope, 'live');
    assert.equal(live.json().data.entries[0].userId, a.user.id);

    // End the competition using server-authoritative time, add a second participant, then finalize.
    await h.services.db.query('UPDATE competitions SET ends_at = now() - interval \'1 second\' WHERE id=$1', [competitionId]);
    await h.services.db.query('INSERT INTO competition_participants(competition_id,user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [competitionId, b.user.id]);
    await h.services.scoring.awardPoints({ userId: b.user.id, amount: 1, reason: 'test', referenceType: 'test', referenceId: 'b', idempotencyKey: `test:${b.user.id}`, competitionId });

    const finalize = await h.app.inject({ method: 'POST', url: `/api/v1/admin/competitions/${competitionId}/finalize`, headers: bearer(h.adminToken) });
    assert.equal(finalize.statusCode, 200, finalize.body);
    const entries = finalize.json().data.entries;
    assert.equal(entries[0].userId, a.user.id);
    assert.equal(entries[0].rank, 1);

    const frozen = await h.app.inject({ method: 'GET', url: `/api/v1/leaderboard?type=competition&competitionId=${competitionId}` });
    assert.equal(frozen.json().data.scope, 'finalized');
    assert.deepEqual(frozen.json().data.entries, entries);

    // Changing underlying points must not silently change a finalized result.
    await h.services.scoring.awardPoints({ userId: b.user.id, amount: 10_000, reason: 'test', referenceType: 'test', referenceId: 'b2', idempotencyKey: `test2:${b.user.id}`, competitionId });
    const after = await h.app.inject({ method: 'GET', url: `/api/v1/leaderboard?type=competition&competitionId=${competitionId}` });
    assert.deepEqual(after.json().data.entries, entries, 'Finalized leaderboard was modified');
    const repeatFinalize = await h.app.inject({ method: 'POST', url: `/api/v1/admin/competitions/${competitionId}/finalize`, headers: bearer(h.adminToken) });
    assert.equal(repeatFinalize.json().data.alreadyFinalized, true);
  } finally { await h.close(); }
});

test('client cannot join a competition outside its server-authoritative window', async () => {
  const h = await makeHarness();
  try {
    const u = await registerUser(h, 'judy');
    const created = await h.app.inject({ method: 'POST', url: '/api/v1/admin/competitions', headers: bearer(h.adminToken), payload: {
      kind: 'monthly', title: 'Automated Closed Cup',
      startsAt: new Date(Date.now() - 172_800_000).toISOString(), endsAt: new Date(Date.now() - 86_400_000).toISOString(),
    } });
    assert.equal(created.statusCode, 201, created.body);
    const id = created.json().data.id;
    const join = await h.app.inject({ method: 'POST', url: `/api/v1/competitions/${id}/join`, headers: bearer(u.session.accessToken) });
    assert.equal(join.statusCode, 409);
    const future = await h.app.inject({ method: 'POST', url: '/api/v1/admin/competitions', headers: bearer(h.adminToken), payload: {
      kind: 'event', title: 'Automated Future Cup',
      startsAt: new Date(Date.now() + 86_400_000).toISOString(), endsAt: new Date(Date.now() + 172_800_000).toISOString(),
    } });
    assert.equal(future.statusCode, 201);
    const earlyJoin = await h.app.inject({ method: 'POST', url: `/api/v1/competitions/${future.json().data.id}/join`, headers: bearer(u.session.accessToken) });
    assert.equal(earlyJoin.statusCode, 409);
  } finally { await h.close(); }
});

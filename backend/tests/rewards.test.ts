import test from 'node:test';
import assert from 'node:assert/strict';
import { makeHarness, registerUser, bearer } from './helpers.js';

test('prize approval is idempotent and unpaid rewards are never shown as paid', async () => {
  const h = await makeHarness();
  try {
    const a = await registerUser(h, 'ken');
    const b = await registerUser(h, 'lina');
    const created = await h.app.inject({ method: 'POST', url: '/api/v1/admin/competitions', headers: bearer(h.adminToken), payload: {
      kind: 'monthly', title: 'Automated Prize Cup',
      startsAt: new Date(Date.now() - 172_800_000).toISOString(), endsAt: new Date(Date.now() - 86_400_000).toISOString(),
    } });
    assert.equal(created.statusCode, 201, created.body);
    const competitionId = created.json().data.id;
    for (const [user, amount, key] of [[a.user, 500, 'a'], [b.user, 100, 'b']] as any[]) {
      await h.services.db.query('INSERT INTO competition_participants(competition_id,user_id) VALUES ($1,$2)', [competitionId, user.id]);
      await h.services.scoring.awardPoints({ userId: user.id, amount, reason: 'test', referenceType: 'test', referenceId: key, idempotencyKey: `reward-test:${key}`, competitionId });
    }
    const finalize = await h.app.inject({ method: 'POST', url: `/api/v1/admin/competitions/${competitionId}/finalize`, headers: bearer(h.adminToken) });
    assert.equal(finalize.statusCode, 200, finalize.body);

    const draft = await h.app.inject({ method: 'POST', url: '/api/v1/admin/rewards', headers: bearer(h.adminToken), payload: {
      competitionId, title: 'Automated Prize Pool', totalBudgetMinor: 10000, currency: 'MAD',
      allocations: [{ position: 1, amountMinor: 7000 }, { position: 2, amountMinor: 3000 }], rules: 'Top two only',
    } });
    assert.equal(draft.statusCode, 201, draft.body);
    const rewardId = draft.json().data.id;
    const publicBefore = await h.app.inject({ method: 'GET', url: '/api/v1/rewards' });
    assert.ok(!publicBefore.json().data.competitions.some((r: any) => r.id === rewardId), 'Draft reward leaked publicly');

    const earlyApprove = await h.app.inject({ method: 'POST', url: `/api/v1/admin/rewards/${rewardId}/approve`, headers: bearer(h.adminToken) });
    assert.equal(earlyApprove.statusCode, 409);

    const overspend = await h.app.inject({ method: 'POST', url: '/api/v1/admin/rewards', headers: bearer(h.adminToken), payload: {
      competitionId, title: 'Overspending Pool', totalBudgetMinor: 100,
      allocations: [{ position: 1, amountMinor: 200 }],
    } });
    assert.equal(overspend.statusCode, 400);

    const published = await h.app.inject({ method: 'POST', url: `/api/v1/admin/rewards/${rewardId}/publish`, headers: bearer(h.adminToken) });
    assert.equal(published.statusCode, 200, published.body);
    const approved = await h.app.inject({ method: 'POST', url: `/api/v1/admin/rewards/${rewardId}/approve`, headers: bearer(h.adminToken) });
    assert.equal(approved.statusCode, 200, approved.body);
    const awards = approved.json().data.awards as any[];
    assert.equal(awards.length, 2);
    const first = awards.find((x) => x.position === 1);
    const second = awards.find((x) => x.position === 2);
    assert.equal(first.user_id, a.user.id);
    assert.equal(second.user_id, b.user.id);

    const repeatApprove = await h.app.inject({ method: 'POST', url: `/api/v1/admin/rewards/${rewardId}/approve`, headers: bearer(h.adminToken) });
    assert.equal(repeatApprove.json().data.alreadyApproved, true);
    const repeatRows = await h.services.db.query<any>('SELECT count(*)::int AS c FROM reward_awards WHERE reward_competition_id=$1', [rewardId]);
    assert.equal(repeatRows.rows[0].c, 2);

    const earlyPaid = await h.app.inject({ method: 'POST', url: `/api/v1/admin/rewards/awards/${first.id}/pay`, headers: bearer(h.adminToken) });
    assert.equal(earlyPaid.statusCode, 400, 'Marked paid without a payment record');

    const record = await h.app.inject({ method: 'POST', url: `/api/v1/admin/rewards/awards/${first.id}/payment`, headers: bearer(h.adminToken),
      payload: { reference: 'MANUAL-REF-2026-001' } });
    assert.equal(record.statusCode, 201, record.body);
    const mid = await h.app.inject({ method: 'GET', url: '/api/v1/me/awards', headers: bearer(a.session.accessToken) });
    assert.equal(mid.json().data.awards[0].status, 'approved');
    assert.equal(mid.json().data.awards[0].isPaid, false);

    const paid = await h.app.inject({ method: 'POST', url: `/api/v1/admin/rewards/awards/${first.id}/pay`, headers: bearer(h.adminToken) });
    assert.equal(paid.statusCode, 200, paid.body);
    const after = await h.app.inject({ method: 'GET', url: '/api/v1/me/awards', headers: bearer(a.session.accessToken) });
    assert.equal(after.json().data.awards[0].status, 'paid');
    assert.equal(after.json().data.awards[0].isPaid, true);
    const other = await h.app.inject({ method: 'GET', url: '/api/v1/me/awards', headers: bearer(b.session.accessToken) });
    assert.equal(other.json().data.awards[0].status, 'approved');
    assert.equal(other.json().data.awards[0].isPaid, false);

    const publicAfter = await h.app.inject({ method: 'GET', url: '/api/v1/rewards' });
    assert.ok(publicAfter.json().data.competitions.some((r: any) => r.id === rewardId && r.status !== 'draft'));
  } finally { await h.close(); }
});

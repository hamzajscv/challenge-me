import test from 'node:test';
import assert from 'node:assert/strict';
import { makeHarness, registerUser, bearer } from './helpers.js';

test('role escalation and admin endpoints are blocked for normal users', async () => {
  const h = await makeHarness();
  try {
    const u = await registerUser(h, 'mallory');
    const escalate = await h.app.inject({ method: 'PATCH', url: '/api/v1/me', headers: bearer(u.session.accessToken),
      payload: { displayName: 'Mallory', role: 'admin' } });
    assert.equal(escalate.statusCode, 200);
    const me = await h.app.inject({ method: 'GET', url: '/api/v1/me', headers: bearer(u.session.accessToken) });
    assert.equal(me.json().data.user.role, 'user');

    for (const [method, url, payload] of [
      ['GET', '/api/v1/admin/users', undefined],
      ['GET', '/api/v1/admin/analytics', undefined],
      ['POST', '/api/v1/admin/generate', { categoryId: 'creativity' }],
      ['POST', '/api/v1/admin/competitions', { kind: 'weekly', title: 'Hack', startsAt: new Date().toISOString(), endsAt: new Date(Date.now() + 1000).toISOString() }],
      ['GET', '/api/v1/admin/rewards', undefined],
      ['POST', '/api/v1/admin/rewards/awards/x/pay', undefined],
    ] as any[]) {
      const res = await h.app.inject({ method, url, headers: bearer(u.session.accessToken), payload });
      assert.equal(res.statusCode, 403, `${url} did not enforce RBAC`);
    }
    const anonymous = await h.app.inject({ method: 'GET', url: '/api/v1/admin/analytics' });
    assert.equal(anonymous.statusCode, 401);
  } finally { await h.close(); }
});

test('admin access can be restricted to an allowlisted account email', async () => {
  const h = await makeHarness();
  const previous = process.env.ADMIN_EMAILS;
  try {
    process.env.ADMIN_EMAILS = 'someone-else@test.local';
    const denied = await h.app.inject({ method: 'GET', url: '/api/v1/admin/analytics', headers: bearer(h.adminToken) });
    assert.equal(denied.statusCode, 403, denied.body);

    process.env.ADMIN_EMAILS = 'admin@test.local';
    const allowed = await h.app.inject({ method: 'GET', url: '/api/v1/admin/analytics', headers: bearer(h.adminToken) });
    assert.equal(allowed.statusCode, 200, allowed.body);

    process.env.ADMIN_EMAILS = 'ADMIN@TEST.LOCAL';
    const caseInsensitive = await h.app.inject({ method: 'GET', url: '/api/v1/admin/analytics', headers: bearer(h.adminToken) });
    assert.equal(caseInsensitive.statusCode, 200);

    delete process.env.ADMIN_EMAILS;
    const unrestricted = await h.app.inject({ method: 'GET', url: '/api/v1/admin/analytics', headers: bearer(h.adminToken) });
    assert.equal(unrestricted.statusCode, 200);
  } finally {
    if (previous === undefined) delete process.env.ADMIN_EMAILS; else process.env.ADMIN_EMAILS = previous;
    await h.close();
  }
});

test('private media and private profile fields are protected; suspension blocks sessions', async () => {
  const h = await makeHarness();
  try {
    const a = await registerUser(h, 'nora');
    const b = await registerUser(h, 'omar');
    const media = await h.services.scoring.uploadMedia(a.user.id, {
      buffer: Buffer.from('89504e470d0a1a0a', 'hex'), mimeType: 'image/png', filename: 'test.png',
    }, 10_000_000);
    const owner = await h.app.inject({ method: 'GET', url: `/api/v1/media/${media.id}`, headers: bearer(a.session.accessToken) });
    assert.equal(owner.statusCode, 200);
    const intruder = await h.app.inject({ method: 'GET', url: `/api/v1/media/${media.id}`, headers: bearer(b.session.accessToken) });
    assert.equal(intruder.statusCode, 403);

    const profile = await h.app.inject({ method: 'GET', url: '/api/v1/users/nora' });
    assert.equal(profile.statusCode, 200);
    assert.ok(!('email' in profile.json().data.profile), 'Private email leaked on public profile');
    const serialized = JSON.stringify(profile.json().data.profile).toLowerCase();
    assert.ok(!serialized.includes('password'));
    assert.ok(!serialized.includes('email'));

    const suspended = await h.app.inject({ method: 'POST', url: `/api/v1/admin/users/${a.user.id}/status`,
      headers: bearer(h.adminToken), payload: { status: 'suspended', reason: 'Automated test' } });
    assert.equal(suspended.statusCode, 200);
    const blocked = await h.app.inject({ method: 'GET', url: '/api/v1/me', headers: bearer(a.session.accessToken) });
    assert.equal(blocked.statusCode, 401);

    const restored = await h.app.inject({ method: 'POST', url: `/api/v1/admin/users/${a.user.id}/status`,
      headers: bearer(h.adminToken), payload: { status: 'active', reason: 'Automated test' } });
    assert.equal(restored.statusCode, 200);
    const unblocked = await h.app.inject({ method: 'GET', url: '/api/v1/me', headers: bearer(a.session.accessToken) });
    assert.equal(unblocked.statusCode, 200);
  } finally { await h.close(); }
});

test('health and readiness do not require authentication', async () => {
  const h = await makeHarness();
  try {
    const health = await h.app.inject({ method: 'GET', url: '/health' });
    assert.equal(health.statusCode, 200);
    assert.equal(health.json().status, 'ok');
    const ready = await h.app.inject({ method: 'GET', url: '/ready' });
    assert.equal(ready.statusCode, 200);
    assert.equal(ready.json().ready, true);
  } finally { await h.close(); }
});

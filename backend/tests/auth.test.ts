import test from 'node:test';
import assert from 'node:assert/strict';
import { makeHarness, registerUser, bearer } from './helpers.js';

test('registration validates input and prevents duplicate identities', async () => {
  const h = await makeHarness();
  try {
    const user = await registerUser(h, 'player_one');
    assert.equal(user.user.role, 'user');
    assert.ok(user.session.accessToken && user.session.refreshToken);

    const duplicate = await h.app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: {
      username: 'player_two', email: 'player_one@test.local', password: 'User-Password-12345',
    } });
    assert.equal(duplicate.statusCode, 409);

    const reserved = await h.app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: {
      username: 'admin', email: 'other@test.local', password: 'User-Password-12345',
    } });
    assert.equal(reserved.statusCode, 409);

    const weak = await h.app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: {
      username: 'ab', email: 'bad', password: 'short',
    } });
    assert.equal(weak.statusCode, 400);
  } finally { await h.close(); }
});

test('login, refresh rotation and logout work; bad credentials fail', async () => {
  const h = await makeHarness();
  try {
    await registerUser(h, 'player_two');
    const bad = await h.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: {
      emailOrUsername: 'player_two', password: 'wrong-password',
    } });
    assert.equal(bad.statusCode, 401);

    const login = await h.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: {
      emailOrUsername: 'player_two@test.local', password: 'User-Password-12345',
    } });
    assert.equal(login.statusCode, 200);
    const session = login.json().data.session;

    const refreshed = await h.app.inject({ method: 'POST', url: '/api/v1/auth/refresh', payload: { refreshToken: session.refreshToken } });
    assert.equal(refreshed.statusCode, 200);
    assert.notEqual(refreshed.json().data.session.refreshToken, session.refreshToken);

    const replay = await h.app.inject({ method: 'POST', url: '/api/v1/auth/refresh', payload: { refreshToken: session.refreshToken } });
    assert.equal(replay.statusCode, 401);

    const logout = await h.app.inject({ method: 'POST', url: '/api/v1/auth/logout', headers: bearer(refreshed.json().data.session.accessToken),
      payload: { refreshToken: refreshed.json().data.session.refreshToken } });
    assert.equal(logout.statusCode, 200);
    const afterLogout = await h.app.inject({ method: 'POST', url: '/api/v1/auth/refresh', payload: { refreshToken: refreshed.json().data.session.refreshToken } });
    assert.equal(afterLogout.statusCode, 401);
  } finally { await h.close(); }
});

test('password change verifies the current password, revokes sessions and rotates credentials', async () => {
  const h = await makeHarness();
  try {
    const u = await registerUser(h, 'pwd_user');
    const wrong = await h.app.inject({ method: 'POST', url: '/api/v1/auth/change-password', headers: bearer(u.session.accessToken),
      payload: { currentPassword: 'not-the-password', newPassword: 'Brand-New-Password-1' } });
    assert.equal(wrong.statusCode, 401);

    const ok = await h.app.inject({ method: 'POST', url: '/api/v1/auth/change-password', headers: bearer(u.session.accessToken),
      payload: { currentPassword: 'User-Password-12345', newPassword: 'Brand-New-Password-1' } });
    assert.equal(ok.statusCode, 200, ok.body);
    assert.equal(ok.json().data.sessionsRevoked, true);

    const oldRefresh = await h.app.inject({ method: 'POST', url: '/api/v1/auth/refresh', payload: { refreshToken: u.session.refreshToken } });
    assert.equal(oldRefresh.statusCode, 401, 'Previous session must be revoked');

    const oldLogin = await h.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { emailOrUsername: 'pwd_user', password: 'User-Password-12345' } });
    assert.equal(oldLogin.statusCode, 401);
    const newLogin = await h.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { emailOrUsername: 'pwd_user', password: 'Brand-New-Password-1' } });
    assert.equal(newLogin.statusCode, 200);

    const short = await h.app.inject({ method: 'POST', url: '/api/v1/auth/change-password', headers: bearer(newLogin.json().data.session.accessToken),
      payload: { currentPassword: 'Brand-New-Password-1', newPassword: 'short' } });
    assert.equal(short.statusCode, 400);
  } finally { await h.close(); }
});

test('only an administrator can reset another user password, and the reset is audited', async () => {
  const h = await makeHarness();
  try {
    const victim = await registerUser(h, 'victim_user');
    const other = await registerUser(h, 'other_user');

    const denied = await h.app.inject({ method: 'POST', url: `/api/v1/admin/users/${victim.user.id}/reset-password`,
      headers: bearer(other.session.accessToken), payload: { newPassword: 'Hijacked-Password-1' } });
    assert.equal(denied.statusCode, 403);

    const reset = await h.app.inject({ method: 'POST', url: `/api/v1/admin/users/${victim.user.id}/reset-password`,
      headers: bearer(h.adminToken), payload: { newPassword: 'Owner-Set-Password-1' } });
    assert.equal(reset.statusCode, 200, reset.body);

    const oldSession = await h.app.inject({ method: 'POST', url: '/api/v1/auth/refresh', payload: { refreshToken: victim.session.refreshToken } });
    assert.equal(oldSession.statusCode, 401);
    const login = await h.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { emailOrUsername: 'victim_user', password: 'Owner-Set-Password-1' } });
    assert.equal(login.statusCode, 200);

    const audit = await h.services.db.query<any>("SELECT action FROM admin_audit_log WHERE target_id=$1 AND action='reset_user_password'", [victim.user.id]);
    assert.equal(audit.rows.length, 1);
  } finally { await h.close(); }
});

test('protected routes reject missing and forged tokens', async () => {
  const h = await makeHarness();
  try {
    const unauth = await h.app.inject({ method: 'GET', url: '/api/v1/challenges' });
    assert.equal(unauth.statusCode, 401);
    const forged = await h.app.inject({ method: 'GET', url: '/api/v1/me', headers: bearer('not-a-jwt') });
    assert.equal(forged.statusCode, 401);
  } finally { await h.close(); }
});

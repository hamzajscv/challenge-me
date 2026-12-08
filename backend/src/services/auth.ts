import crypto from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { config } from '../config.js';
import type { Db } from '../db/index.js';
import { badRequest, conflict, notFound, unauthorized } from '../domain/errors.js';

const secret = new TextEncoder().encode(config.jwtSecret);

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  displayName: string;
  role: 'user' | 'admin';
  status: string;
  avatarUrl: string | null;
  createdAt: string;
}

export function toAuthUser(row: any): AuthUser {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    status: row.status,
    avatarUrl: row.avatar_url ?? null,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
  };
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (err, key) => (err ? reject(err) : resolve(key as Buffer)));
  });
  return `scrypt$32768$8$1$${salt}$${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, n, r, p, salt, expected] = parts;
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, Buffer.from(expected, 'hex').length, {
      N: Number(n), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024,
    }, (err, key) => (err ? reject(err) : resolve(key as Buffer)));
  });
  const a = derived;
  const b = Buffer.from(expected, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createAuthService(db: Db) {
  async function signAccessToken(user: AuthUser): Promise<string> {
    return new SignJWT({ role: user.role, displayName: user.displayName })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(user.id)
      .setIssuedAt()
      .setIssuer('challenge-me')
      .setAudience('challenge-me-android')
      .setExpirationTime(`${config.accessTokenTtlSeconds}s`)
      .sign(secret);
  }

  async function verifyAccessToken(token: string): Promise<{ userId: string; role: string }> {
    try {
      const { payload } = await jwtVerify(token, secret, { issuer: 'challenge-me', audience: 'challenge-me-android' });
      if (payload.type === 'refresh' || !payload.sub) throw new Error('wrong token type');
      return { userId: payload.sub, role: String(payload.role ?? 'user') };
    } catch {
      throw unauthorized('Session expired or invalid');
    }
  }

  async function issueSession(user: AuthUser) {
    const accessToken = await signAccessToken(user);
    const refreshToken = crypto.randomBytes(48).toString('base64url');
    await db.query(
      `INSERT INTO refresh_tokens(user_id, token_hash, expires_at) VALUES ($1,$2, now() + ($3 || ' seconds')::interval)`,
      [user.id, hashToken(refreshToken), String(config.refreshTokenTtlSeconds)],
    );
    return { accessToken, refreshToken, expiresIn: config.accessTokenTtlSeconds, tokenType: 'Bearer' };
  }

  async function register(input: { username: string; email: string; password: string; displayName?: string }) {
    const username = input.username.trim();
    const email = input.email.trim();
    if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) {
      throw badRequest('Username must be 3-24 characters: letters, numbers and underscore only');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw badRequest('Invalid email address');
    if (input.password.length < 10) throw badRequest('Password must be at least 10 characters');
    const reserved = ['admin', 'elvik', 'challenge', 'support', 'moderator', 'official', 'root'];
    if (reserved.includes(username.toLowerCase())) throw conflict('This username is reserved');
    const passwordHash = await hashPassword(input.password);
    try {
      const { rows } = await db.query<any>(
        `INSERT INTO users(username, username_lower, email, email_lower, display_name, password_hash)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
        [username, username.toLowerCase(), email, email.toLowerCase(), (input.displayName || username).trim(), passwordHash],
      );
      const user = toAuthUser(rows[0]);
      await db.query('INSERT INTO notification_preferences(user_id) VALUES ($1) ON CONFLICT DO NOTHING', [user.id]);
      return { user, session: await issueSession(user) };
    } catch (e: any) {
      if (String(e?.message).includes('username_lower') || String(e?.message).includes('email_lower')) {
        throw conflict('Username or email is already registered');
      }
      throw e;
    }
  }

  async function authenticate(emailOrUsername: string, password: string): Promise<AuthUser> {
    const key = emailOrUsername.trim().toLowerCase();
    const { rows } = await db.query<any>(
      'SELECT * FROM users WHERE username_lower = $1 OR email_lower = $1', [key],
    );
    const row = rows[0];
    // Always run a hash comparison to avoid user enumeration by timing.
    const valid = row ? await verifyPassword(password, row.password_hash) : await verifyPassword(password, await hashPassword('dummy-password-123'));
    if (!row || !valid) throw unauthorized('Invalid credentials');
    if (row.status !== 'active') throw unauthorized('Account is not active');
    return toAuthUser(row);
  }

  async function login(emailOrUsername: string, password: string) {
    const user = await authenticate(emailOrUsername, password);
    await db.query('UPDATE users SET last_active_at = now() WHERE id = $1', [user.id]);
    return { user, session: await issueSession(user) };
  }

  async function refresh(refreshToken: string) {
    const { rows } = await db.query<any>(
      `SELECT r.id AS token_id, r.user_id, u.* FROM refresh_tokens r JOIN users u ON u.id = r.user_id
       WHERE r.token_hash = $1 AND r.revoked_at IS NULL AND r.expires_at > now()`,
      [hashToken(refreshToken)],
    );
    if (!rows[0]) throw unauthorized('Refresh token is invalid or expired');
    const row = rows[0];
    if (row.status !== 'active') throw unauthorized('Account is not active');
    await db.query('UPDATE refresh_tokens SET revoked_at = now() WHERE id = $1', [rows[0].token_id]);
    const user = toAuthUser(row);
    return { user, session: await issueSession(user) };
  }

  async function logout(refreshToken?: string) {
    if (refreshToken) await db.query('UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1', [hashToken(refreshToken)]);
  }

  async function getUserById(id: string): Promise<AuthUser> {
    const { rows } = await db.query<any>('SELECT * FROM users WHERE id = $1', [id]);
    if (!rows[0]) throw unauthorized('User not found');
    return toAuthUser(rows[0]);
  }

  async function changePassword(userId: string, currentPassword: string, newPassword: string) {
    if (newPassword.length < 10) throw badRequest('New password must be at least 10 characters');
    const { rows } = await db.query<any>('SELECT password_hash FROM users WHERE id = $1', [userId]);
    if (!rows[0]) throw unauthorized('User not found');
    if (!(await verifyPassword(currentPassword, rows[0].password_hash))) {
      throw unauthorized('Current password is incorrect');
    }
    if (await verifyPassword(newPassword, rows[0].password_hash)) {
      throw badRequest('New password must differ from the current password');
    }
    const hash = await hashPassword(newPassword);
    await db.query('UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1', [userId, hash]);
    // Revoke every session: the client must sign in again with the new password.
    await db.query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
    return { changed: true, sessionsRevoked: true };
  }

  /** Owner-initiated reset for users who lost access. Audited by the caller route. */
  async function adminResetPassword(targetUserId: string, newPassword: string) {
    if (newPassword.length < 10) throw badRequest('New password must be at least 10 characters');
    const hash = await hashPassword(newPassword);
    const { rows } = await db.query<any>(
      'UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1 RETURNING id, username',
      [targetUserId, hash],
    );
    if (!rows[0]) throw notFound('User not found');
    await db.query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [targetUserId]);
    return { reset: true, username: rows[0].username };
  }

  async function createAdmin(email: string, password: string, displayName: string): Promise<AuthUser> {
    const passwordHash = await hashPassword(password);
    const { rows } = await db.query<any>(
      `INSERT INTO users(username, username_lower, email, email_lower, display_name, password_hash, role)
       VALUES ($1,$2,$3,$4,$5,$6,'admin')
       ON CONFLICT (email_lower) DO UPDATE SET role = 'admin', password_hash = EXCLUDED.password_hash
       RETURNING *`,
      ['owner', 'owner', email, email.toLowerCase(), displayName, passwordHash],
    );
    await db.query('INSERT INTO notification_preferences(user_id) VALUES ($1) ON CONFLICT DO NOTHING', [rows[0].id]);
    return toAuthUser(rows[0]);
  }

  return {
    signAccessToken, verifyAccessToken, issueSession, register, login, refresh, logout, getUserById,
    createAdmin, changePassword, adminResetPassword,
  };
}

export type AuthService = ReturnType<typeof createAuthService>;

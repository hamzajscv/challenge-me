import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const ROOT = path.resolve(import.meta.dirname, '..');
export const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, '.data');
fs.mkdirSync(DATA_DIR, { recursive: true });

function persistedSecret(name: string): string {
  const file = path.join(DATA_DIR, name);
  if (fs.existsSync(file)) {
    const value = fs.readFileSync(file, 'utf8').trim();
    if (value) return value;
  }
  const value = crypto.randomBytes(48).toString('base64url');
  fs.writeFileSync(file, value, { mode: 0o600 });
  return value;
}

const isProduction = process.env.NODE_ENV === 'production';

if (isProduction && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be set in production. Refusing to start with an ephemeral signing key.');
}

export const config = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isProduction,
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST ?? '0.0.0.0',
  publicBaseUrl: process.env.PUBLIC_BASE_URL ?? `http://localhost:${process.env.PORT ?? 3000}`,
  dbDriver: (process.env.DB_DRIVER ?? 'pglite') as 'pglite' | 'postgres',
  databaseUrl: process.env.DATABASE_URL ?? '',
  dataDir: DATA_DIR,
  jwtSecret: process.env.JWT_SECRET ?? persistedSecret('dev-jwt-secret'),
  accessTokenTtlSeconds: 15 * 60,
  refreshTokenTtlSeconds: 30 * 24 * 60 * 60,
  corsOrigins: (process.env.CORS_ORIGINS ?? '*').split(',').map((s) => s.trim()),
  mediaDir: path.join(DATA_DIR, 'media'),
  maxUploadBytes: Number(process.env.MAX_UPLOAD_BYTES ?? 12 * 1024 * 1024),
  adminEmail: process.env.ADMIN_EMAIL ?? '',
  adminPassword: process.env.ADMIN_PASSWORD ?? '',
  adminDisplayName: process.env.ADMIN_DISPLAY_NAME ?? 'Platform Owner',
  seedOnStart: process.env.SEED_ON_START !== 'false',
  logSecrets: false,
};
fs.mkdirSync(config.mediaDir, { recursive: true });

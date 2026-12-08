import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { config, ROOT } from '../config.js';

export interface QueryResult<T = any> {
  rows: T[];
  rowCount: number;
}

export interface Db {
  readonly kind: 'pglite' | 'postgres';
  query<T = any>(sql: string, params?: unknown[]): Promise<QueryResult<T>>;
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

class PgliteDb implements Db {
  readonly kind = 'pglite' as const;
  constructor(private readonly pg: PGlite) {}
  async query<T = any>(sql: string, params: unknown[] = []): Promise<QueryResult<T>> {
    const result = await this.pg.query<T>(sql, params as any[]);
    return { rows: result.rows, rowCount: result.affectedRows ?? result.rows.length };
  }
  async exec(sql: string): Promise<void> {
    await this.pg.exec(sql);
  }
  async transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
    return this.pg.transaction(async (tx) => fn(new PgliteDb(tx as unknown as PGlite)));
  }
  async close(): Promise<void> {
    await this.pg.close();
  }
}

class PostgresDb implements Db {
  readonly kind = 'postgres' as const;
  constructor(private readonly pool: pg.Pool) {}
  async query<T = any>(sql: string, params: unknown[] = []): Promise<QueryResult<T>> {
    const result = await this.pool.query<T>(sql, params);
    return { rows: result.rows, rowCount: result.rowCount ?? result.rows.length };
  }
  async exec(sql: string): Promise<void> {
    await this.pool.query(sql);
  }
  async transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    const tx: Db = {
      kind: 'postgres',
      query: async (sql, params = []) => {
        const r = await client.query(sql, params);
        return { rows: r.rows, rowCount: r.rowCount ?? r.rows.length };
      },
      exec: async (sql) => { await client.query(sql); },
      transaction: async (inner) => inner(tx),
      close: async () => {},
    };
    try {
      await client.query('BEGIN');
      const value = await fn(tx);
      await client.query('COMMIT');
      return value;
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }
  async close(): Promise<void> {
    await this.pool.end();
  }
}

export function createPgliteDb(dataDir: string | ':memory:' = ':memory:'): Db {
  const target = dataDir === ':memory:' ? undefined : path.resolve(dataDir);
  if (target) fs.mkdirSync(target, { recursive: true });
  return new PgliteDb(target ? new PGlite(target) : new PGlite());
}

export async function createDb(): Promise<Db> {
  if (config.dbDriver === 'postgres') {
    if (!config.databaseUrl) throw new Error('DATABASE_URL is required when DB_DRIVER=postgres');
    const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10 });
    await pool.query('SELECT 1');
    return new PostgresDb(pool);
  }
  return createPgliteDb(config.dataDir + '/db');
}

export async function migrate(db: Db): Promise<void> {
  const sql = fs.readFileSync(path.join(ROOT, 'migrations', '001_init.sql'), 'utf8');
  await db.exec(sql);
}

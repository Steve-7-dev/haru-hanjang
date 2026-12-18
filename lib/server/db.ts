import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';

const databaseUrl = process.env.DATABASE_URL?.trim() ?? '';
let pool: pg.Pool | undefined;
let local: Promise<PGlite> | undefined;

export type SqlQuery = <T = Record<string, unknown>>(
  text: string,
  params?: unknown[],
) => Promise<T[]>;

async function getLocal(): Promise<PGlite> {
  local ??= startLocal().catch((error: unknown) => {
    local = undefined;
    throw error;
  });
  return local;
}

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  if (databaseUrl !== '') {
    pool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
    return (await pool.query(text, params)).rows as T[];
  }
  return (await (await getLocal()).query<T>(text, params)).rows;
}

type TxClient = {
  query: <T>(text: string, params?: unknown[]) => Promise<{ rows: T[] }>;
};

export async function withTransaction<T>(fn: (query: SqlQuery) => Promise<T>): Promise<T> {
  if (databaseUrl !== '') {
    pool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
    const client = await pool.connect();
    const query: SqlQuery = async (text, params = []) =>
      (await client.query(text, params)).rows as never;
    try {
      await client.query('BEGIN');
      const result = await fn(query);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
  const db = await getLocal();
  return db.transaction(async (tx: TxClient) => {
    const query: SqlQuery = async <T,>(text: string, params: unknown[] = []) =>
      (await tx.query<T>(text, params)).rows;
    return fn(query);
  });
}

async function startLocal(): Promise<PGlite> {
  const db = new PGlite();
  const dir = path.join(process.cwd(), 'migrations');
  const files = (await readdir(dir).catch(() => [] as string[]))
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const file of files) {
    await db.exec(await readFile(path.join(dir, file), 'utf8'));
  }
  return db;
}

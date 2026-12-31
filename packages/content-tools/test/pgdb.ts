import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import pg from 'pg';
import type { ContentDb, Filter, Row } from '../src/db.ts';

const MIGRATIONS = join(import.meta.dirname, '../../engine/supabase/migrations');

// Dates come back as plain text so tests compare what the tools would see from Supabase.
pg.types.setTypeParser(1082, (v) => v);

const id = (name: string) => `"${name.replace(/"/g, '""')}"`;

// Supabase sends arrays and objects as JSON; the pg driver would send arrays as Postgres arrays.
const toParam = (value: unknown) => (value !== null && typeof value === 'object' && !(value instanceof Date) ? JSON.stringify(value) : value);

/** ContentDb over a direct Postgres connection, so tests run the real migration and its rules. */
export class PgDb implements ContentDb {
  constructor(readonly pool: pg.Pool) {}

  private where(filter: Filter, values: unknown[]): string {
    const parts = Object.entries(filter).map(([column, value]) => {
      values.push(value);
      return Array.isArray(value) ? `${id(column)}::text = any($${values.length})` : `${id(column)}::text = $${values.length}::text`;
    });
    return parts.length ? `where ${parts.join(' and ')}` : '';
  }

  async select(table: string, filter: Filter = {}): Promise<Row[]> {
    const values: unknown[] = [];
    return (await this.pool.query(`select * from public.${id(table)} ${this.where(filter, values)}`, values)).rows;
  }

  private async write(table: string, rows: Row[], conflict: string, onConflict: 'update' | 'nothing'): Promise<Row[]> {
    const out: Row[] = [];
    for (const row of rows) {
      const columns = Object.keys(row);
      const values = columns.map((c) => toParam(row[c]));
      const keys = conflict.split(',');
      const updates = columns.filter((c) => !keys.includes(c)).map((c) => `${id(c)} = excluded.${id(c)}`);
      const action = onConflict === 'update' && updates.length ? `do update set ${updates.join(', ')}` : 'do nothing';
      const result = await this.pool.query(
        `insert into public.${id(table)} (${columns.map(id).join(', ')}) values (${columns.map((_, i) => `$${i + 1}`).join(', ')})
         on conflict (${keys.map(id).join(', ')}) ${action} returning *`,
        values,
      );
      out.push(...result.rows);
    }
    return out;
  }

  upsert(table: string, rows: Row[], conflict: string): Promise<Row[]> {
    return this.write(table, rows, conflict, 'update');
  }

  async insertMissing(table: string, rows: Row[], conflict: string): Promise<void> {
    await this.write(table, rows, conflict, 'nothing');
  }

  async update(table: string, filter: Filter, patch: Row): Promise<Row[]> {
    const columns = Object.keys(patch);
    const values: unknown[] = columns.map((c) => toParam(patch[c]));
    const sets = columns.map((c, i) => `${id(c)} = $${i + 1}`).join(', ');
    return (await this.pool.query(`update public.${id(table)} set ${sets} ${this.where(filter, values)} returning *`, values)).rows;
  }

  async remove(table: string, filter: Filter): Promise<void> {
    const values: unknown[] = [];
    await this.pool.query(`delete from public.${id(table)} ${this.where(filter, values)}`, values);
  }
}

/** Creates a throwaway database with the real migrations applied. */
export async function createTestDatabase(adminUrl: string): Promise<{ db: PgDb; pool: pg.Pool; drop: () => Promise<void> }> {
  const name = `ps_test_${process.pid}_${Date.now()}`;
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  // Test files run side by side, and Postgres refuses to copy its template while another copy is in progress.
  for (let attempt = 1; ; attempt++) {
    try {
      await admin.query(`create database ${name}`);
      break;
    } catch (error) {
      if (attempt >= 10 || !/being accessed by other users/.test((error as Error).message)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 200 * attempt));
    }
  }
  const url = new URL(adminUrl);
  url.pathname = `/${name}`;
  const pool = new pg.Pool({ connectionString: url.toString() });
  // Dropping the database at the end closes any connection still open; that is expected, not a failure.
  pool.on('error', () => {});
  await pool.query(await readFile(join(import.meta.dirname, 'supabase-standin.sql'), 'utf8'));
  for (const file of (await readdir(MIGRATIONS)).sort()) {
    await pool.query(await readFile(join(MIGRATIONS, file), 'utf8'));
  }
  return {
    db: new PgDb(pool),
    pool,
    drop: async () => {
      await pool.end();
      await admin.query(`drop database ${name} with (force)`);
      await admin.end();
    },
  };
}

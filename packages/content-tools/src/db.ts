import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type Row = Record<string, unknown>;
export type Filter = Record<string, string | number | boolean | readonly string[]>;

/**
 * The few database operations the content tools need. Supabase in real use;
 * tests use a direct Postgres version so the real migration and its rules are exercised.
 */
export interface ContentDb {
  select(table: string, filter?: Filter): Promise<Row[]>;
  /** Insert, or update the row that already has the same conflict key. Returns the stored rows. */
  upsert(table: string, rows: Row[], conflict: string): Promise<Row[]>;
  /** Insert rows that are not there yet; leave existing ones alone. */
  insertMissing(table: string, rows: Row[], conflict: string): Promise<void>;
  update(table: string, filter: Filter, patch: Row): Promise<Row[]>;
  remove(table: string, filter: Filter): Promise<void>;
}

export class SupabaseDb implements ContentDb {
  private readonly client: SupabaseClient;

  constructor(url: string, secretKey: string) {
    this.client = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
  }

  async select(table: string, filter: Filter = {}): Promise<Row[]> {
    let query = this.client.from(table).select('*');
    for (const [column, value] of Object.entries(filter)) {
      query = Array.isArray(value) ? query.in(column, value as string[]) : query.eq(column, value as string);
    }
    const { data, error } = await query;
    if (error) throw new Error(`${table}: ${error.message}`);
    return data as Row[];
  }

  async upsert(table: string, rows: Row[], conflict: string): Promise<Row[]> {
    if (rows.length === 0) return [];
    const { data, error } = await this.client.from(table).upsert(rows, { onConflict: conflict }).select();
    if (error) throw new Error(`${table}: ${error.message}`);
    return data as Row[];
  }

  async insertMissing(table: string, rows: Row[], conflict: string): Promise<void> {
    if (rows.length === 0) return;
    const { error } = await this.client.from(table).upsert(rows, { onConflict: conflict, ignoreDuplicates: true });
    if (error) throw new Error(`${table}: ${error.message}`);
  }

  async update(table: string, filter: Filter, patch: Row): Promise<Row[]> {
    const { data, error } = await this.client.from(table).update(patch).match(filter).select();
    if (error) throw new Error(`${table}: ${error.message}`);
    return data as Row[];
  }

  async remove(table: string, filter: Filter): Promise<void> {
    const { error } = await this.client.from(table).delete().match(filter);
    if (error) throw new Error(`${table}: ${error.message}`);
  }
}

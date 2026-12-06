import { getSupabase } from './supabase';

export type Row = Record<string, unknown>;
export interface Filter { eq?: Row; gte?: Row; lte?: Row; in?: Record<string, unknown[]> }

/** Puerto mínimo sobre Supabase para poder probar los repositorios con un falso. */
export interface DbPort {
  select(table: string, filter?: Filter): Promise<Row[]>;
  upsert(table: string, row: Row, onConflict?: string): Promise<Row>;
  insert(table: string, rows: Row[]): Promise<void>;
  remove(table: string, match: Row): Promise<void>;
  /** Función SQL: se ejecuta como una sola transacción. */
  rpc(fn: string, args: Row): Promise<Row>;
}

const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message); };

export const supabaseDb: DbPort = {
  async select(table, f = {}) {
    let q = getSupabase().from(table).select('*');
    for (const [k, v] of Object.entries(f.eq ?? {})) q = q.eq(k, v);
    for (const [k, v] of Object.entries(f.gte ?? {})) q = q.gte(k, v);
    for (const [k, v] of Object.entries(f.lte ?? {})) q = q.lte(k, v);
    for (const [k, v] of Object.entries(f.in ?? {})) q = q.in(k, v);
    const { data, error } = await q; fail(error); return data ?? [];
  },
  async upsert(table, row, onConflict) {
    const { data, error } = await getSupabase().from(table).upsert(row, onConflict ? { onConflict } : undefined).select().single();
    fail(error); return data as Row;
  },
  async insert(table, rows) {
    if (!rows.length) return;
    const { error } = await getSupabase().from(table).insert(rows); fail(error);
  },
  async remove(table, match) {
    let q = getSupabase().from(table).delete();
    for (const [k, v] of Object.entries(match)) q = q.eq(k, v);
    const { error } = await q; fail(error);
  },
  async rpc(fn, args) {
    const { data, error } = await getSupabase().rpc(fn, args);
    fail(error); return (data ?? {}) as Row;
  },
};

import { shiftDay } from '@domain/week.ts';
import type { Activity } from '@domain/activities.ts';
import type { Supplement } from '@domain/supplements.ts';
import { supabaseDb, type DbPort, type Row } from './db';
import { enqueue, flush, type QueuedOp } from './offlineQueue';
import { loadWeek, saveWeek, loadTemplate, saveTemplate, generateWeek } from './weekRepo';
import { loadHoyRaw, acceptMove, addDrink, weekStartOf } from './hoyRepo';
import { format } from 'date-fns';
import type { SemanaDeps, MeTime } from '../semana/SemanaScreen';
import type { HoySource } from '../hoy/HoyContainer';
import type { AjustesDeps, Person, Settings } from '../ajustes/AjustesScreen';
import { pushState, subscribe } from '../push/subscribe';
import { getSupabase } from './supabase';

/** Envía una operación de la cola sin conexión. */
export async function sendOp(op: QueuedOp, db: DbPort = supabaseDb): Promise<void> {
  if (op.table === 'water_log') await db.upsert('water_log', op.row, 'client_id');
  else await db.insert(op.table, [op.row]);
}

export const meTimeRepo = (db: DbPort = supabaseDb) => ({
  async loadMeTime(weekStart: string): Promise<MeTime[]> {
    const rows = await db.select('me_time', { gte: { day: weekStart }, lte: { day: shiftDay(weekStart, 6) } });
    return rows.map(r => ({ id: String(r.id), day: String(r.day), start: String(r.start_at).slice(0, 5), label: String(r.label) }));
  },
  async saveMeTime(weekStart: string, items: MeTime[]): Promise<void> {
    // Una transacción (función SQL save_me_time): o se guarda todo o nada.
    await db.rpc('save_me_time', { p_week_start: weekStart, p_items: items.map(m => ({ day: m.day, start_at: m.start, label: m.label })) });
  },
});

export const ajustesRepo = (db: DbPort = supabaseDb): Omit<AjustesDeps, 'pushState' | 'subscribe'> => ({
  async loadSettings() {
    const rows = await db.select('settings');
    return (rows[0] as unknown as Settings | undefined) ?? null;
  },
  async saveSettings(s) { await db.upsert('settings', s as unknown as Row, 'user_id'); },
  async loadPersons() { return (await db.select('person')) as unknown as Person[]; },
  async addPerson(p) {
    const r = await db.upsert('person', p);
    return { id: String(r.id), name: String(r.name), every_days: Number(r.every_days) };
  },
  async removePerson(id) { await db.remove('person', { id }); },
  async loadSupplements() { return (await db.select('supplement')) as unknown as Supplement[]; },
  async addSupplement(x) { return (await db.upsert('supplement', x)) as unknown as Supplement; },
  async removeSupplement(id) { await db.remove('supplement', { id }); },
  loadTemplate: () => loadTemplate(db),
  saveTemplate: (t: Record<number, Activity[]>) => saveTemplate(t, db),
});

export function liveDeps(db: DbPort = supabaseDb, gen: (weekStart: string) => Promise<{ count: number }> = generateWeek): { semana: SemanaDeps; hoy: HoySource; ajustes: AjustesDeps; send: (op: QueuedOp) => Promise<void> } {
  const send = (op: QueuedOp) => sendOp(op, db);
  return {
    send,
    semana: {
      loadWeek: ws => loadWeek(ws, db),
      loadTemplate: () => loadTemplate(db),
      saveWeek: (ws, acts, ctx) => saveWeek(ws, acts, ctx, db),
      generateWeek: gen,
      ...meTimeRepo(db),
    },
    hoy: {
      loadRaw: day => loadHoyRaw(day, db),
      async acceptMove(raw, m) { await acceptMove(raw, m, db); await gen(weekStartOf(raw.day)); },
      addDrink: (day, id) => addDrink(day, id, send),
      async markContacted(personId) {
        const clientId = crypto.randomUUID();
        await enqueue({ table: 'contact_log', clientId, row: { person_id: personId, at: new Date().toISOString() } });
        if (navigator.onLine) await flush(send);
      },
      async snooze() {
        const { error } = await getSupabase().functions.invoke('snooze', { body: {} });
        if (error) throw new Error(error.message);
      },
    },
    ajustes: {
      ...ajustesRepo(db), pushState, subscribe,
      async regenerate() { await gen(weekStartOf(format(new Date(), 'yyyy-MM-dd'))); },
    },
  };
}

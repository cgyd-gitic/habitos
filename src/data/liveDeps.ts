import { buildFeatures, daysWithData, findInsights } from '@domain/patterns.ts';
import type { PatternsSummary } from '../semana/PatternsCard';
import { shiftDay } from '@domain/week.ts';
import type { Activity } from '@domain/activities.ts';
import type { Supplement } from '@domain/supplements.ts';
import { supabaseDb, type DbPort, type Row } from './db';
import { enqueue, flush, type QueuedOp } from './offlineQueue';
import { loadWeek, saveWeek, loadTemplate, saveTemplate, generateWeek } from './weekRepo';
import { loadHoyRaw, acceptMove, addDrink, addSupplementTaken, weekActs, weekStartOf } from './hoyRepo';
import { weeklyReview, type WeeklyReview } from '@domain/weeklyReview.ts';
import { weightTrend } from '@domain/weightTrend.ts';
import { format } from 'date-fns';
import type { SemanaDeps, MeTime } from '../semana/SemanaScreen';
import type { HoySource } from '../hoy/HoyContainer';
import type { AjustesDeps, Person, Settings } from '../ajustes/AjustesScreen';
import { pushState, subscribe } from '../push/subscribe';
import { getSupabase } from './supabase';

/** Envía una operación de la cola sin conexión. */
export async function sendOp(op: QueuedOp, db: DbPort = supabaseDb): Promise<void> {
  if (op.table === 'water_log' || op.table === 'supplement_log') await db.upsert(op.table, op.row, 'client_id');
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

export const reviewRepo = (db: DbPort = supabaseDb) => ({
  async loadReview(weekStart: string): Promise<WeeklyReview> {
    const weekEnd = shiftDay(weekStart, 6);
    const [week, template, healthDays, workouts, contacts, meTime, supplements, supplementLogs, settings] = await Promise.all([
      loadWeek(weekStart, db), loadTemplate(db),
      db.select('health_daily', { gte: { day: shiftDay(weekStart, -7) }, lte: { day: weekEnd } }),
      db.select('health_workout', { gte: { start_at: `${shiftDay(weekStart, -1)}T00:00:00Z` }, lte: { start_at: `${shiftDay(weekEnd, 1)}T23:59:59Z` } }),
      db.select('contact_log', { gte: { at: `${shiftDay(weekStart, -1)}T00:00:00Z` } }),
      db.select('me_time', { gte: { day: weekStart }, lte: { day: weekEnd } }),
      db.select('supplement'),
      db.select('supplement_log', { gte: { day: weekStart }, lte: { day: weekEnd } }),
      db.select('settings'),
    ]);
    const st = settings[0] ?? {};
    return weeklyReview({
      weekStart, acts: weekActs(weekStart, week, template),
      wake: typeof st.wake_time === 'string' ? st.wake_time.slice(0, 5) : '06:15',
      disconnect: typeof st.disconnect_time === 'string' ? st.disconnect_time.slice(0, 5) : '22:00',
      healthDays: healthDays as { day: string; sleep_min?: number }[],
      workouts: workouts as { start_at: string; end_at: string; type: string }[],
      contacts: contacts as { person_id: string; at: string }[],
      meTime: meTime.map(m => ({ day: String(m.day) })),
      supplements: supplements as unknown as Supplement[],
      supplementLogs: supplementLogs as unknown as { supplement_id: string; day: string }[],
      weight: weightTrend(healthDays as { day: string; weight_kg?: number }[], weekEnd),
    });
  },
});

export const PATTERN_WINDOW_DAYS = 90;

/** Patrones personales: últimos 90 días, recalculados en el dispositivo cada vez. */
export const patternsRepo = (db: DbPort = supabaseDb) => ({
  async loadPatterns(today: string): Promise<PatternsSummary> {
    const from = shiftDay(today, -PATTERN_WINDOW_DAYS + 1);
    const [healthDays, workouts, activities, waterLogs, meTime, settings] = await Promise.all([
      db.select('health_daily', { gte: { day: from }, lte: { day: today } }),
      db.select('health_workout', { gte: { start_at: `${shiftDay(from, -1)}T00:00:00Z` } }),
      db.select('activity', { gte: { day: from }, lte: { day: today } }),
      db.select('water_log', { gte: { day: from }, lte: { day: today } }),
      db.select('me_time', { gte: { day: from }, lte: { day: today } }),
      db.select('settings'),
    ]);
    const weights = (healthDays as { day: string; weight_kg?: number }[]).filter(h => h.weight_kg).sort((a, b) => b.day.localeCompare(a.day));
    const features = buildFeatures({
      from, to: today, weightKg: Number(weights[0]?.weight_kg ?? settings[0]?.fallback_weight_kg ?? 75),
      healthDays: healthDays as never, workouts: workouts as never,
      activities: activities.map(a => ({ day: String(a.day), kind: String(a.kind) })),
      waterLogs: waterLogs as never, meTime: meTime.map(m => ({ day: String(m.day) })),
    });
    return { daysWithData: daysWithData(features), insights: findInsights(features) };
  },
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
      ...reviewRepo(db),
      ...patternsRepo(db),
    },
    hoy: {
      loadRaw: day => loadHoyRaw(day, db),
      async acceptMove(raw, m) { await acceptMove(raw, m, db); await gen(weekStartOf(raw.day)); },
      addDrink: (day, id) => addDrink(day, id, send),
      markSupplement: (day, id) => addSupplementTaken(day, id, send),
      async markContacted(personId) {
        const clientId = crypto.randomUUID();
        await enqueue({ table: 'contact_log', clientId, row: { person_id: personId, at: new Date().toISOString() } });
        if (navigator.onLine) await flush(send);
      },
      async snooze() {
        const { error } = await getSupabase().functions.invoke('snooze', { body: {} });
        if (error) throw new Error(error.message);
      },
      async ask(question) {
        const { data, error } = await getSupabase().functions.invoke('ask-claude', { body: { question } });
        if (error) {
          const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
          throw new Error(body?.error ?? error.message);
        }
        return String(data?.answer ?? '');
      },
    },
    ajustes: {
      ...ajustesRepo(db), pushState, subscribe,
      async regenerate() { await gen(weekStartOf(format(new Date(), 'yyyy-MM-dd'))); },
      async setPassword(pw) {
        const { error } = await getSupabase().auth.updateUser({ password: pw });
        if (error) throw new Error(error.message);
      },
    },
  };
}

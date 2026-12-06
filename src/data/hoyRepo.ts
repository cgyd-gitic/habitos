import { format, startOfWeek, parseISO } from 'date-fns';
import type { Activity } from '@domain/activities.ts';
import { applyBlocks, buildWeek, classifyDay, expandBlocks, shiftDay } from '@domain/week.ts';
import { trainingMinutes, waterTargetMl } from '@domain/notifications.ts';
import { detectMismatches, personsDue, weeklyBalance } from '@domain/today.ts';
import type { HealthDailyRow, HealthWorkoutRow } from '@domain/health.ts';
import type { HoyData } from '../hoy/HoyScreen';
import { loadWeek, loadTemplate, saveWeek, type LoadedWeek } from './weekRepo';
import { supabaseDb, type DbPort } from './db';
import { enqueue, flush } from './offlineQueue';

export interface HoyRaw {
  day: string; week: LoadedWeek; template: Record<number, Activity[]>;
  healthDays: HealthDailyRow[]; workouts: HealthWorkoutRow[]; waterLogs: { day: string; ml: number }[];
  persons: { id: string; name: string; every_days: number }[]; contacts: { person_id: string; at: string }[];
  meTime: { day: string; start: string; label: string }[]; fallbackWeightKg: number;
}

export const weekStartOf = (day: string) => format(startOfWeek(parseISO(day), { weekStartsOn: 1 }), 'yyyy-MM-dd');

export function weekActs(weekStart: string, w: LoadedWeek, template: Record<number, Activity[]>): Activity[] {
  const own = w.plan ? w.activities : buildWeek(weekStart, template, [], {});
  const bd = expandBlocks(w.blocks).filter(b => b.day >= weekStart && b.day <= shiftDay(weekStart, 6));
  return applyBlocks(own.filter(a => !(w.contexts[a.day] && a.kind === 'trabajo')), bd);
}

export function composeHoyData(r: HoyRaw): HoyData {
  const ws = weekStartOf(r.day);
  const acts = weekActs(ws, r.week, r.template);
  const today = acts.filter(a => a.day === r.day).sort((a, b) => (a.start ?? '99').localeCompare(b.start ?? '99'));
  const ctx = r.week.contexts[r.day];
  const yesterday = shiftDay(r.day, -1);
  const sleepRow = r.healthDays.find(h => h.day === r.day && h.sleep_min) ?? r.healthDays.find(h => h.day === yesterday && h.sleep_min);
  const hrvRow = r.healthDays.find(h => h.day === r.day && h.hrv_ms) ?? r.healthDays.find(h => h.day === yesterday && h.hrv_ms);
  const weight = [...r.healthDays].filter(h => h.weight_kg).sort((a, b) => b.day.localeCompare(a.day))[0]?.weight_kg ?? r.fallbackWeightKg;
  return {
    day: r.day, dayType: classifyDay(r.day, today, ctx), ctx, acts: today,
    mismatches: detectMismatches(r.day, today, r.workouts),
    waterMl: r.waterLogs.filter(l => l.day === r.day).reduce((s, l) => s + l.ml, 0),
    targetMl: waterTargetMl(weight, trainingMinutes(today)),
    health: sleepRow || hrvRow ? { sleep_min: sleepRow?.sleep_min, hrv_ms: hrvRow?.hrv_ms } : null,
    persons: personsDue(r.persons, r.contacts, r.day),
    meTime: r.meTime.filter(m => m.day === r.day).map(m => ({ start: m.start.slice(0, 5), label: m.label })),
    balance: weeklyBalance(acts, r.workouts.filter(w => w.start_at.slice(0, 10) >= ws), r.meTime.filter(m => m.day >= ws)),
  };
}

export async function loadHoyRaw(day: string, db: DbPort = supabaseDb): Promise<HoyRaw> {
  const ws = weekStartOf(day);
  const [week, template, healthDays, workouts, waterLogs, persons, contacts, meTime, settings] = await Promise.all([
    loadWeek(ws, db), loadTemplate(db),
    db.select('health_daily', { gte: { day: shiftDay(day, -60) } }),
    db.select('health_workout', { gte: { start_at: `${ws}T00:00:00Z` } }),
    db.select('water_log', { eq: { day } }),
    db.select('person'), db.select('contact_log'),
    db.select('me_time', { gte: { day: ws }, lte: { day: shiftDay(ws, 6) } }),
    db.select('settings'),
  ]);
  return {
    day, week, template, healthDays: healthDays as unknown as HealthDailyRow[], workouts: workouts as unknown as HealthWorkoutRow[],
    waterLogs: waterLogs as { day: string; ml: number }[], persons: persons as HoyRaw['persons'], contacts: contacts as HoyRaw['contacts'],
    meTime: meTime as HoyRaw['meTime'], fallbackWeightKg: Number(settings[0]?.fallback_weight_kg ?? 75),
  };
}

/** Acepta mover un entreno a la hora real que registró Salud (siempre tras confirmación del usuario). */
export async function acceptMove(raw: HoyRaw, m: import('@domain/today.ts').Mismatch, db: DbPort = supabaseDb) {
  const ws = weekStartOf(raw.day);
  const own = raw.week.plan ? raw.week.activities : buildWeek(ws, raw.template, [], {});
  const ownBlocks = raw.week.blocks.filter(b => b.day >= ws && b.day <= shiftDay(ws, 6));
  const t = new Date(m.workout.start_at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });
  const e = new Date(m.workout.end_at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });
  const next = m.kind === 'moved'
    ? own.map(a => (a.id === m.activityId ? { ...a, start: t, end: e, optional: false } : a))
    : [...own, { id: crypto.randomUUID(), day: raw.day, kind: 'entreno_libre' as const, start: t, end: e, optional: false, details: { fromHealth: true } }];
  await saveWeek(ws, [...next, ...ownBlocks], raw.week.contexts, db);
}

export async function addWater(day: string, ml: number, send: (op: Parameters<typeof enqueue>[0]) => Promise<void>) {
  const clientId = crypto.randomUUID();
  await enqueue({ table: 'water_log', clientId, row: { day, ml, logged_at: new Date().toISOString(), client_id: clientId } });
  if (navigator.onLine) await flush(send);
}

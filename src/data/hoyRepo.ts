import { format, startOfWeek, parseISO } from 'date-fns';
import type { Activity } from '@domain/activities.ts';
import { DRINKS, drinkById, hydrationMl } from '@domain/drinks.ts';
import { supplementsForDay, type Supplement } from '@domain/supplements.ts';
import { weightTrend } from '@domain/weightTrend.ts';
import { readiness } from '@domain/patterns.ts';
import { bmrKcal, dailyEnergy } from '@domain/energy.ts';
import { dailySeries, todayActivity, weeklyWeightMeans } from '@domain/healthSeries.ts';
import { buildWeek, classifyDay, composeWeekActs, ownBlocksOf, shiftDay } from '@domain/week.ts';
import { trainingMinutes, waterTargetMl } from '@domain/notifications.ts';
import { detectMismatches, personsDue, weeklyBalance } from '@domain/today.ts';
import type { HealthDailyRow, HealthWorkoutRow } from '@domain/health.ts';
import type { HoyData } from '../hoy/HoyScreen';
import { loadWeek, loadTemplate, saveWeek, type LoadedWeek } from './weekRepo';
import { supabaseDb, type DbPort } from './db';
import { enqueue, flush } from './offlineQueue';

export interface HoyRaw {
  day: string; week: LoadedWeek; template: Record<number, Activity[]>;
  healthDays: HealthDailyRow[]; workouts: HealthWorkoutRow[]; waterLogs: { day: string; ml: number; drink?: string; caffeine_mg?: number }[];
  persons: { id: string; name: string; every_days: number }[]; contacts: { person_id: string; at: string }[];
  meTime: { day: string; start: string; label: string }[]; fallbackWeightKg: number;
  supplements?: Supplement[]; supplementLogs?: { supplement_id: string; day: string }[];
  wake?: string; disconnect?: string;
  profile?: { sex: 'm' | 'f' | null; heightCm: number | null; birthYear: number | null };
}

export const weekStartOf = (day: string) => format(startOfWeek(parseISO(day), { weekStartsOn: 1 }), 'yyyy-MM-dd');

export const weekActs = (weekStart: string, w: LoadedWeek, template: Record<number, Activity[]>): Activity[] =>
  composeWeekActs(weekStart, w.plan ? w.activities : null, template, w.blocks, w.contexts);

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
    waterMl: r.waterLogs.filter(l => l.day === r.day).reduce((s, l) => s + hydrationMl(l.drink ?? 'agua', l.ml), 0),
    caffeineMg: r.waterLogs.filter(l => l.day === r.day).reduce((s, l) => s + (l.caffeine_mg ?? 0), 0),
    targetMl: waterTargetMl(weight, trainingMinutes(today)),
    health: sleepRow || hrvRow ? { sleep_min: sleepRow?.sleep_min, hrv_ms: hrvRow?.hrv_ms } : null,
    persons: personsDue(r.persons, r.contacts, r.day),
    meTime: r.meTime.filter(m => m.day === r.day).map(m => ({ start: m.start.slice(0, 5), label: m.label })),
    supplements: supplementsForDay(r.supplements ?? [], today, r.wake ?? '06:15', r.disconnect ?? '22:00', r.supplementLogs ?? [], r.day),
    weight: weightTrend(r.healthDays, r.day),
    readiness: readiness(r.healthDays, r.day),
    energy: r.profile ? (() => {
      const todayRow = r.healthDays.find(h => h.day === r.day);
      const bmr = bmrKcal({ sex: r.profile.sex, weightKg: weight, heightCm: r.profile.heightCm, age: r.profile.birthYear ? Number(r.day.slice(0, 4)) - r.profile.birthYear : null });
      return dailyEnergy({ bmr, activeKcal: todayRow?.active_kcal, steps: todayRow?.steps, weightKg: weight });
    })() : undefined,
    charts: {
      steps: dailySeries(r.healthDays, r.day, 'steps', 7),
      sleep: dailySeries(r.healthDays, r.day, 'sleep_min', 7),
      rhr: dailySeries(r.healthDays, r.day, 'rhr', 14),
      hrv: dailySeries(r.healthDays, r.day, 'hrv_ms', 14),
      weeklyWeight: weeklyWeightMeans(r.healthDays, r.day, 8),
      activity: todayActivity(r.workouts, r.day),
    },
    balance: weeklyBalance(acts, r.workouts.filter(w => w.start_at.slice(0, 10) >= ws), r.meTime.filter(m => m.day >= ws)),
  };
}

export async function loadHoyRaw(day: string, db: DbPort = supabaseDb): Promise<HoyRaw> {
  const ws = weekStartOf(day);
  const [week, template, healthDays, workouts, waterLogs, persons, contacts, meTime, settings, supplements, supplementLogs] = await Promise.all([
    loadWeek(ws, db), loadTemplate(db),
    db.select('health_daily', { gte: { day: shiftDay(day, -60) } }),
    db.select('health_workout', { gte: { start_at: `${ws}T00:00:00Z` } }),
    db.select('water_log', { eq: { day } }),
    db.select('person'), db.select('contact_log'),
    db.select('me_time', { gte: { day: ws }, lte: { day: shiftDay(ws, 6) } }),
    db.select('settings'),
    db.select('supplement'),
    db.select('supplement_log', { eq: { day } }),
  ]);
  return {
    day, week, template, healthDays: healthDays as unknown as HealthDailyRow[], workouts: workouts as unknown as HealthWorkoutRow[],
    waterLogs: waterLogs as HoyRaw['waterLogs'], persons: persons as HoyRaw['persons'], contacts: contacts as HoyRaw['contacts'],
    meTime: meTime.map(m => ({ day: String(m.day), start: String(m.start_at ?? m.start).slice(0, 5), label: String(m.label) })), fallbackWeightKg: Number(settings[0]?.fallback_weight_kg ?? 75),
    supplements: supplements as unknown as Supplement[],
    supplementLogs: supplementLogs as unknown as { supplement_id: string; day: string }[],
    wake: typeof settings[0]?.wake_time === 'string' ? String(settings[0].wake_time).slice(0, 5) : undefined,
    disconnect: typeof settings[0]?.disconnect_time === 'string' ? String(settings[0].disconnect_time).slice(0, 5) : undefined,
    profile: {
      sex: settings[0]?.sex === 'm' || settings[0]?.sex === 'f' ? settings[0].sex : null,
      heightCm: settings[0]?.height_cm != null ? Number(settings[0].height_cm) : null,
      birthYear: settings[0]?.birth_year != null ? Number(settings[0].birth_year) : null,
    },
  };
}

/** Acepta mover un entreno a la hora real que registró Salud (siempre tras confirmación del usuario). */
export async function acceptMove(raw: HoyRaw, m: import('@domain/today.ts').Mismatch, db: DbPort = supabaseDb) {
  const ws = weekStartOf(raw.day);
  const own = raw.week.plan ? raw.week.activities : buildWeek(ws, raw.template, [], {});
  const ownBlocks = ownBlocksOf(raw.week.blocks, ws);
  const t = new Date(m.workout.start_at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });
  const e = new Date(m.workout.end_at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });
  const next = m.kind === 'moved'
    ? own.map(a => (a.id === m.activityId ? { ...a, start: t, end: e, optional: false } : a))
    : [...own, { id: crypto.randomUUID(), day: raw.day, kind: 'entreno_libre' as const, start: t, end: e, optional: false, details: { fromHealth: true } }];
  await saveWeek(ws, [...next, ...ownBlocks], raw.week.contexts, db);
}

/** Apunta una bebida (cantidad aproximada) en la cola sin conexión y la envía si hay red. */
export async function addDrink(day: string, drinkId: string, send: (op: Parameters<typeof enqueue>[0]) => Promise<void>) {
  const d = drinkById(drinkId) ?? DRINKS[0];
  const clientId = crypto.randomUUID();
  await enqueue({ table: 'water_log', clientId, row: { day, ml: d.ml, drink: d.id, caffeine_mg: d.caffeineMg, logged_at: new Date().toISOString(), client_id: clientId } });
  if (navigator.onLine) await flush(send);
}

/** Marca un suplemento como tomado hoy (cola sin conexión, idempotente por client_id). */
export async function addSupplementTaken(day: string, supplementId: string, send: (op: Parameters<typeof enqueue>[0]) => Promise<void>) {
  const clientId = crypto.randomUUID();
  await enqueue({ table: 'supplement_log', clientId, row: { supplement_id: supplementId, day, taken_at: new Date().toISOString(), client_id: clientId } });
  if (navigator.onLine) await flush(send);
}

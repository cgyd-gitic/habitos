import { z } from 'zod';

/** Los Atajos en español pueden mandar números como texto con coma decimal. */
/** Un campo vacío ("", espacios o null) significa «sin dato», nunca 0. */
const blankToUndefined = (v: unknown) =>
  v === null || (typeof v === 'string' && v.trim() === '') ? undefined
    : typeof v === 'string' ? Number(v.trim().replace(',', '.')) : v;
const num = z.preprocess(blankToUndefined, z.number().finite().nonnegative().optional());
/** Peso, grasa, FC en reposo y VFC nunca valen 0: un 0 es un dato roto. */
const pos = z.preprocess(blankToUndefined, z.number().finite().positive().optional());
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const isoDateTime = z.string().refine(s => !Number.isNaN(Date.parse(s)), 'fecha inválida');

export const HealthPayloadSchema = z.object({
  days: z.array(z.object({
    day: isoDay,
    steps: num, sleepMin: num, rhr: pos,
    hrvMs: pos, weightKg: pos, fatPct: pos,
    activeKcal: num, exerciseMin: num,
  })).max(120),
  workouts: z.array(z.object({
    start: isoDateTime, end: isoDateTime, type: z.string().min(1).max(60),
    avgHr: pos, source: z.string().max(60).optional(),
  })).max(2000),
});

export type HealthPayload = z.infer<typeof HealthPayloadSchema>;

export interface HealthDailyRow { day: string; steps?: number; sleep_min?: number; rhr?: number; hrv_ms?: number; weight_kg?: number; fat_pct?: number; active_kcal?: number; exercise_min?: number }
export interface HealthWorkoutRow { start_at: string; end_at: string; type: string; avg_hr?: number; source?: string }

const DAY_MAP = { steps: 'steps', sleepMin: 'sleep_min', rhr: 'rhr', hrvMs: 'hrv_ms', weightKg: 'weight_kg', fatPct: 'fat_pct', activeKcal: 'active_kcal', exerciseMin: 'exercise_min' } as const;

export function normalizeHealth(p: HealthPayload): { daily: HealthDailyRow[]; workouts: HealthWorkoutRow[] } {
  const byDay = new Map<string, HealthDailyRow>();
  for (const d of p.days) {
    const row = byDay.get(d.day) ?? { day: d.day };
    for (const [k, col] of Object.entries(DAY_MAP)) {
      const v = d[k as keyof typeof DAY_MAP];
      if (v !== undefined && v !== null) (row as unknown as Record<string, unknown>)[col] = v;
    }
    byDay.set(d.day, row);
  }
  const byKey = new Map<string, HealthWorkoutRow>();
  for (const w of p.workouts) {
    const row: HealthWorkoutRow = { start_at: new Date(w.start).toISOString(), end_at: new Date(w.end).toISOString(), type: w.type };
    if (w.avgHr !== undefined) row.avg_hr = Math.round(w.avgHr);
    if (w.source) row.source = w.source;
    byKey.set(`${row.start_at}|${row.type}`, row);
  }
  return { daily: [...byDay.values()], workouts: [...byKey.values()] };
}

/** Comparación en tiempo constante para el token del Atajo. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

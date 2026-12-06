import { format, parseISO, startOfWeek } from 'date-fns';
import { shiftDay } from './week.ts';
import type { HealthDailyRow, HealthWorkoutRow } from './health.ts';

export interface Point { day: string; value: number | null }
export type DailyField = 'steps' | 'sleep_min' | 'rhr' | 'hrv_ms' | 'weight_kg';

const valid = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

/** Últimos n días terminando en `today`; los días sin dato quedan en null. */
export function dailySeries(rows: Partial<HealthDailyRow>[], today: string, field: DailyField, n: number): Point[] {
  const byDay = new Map(rows.filter(r => r.day && valid(r[field])).map(r => [r.day!, r[field] as number]));
  return Array.from({ length: n }, (_, i) => {
    const day = shiftDay(today, i - n + 1);
    return { day, value: byDay.get(day) ?? null };
  });
}

const monday = (day: string) => format(startOfWeek(parseISO(day), { weekStartsOn: 1 }), 'yyyy-MM-dd');

/** Media de peso por semana (lunes–domingo), las últimas `weeks` semanas incluida la actual. */
export function weeklyWeightMeans(rows: { day: string; weight_kg?: number | null }[], today: string, weeks: number): { weekStart: string; kg: number | null }[] {
  const current = monday(today);
  return Array.from({ length: weeks }, (_, i) => {
    const weekStart = shiftDay(current, (i - weeks + 1) * 7);
    const end = shiftDay(weekStart, 6);
    const xs = rows.filter(r => r.day >= weekStart && r.day <= end && valid(r.weight_kg)).map(r => r.weight_kg as number);
    return { weekStart, kg: xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 10) / 10 : null };
  });
}

const madridDay = (iso: string) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });

/** Entreno de hoy según Salud: minutos totales, sesiones y FC media ponderada por duración. */
export function todayActivity(workouts: HealthWorkoutRow[], day: string): { minutes: number; sessions: number; avgHr: number | null } {
  const today = workouts.filter(w => madridDay(w.start_at) === day);
  let minutes = 0, hrMin = 0, hrSum = 0;
  for (const w of today) {
    const m = Math.max(0, Math.round((Date.parse(w.end_at) - Date.parse(w.start_at)) / 60000));
    minutes += m;
    if (valid(w.avg_hr)) { hrSum += w.avg_hr * m; hrMin += m; }
  }
  return { minutes, sessions: today.length, avgHr: hrMin ? Math.round(hrSum / hrMin) : null };
}

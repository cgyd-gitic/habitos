import { shiftDay } from './week.ts';

export interface WeightTrend { avgKg: number; prevAvgKg: number | null; pctPerWeek: number | null; status: 'en_rango' | 'rapido' | 'lento' | 'faltan_datos' }

/** Ganancia limpia: +0,25–0,5 % del peso por semana. */
export const GAIN_MIN_PCT = 0.25;
export const GAIN_MAX_PCT = 0.5;
const MIN_WEIGHINGS = 3;

const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

/** Media de los últimos 7 días frente a los 7 anteriores. Con menos de 3 pesajes por ventana no se calcula el ritmo. */
export function weightTrend(days: { day: string; weight_kg?: number | null }[], today: string): WeightTrend | null {
  const valid = days.filter(d => typeof d.weight_kg === 'number' && d.weight_kg > 0) as { day: string; weight_kg: number }[];
  const inRange = (from: string, to: string) => valid.filter(d => d.day >= from && d.day <= to).map(d => d.weight_kg);
  const last = inRange(shiftDay(today, -6), today);
  const prev = inRange(shiftDay(today, -13), shiftDay(today, -7));
  if (!last.length) return null;
  const avgKg = Math.round(mean(last) * 10) / 10;
  const prevAvgKg = prev.length ? Math.round(mean(prev) * 10) / 10 : null;
  if (last.length < MIN_WEIGHINGS || prev.length < MIN_WEIGHINGS) return { avgKg, prevAvgKg, pctPerWeek: null, status: 'faltan_datos' };
  const pct = ((mean(last) - mean(prev)) / mean(prev)) * 100;
  const pctPerWeek = Math.round(pct * 100) / 100;
  const status = pctPerWeek > GAIN_MAX_PCT ? 'rapido' : pctPerWeek < GAIN_MIN_PCT ? 'lento' : 'en_rango';
  return { avgKg, prevAvgKg, pctPerWeek, status };
}

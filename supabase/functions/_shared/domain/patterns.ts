import { shiftDay } from './week.ts';
import { hydrationMl, CAFFEINE_CUTOFF } from './drinks.ts';
import { waterTargetMl } from './notifications.ts';

/**
 * Patrones personales: estadística explicable sobre tus propios datos.
 * Se recalcula cada vez con los últimos días, así que aprende a medida que hay más datos.
 */

// ---------- Línea base ----------
export interface Baseline { median: number; mad: number; n: number }
const MIN_BASELINE = 7;
const BASELINE_DAYS = 28;

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Mediana y desviación absoluta mediana (resistente a días raros). Exige 7 valores. */
export function robustBaseline(xs: number[]): Baseline | null {
  if (xs.length < MIN_BASELINE) return null;
  const med = median(xs);
  return { median: med, mad: median(xs.map(x => Math.abs(x - med))), n: xs.length };
}

/** Desviaciones "típicas" robustas; con MAD 0 se usa un 3 % de la mediana para no dividir por cero. */
const zScore = (x: number, b: Baseline) => (x - b.median) / Math.max(1.4826 * b.mad, Math.abs(b.median) * 0.03, 0.5);

// ---------- Recuperación de hoy ----------
export type ReadinessStatus = 'buena' | 'normal' | 'baja' | 'faltan_datos';
export interface Readiness { status: ReadinessStatus; hrvDelta: number | null; rhrDelta: number | null; baselineDays: number }

type HealthLike = { day: string; hrv_ms?: number | null; rhr?: number | null };
const pos = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

export function readiness(days: HealthLike[], today: string): Readiness {
  const from = shiftDay(today, -BASELINE_DAYS);
  const prev = days.filter(d => d.day >= from && d.day < today);
  const hrvB = robustBaseline(prev.map(d => d.hrv_ms).filter(pos));
  const rhrB = robustBaseline(prev.map(d => d.rhr).filter(pos));
  const t = days.find(d => d.day === today);
  const none: Readiness = { status: 'faltan_datos', hrvDelta: null, rhrDelta: null, baselineDays: hrvB?.n ?? 0 };
  if (!hrvB || !t || !pos(t.hrv_ms)) return none;
  const hz = zScore(t.hrv_ms, hrvB);
  const rz = rhrB && pos(t.rhr) ? zScore(t.rhr, rhrB) : 0;
  const status: ReadinessStatus = hz <= -1 || rz >= 1.5 ? 'baja' : hz >= 0.75 && rz <= 0 ? 'buena' : 'normal';
  return {
    status, baselineDays: hrvB.n,
    hrvDelta: Math.round(t.hrv_ms - hrvB.median),
    rhrDelta: rhrB && pos(t.rhr) ? Math.round(t.rhr - rhrB.median) : null,
  };
}

// ---------- Características por día ----------
export interface DayFeatures {
  day: string;
  /** Sueño de la noche que termina este día. */
  sleepMin?: number; hrvMs?: number; rhr?: number; steps?: number;
  trainingMin: number; surgery: boolean;
  /** Sin registros de bebida ese día queda sin dato (no es lo mismo que «nada»). */
  lateCaffeineMg?: number; waterPct?: number;
  meTime: boolean;
}

const madridDay = (iso: string) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
const madridTime = (iso: string) => new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });

export function buildFeatures(i: {
  from: string; to: string; weightKg: number;
  healthDays: { day: string; sleep_min?: number | null; hrv_ms?: number | null; rhr?: number | null; steps?: number | null }[];
  workouts: { start_at: string; end_at: string; type: string }[];
  activities: { day: string; kind: string }[];
  waterLogs: { day: string; ml: number; drink?: string | null; caffeine_mg?: number | null; logged_at?: string }[];
  meTime: { day: string }[];
}): DayFeatures[] {
  const out: DayFeatures[] = [];
  for (let day = i.from; day <= i.to; day = shiftDay(day, 1)) {
    const h = i.healthDays.find(x => x.day === day);
    const trainingMin = i.workouts.filter(w => madridDay(w.start_at) === day)
      .reduce((s, w) => s + Math.max(0, Math.round((Date.parse(w.end_at) - Date.parse(w.start_at)) / 60000)), 0);
    const logs = i.waterLogs.filter(l => l.day === day);
    const f: DayFeatures = { day, trainingMin, surgery: i.activities.some(a => a.day === day && a.kind === 'cirugia'), meTime: i.meTime.some(m => m.day === day) };
    if (h && pos(h.sleep_min)) f.sleepMin = h.sleep_min;
    if (h && pos(h.hrv_ms)) f.hrvMs = h.hrv_ms;
    if (h && pos(h.rhr)) f.rhr = h.rhr;
    if (h && pos(h.steps)) f.steps = h.steps;
    if (logs.length) {
      f.lateCaffeineMg = logs.filter(l => l.logged_at && madridTime(l.logged_at) >= CAFFEINE_CUTOFF).reduce((s, l) => s + (l.caffeine_mg ?? 0), 0);
      const ml = logs.reduce((s, l) => s + hydrationMl(l.drink ?? 'agua', l.ml), 0);
      f.waterPct = Math.round((ml / waterTargetMl(i.weightKg, trainingMin)) * 100) / 100;
    }
    // Orden de claves estable para comparar en tests.
    out.push({ day, ...(f.sleepMin !== undefined && { sleepMin: f.sleepMin }), ...(f.hrvMs !== undefined && { hrvMs: f.hrvMs }),
      ...(f.rhr !== undefined && { rhr: f.rhr }), ...(f.steps !== undefined && { steps: f.steps }),
      trainingMin, surgery: f.surgery,
      ...(f.lateCaffeineMg !== undefined && { lateCaffeineMg: f.lateCaffeineMg }), ...(f.waterPct !== undefined && { waterPct: f.waterPct }),
      meTime: f.meTime });
  }
  return out;
}

// ---------- Patrones hábito → resultado ----------
export interface Insight {
  id: string; text: string;
  /** Diferencia media (resultado con hábito − sin hábito), en la unidad del resultado; para cirugía, días. */
  diff: number; nWith: number; nWithout: number;
  strength: 'probable' | 'indicio';
}

const MIN_GROUP = 5;
const MAX_INSIGHTS = 3;

interface Rule {
  id: string;
  factor: (d: DayFeatures) => boolean | null;
  /** 0 = mismo día, 1 = día siguiente. */
  lag: 0 | 1;
  outcome: (d: DayFeatures) => number | undefined;
  minEffect: number;
  text: (diff: number, n: number) => string;
}

const absMin = (m: number) => `${Math.round(Math.abs(m))} min`;
const absMs = (m: number) => `${Math.round(Math.abs(m))} ms`;
const moreLess = (d: number) => (d < 0 ? 'menos' : 'más');
const lowHigh = (d: number) => (d < 0 ? 'más baja' : 'más alta');

export const RULES: Rule[] = [
  { id: 'cafeina_tarde', lag: 1, minEffect: 15, factor: d => (d.lateCaffeineMg === undefined ? null : d.lateCaffeineMg > 0), outcome: d => d.sleepMin,
    text: (x, n) => `Los días con cafeína después de las 14:00 duermes ${absMin(x)} ${moreLess(x)} esa noche (${n} días).` },
  { id: 'sueno_corto', lag: 0, minEffect: 3, factor: d => (d.sleepMin === undefined ? null : d.sleepMin < 360), outcome: d => d.hrvMs,
    text: (x, n) => `Tras dormir menos de 6 h tu VFC es ${absMs(x)} ${lowHigh(x)} esa mañana (${n} días).` },
  { id: 'entreno', lag: 1, minEffect: 3, factor: d => d.trainingMin >= 20, outcome: d => d.hrvMs,
    text: (x, n) => `La mañana después de entrenar tu VFC es ${absMs(x)} ${lowHigh(x)} (${n} días).` },
  { id: 'agua', lag: 1, minEffect: 3, factor: d => (d.waterPct === undefined ? null : d.waterPct >= 0.9), outcome: d => d.hrvMs,
    text: (x, n) => `Cuando llegas al 90 % del agua, al día siguiente tu VFC es ${absMs(x)} ${lowHigh(x)} (${n} días).` },
  { id: 'pasos', lag: 1, minEffect: 15, factor: d => (d.steps === undefined ? null : d.steps >= 10000), outcome: d => d.sleepMin,
    text: (x, n) => `Los días de 10 000 pasos o más duermes ${absMin(x)} ${moreLess(x)} esa noche (${n} días).` },
  { id: 'tiempo_para_ti', lag: 1, minEffect: 3, factor: d => d.meTime, outcome: d => d.hrvMs,
    text: (x, n) => `Después de un rato de tiempo para ti tu VFC es ${absMs(x)} ${lowHigh(x)} (${n} días).` },
];

const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
const variance = (xs: number[]) => { const m = mean(xs); return xs.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, xs.length - 1); };

/** t de Welch: diferencia de medias entre su error típico. */
function welchT(a: number[], b: number[]): number {
  const se = Math.sqrt(variance(a) / a.length + variance(b) / b.length);
  return se === 0 ? (mean(a) === mean(b) ? 0 : Infinity) : (mean(a) - mean(b)) / se;
}

function surgeryRecovery(days: DayFeatures[]): Insight | null {
  const byDay = new Map(days.map(d => [d.day, d]));
  const recov: number[] = [];
  for (const s of days.filter(d => d.surgery)) {
    const prev = days.filter(d => d.day < s.day && d.day >= shiftDay(s.day, -BASELINE_DAYS) && !d.surgery).map(d => d.hrvMs).filter(pos);
    const b = robustBaseline(prev);
    if (!b) continue;
    let k = 1;
    for (; k <= 7; k++) { const v = byDay.get(shiftDay(s.day, k))?.hrvMs; if (v !== undefined && v >= b.median) break; }
    if (k <= 7 || days.some(d => d.day === shiftDay(s.day, 7))) recov.push(Math.min(k, 8));
  }
  if (recov.length < 2) return null;
  const avg = Math.round(mean(recov) * 10) / 10;
  return {
    id: 'cirugia_recuperacion', diff: avg, nWith: recov.length, nWithout: 0, strength: recov.length >= 4 ? 'probable' : 'indicio',
    text: `Tras una cirugía tu VFC tarda unos ${avg.toLocaleString('es-ES')} días en volver a tu nivel (${recov.length} cirugías).`,
  };
}

/** Compara días con y sin cada hábito. Solo devuelve lo que tiene datos suficientes y un efecto que importa. */
export function findInsights(days: DayFeatures[]): Insight[] {
  const sorted = [...days].sort((a, b) => a.day.localeCompare(b.day));
  const byDay = new Map(sorted.map(d => [d.day, d]));
  const found: (Insight & { t: number })[] = [];
  for (const r of RULES) {
    const yes: number[] = [], no: number[] = [];
    for (const d of sorted) {
      const f = r.factor(d);
      if (f === null) continue;
      const o = r.lag === 0 ? d : byDay.get(shiftDay(d.day, 1));
      const v = o ? r.outcome(o) : undefined;
      if (v === undefined) continue;
      (f ? yes : no).push(v);
    }
    if (yes.length < MIN_GROUP || no.length < MIN_GROUP) continue;
    const diff = mean(yes) - mean(no);
    const t = welchT(yes, no);
    if (Math.abs(diff) < r.minEffect || Math.abs(t) < 2) continue;
    found.push({
      id: r.id, diff: Math.round(diff * 10) / 10, nWith: yes.length, nWithout: no.length, t,
      strength: Math.abs(t) >= 2.5 && Math.min(yes.length, no.length) >= 8 ? 'probable' : 'indicio',
      text: r.text(diff, yes.length + no.length),
    });
  }
  const out: Insight[] = found.sort((a, b) => Math.abs(b.t) - Math.abs(a.t)).slice(0, MAX_INSIGHTS).map(({ t: _t, ...x }) => x);
  const s = surgeryRecovery(sorted);
  return s ? [...out, s] : out;
}

/** Días con algún dato de Salud: sirve para decir cuánto lleva aprendiendo. */
export const MIN_DAYS_FOR_PATTERNS = 14;
export const daysWithData = (days: DayFeatures[]) => days.filter(d => d.hrvMs !== undefined || d.sleepMin !== undefined).length;

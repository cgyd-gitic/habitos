import { formatInTimeZone } from 'date-fns-tz';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import type { Activity } from './activities.ts';
import { isTraining } from './activities.ts';
import type { HealthWorkoutRow } from './health.ts';
import { TZ } from './notifications.ts';

export type Mismatch =
  | { kind: 'moved'; activityId: string; from: string; to: string; workout: HealthWorkoutRow }
  | { kind: 'unplanned'; workout: HealthWorkoutRow };

const MIN_WORKOUT_MIN = 20;
const MOVED_THRESHOLD_MIN = 60;
const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const durMin = (w: HealthWorkoutRow) => (Date.parse(w.end_at) - Date.parse(w.start_at)) / 60000;

/** Compara el plan con los entrenos de Salud. Sin entrenos no hay sugerencias: nunca se asume «no hiciste nada». */
export function detectMismatches(day: string, acts: Activity[], workouts: HealthWorkoutRow[]): Mismatch[] {
  const planned = acts.filter(a => a.day === day && isTraining(a.kind));
  const used = new Set<string>();
  const out: Mismatch[] = [];
  const todays = workouts
    .filter(w => formatInTimeZone(w.start_at, TZ, 'yyyy-MM-dd') === day && durMin(w) >= MIN_WORKOUT_MIN)
    .sort((a, b) => a.start_at.localeCompare(b.start_at));
  for (const w of todays) {
    const t = formatInTimeZone(w.start_at, TZ, 'HH:mm');
    const best = planned
      .filter(p => !used.has(p.id))
      .map(p => ({ p, diff: p.start ? Math.abs(toMin(p.start) - toMin(t)) : MOVED_THRESHOLD_MIN }))
      .sort((a, b) => a.diff - b.diff)[0];
    if (!best) { out.push({ kind: 'unplanned', workout: w }); continue; }
    used.add(best.p.id);
    if (best.p.start && best.diff > MOVED_THRESHOLD_MIN) out.push({ kind: 'moved', activityId: best.p.id, from: best.p.start!, to: t, workout: w });
  }
  return out;
}

export function personsDue(
  persons: { id: string; name: string; every_days: number }[],
  logs: { person_id: string; at: string }[],
  today: string,
): { id: string; name: string; daysSince: number | null }[] {
  return persons
    .map(p => {
      const last = logs.filter(l => l.person_id === p.id).map(l => formatInTimeZone(l.at, TZ, 'yyyy-MM-dd')).sort().pop();
      const daysSince = last ? differenceInCalendarDays(parseISO(today), parseISO(last)) : null;
      return { p, daysSince };
    })
    .filter(({ p, daysSince }) => daysSince === null || daysSince >= p.every_days)
    .sort((a, b) => {
      if (a.daysSince === null) return -1;
      if (b.daysSince === null) return 1;
      return (b.daysSince - b.p.every_days) - (a.daysSince - a.p.every_days);
    })
    .map(({ p, daysSince }) => ({ id: p.id, name: p.name, daysSince }));
}

const hours = (a: Activity, fallback: number) => (a.start && a.end ? (toMin(a.end) - toMin(a.start)) / 60 : fallback);

/** Balance semanal sin juicio: horas de trabajo frente al resto de actividades. */
export function weeklyBalance(acts: Activity[], workouts: HealthWorkoutRow[], meTime: { day: string }[]): { workHours: number; otherHours: number } {
  let work = 0;
  for (const a of acts) {
    if (a.kind === 'trabajo') work += hours(a, 8);
    else if (a.kind === 'clase') work += hours(a, 1);
    else if (a.kind === 'cirugia') work += hours(a, 12);
  }
  const trainings = workouts.length ? workouts.length : acts.filter(a => isTraining(a.kind) && !a.optional).length;
  return { workHours: Math.round(work * 10) / 10, otherHours: trainings + meTime.length };
}

import { formatInTimeZone } from 'date-fns-tz';
import type { Activity } from './activities.ts';
import { isTraining } from './activities.ts';
import { shiftDay } from './week.ts';
import { supplementsForDay, type Supplement } from './supplements.ts';
import type { WeightTrend } from './weightTrend.ts';

const TZ = 'Europe/Madrid';
const MIN_WORKOUT_MIN = 20;

export interface WeeklyReview {
  sleepAvgMin: number | null; sleepNights: number;
  trainingsDone: number | null; trainingsPlanned: number;
  personsContacted: number; meTimeCount: number;
  supplementsTaken: number; supplementsExpected: number;
  weight: WeightTrend | null;
}

/** Resumen de la semana que acaba (para el repaso del sábado). Sin datos de Salud no se inventan ceros. */
export function weeklyReview(i: {
  weekStart: string; acts: Activity[]; wake: string; disconnect: string;
  healthDays: { day: string; sleep_min?: number | null }[];
  workouts: { start_at: string; end_at: string; type: string }[];
  contacts: { person_id: string; at: string }[];
  meTime: { day: string }[];
  supplements: Supplement[]; supplementLogs: { supplement_id: string; day: string }[];
  weight: WeightTrend | null;
}): WeeklyReview {
  const days = Array.from({ length: 7 }, (_, k) => shiftDay(i.weekStart, k));
  const inWeek = (d: string) => d >= days[0] && d <= days[6];
  const localDay = (iso: string) => formatInTimeZone(iso, TZ, 'yyyy-MM-dd');

  const sleeps = i.healthDays.filter(h => inWeek(h.day) && typeof h.sleep_min === 'number' && h.sleep_min > 0).map(h => h.sleep_min!);
  const weekWorkouts = i.workouts.filter(w => inWeek(localDay(w.start_at)));
  const hasHealth = weekWorkouts.length > 0 || i.healthDays.some(h => inWeek(h.day));
  const done = weekWorkouts.filter(w => (Date.parse(w.end_at) - Date.parse(w.start_at)) / 60000 >= MIN_WORKOUT_MIN).length;
  const expected = days.flatMap(d => supplementsForDay(i.supplements, i.acts.filter(a => a.day === d), i.wake, i.disconnect, [], d).map(s => `${s.id}|${d}`));
  const takenSet = new Set(i.supplementLogs.map(l => `${l.supplement_id}|${l.day}`));

  return {
    sleepAvgMin: sleeps.length ? Math.round(sleeps.reduce((s, x) => s + x, 0) / sleeps.length) : null,
    sleepNights: sleeps.length,
    trainingsDone: hasHealth ? done : null,
    trainingsPlanned: i.acts.filter(a => inWeek(a.day) && isTraining(a.kind) && !a.optional).length,
    personsContacted: new Set(i.contacts.filter(c => inWeek(localDay(c.at))).map(c => c.person_id)).size,
    meTimeCount: i.meTime.filter(m => inWeek(m.day)).length,
    supplementsTaken: expected.filter(k => takenSet.has(k)).length,
    supplementsExpected: expected.length,
    weight: i.weight,
  };
}

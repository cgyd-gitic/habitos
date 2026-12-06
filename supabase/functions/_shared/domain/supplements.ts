import type { Activity } from './activities.ts';
import { isTraining } from './activities.ts';

export type SupplementMoment = 'desayuno' | 'pre_entreno' | 'post_entreno' | 'comida' | 'cena' | 'dormir';
export interface Supplement { id: string; name: string; dose: string; moment: SupplementMoment; active: boolean }

export const MOMENT_ORDER: SupplementMoment[] = ['desayuno', 'pre_entreno', 'post_entreno', 'comida', 'cena', 'dormir'];
export const LUNCH = '14:00';
export const DINNER = '21:00';

const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const toHHmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

export const supplementLabel = (x: { name: string; dose: string }) => (x.dose ? `${x.name} ${x.dose}` : x.name);

/**
 * Hora de cada momento del día: desayuno = levantarse + 45 min; pre = 30 min antes del primer entreno;
 * post = 15 min después (o en la comida si no hay entreno); comida 14:00; cena 21:00; dormir = desconectar − 30 min.
 */
export function momentTimes(todayActs: Activity[], wake: string, disconnect: string): Record<SupplementMoment, string | null> {
  const training = todayActs.filter(a => isTraining(a.kind) && !a.optional && a.start && a.end).sort((a, b) => a.start!.localeCompare(b.start!))[0];
  return {
    desayuno: toHHmm(toMin(wake) + 45),
    pre_entreno: training ? toHHmm(toMin(training.start!) - 30) : null,
    post_entreno: training ? toHHmm(toMin(training.end!) + 15) : LUNCH,
    comida: LUNCH, cena: DINNER, dormir: toHHmm(toMin(disconnect) - 30),
  };
}

/** Suplementos activos ordenados por momento (estable). */
export const sortedActive = (s: Supplement[]) =>
  s.filter(x => x.active).map((x, i) => ({ x, i }))
    .sort((a, b) => MOMENT_ORDER.indexOf(a.x.moment) - MOMENT_ORDER.indexOf(b.x.moment) || a.i - b.i).map(({ x }) => x);

/** Lo que Hoy enseña: suplementos del día con su hora y si ya se tomaron. */
export function supplementsForDay(
  s: Supplement[], todayActs: Activity[], wake: string, disconnect: string,
  logs: { supplement_id: string; day: string }[], day: string,
): { id: string; label: string; time: string; taken: boolean }[] {
  const at = momentTimes(todayActs, wake, disconnect);
  return sortedActive(s)
    .filter(x => at[x.moment] !== null)
    .map(x => ({ id: x.id, label: supplementLabel(x), time: at[x.moment]!, taken: logs.some(l => l.supplement_id === x.id && l.day === day) }))
    .sort((a, b) => a.time.localeCompare(b.time));
}

import { fromZonedTime } from 'date-fns-tz';
import type { Activity, ContextKind } from './activities.ts';
import { isTraining } from './activities.ts';
import { classifyDay, weekdayOf } from './week.ts';
import type { SupplementMoment } from './supplements.ts';

export const TZ = 'Europe/Madrid';

export type NotifKind = 'agua' | 'pausa' | 'persona' | 'tiempo_para_ti' | 'desconecta' | 'planificar' | 'batch' | 'subir_wod' | 'comida' | 'suplemento' | 'semana_pendiente';

export interface PlannedNotification { fireAt: string; kind: NotifKind; title: string; body: string; data?: Record<string, unknown> }
export interface NotifSettings { wake: string; disconnect: string; workStart: string; workEnd: string; disabled: NotifKind[] }
export interface PlanExtras {
  personsDue: { id: string; name: string }[]; meTime: { start: string; label: string }[]; trainedYesterday: boolean;
  supplements?: import('./supplements.ts').Supplement[];
}

export const WATER_TIMES = ['07:30', '09:30', '11:00', '12:30', '14:30', '16:30', '19:00'];
const PAUSE_EVERY = 55;
const SURGERY_WATER_EVERY = 150;
const ME_TIME_GUARD = 30;
const LUNCH = '14:00';
const DINNER = '21:00';
const MOMENT_ORDER: SupplementMoment[] = ['desayuno', 'pre_entreno', 'post_entreno', 'comida', 'cena', 'dormir'];

const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const toHHmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
export const madridToUtc = (day: string, hhmm: string) => fromZonedTime(`${day}T${hhmm}:00`, TZ).toISOString();
const round50 = (ml: number) => Math.round(ml / 50) * 50;

export function waterTargetMl(weightKg: number, trainingMinutes: number): number {
  return round50(35 * weightKg + (600 * trainingMinutes) / 60);
}

export function trainingMinutes(acts: Activity[]): number {
  return acts
    .filter(a => isTraining(a.kind) && !a.optional)
    .reduce((s, a) => s + (a.start && a.end ? toMin(a.end) - toMin(a.start) : 60), 0);
}

export function planDay(
  day: string, acts: Activity[], ctx: ContextKind | undefined, weightKg: number, s: NotifSettings, extras: PlanExtras,
): PlannedNotification[] {
  const today = acts.filter(a => a.day === day);
  const type = classifyDay(day, today, ctx);
  const surgery = today.find(a => a.kind === 'cirugia' && a.start && a.end);
  const out: (PlannedNotification & { local: number; exempt?: boolean })[] = [];
  const push = (kind: NotifKind, hhmm: string, title: string, body: string, data?: Record<string, unknown>, exempt = false) =>
    out.push({ kind, fireAt: madridToUtc(day, hhmm), title, body, data, local: toMin(hhmm), exempt });

  const target = waterTargetMl(weightKg, trainingMinutes(today));

  if (surgery) {
    const start = toMin(surgery.start!), end = Math.min(toMin(surgery.end!), 24 * 60 - 1);
    const times: number[] = [];
    for (let t = start; t <= end; t += SURGERY_WATER_EVERY) times.push(t);
    const per = round50(target / Math.max(times.length, 1));
    times.forEach(t => push('agua', toHHmm(t), 'Agua', `Un vaso (~${per} ml). Sigue así.`, { silent: true, surgery: true }, true));
    [4, 8, 12].map(h => start + h * 60).filter(t => t <= end).forEach(t =>
      push('comida', toHHmm(t), 'Toca comer', 'Algo del tupper o un snack de guardia.', { silent: true, surgery: true }, true));
  } else {
    const per = round50(target / WATER_TIMES.length);
    WATER_TIMES.forEach(t => push('agua', t, 'Agua', `Bebe ~${per} ml. Objetivo de hoy: ${(target / 1000).toFixed(1).replace('.', ',')} L.`));
  }

  if (type === 'trabajo') {
    const busy = today
      .filter(a => a.kind !== 'trabajo' && a.start && a.end)
      .map(a => [toMin(a.start!) - 30, toMin(a.end!) + 30] as const);
    for (let t = toMin(s.workStart) + PAUSE_EVERY; t <= toMin(s.workEnd); t += PAUSE_EVERY) {
      if (busy.some(([a, b]) => t >= a && t <= b)) continue;
      push('pausa', toHHmm(t), 'Pausa activa', 'Levántate, estira y camina 2 minutos.');
    }
  }

  const surgeryAtNight = surgery && toMin(surgery.start!) <= toMin(s.disconnect) && toMin(surgery.end!) > toMin(s.disconnect);
  if (!surgeryAtNight) push('desconecta', s.disconnect, 'Desconecta', 'Pantallas fuera. Mañana te levantas a las ' + s.wake + '.');

  const inSurgery = type === 'cirugia_d1' || type === 'cirugia_seguimiento';
  if (!inSurgery && extras.personsDue.length) {
    const p = extras.personsDue[0];
    push('persona', type === 'libre' ? '12:30' : '18:30', 'Presente', `¿Escribes a ${p.name}? Hace tiempo que no habláis.`, { personId: p.id });
  }
  extras.meTime.forEach(m => push('tiempo_para_ti', m.start, 'Tiempo para ti', m.label));

  const wd = weekdayOf(day);
  if (wd === 6) push('planificar', '09:30', 'Planifica tu semana', '10 minutos para dejar la semana lista.');
  if (wd === 7) push('batch', '10:00', 'Batch cooking', 'Hoy toca preparar los tuppers de la semana.');
  if (extras.trainedYesterday && !inSurgery) push('subir_wod', '09:15', 'Sube el WOD de ayer', 'Pega el texto o la captura de Cross Hero.');

  // Suplementos: agrupados por hora; en cirugía van dentro del primer aviso de comida.
  const supps = (extras.supplements ?? []).filter(x => x.active)
    .map((x, i) => ({ x, i })).sort((a, b) => MOMENT_ORDER.indexOf(a.x.moment) - MOMENT_ORDER.indexOf(b.x.moment) || a.i - b.i).map(({ x }) => x);
  if (supps.length) {
    const label = (x: { name: string; dose: string }) => (x.dose ? `${x.name} ${x.dose}` : x.name);
    if (surgery) {
      const firstMeal = out.find(n => n.kind === 'comida');
      if (firstMeal) firstMeal.body += ` Toma también: ${supps.map(label).join(' · ')}.`;
    } else {
      const training = today.filter(a => isTraining(a.kind) && !a.optional && a.start && a.end).sort((a, b) => a.start!.localeCompare(b.start!))[0];
      const at: Record<SupplementMoment, number | null> = {
        desayuno: toMin(s.wake) + 45,
        pre_entreno: training ? toMin(training.start!) - 30 : null,
        post_entreno: training ? toMin(training.end!) + 15 : toMin(LUNCH),
        comida: toMin(LUNCH), cena: toMin(DINNER), dormir: toMin(s.disconnect) - 30,
      };
      const groups = new Map<number, string[]>();
      supps.forEach(x => { const t = at[x.moment]; if (t !== null) groups.set(t, [...(groups.get(t) ?? []), label(x)]); });
      [...groups.entries()].forEach(([t, names]) => push('suplemento', toHHmm(t), 'Suplementos', names.join(' · ')));
    }
  }

  const wake = toMin(s.wake), off = toMin(s.disconnect);
  // Durante la cirugía (día 1, fin y seguimiento) solo agua y comida.
  const surgeryWindow = surgery ? [toMin(surgery.start!), toMin(surgery.end!)] as const : null;
  const duringSurgery = (n: { kind: NotifKind; local: number }) =>
    surgeryWindow !== null && n.kind !== 'agua' && n.kind !== 'comida' && n.local >= surgeryWindow[0] && n.local <= surgeryWindow[1];
  // «Tiempo para ti» está protegido: nada más ±30 min alrededor de su inicio.
  const meStarts = extras.meTime.map(m => toMin(m.start));
  const nearMeTime = (n: { kind: NotifKind; local: number; exempt?: boolean }) =>
    !n.exempt && n.kind !== 'tiempo_para_ti' && meStarts.some(m => Math.abs(n.local - m) <= ME_TIME_GUARD);
  return out
    .filter(n => !s.disabled.includes(n.kind))
    .filter(n => !duringSurgery(n) && !nearMeTime(n))
    .filter(n => n.exempt || (n.local >= wake && n.local <= off))
    .sort((a, b) => a.fireAt.localeCompare(b.fireAt))
    .map(({ local: _l, exempt: _e, ...n }) => n);
}

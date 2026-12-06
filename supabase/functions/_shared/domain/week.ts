import { addDays, differenceInCalendarDays, parseISO, format } from 'date-fns';
import type { Activity, ContextKind } from './activities.ts';
import { ACTIVITY_DEFAULTS, isTraining } from './activities.ts';

export const SURGERY = { d1Start: '08:00', d1End: '20:30', followStart: '08:30', followEnd: '20:30', defaultFollowUp: 6 };

export interface SurgerySegment { day: string; phase: 'dia1' | 'dia1_fin' | 'seguimiento'; start: string; end: string }

export const shiftDay = (day: string, n: number) => format(addDays(parseISO(day), n), 'yyyy-MM-dd');
export const weekdayOf = (day: string) => ((parseISO(day).getDay() + 6) % 7) + 1; // 1 = lunes

export function expandSurgery(startDay: string, followUpDays = SURGERY.defaultFollowUp): SurgerySegment[] {
  const segs: SurgerySegment[] = [
    { day: startDay, phase: 'dia1', start: SURGERY.d1Start, end: '24:00' },
    { day: shiftDay(startDay, 1), phase: 'dia1_fin', start: '00:00', end: SURGERY.d1End },
  ];
  for (let i = 0; i < followUpDays; i++)
    segs.push({ day: shiftDay(startDay, 2 + i), phase: 'seguimiento', start: SURGERY.followStart, end: SURGERY.followEnd });
  return segs;
}

export type Equipment = 'gimnasio' | 'mancuernas' | 'nada';

export function expandCongress(startDay: string, endDay: string, equipment: Equipment, travel: boolean): Activity[] {
  const blockId = `congreso-${startDay}`;
  const len = differenceInCalendarDays(parseISO(endDay), parseISO(startDay)) + 1;
  return Array.from({ length: Math.max(1, len) }, (_, i) => ({
    id: `${blockId}-${i}`,
    day: shiftDay(startDay, i),
    kind: 'congreso' as const,
    optional: false,
    blockId,
    details: { equipment, travel, startDay, endDay },
  }));
}

/** Convierte cabeceras de bloque (cirugía) en una actividad por día; los congresos ya vienen por día. */
export function expandBlocks(blocks: Activity[]): Activity[] {
  return blocks.flatMap(b => {
    if (b.kind !== 'cirugia') return [b];
    const follow = typeof b.details.followUpDays === 'number' ? b.details.followUpDays : SURGERY.defaultFollowUp;
    const blockId = b.blockId ?? b.id;
    return expandSurgery(b.day, follow).map((s, i) => ({
      id: `${blockId}-${i}`,
      day: s.day,
      kind: 'cirugia' as const,
      start: s.start,
      end: s.end,
      optional: false,
      blockId,
      details: { ...b.details, phase: s.phase, startDay: b.day, followUpDays: follow },
    }));
  });
}

/** Los días de bloque sustituyen Trabajo y Clase y vuelven opcionales los entrenos. */
export function applyBlocks(weekDays: Activity[], blocks: Activity[]): Activity[] {
  const blocked = new Set(blocks.map(b => b.day));
  const kept = weekDays
    .filter(x => !(blocked.has(x.day) && (x.kind === 'trabajo' || x.kind === 'clase')))
    .map(x => (blocked.has(x.day) && isTraining(x.kind) ? { ...x, optional: true } : x));
  return [...kept, ...blocks];
}

export function buildWeek(
  weekStart: string,
  template: Record<number, Activity[]>,
  blocks: Activity[],
  contexts: Record<string, ContextKind>,
): Activity[] {
  const days = Array.from({ length: 7 }, (_, i) => shiftDay(weekStart, i));
  const inWeek = new Set(days);
  const base: Activity[] = days.flatMap(day =>
    (template[weekdayOf(day)] ?? [])
      .filter(t => !(contexts[day] && t.kind === 'trabajo'))
      .map(t => {
        const d = ACTIVITY_DEFAULTS[t.kind];
        return { ...t, id: `${t.id}@${day}`, day, start: t.start ?? d.start, end: t.end ?? d.end };
      }),
  );
  const bd = expandBlocks(blocks).filter(b => inWeek.has(b.day));
  return applyBlocks(base, bd);
}

export type DayType = 'trabajo' | 'cirugia_d1' | 'cirugia_seguimiento' | 'congreso' | 'libre';

export function classifyDay(day: string, acts: Activity[], ctx?: ContextKind): DayType {
  const today = acts.filter(x => x.day === day);
  const surg = today.find(x => x.kind === 'cirugia');
  if (surg) return surg.details.phase === 'seguimiento' ? 'cirugia_seguimiento' : 'cirugia_d1';
  if (today.some(x => x.kind === 'congreso')) return 'congreso';
  if (ctx) return 'libre';
  if (today.some(x => x.kind === 'trabajo')) return 'trabajo';
  return 'libre';
}

/** Actividades efectivas de una semana: las guardadas (o la plantilla si no hay plan), sin Trabajo en festivos y con los bloques aplicados. */
export function composeWeekActs(
  weekStart: string, own: Activity[] | null, template: Record<number, Activity[]>, blocks: Activity[], contexts: Record<string, ContextKind>,
): Activity[] {
  const weekEnd = shiftDay(weekStart, 6);
  const base = (own ?? buildWeek(weekStart, template, [], {})).filter(a => !(contexts[a.day] && a.kind === 'trabajo'));
  const bd = expandBlocks(blocks).filter(b => b.day >= weekStart && b.day <= weekEnd);
  return applyBlocks(base, bd);
}

/** Bloques que pertenecen a la semana: los que EMPIEZAN en ella (con todos sus días, aunque sigan en la siguiente). */
export function ownBlocksOf(blocks: Activity[], weekStart: string): Activity[] {
  const weekEnd = shiftDay(weekStart, 6);
  const congressStarts = new Map<string, string>();
  blocks.filter(b => b.kind === 'congreso').forEach(b => {
    const s = String(b.details.startDay ?? b.day);
    const k = b.blockId ?? b.id;
    if (!congressStarts.has(k) || s < congressStarts.get(k)!) congressStarts.set(k, s);
  });
  return blocks.filter(b => {
    const start = b.kind === 'congreso' ? congressStarts.get(b.blockId ?? b.id) ?? b.day : b.day;
    return start >= weekStart && start <= weekEnd;
  });
}

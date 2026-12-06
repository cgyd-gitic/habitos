import type { Activity, ContextKind } from '@domain/activities.ts';
import type { SemanaDeps, MeTime } from '../semana/SemanaScreen';
import type { WeekPlanRow } from '../data/weekRepo';
import { buildWeek, shiftDay } from '@domain/week.ts';
import { planDay } from '@domain/notifications.ts';
import { USER_TEMPLATE } from './template';

/** Datos en memoria para ver la app sin Supabase (modo demostración). */
const store = {
  weeks: new Map<string, { acts: Activity[]; ctx: Record<string, ContextKind>; version: number }>(),
  meTime: new Map<string, MeTime[]>(),
};

export const demoSemanaDeps: SemanaDeps = {
  async loadWeek(weekStart) {
    const w = store.weeks.get(weekStart);
    const allBlocks = [...store.weeks.values()].flatMap(x => x.acts.filter(a => a.kind === 'cirugia' || a.kind === 'congreso'));
    return {
      plan: w ? { id: weekStart, week_start: weekStart, version: w.version } : null,
      activities: w ? w.acts.filter(a => a.kind !== 'cirugia' && a.kind !== 'congreso') : [],
      blocks: allBlocks,
      contexts: w?.ctx ?? {},
    };
  },
  async loadTemplate() { return USER_TEMPLATE; },
  async saveWeek(weekStart, acts, ctx): Promise<WeekPlanRow> {
    const v = (store.weeks.get(weekStart)?.version ?? 0) + 1;
    store.weeks.set(weekStart, { acts, ctx, version: v });
    return { id: weekStart, week_start: weekStart, version: v };
  },
  async generateWeek(weekStart) {
    const w = store.weeks.get(weekStart)!;
    const blocks = [...store.weeks.values()].flatMap(x => x.acts.filter(a => a.kind === 'cirugia' || a.kind === 'congreso'));
    const own = w.acts.filter(a => a.kind !== 'cirugia' && a.kind !== 'congreso');
    const tplFromOwn: Record<number, Activity[]> = {};
    const week = buildWeek(weekStart, tplFromOwn, blocks, w.ctx);
    const acts = [...own.filter(a => !(w.ctx[a.day] && a.kind === 'trabajo')), ...week];
    let count = 0;
    for (let i = 0; i < 7; i++) {
      const d = shiftDay(weekStart, i);
      count += planDay(d, acts, w.ctx[d], 78, { wake: '06:15', disconnect: '22:00', workStart: '08:30', workEnd: '18:00', disabled: [] },
        { personsDue: [], meTime: (store.meTime.get(weekStart) ?? []).filter(m => m.day === d), trainedYesterday: false }).length;
    }
    return { count };
  },
  async loadMeTime(weekStart) { return store.meTime.get(weekStart) ?? []; },
  async saveMeTime(weekStart, items) { store.meTime.set(weekStart, items); },
};

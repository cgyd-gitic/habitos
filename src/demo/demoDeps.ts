import type { Activity, ContextKind } from '@domain/activities.ts';
import { DEFAULT_SETTINGS, type AjustesDeps, type Person, type Settings } from '../ajustes/AjustesScreen';
import type { SemanaDeps, MeTime } from '../semana/SemanaScreen';
import type { WeekPlanRow } from '../data/weekRepo';
import { buildWeek, shiftDay } from '@domain/week.ts';
import { planDay } from '@domain/notifications.ts';
import { drinkById } from '@domain/drinks.ts';
import type { Supplement } from '@domain/supplements.ts';
import { USER_TEMPLATE } from './template';
import type { HoySource } from '../hoy/HoyContainer';
import { weekStartOf } from '../data/hoyRepo';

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
  async loadTemplate() { return demoTemplate; },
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

const water: { day: string; ml: number; drink: string; caffeine_mg: number }[] = [];
const contacts: { person_id: string; at: string }[] = [];

export const demoHoySource: HoySource = {
  async loadRaw(day) {
    const ws = weekStartOf(day);
    const y = shiftDay(day, -1);
    const week = await demoSemanaDeps.loadWeek(ws);
    return {
      day, week, template: USER_TEMPLATE,
      healthDays: [{ day: y, sleep_min: 431, hrv_ms: 58, weight_kg: 78.4 }],
      workouts: [{ start_at: `${day}T09:12:00.000Z`, end_at: `${day}T10:05:00.000Z`, type: 'HIIT', avg_hr: 138, source: 'Polar' }],
      waterLogs: water.filter(w => w.day === day),
      persons: [{ id: 'p1', name: 'Mamá', every_days: 5 }, { id: 'p2', name: 'Marc', every_days: 10 }],
      contacts: [{ person_id: 'p1', at: `${shiftDay(day, -6)}T18:00:00Z` }, { person_id: 'p2', at: `${shiftDay(day, -3)}T18:00:00Z` }, ...contacts],
      meTime: (store.meTime.get(ws) ?? []).map(m => ({ day: m.day, start: m.start, label: m.label })),
      fallbackWeightKg: 78,
    };
  },
  async acceptMove() { /* en demo no se guarda */ },
  async addDrink(day, id) { const d = drinkById(id)!; water.push({ day, ml: d.ml, drink: d.id, caffeine_mg: d.caffeineMg }); },
  async markContacted(id) { contacts.push({ person_id: id, at: new Date().toISOString() }); },
};

let demoSettings: Settings | null = { ...DEFAULT_SETTINGS, sex: 'm', height_cm: 178, fallback_weight_kg: 78 };
let demoTemplate: Record<number, Activity[]> = USER_TEMPLATE;
let demoSupps: Supplement[] = [{ id: 'sup1', name: 'Creatina monohidrato', dose: '5 g', moment: 'post_entreno', active: true }];
let demoPersons: Person[] = [{ id: 'p1', name: 'Mamá', every_days: 5 }, { id: 'p2', name: 'Marc', every_days: 10 }];

export const demoAjustesDeps: AjustesDeps = {
  async loadSettings() { return demoSettings; },
  async saveSettings(s) { demoSettings = s; },
  async loadPersons() { return demoPersons; },
  async addPerson(p) { const n = { id: crypto.randomUUID(), ...p }; demoPersons = [...demoPersons, n]; return n; },
  async removePerson(id) { demoPersons = demoPersons.filter(p => p.id !== id); },
  async loadTemplate() { return demoTemplate; },
  async saveTemplate(t) { demoTemplate = t; },
  async loadSupplements() { return demoSupps; },
  async addSupplement(x) { const n = { id: crypto.randomUUID(), active: true, ...x }; demoSupps = [...demoSupps, n]; return n; },
  async removeSupplement(id) { demoSupps = demoSupps.filter(x => x.id !== id); },
  pushState: () => 'unsupported',
  async subscribe() { return 'unsupported'; },
};

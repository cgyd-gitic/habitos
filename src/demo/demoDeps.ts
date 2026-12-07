import { daysWithData, findInsights, type DayFeatures } from '@domain/patterns.ts';
import type { Activity, ContextKind } from '@domain/activities.ts';
import { DEFAULT_SETTINGS, type AjustesDeps, type Person, type Settings } from '../ajustes/AjustesScreen';
import type { SemanaDeps, MeTime } from '../semana/SemanaScreen';
import type { WeekPlanRow } from '../data/weekRepo';
import { buildWeek, shiftDay } from '@domain/week.ts';
import { planDay } from '@domain/notifications.ts';
import { drinkById } from '@domain/drinks.ts';
import { weeklyReview } from '@domain/weeklyReview.ts';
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
  async loadPatterns(today) {
    // 75 días inventados con efectos reales metidos a propósito: cafeína de tarde → menos sueño; entrenar → VFC algo más baja al día siguiente; 3 cirugías.
    const days: DayFeatures[] = Array.from({ length: 75 }, (_, k) => {
      const w = Math.sin(k * 1.3) * 0.5 + Math.cos(k * 0.7) * 0.5;
      return { day: shiftDay(today, k - 74), trainingMin: k % 7 < 5 ? 60 : 0, surgery: k % 23 === 10, meTime: k % 6 === 0, lateCaffeineMg: k % 3 === 0 ? 80 : 0, waterPct: 0.8 + w * 0.15 };
    });
    days.forEach((d, k) => {
      const prev = days[k - 1];
      d.sleepMin = Math.round(425 + Math.sin(k * 2.1) * 12 - (prev?.lateCaffeineMg ? 38 : 0));
      const afterSurgery = [1, 2, 3].map(n => days[k - n]?.surgery ? n : 0).find(Boolean);
      d.hrvMs = Math.round(58 + Math.cos(k * 1.7) * 3 - (prev?.trainingMin ? 4 : 0) - (afterSurgery ? 14 - afterSurgery * 4 : 0));
    });
    return { daysWithData: daysWithData(days), insights: findInsights(days) };
  },
  async loadReview(weekStart) {
    return weeklyReview({
      weekStart, acts: buildWeek(weekStart, demoTemplate, [], {}), wake: '06:15', disconnect: '22:00',
      healthDays: Array.from({ length: 6 }, (_, i) => ({ day: shiftDay(weekStart, i), sleep_min: [431, 402, 455, 380, 418, 470][i] })),
      workouts: [0, 1, 3].map(i => ({ start_at: `${shiftDay(weekStart, i)}T06:00:00Z`, end_at: `${shiftDay(weekStart, i)}T07:00:00Z`, type: 'HIIT' })),
      contacts: [{ person_id: 'p1', at: `${shiftDay(weekStart, 2)}T18:00:00Z` }],
      meTime: [{ day: shiftDay(weekStart, 5) }],
      supplements: demoSupps, supplementLogs: [0, 1, 2, 4, 5].map(i => ({ supplement_id: 'sup1', day: shiftDay(weekStart, i) })),
      weight: { avgKg: 78.3, prevAvgKg: 78, pctPerWeek: 0.38, status: 'en_rango' },
    });
  },
};

const water: { day: string; ml: number; drink: string; caffeine_mg: number }[] = [];
const contacts: { person_id: string; at: string }[] = [];
const suppLogs: { supplement_id: string; day: string }[] = [];

/** 56 días de Salud inventados pero verosímiles: pasos, sueño, FC en reposo, VFC y pesajes cada 2 días con subida lenta. */
function demoHealth(day: string) {
  return Array.from({ length: 56 }, (_, k) => {
    const n = 55 - k; // días atrás
    const d = shiftDay(day, -n);
    const w = Math.sin(k * 1.7) * 0.5 + Math.cos(k * 0.9) * 0.5; // -1..1, determinista
    return {
      day: d,
      steps: n === 0 ? 6480 : Math.round(9200 + w * 2600),
      sleep_min: n === 0 ? undefined : Math.round(420 + w * 35),
      rhr: Math.round(52 - k * 0.04 + w * 2),
      hrv_ms: Math.round(56 + k * 0.08 + w * 6),
      weight_kg: k % 2 === 0 ? Math.round((77.2 + k * 0.022 + w * 0.15) * 10) / 10 : undefined,
    };
  });
}

export const demoHoySource: HoySource = {
  async loadRaw(day) {
    const ws = weekStartOf(day);
    const week = await demoSemanaDeps.loadWeek(ws);
    return {
      day, week, template: USER_TEMPLATE,
      healthDays: demoHealth(day),
      workouts: [{ start_at: `${day}T09:12:00.000Z`, end_at: `${day}T10:05:00.000Z`, type: 'HIIT', avg_hr: 138, source: 'Polar' }],
      waterLogs: water.filter(w => w.day === day),
      persons: [{ id: 'p1', name: 'Mamá', every_days: 5 }, { id: 'p2', name: 'Luis', every_days: 10 }],
      contacts: [{ person_id: 'p1', at: `${shiftDay(day, -6)}T18:00:00Z` }, { person_id: 'p2', at: `${shiftDay(day, -3)}T18:00:00Z` }, ...contacts],
      meTime: (store.meTime.get(ws) ?? []).map(m => ({ day: m.day, start: m.start, label: m.label })),
      fallbackWeightKg: 78,
      supplements: demoSupps, supplementLogs: suppLogs,
    };
  },
  async acceptMove() { /* en demo no se guarda */ },
  async addDrink(day, id) { const d = drinkById(id)!; water.push({ day, ml: d.ml, drink: d.id, caffeine_mg: d.caffeineMg }); },
  async markContacted(id) { contacts.push({ person_id: id, at: new Date().toISOString() }); },
  async markSupplement(day, id) { suppLogs.push({ supplement_id: id, day }); },
};

let demoSettings: Settings | null = { ...DEFAULT_SETTINGS, sex: 'm', height_cm: 178, fallback_weight_kg: 78 };
let demoTemplate: Record<number, Activity[]> = USER_TEMPLATE;
let demoSupps: Supplement[] = [{ id: 'sup1', name: 'Creatina monohidrato', dose: '5 g', moment: 'post_entreno', active: true }];
let demoPersons: Person[] = [{ id: 'p1', name: 'Mamá', every_days: 5 }, { id: 'p2', name: 'Luis', every_days: 10 }];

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

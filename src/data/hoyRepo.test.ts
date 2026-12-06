import { composeHoyData } from './hoyRepo';
import type { Activity } from '@domain/activities.ts';

const tpl: Record<number, Activity[]> = { 2: [{ id: 'cf', day: '', kind: 'crossfit', optional: false, details: {} }, { id: 'tr', day: '', kind: 'trabajo', optional: false, details: {} }] };
const base = {
  day: '2026-12-08', week: { plan: null, activities: [], blocks: [], contexts: {} }, template: tpl,
  healthDays: [] as { day: string; sleep_min?: number; weight_kg?: number }[], workouts: [], waterLogs: [] as { day: string; ml: number }[],
  persons: [], contacts: [], meTime: [], fallbackWeightKg: 75,
};

test('sin plan guardado usa la plantilla', () => {
  expect(composeHoyData(base).acts.map(a => a.kind)).toEqual(['crossfit', 'trabajo']);
});
test('el sueño se toma de hoy o, si no hay, de ayer', () => {
  expect(composeHoyData({ ...base, healthDays: [{ day: '2026-12-07', sleep_min: 410 }] }).health?.sleep_min).toBe(410);
  expect(composeHoyData(base).health).toBeNull();
});
test('objetivo de agua con el último peso de Salud y el entreno del día', () => {
  expect(composeHoyData({ ...base, healthDays: [{ day: '2026-12-01', weight_kg: 80 }] }).targetMl).toBe(3400);
  expect(composeHoyData(base).targetMl).toBe(3250);
});
test('suma el agua de hoy', () => {
  expect(composeHoyData({ ...base, waterLogs: [{ day: '2026-12-08', ml: 250 }, { day: '2026-12-08', ml: 500 }, { day: '2026-12-07', ml: 999 }] }).waterMl).toBe(750);
});

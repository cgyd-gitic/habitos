import { expandSurgery, expandCongress, buildWeek, classifyDay } from './week.ts';
import type { Activity, ActivityKind } from './activities.ts';

let n = 0;
const a = (kind: ActivityKind, extra: Partial<Activity> = {}): Activity =>
  ({ id: `t${n++}`, day: '', kind, optional: false, details: {}, ...extra });

// 1 = lunes … 7 = domingo
const TEMPLATE: Record<number, Activity[]> = {
  1: [a('crossfit'), a('trabajo'), a('clase')],
  2: [a('crossfit'), a('trabajo')],
  3: [a('crossfit'), a('trabajo'), a('clase')],
  4: [a('crossfit'), a('trabajo'), a('fuerza')],
  5: [a('cf_equipo'), a('crossfit', { start: '08:00', end: '09:00' }), a('trabajo'), a('clase')],
  6: [a('cf_equipo', { optional: true })],
  7: [],
};

const surgeryBlock = (start: string, followUpDays: number): Activity =>
  a('cirugia', { day: start, blockId: 'b1', details: { followUpDays } });

test('cirugía: día 1 08:00 → 20:30 del día siguiente y 6 días de seguimiento', () => {
  const s = expandSurgery('2026-12-09');
  expect(s[0]).toEqual({ day: '2026-12-09', phase: 'dia1', start: '08:00', end: '24:00' });
  expect(s[1]).toEqual({ day: '2026-12-10', phase: 'dia1_fin', start: '00:00', end: '20:30' });
  expect(s.slice(2).map(x => x.day)).toEqual(['2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16']);
  expect(s[2]).toMatchObject({ phase: 'seguimiento', start: '08:30', end: '20:30' });
});

test('cirugía con 3 días de seguimiento', () => expect(expandSurgery('2026-12-09', 3)).toHaveLength(5));

test('el bloque cruza a la semana siguiente', () => {
  const next = buildWeek('2026-12-14', TEMPLATE, [surgeryBlock('2026-12-09', 6)], {});
  expect(next.filter(x => x.day === '2026-12-14' && x.kind === 'trabajo')).toHaveLength(0);
  expect(classifyDay('2026-12-16', next)).toBe('cirugia_seguimiento');
  expect(classifyDay('2026-12-17', next)).toBe('trabajo');
});

test('el bloque sustituye Trabajo y Clase y vuelve opcional el entreno', () => {
  const w = buildWeek('2026-12-07', TEMPLATE, [surgeryBlock('2026-12-09', 6)], {});
  const fri = w.filter(x => x.day === '2026-12-11');
  expect(fri.some(x => x.kind === 'trabajo' || x.kind === 'clase')).toBe(false);
  expect(fri.find(x => x.kind === 'cf_equipo')?.optional).toBe(true);
  expect(classifyDay('2026-12-09', w)).toBe('cirugia_d1');
  expect(classifyDay('2026-12-10', w)).toBe('cirugia_d1');
});

test('festivo no quita el entreno pero el día no es de trabajo', () => {
  const w = buildWeek('2026-12-07', TEMPLATE, [], { '2026-12-08': 'festivo' });
  expect(w.some(x => x.day === '2026-12-08' && x.kind === 'crossfit')).toBe(true);
  expect(classifyDay('2026-12-08', w, 'festivo')).toBe('libre');
});

test('congreso: días intermedios tipo congreso', () => {
  const w = buildWeek('2026-12-07', TEMPLATE, expandCongress('2026-12-10', '2026-12-12', 'gimnasio', true), {});
  expect(classifyDay('2026-12-11', w)).toBe('congreso');
  expect(w.filter(x => x.day === '2026-12-11' && x.kind === 'trabajo')).toHaveLength(0);
});

test('buildWeek rellena fechas y horas por defecto de la plantilla', () => {
  const w = buildWeek('2026-12-07', TEMPLATE, [], {});
  const cf = w.find(x => x.day === '2026-12-07' && x.kind === 'crossfit')!;
  expect(cf).toMatchObject({ start: '07:00', end: '08:00' });
  expect(new Set(w.map(x => x.id)).size).toBe(w.length);
});

import { composeWeekActs } from './week.ts';
test('composeWeekActs: sin plan usa plantilla, aplica bloques y quita Trabajo en festivo', () => {
  const acts = composeWeekActs('2026-12-07', null, TEMPLATE, [surgeryBlock('2026-12-09', 6)], { '2026-12-07': 'festivo' });
  expect(acts.some(x => x.day === '2026-12-07' && x.kind === 'trabajo')).toBe(false);
  expect(acts.some(x => x.day === '2026-12-11' && x.kind === 'trabajo')).toBe(false);
  expect(acts.some(x => x.day === '2026-12-07' && x.kind === 'crossfit')).toBe(true);
});
test('composeWeekActs: con plan usa sus actividades', () => {
  const own = [a('fuerza', { day: '2026-12-08', start: '19:00', end: '19:50' })];
  expect(composeWeekActs('2026-12-07', own, TEMPLATE, [], {}).map(x => x.kind)).toEqual(['fuerza']);
});

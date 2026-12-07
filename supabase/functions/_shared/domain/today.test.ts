import { detectMismatches, personsDue, weeklyBalance } from './today.ts';
import type { Activity, ActivityKind } from './activities.ts';
import type { HealthWorkoutRow } from './health.ts';

const act = (day: string, kind: ActivityKind, start?: string, end?: string, extra: Partial<Activity> = {}): Activity =>
  ({ id: `${day}-${kind}`, day, kind, start, end, optional: false, details: {}, ...extra });
const CF_0700 = act('2026-12-08', 'crossfit', '07:00', '08:00');
const workout = (startUtc: string, minutes: number): HealthWorkoutRow =>
  ({ start_at: startUtc, end_at: new Date(Date.parse(startUtc) + minutes * 60000).toISOString(), type: 'HIIT' });

test('entreno a las 10:12 con CrossFit planificado a las 07:00 → moved', () => {
  const m = detectMismatches('2026-12-08', [CF_0700], [workout('2026-12-08T09:12:00Z', 53)]);
  expect(m).toEqual([expect.objectContaining({ kind: 'moved', activityId: CF_0700.id, from: '07:00', to: '10:12' })]);
});
test('entreno a las 07:20 → sin aviso', () =>
  expect(detectMismatches('2026-12-08', [CF_0700], [workout('2026-12-08T06:20:00Z', 55)])).toEqual([]));
test('sin datos de Salud → ninguna sugerencia', () => expect(detectMismatches('2026-12-08', [CF_0700], [])).toEqual([]));
test('entreno sin plan → unplanned', () =>
  expect(detectMismatches('2026-12-13', [], [workout('2026-12-13T10:00:00Z', 40)])[0].kind).toBe('unplanned'));
test('entreno de menos de 20 min se ignora', () =>
  expect(detectMismatches('2026-12-13', [], [workout('2026-12-13T10:00:00Z', 12)])).toEqual([]));
test('entreno de otro día no cuenta', () =>
  expect(detectMismatches('2026-12-08', [CF_0700], [workout('2026-12-09T09:12:00Z', 53)])).toEqual([]));
test('dos entrenos planificados: cada entreno se empareja con el más cercano', () => {
  const day = [CF_0700, act('2026-12-08', 'gimnasticos', '19:00', '20:00')];
  const m = detectMismatches('2026-12-08', day, [workout('2026-12-08T06:05:00Z', 55), workout('2026-12-08T18:02:00Z', 60)]);
  expect(m).toEqual([]);
});

test('persona vencida y nunca contactada', () => {
  const r = personsDue([{ id: 'a', name: 'Mamá', every_days: 5 }, { id: 'b', name: 'Luis', every_days: 7 }],
    [{ person_id: 'a', at: '2026-12-01T18:00:00Z' }], '2026-12-07');
  expect(r.map(x => [x.name, x.daysSince])).toEqual([['Luis', null], ['Mamá', 6]]);
});
test('persona contactada hace poco no está vencida', () =>
  expect(personsDue([{ id: 'a', name: 'Mamá', every_days: 5 }], [{ person_id: 'a', at: '2026-12-05T18:00:00Z' }], '2026-12-07')).toEqual([]));

test('balance: el bloque de cirugía d1 cuenta 36,5 h de trabajo', () => {
  const acts = [act('2026-12-09', 'cirugia', '08:00', '24:00', { details: { phase: 'dia1' } }), act('2026-12-10', 'cirugia', '00:00', '20:30', { details: { phase: 'dia1_fin' } })];
  expect(weeklyBalance(acts, [], []).workHours).toBeCloseTo(36.5);
});
test('balance: trabajo sin hora cuenta 8 h y cada entreno o tiempo para ti 1 h', () => {
  const acts = [act('2026-12-07', 'trabajo'), act('2026-12-07', 'crossfit', '07:00', '08:00')];
  expect(weeklyBalance(acts, [], [{ day: '2026-12-07' }])).toEqual({ workHours: 8, otherHours: 2 });
});
test('balance: si hay entrenos de Salud se usan en vez de los planificados', () => {
  const acts = [act('2026-12-07', 'crossfit', '07:00', '08:00'), act('2026-12-08', 'crossfit', '07:00', '08:00')];
  expect(weeklyBalance(acts, [workout('2026-12-07T06:00:00Z', 60)], []).otherHours).toBe(1);
});

test('entreno planificado sin hora (piscina) se empareja sin sugerencias', () => {
  const day = [act('2026-12-13', 'piscina', undefined, undefined, { optional: true })];
  expect(detectMismatches('2026-12-13', day, [workout('2026-12-13T10:00:00Z', 40)])).toEqual([]);
});

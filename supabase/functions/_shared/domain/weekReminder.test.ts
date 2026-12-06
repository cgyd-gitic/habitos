import { pendingWeekReminders } from './weekReminder.ts';

const none = () => false;

test('sábado 20:05 sin la semana siguiente generada → aviso de las 20:00 sobre la semana del 14', () => {
  const r = pendingWeekReminders('2026-12-12T19:05:00Z', none, new Set());
  expect(r).toEqual([expect.objectContaining({ fireAt: '2026-12-12T19:00:00.000Z', weekStart: '2026-12-14', kind: 'semana_pendiente' })]);
  expect(r[0].body).toMatch(/aún no/i);
});

test('si la semana ya está generada no hay aviso', () => {
  expect(pendingWeekReminders('2026-12-12T19:05:00Z', ws => ws === '2026-12-14', new Set())).toEqual([]);
});

test('domingo 12:10 y 20:10 también avisan; lunes 08:10 avisa de la semana en curso', () => {
  expect(pendingWeekReminders('2026-12-13T11:10:00Z', none, new Set())[0].weekStart).toBe('2026-12-14');
  expect(pendingWeekReminders('2026-12-13T19:10:00Z', none, new Set())[0].weekStart).toBe('2026-12-14');
  expect(pendingWeekReminders('2026-12-14T07:10:00Z', none, new Set())[0]).toMatchObject({ weekStart: '2026-12-14', fireAt: '2026-12-14T07:00:00.000Z' });
});

test('fuera de las horas de aviso (o más de 30 min tarde) no hay nada', () => {
  expect(pendingWeekReminders('2026-12-12T19:40:00Z', none, new Set())).toEqual([]);
  expect(pendingWeekReminders('2026-12-10T19:05:00Z', none, new Set())).toEqual([]);
});

test('no avisa durante una cirugía', () => {
  expect(pendingWeekReminders('2026-12-12T19:05:00Z', none, new Set(['2026-12-12']))).toEqual([]);
});

test('en verano respeta la hora local', () => {
  expect(pendingWeekReminders('2026-06-13T18:05:00Z', none, new Set())[0].fireAt).toBe('2026-06-13T18:00:00.000Z');
});

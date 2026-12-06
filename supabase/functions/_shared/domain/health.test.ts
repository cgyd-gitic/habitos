import { HealthPayloadSchema, normalizeHealth, type HealthPayload } from './health.ts';

const W = { start: '2026-12-08T10:12:00+01:00', end: '2026-12-08T11:05:00+01:00', type: 'HIIT', avgHr: 138, source: 'Polar' };

test('payload válido se normaliza; campos ausentes no se convierten en null', () => {
  const { daily } = normalizeHealth({ days: [{ day: '2026-12-07', steps: 9000 }], workouts: [] });
  expect(daily[0]).toEqual({ day: '2026-12-07', steps: 9000 });
});

test('mapea nombres a columnas', () => {
  const { daily } = normalizeHealth({ days: [{ day: '2026-12-07', sleepMin: 420, hrvMs: 58, weightKg: 78.4, fatPct: 14.2, rhr: 52 }], workouts: [] });
  expect(daily[0]).toEqual({ day: '2026-12-07', sleep_min: 420, hrv_ms: 58, weight_kg: 78.4, fat_pct: 14.2, rhr: 52 });
});

test('entrenos duplicados en el mismo payload se deduplican', () =>
  expect(normalizeHealth({ days: [], workouts: [W, W] }).workouts).toHaveLength(1));

test('más de 120 días se rechaza', () =>
  expect(HealthPayloadSchema.safeParse({ days: Array(121).fill({ day: '2026-01-01' }), workouts: [] }).success).toBe(false));

test('fecha mal formada se rechaza', () =>
  expect(HealthPayloadSchema.safeParse({ days: [{ day: '7/12/2026' }], workouts: [] }).success).toBe(false));

test('hora con zona del Atajo se convierte a UTC', () =>
  expect(normalizeHealth({ days: [], workouts: [W] }).workouts[0].start_at).toBe('2026-12-08T09:12:00.000Z'));

test('números como texto con coma (Atajos en español) se aceptan', () => {
  const p = HealthPayloadSchema.parse({ days: [{ day: '2026-12-07', weightKg: '78,4' }], workouts: [] }) as HealthPayload;
  expect(normalizeHealth(p).daily[0].weight_kg).toBe(78.4);
});

test('dos días iguales en el payload se fusionan sin perder campos', () => {
  const { daily } = normalizeHealth({ days: [{ day: '2026-12-07', steps: 100 }, { day: '2026-12-07', sleepMin: 400 }], workouts: [] });
  expect(daily).toEqual([{ day: '2026-12-07', steps: 100, sleep_min: 400 }]);
});

import { safeEqual } from './health.ts';
test('safeEqual compara tokens', () => {
  expect(safeEqual('abc123', 'abc123')).toBe(true);
  expect(safeEqual('abc123', 'abc124')).toBe(false);
  expect(safeEqual('abc', 'abcd')).toBe(false);
});

test('campos vacíos o null del Atajo se ignoran (no se guardan como 0)', () => {
  const p = HealthPayloadSchema.parse({ days: [{ day: '2026-12-07', weightKg: '', sleepMin: ' ', steps: null, hrvMs: '58' }], workouts: [] });
  const rows = normalizeHealth(p).daily;
  expect(rows).toEqual([{ day: '2026-12-07', hrv_ms: 58 }]);
});

test('un peso de 0 se rechaza', () => {
  expect(HealthPayloadSchema.safeParse({ days: [{ day: '2026-12-07', weightKg: 0 }], workouts: [] }).success).toBe(false);
});

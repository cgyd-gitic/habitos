import { weightTrend } from './weightTrend.ts';

const w = (day: string, kg: number) => ({ day, weight_kg: kg });
const PREV = [w('2026-11-25', 78.0), w('2026-11-27', 78.0), w('2026-11-29', 78.0)];

test('media de 7 días frente a los 7 anteriores: +0,38 %/semana está en rango', () => {
  expect(weightTrend([...PREV, w('2026-12-02', 78.3), w('2026-12-04', 78.3), w('2026-12-06', 78.3)], '2026-12-07'))
    .toEqual({ avgKg: 78.3, prevAvgKg: 78, pctPerWeek: 0.38, status: 'en_rango' });
});

test('más de +0,5 %/semana es rápido y menos de +0,25 % es lento', () => {
  expect(weightTrend([...PREV, w('2026-12-02', 79), w('2026-12-04', 79), w('2026-12-06', 79)], '2026-12-07')?.status).toBe('rapido');
  expect(weightTrend([...PREV, w('2026-12-02', 78.1), w('2026-12-04', 78.1), w('2026-12-06', 78.1)], '2026-12-07')?.status).toBe('lento');
});

test('con menos de 3 pesajes en una ventana: faltan datos (pero se da la media que haya)', () => {
  expect(weightTrend([...PREV, w('2026-12-06', 78.4)], '2026-12-07')).toEqual({ avgKg: 78.4, prevAvgKg: 78, pctPerWeek: null, status: 'faltan_datos' });
});

test('sin pesajes recientes no hay tendencia; los ceros se ignoran', () => {
  expect(weightTrend([w('2026-12-06', 0), { day: '2026-12-05' }], '2026-12-07')).toBeNull();
});

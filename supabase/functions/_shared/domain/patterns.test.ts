import { robustBaseline, readiness, buildFeatures, findInsights, type DayFeatures } from './patterns.ts';
import { shiftDay } from './week.ts';

const TODAY = '2026-12-06';
const past = (n: number, f: (k: number) => object) => Array.from({ length: n }, (_, k) => ({ day: shiftDay(TODAY, -(n - k)), ...f(k) }));

describe('robustBaseline', () => {
  it('usa mediana y MAD y exige 7 valores', () => {
    expect(robustBaseline([1, 2, 3, 4, 5, 6])).toBeNull();
    expect(robustBaseline([50, 52, 54, 56, 58, 60, 100])).toEqual({ median: 56, mad: 4, n: 7 });
  });
});

describe('readiness', () => {
  const base = past(20, k => ({ hrv_ms: 55 + (k % 5) - 2, rhr: 52 + (k % 3) - 1 })); // mediana VFC 55, FC 52
  it('VFC muy por debajo de tu base → baja', () => {
    expect(readiness([...base, { day: TODAY, hrv_ms: 44, rhr: 53 }], TODAY)).toMatchObject({ status: 'baja' });
  });
  it('FC en reposo muy alta también → baja', () => {
    expect(readiness([...base, { day: TODAY, hrv_ms: 55, rhr: 58 }], TODAY).status).toBe('baja');
  });
  it('VFC por encima y FC normal → buena', () => {
    expect(readiness([...base, { day: TODAY, hrv_ms: 60, rhr: 51 }], TODAY)).toMatchObject({ status: 'buena', hrvDelta: 5 });
  });
  it('dentro de lo habitual → normal', () => {
    expect(readiness([...base, { day: TODAY, hrv_ms: 55, rhr: 52 }], TODAY).status).toBe('normal');
  });
  it('sin base suficiente o sin VFC de hoy → faltan_datos', () => {
    expect(readiness([{ day: TODAY, hrv_ms: 50 }], TODAY).status).toBe('faltan_datos');
    expect(readiness(base, TODAY).status).toBe('faltan_datos');
  });
});

describe('buildFeatures', () => {
  it('junta Salud, entrenos, cirugías, agua y cafeína de tarde por día (hora de Madrid)', () => {
    const f = buildFeatures({
      from: '2026-12-05', to: '2026-12-06', weightKg: 80,
      healthDays: [{ day: '2026-12-06', sleep_min: 400, hrv_ms: 50, rhr: 52, steps: 12000 }],
      workouts: [{ start_at: '2026-12-05T07:00:00Z', end_at: '2026-12-05T08:00:00Z', type: 'HIIT' }],
      activities: [{ day: '2026-12-06', kind: 'cirugia' }],
      waterLogs: [
        { day: '2026-12-05', ml: 2500, logged_at: '2026-12-05T09:00:00Z' },
        { day: '2026-12-05', ml: 100, drink: 'cafe', caffeine_mg: 80, logged_at: '2026-12-05T15:30:00Z' }, // 16:30 Madrid
        { day: '2026-12-06', ml: 100, drink: 'cafe', caffeine_mg: 80, logged_at: '2026-12-06T08:00:00Z' },
      ],
      meTime: [{ day: '2026-12-05' }],
    });
    expect(f).toEqual([
      { day: '2026-12-05', trainingMin: 60, surgery: false, lateCaffeineMg: 80, waterPct: 0.76, meTime: true },
      { day: '2026-12-06', sleepMin: 400, hrvMs: 50, rhr: 52, steps: 12000, trainingMin: 0, surgery: true, lateCaffeineMg: 0, waterPct: 0.04, meTime: false },
    ]);
  });
  it('sin registros de bebida ese día, agua y cafeína quedan sin dato', () => {
    const [d] = buildFeatures({ from: TODAY, to: TODAY, weightKg: 80, healthDays: [], workouts: [], activities: [], waterLogs: [], meTime: [] });
    expect(d.waterPct).toBeUndefined();
    expect(d.lateCaffeineMg).toBeUndefined();
  });
});

describe('findInsights', () => {
  const days = (n: number, f: (k: number) => Partial<DayFeatures>): DayFeatures[] =>
    Array.from({ length: n }, (_, k) => ({ day: shiftDay(TODAY, k - n + 1), trainingMin: 0, surgery: false, meTime: false, ...f(k) }));

  it('detecta que la cafeína de tarde recorta el sueño de esa noche', () => {
    // días pares con cafeína de tarde; la noche siguiente (sueño del día k+1) duerme ~45 min menos
    const f = days(30, k => ({ lateCaffeineMg: k % 2 === 0 ? 80 : 0, sleepMin: k % 2 === 1 ? 375 + (k % 3) * 5 : 420 + (k % 3) * 5 }));
    const ins = findInsights(f);
    expect(ins[0]).toMatchObject({ id: 'cafeina_tarde', strength: 'probable', nWith: 15, nWithout: 14 });
    expect(ins[0].diff).toBeCloseTo(-45, 0);
    expect(ins[0].text).toMatch(/cafeína después de las 14:00 duermes 45 min menos/);
  });

  it('no inventa patrones con pocos días o sin diferencia práctica', () => {
    expect(findInsights(days(6, k => ({ lateCaffeineMg: k % 2 ? 80 : 0, sleepMin: k % 2 ? 420 : 300 })))).toEqual([]);
    expect(findInsights(days(30, k => ({ lateCaffeineMg: k % 2 ? 80 : 0, sleepMin: 420 + (k % 4) })))).toEqual([]);
  });

  it('mide cuántos días tarda la VFC en volver a tu nivel tras una cirugía', () => {
    // base 55 ms; dos cirugías: tras la primera vuelve al 3.er día, tras la segunda al 2.º
    const hrv: Record<number, number> = { 20: 40, 21: 45, 22: 50, 23: 56, 30: 42, 31: 48, 32: 57 };
    const f = days(40, k => ({ hrvMs: hrv[k] ?? 55 + (k % 3) - 1, surgery: k === 20 || k === 30 }));
    expect(findInsights(f).find(i => i.id === 'cirugia_recuperacion')).toMatchObject({ diff: 2.5, nWith: 2 });
  });
});

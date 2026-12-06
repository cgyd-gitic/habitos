import { dailySeries, todayActivity, weeklyWeightMeans } from './healthSeries.ts';

describe('dailySeries', () => {
  it('devuelve los últimos n días terminando hoy, con null en los huecos', () => {
    const rows = [{ day: '2026-12-04', steps: 8000 }, { day: '2026-12-06', steps: 3000 }, { day: '2026-12-01', steps: 9999 }];
    expect(dailySeries(rows, '2026-12-06', 'steps', 3)).toEqual([
      { day: '2026-12-04', value: 8000 }, { day: '2026-12-05', value: null }, { day: '2026-12-06', value: 3000 },
    ]);
  });
  it('ignora ceros y valores no numéricos (Salud manda 0 cuando no hay dato)', () => {
    expect(dailySeries([{ day: '2026-12-06', rhr: 0 }], '2026-12-06', 'rhr', 1)).toEqual([{ day: '2026-12-06', value: null }]);
  });
});

describe('weeklyWeightMeans', () => {
  it('agrupa por semana de lunes a domingo y redondea a 0,1 kg', () => {
    const rows = [
      { day: '2026-11-23', weight_kg: 78.0 }, { day: '2026-11-25', weight_kg: 78.3 }, // semana del 23
      { day: '2026-12-01', weight_kg: 78.4 }, { day: '2026-12-06', weight_kg: 78.7 }, // semana del 30
    ];
    expect(weeklyWeightMeans(rows, '2026-12-06', 3)).toEqual([
      { weekStart: '2026-11-16', kg: null }, { weekStart: '2026-11-23', kg: 78.2 }, { weekStart: '2026-11-30', kg: 78.6 },
    ]);
  });
});

describe('todayActivity', () => {
  it('suma minutos de entrenos del día (hora de Madrid) y pondera la FC media por duración', () => {
    const w = [
      { start_at: '2026-12-06T06:00:00.000Z', end_at: '2026-12-06T07:00:00.000Z', type: 'HIIT', avg_hr: 140 },
      { start_at: '2026-12-06T17:00:00.000Z', end_at: '2026-12-06T17:30:00.000Z', type: 'Walk', avg_hr: 110 },
      { start_at: '2026-12-05T23:30:00.000Z', end_at: '2026-12-06T00:10:00.000Z', type: 'Run' }, // ya es día 6 en Madrid
      { start_at: '2026-12-05T10:00:00.000Z', end_at: '2026-12-05T11:00:00.000Z', type: 'HIIT', avg_hr: 150 },
    ];
    expect(todayActivity(w, '2026-12-06')).toEqual({ minutes: 130, sessions: 3, avgHr: 130 });
  });
  it('sin entrenos devuelve ceros y FC null', () => {
    expect(todayActivity([], '2026-12-06')).toEqual({ minutes: 0, sessions: 0, avgHr: null });
  });
});

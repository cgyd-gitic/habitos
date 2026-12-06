import { momentTimes, supplementsForDay } from './supplements.ts';
import type { Activity } from './activities.ts';

const cf: Activity = { id: 'c', day: '2026-12-07', kind: 'crossfit', start: '07:00', end: '08:00', optional: false, details: {} };

test('horas de cada momento con entreno', () => {
  expect(momentTimes([cf], '06:15', '22:00')).toEqual({ desayuno: '07:00', pre_entreno: '06:30', post_entreno: '08:15', comida: '14:00', cena: '21:00', dormir: '21:30' });
});
test('sin entreno: post-entreno con la comida y sin pre-entreno', () => {
  expect(momentTimes([], '06:15', '22:00')).toMatchObject({ pre_entreno: null, post_entreno: '14:00' });
});
test('suplementos del día ordenados por hora, con «tomado» según el registro de hoy', () => {
  const s = [
    { id: 'm', name: 'Magnesio', dose: '300 mg', moment: 'dormir' as const, active: true },
    { id: 'c', name: 'Creatina', dose: '5 g', moment: 'post_entreno' as const, active: true },
    { id: 'x', name: 'Viejo', dose: '', moment: 'comida' as const, active: false },
  ];
  expect(supplementsForDay(s, [cf], '06:15', '22:00', [{ supplement_id: 'c', day: '2026-12-07' }], '2026-12-07')).toEqual([
    { id: 'c', label: 'Creatina 5 g', time: '08:15', taken: true },
    { id: 'm', label: 'Magnesio 300 mg', time: '21:30', taken: false },
  ]);
});

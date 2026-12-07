import { bmrKcal, dailyEnergy } from './energy.ts';

test('metabolismo basal con Mifflin-St Jeor', () => {
  expect(bmrKcal({ sex: 'm', weightKg: 80, heightCm: 178, age: 35 })).toBe(1743); // 800 + 1112,5 − 175 + 5 = 1742,5
  expect(bmrKcal({ sex: 'f', weightKg: 60, heightCm: 165, age: 35 })).toBe(1295);  // 600 + 1031,25 − 175 − 161
  expect(bmrKcal({ sex: null, weightKg: 80, heightCm: 178, age: 35 })).toBeNull();
});

test('gasto del día: basal + 10 % digestión + energía activa de Salud', () => {
  expect(dailyEnergy({ bmr: 1800, activeKcal: 650, steps: 12000, weightKg: 80 })).toEqual({ bmr: 1800, active: 650, source: 'salud', total: 2630 });
});

test('sin energía activa se estima con los pasos', () => {
  expect(dailyEnergy({ bmr: 1800, steps: 10000, weightKg: 80 })).toEqual({ bmr: 1800, active: 400, source: 'pasos', total: 2380 });
});

test('sin basal no se inventa el total', () => {
  expect(dailyEnergy({ bmr: null, activeKcal: 500, weightKg: 80 })).toBeNull();
});

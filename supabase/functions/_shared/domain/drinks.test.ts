import { DRINKS, drinkById, hydrationMl } from './drinks.ts';

test('cada bebida tiene cantidad aproximada; el agua es un vaso de 250 ml', () => {
  expect(drinkById('agua')).toMatchObject({ ml: 250, caffeineMg: 0, hydrates: true });
  expect(DRINKS.every(d => d.ml > 0)).toBe(true);
});
test('el café hidrata (dosis habituales) y el alcohol no', () => {
  expect(hydrationMl('cafe', 100)).toBe(100);
  expect(hydrationMl('cerveza', 330)).toBe(0);
  expect(hydrationMl('desconocida', 200)).toBe(200);
});

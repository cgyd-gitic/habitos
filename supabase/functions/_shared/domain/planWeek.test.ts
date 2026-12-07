import { formatInTimeZone } from 'date-fns-tz';
import { planWeek, deleteWindow } from './planWeek.ts';
import type { NotifSettings } from './notifications.ts';

const S: NotifSettings = { wake: '06:15', disconnect: '22:00', workStart: '08:30', workEnd: '18:00', disabled: [] };
const days = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'];
const base = { days, acts: [], contexts: {}, weightKg: 78, settings: S, persons: [], contacts: [], meTime: [], supplements: [] };
const personDays = (n: ReturnType<typeof planWeek>) => n.filter(x => x.kind === 'persona').map(x => formatInTimeZone(x.fireAt, 'Europe/Madrid', 'yyyy-MM-dd'));

test('una persona se recuerda el día en que le toca, no el lunes', () => {
  const n = planWeek({ ...base, persons: [{ id: 'p1', name: 'Mamá', every_days: 7 }], contacts: [{ person_id: 'p1', at: '2026-12-03T18:00:00Z' }] });
  expect(personDays(n)).toEqual(['2026-12-10', '2026-12-13']);
});

test('como mucho un recordatorio cada 3 días por persona', () => {
  const n = planWeek({ ...base, persons: [{ id: 'p1', name: 'Luis', every_days: 2 }] });
  expect(personDays(n)).toEqual(['2026-12-07', '2026-12-10', '2026-12-13']);
});

test('sin contacto previo se recuerda el primer día', () => {
  const n = planWeek({ ...base, persons: [{ id: 'p1', name: 'Ana', every_days: 30 }] });
  expect(personDays(n)[0]).toBe('2026-12-07');
});

test('ventana de borrado en hora local: verano empieza a las 00:00 de Madrid (22:00 UTC)', () => {
  expect(deleteWindow(['2026-06-01', '2026-06-07'])).toEqual({ from: '2026-05-31T22:00:00.000Z', to: '2026-06-08T01:00:00.000Z' });
  expect(deleteWindow(['2026-12-07', '2026-12-13'])).toEqual({ from: '2026-12-06T23:00:00.000Z', to: '2026-12-14T02:00:00.000Z' });
});

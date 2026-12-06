import { signSnooze, verifySnooze } from './snoozeToken.ts';

test('token firmado se verifica y devuelve el usuario', async () => {
  const t = await signSnooze('user-1', 'secreto');
  expect(await verifySnooze(t, 'secreto')).toBe('user-1');
});
test('token manipulado o con otra clave se rechaza', async () => {
  const t = await signSnooze('user-1', 'secreto');
  expect(await verifySnooze(t.replace('user-1', 'user-2'), 'secreto')).toBeNull();
  expect(await verifySnooze(t, 'otra')).toBeNull();
});
test('token caducado (más de 24 h) se rechaza', async () => {
  const t = await signSnooze('user-1', 'secreto', Date.parse('2026-12-01T00:00:00Z'));
  expect(await verifySnooze(t, 'secreto', Date.parse('2026-12-02T00:00:01Z'))).toBeNull();
});

import { clear } from 'idb-keyval';
import { enqueue, flush, pending, type QueuedOp } from './offlineQueue';

const op = (clientId: string): QueuedOp => ({ table: 'water_log', row: { ml: 250, client_id: clientId }, clientId });
beforeEach(() => clear());

test('la cola guarda sin red y envía en orden al volver', async () => {
  await enqueue(op('a')); await enqueue(op('b'));
  const sent: string[] = [];
  expect(await flush(async o => { sent.push(o.clientId); })).toBe(2);
  expect(sent).toEqual(['a', 'b']);
  expect(await pending()).toEqual([]);
});

test('si un envío falla, se conserva y no se pierde lo posterior', async () => {
  await enqueue(op('a')); await enqueue(op('b'));
  await flush(async o => { if (o.clientId === 'a') throw new Error('offline'); });
  expect((await pending()).map(o => o.clientId)).toEqual(['a', 'b']);
});

test('encolar dos veces el mismo clientId no lo duplica', async () => {
  await enqueue(op('a')); await enqueue(op('a'));
  expect(await pending()).toHaveLength(1);
});

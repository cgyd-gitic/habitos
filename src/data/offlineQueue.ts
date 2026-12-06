import { get, set } from 'idb-keyval';

export interface QueuedOp { table: 'water_log' | 'contact_log' | 'supplement_log'; row: Record<string, unknown>; clientId: string }

const KEY = 'offline-queue';
let chain: Promise<unknown> = Promise.resolve();
// serializa accesos para que dos llamadas seguidas no se pisen
const serial = <T>(fn: () => Promise<T>): Promise<T> => { const p = chain.then(fn, fn); chain = p.catch(() => undefined); return p; };

export const pending = (): Promise<QueuedOp[]> => serial(async () => (await get<QueuedOp[]>(KEY)) ?? []);

export function enqueue(op: QueuedOp): Promise<void> {
  return serial(async () => {
    const q = (await get<QueuedOp[]>(KEY)) ?? [];
    if (!q.some(o => o.clientId === op.clientId)) q.push(op);
    await set(KEY, q);
  });
}

/** Envía en orden; se detiene en el primer fallo y conserva el resto. Devuelve cuántos se enviaron. */
export function flush(send: (op: QueuedOp) => Promise<void>): Promise<number> {
  return serial(async () => {
    const q = (await get<QueuedOp[]>(KEY)) ?? [];
    let sent = 0;
    for (const op of q) {
      try { await send(op); sent++; } catch { break; }
    }
    await set(KEY, q.slice(sent));
    return sent;
  });
}

export function startAutoFlush(send: (op: QueuedOp) => Promise<void>): () => void {
  const on = () => { void flush(send); };
  window.addEventListener('online', on);
  if (navigator.onLine) on();
  return () => window.removeEventListener('online', on);
}

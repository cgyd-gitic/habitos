export interface NotifRow {
  id: string; user_id: string; fire_at: string; kind: string; title: string; body: string;
  data: Record<string, unknown>; status: 'pending' | 'sending' | 'sent' | 'cancelled' | 'failed';
}

export const MAX_DELAY_MIN = 30;
const SNOOZABLE = new Set(['agua', 'comida']);

/**
 * Reparte las filas reclamadas: enviar ahora, cancelar (llegan tarde, silenciadas o desactivadas en Ajustes) o devolver a pendiente (aún no tocan).
 */
export function selectDue(rows: NotifRow[], now: string, snoozeUntil: string | null, disabled: readonly string[] = [], contacted: ReadonlySet<string> = new Set()): { send: NotifRow[]; cancel: NotifRow[]; release: NotifRow[] } {
  const nowMs = Date.parse(now);
  const minMs = nowMs - MAX_DELAY_MIN * 60000;
  const snoozed = snoozeUntil !== null && Date.parse(snoozeUntil) > nowMs;
  const send: NotifRow[] = [], cancel: NotifRow[] = [], release: NotifRow[] = [];
  for (const r of rows) {
    const t = Date.parse(r.fire_at);
    if (t > nowMs) release.push(r);
    else if (t <= minMs) cancel.push(r);
    else if (disabled.includes(r.kind)) cancel.push(r);
    else if (r.kind === 'persona' && contacted.has(String(r.data?.personId))) cancel.push(r);
    else if (snoozed && SNOOZABLE.has(r.kind)) cancel.push(r);
    else send.push(r);
  }
  return { send, cancel, release };
}

export function handleSendResult(status: number): 'sent' | 'drop_subscription' | 'failed' {
  if (status >= 200 && status < 300) return 'sent';
  if (status === 404 || status === 410) return 'drop_subscription';
  return 'failed';
}

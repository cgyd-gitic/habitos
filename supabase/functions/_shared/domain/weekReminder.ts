import { formatInTimeZone } from 'date-fns-tz';
import { madridToUtc, TZ } from './notifications.ts';
import { shiftDay, weekdayOf } from './week.ts';
import { MAX_DELAY_MIN } from './dispatch.ts';

export interface WeekReminder { kind: 'semana_pendiente'; fireAt: string; weekStart: string; title: string; body: string }

/** Huecos de aviso: [día de la semana (1=lunes), hora local, ¿sobre la semana siguiente?] */
const SLOTS: [number, string, boolean][] = [[6, '20:00', true], [7, '12:00', true], [7, '20:00', true], [1, '08:00', false]];

/**
 * Avisos «semana sin generar» que tocan ahora (vencidos hace ≤30 min). Se insertan con clave única,
 * así que llamarlo cada 5 minutos no duplica nada.
 */
export function pendingWeekReminders(now: string, isGenerated: (weekStart: string) => boolean, surgeryDays: ReadonlySet<string>): WeekReminder[] {
  const nowMs = Date.parse(now);
  const today = formatInTimeZone(now, TZ, 'yyyy-MM-dd');
  const wd = weekdayOf(today);
  const monday = shiftDay(today, 1 - wd);
  const out: WeekReminder[] = [];
  for (const [slotWd, hhmm, next] of SLOTS) {
    if (slotWd !== wd || surgeryDays.has(today)) continue;
    const fireAt = madridToUtc(today, hhmm);
    const t = Date.parse(fireAt);
    if (t > nowMs || nowMs - t > MAX_DELAY_MIN * 60000) continue;
    const weekStart = next ? shiftDay(monday, 7) : monday;
    if (isGenerated(weekStart)) continue;
    out.push({
      kind: 'semana_pendiente', fireAt, weekStart,
      title: 'Semana sin generar',
      body: next ? 'Aún no has generado la semana que viene: sin ella no hay avisos. Son 10 minutos.' : 'Aún no has generado esta semana: hoy no tendrás avisos hasta que lo hagas.',
    });
  }
  return out;
}

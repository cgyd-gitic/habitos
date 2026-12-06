import type { Activity, ActivityKind, ContextKind } from '@domain/activities.ts';
import { shiftDay } from '@domain/week.ts';
import { supabaseDb, type DbPort, type Row } from './db';
import { getSupabase } from './supabase';

export type { DbPort } from './db';

export interface WeekPlanRow { id: string; week_start: string; version: number; generated_at?: string | null }
export interface LoadedWeek { plan: WeekPlanRow | null; activities: Activity[]; blocks: Activity[]; contexts: Record<string, ContextKind> }

const BLOCK_KINDS: ActivityKind[] = ['cirugia', 'congreso'];
const MAX_BLOCK_DAYS = 20; // cirugía 2 días + hasta 14 de seguimiento, con margen

const toRow = (a: Activity): Row => ({
  day: a.day, kind: a.kind,
  start_time: a.start ?? null, end_time: a.end ?? null,
  optional: a.optional, block_id: a.blockId ?? null, details: a.details,
});

const fromRow = (r: Row): Activity => ({
  id: String(r.id), day: String(r.day), kind: r.kind as ActivityKind,
  start: (r.start_time as string | null)?.slice(0, 5) ?? undefined,
  end: (r.end_time as string | null)?.slice(0, 5) ?? undefined,
  optional: Boolean(r.optional), blockId: (r.block_id as string | null) ?? undefined,
  details: (r.details as Record<string, unknown>) ?? {},
});

export async function loadWeek(weekStart: string, db: DbPort = supabaseDb): Promise<LoadedWeek> {
  const weekEnd = shiftDay(weekStart, 6);
  const plans = await db.select('week_plan', { eq: { week_start: weekStart } });
  const plan = (plans.find(p => p.week_start === weekStart) as WeekPlanRow | undefined) ?? null;
  const own = plan ? await db.select('activity', { eq: { week_plan_id: plan.id } }) : [];
  const blockRows = await db.select('activity', { in: { kind: BLOCK_KINDS }, gte: { day: shiftDay(weekStart, -MAX_BLOCK_DAYS) }, lte: { day: weekEnd } });
  const byId = new Map<string, Row>();
  [...own, ...blockRows].forEach(r => byId.set(String(r.id), r));
  const all = [...byId.values()].map(fromRow);
  const ctxRows = await db.select('day_context', { gte: { day: weekStart }, lte: { day: weekEnd } });
  return {
    plan,
    activities: all.filter(a => !BLOCK_KINDS.includes(a.kind) && plan && byId.get(a.id)?.week_plan_id === plan.id),
    blocks: all.filter(a => BLOCK_KINDS.includes(a.kind)),
    contexts: Object.fromEntries(ctxRows.map(r => [String(r.day), r.kind as ContextKind])),
  };
}

/**
 * Reemplaza las actividades y festivos de la semana y sube la versión, todo en una transacción (función SQL save_week):
 * si se corta la conexión, la semana anterior queda intacta.
 */
export async function saveWeek(
  weekStart: string, activities: Activity[], contexts: Record<string, ContextKind>, db: DbPort = supabaseDb,
): Promise<WeekPlanRow> {
  const weekEnd = shiftDay(weekStart, 6);
  const plan = await db.rpc('save_week', {
    p_week_start: weekStart,
    p_activities: activities.map(toRow),
    p_contexts: Object.entries(contexts).filter(([d]) => d >= weekStart && d <= weekEnd).map(([day, kind]) => ({ day, kind })),
  });
  return plan as unknown as WeekPlanRow;
}

export async function loadTemplate(db: DbPort = supabaseDb): Promise<Record<number, Activity[]>> {
  const rows = await db.select('week_template');
  return Object.fromEntries(rows.map(r => [Number(r.weekday), (r.activities as Activity[]) ?? []]));
}

export async function saveTemplate(t: Record<number, Activity[]>, db: DbPort = supabaseDb): Promise<void> {
  for (let wd = 1; wd <= 7; wd++) await db.upsert('week_template', { weekday: wd, activities: t[wd] ?? [] }, 'user_id,weekday');
}

export async function generateWeek(weekStart: string): Promise<{ count: number }> {
  const { data, error } = await getSupabase().functions.invoke('generate-week', { body: { weekStart } });
  if (error) throw new Error(error.message);
  return data as { count: number };
}

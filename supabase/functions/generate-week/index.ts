// Genera los avisos de una semana a partir del plan guardado.
import { admin, cors, json } from '../_shared/admin.ts';
import { userFromRequest } from '../_shared/auth.ts';
import type { Activity, ActivityKind, ContextKind } from '../_shared/domain/activities.ts';
import { isTraining } from '../_shared/domain/activities.ts';
import { composeWeekActs, expandBlocks, shiftDay } from '../_shared/domain/week.ts';
import { planDay, type NotifKind, type PlannedNotification } from '../_shared/domain/notifications.ts';
import { personsDue } from '../_shared/domain/today.ts';

type Row = Record<string, unknown>;
const fromRow = (r: Row): Activity => ({
  id: String(r.id), day: String(r.day), kind: r.kind as ActivityKind,
  start: (r.start_time as string | null)?.slice(0, 5) ?? undefined, end: (r.end_time as string | null)?.slice(0, 5) ?? undefined,
  optional: Boolean(r.optional), blockId: (r.block_id as string | null) ?? undefined, details: (r.details as Record<string, unknown>) ?? {},
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const userId = await userFromRequest(req);
  if (!userId) return json({ error: 'unauthorized' }, 401);
  const { weekStart } = await req.json().catch(() => ({}));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart ?? '')) return json({ error: 'weekStart' }, 400);

  const db = admin();
  const q = <T = Row>(p: PromiseLike<{ data: T[] | null; error: { message: string } | null }>) =>
    Promise.resolve(p).then(({ data, error }) => { if (error) throw new Error(error.message); return data ?? []; });

  const nextStart = shiftDay(weekStart, 7);
  const [plans, blockRows, ctxRows, tplRows, settingsRows, healthRows, persons, contacts, meRows] = await Promise.all([
    q(db.from('week_plan').select('*').eq('user_id', userId).in('week_start', [weekStart, nextStart])),
    q(db.from('activity').select('*').eq('user_id', userId).in('kind', ['cirugia', 'congreso']).gte('day', shiftDay(weekStart, -20)).lte('day', shiftDay(nextStart, 6))),
    q(db.from('day_context').select('*').eq('user_id', userId).gte('day', weekStart).lte('day', shiftDay(nextStart, 6))),
    q(db.from('week_template').select('*').eq('user_id', userId)),
    q(db.from('settings').select('*').eq('user_id', userId)),
    q(db.from('health_daily').select('day, weight_kg').eq('user_id', userId).not('weight_kg', 'is', null).order('day', { ascending: false }).limit(1)),
    q(db.from('person').select('*').eq('user_id', userId)),
    q(db.from('contact_log').select('*').eq('user_id', userId)),
    q(db.from('me_time').select('*').eq('user_id', userId).gte('day', weekStart).lte('day', shiftDay(nextStart, 6))),
  ]);

  const template = Object.fromEntries(tplRows.map(r => [Number(r.weekday), (r.activities as Activity[]) ?? []]));
  const blocks = blockRows.map(fromRow);
  const contexts: Record<string, ContextKind> = Object.fromEntries(ctxRows.map(r => [String(r.day), r.kind as ContextKind]));
  const ownFor = async (ws: string) => {
    const plan = plans.find(p => p.week_start === ws);
    if (!plan) return null;
    return (await q(db.from('activity').select('*').eq('week_plan_id', plan.id))).map(fromRow).filter(a => a.kind !== 'cirugia' && a.kind !== 'congreso');
  };
  const acts = [
    ...composeWeekActs(weekStart, await ownFor(weekStart), template, blocks, contexts),
    ...composeWeekActs(nextStart, await ownFor(nextStart), template, blocks, contexts),
  ];

  // Días a generar: la semana + los días de bloques de esta semana que caen en la siguiente.
  const days = Array.from({ length: 7 }, (_, i) => shiftDay(weekStart, i));
  const ownBlockIds = new Set(blocks.filter(b => b.day >= weekStart && b.day <= days[6]).map(b => b.blockId ?? b.id));
  expandBlocks(blocks).filter(b => ownBlockIds.has(b.blockId ?? b.id) && b.day > days[6]).forEach(b => { if (!days.includes(b.day)) days.push(b.day); });

  const s = settingsRows[0] ?? {};
  const hhmm = (v: unknown, d: string) => (typeof v === 'string' ? v.slice(0, 5) : d);
  const settings = {
    wake: hhmm(s.wake_time, '06:15'), disconnect: hhmm(s.disconnect_time, '22:00'),
    workStart: hhmm(s.work_start, '08:30'), workEnd: hhmm(s.work_end, '18:00'),
    disabled: ((s.rules as { disabled?: NotifKind[] } | undefined)?.disabled ?? []),
  };
  const weight = Number(healthRows[0]?.weight_kg ?? s.fallback_weight_kg ?? 75);
  const due = personsDue(persons as { id: string; name: string; every_days: number }[], contacts as { person_id: string; at: string }[], days[0]);

  const planned: PlannedNotification[] = days.flatMap(day => {
    const yesterday = shiftDay(day, -1);
    const trainedYesterday = acts.some(a => a.day === yesterday && isTraining(a.kind) && !a.optional);
    return planDay(day, acts, contexts[day], weight, settings, {
      personsDue: day === days[0] || days.indexOf(day) % 3 === 0 ? due : [],
      meTime: meRows.filter(m => m.day === day).map(m => ({ start: String(m.start_at).slice(0, 5), label: String(m.label) })),
      trainedYesterday,
    });
  });

  const from = `${days[0]}T00:00:00+01:00`, to = `${shiftDay(days[days.length - 1], 1)}T03:00:00+01:00`;
  const del = await db.from('scheduled_notification').delete().eq('user_id', userId).eq('status', 'pending').gte('fire_at', from).lt('fire_at', to);
  if (del.error) return json({ error: del.error.message }, 500);
  const now = new Date().toISOString();
  const rows = planned.filter(n => n.fireAt > now).map(n => ({ user_id: userId, fire_at: n.fireAt, kind: n.kind, title: n.title, body: n.body, data: n.data ?? {} }));
  if (rows.length) {
    const ins = await db.from('scheduled_notification').upsert(rows, { onConflict: 'user_id,fire_at,kind', ignoreDuplicates: true });
    if (ins.error) return json({ error: ins.error.message }, 500);
  }
  await db.from('week_plan').update({ generated_at: now }).eq('user_id', userId).eq('week_start', weekStart);
  return json({ count: rows.length });
});

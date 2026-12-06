// Llamada por pg_cron cada 5 minutos: envía los avisos vencidos por Web Push.
import webpush from 'web-push';
import { admin, json } from '../_shared/admin.ts';
import { selectDue, handleSendResult, type NotifRow } from '../_shared/domain/dispatch.ts';
import { safeEqual } from '../_shared/domain/health.ts';
import { signSnooze } from '../_shared/domain/snoozeToken.ts';
import { personsDue } from '../_shared/domain/today.ts';
import { TZ } from '../_shared/domain/notifications.ts';
import { formatInTimeZone } from 'date-fns-tz';
import { pendingWeekReminders } from '../_shared/domain/weekReminder.ts';

webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!);

Deno.serve(async (req) => {
  if (!safeEqual(req.headers.get('x-cron-secret') ?? '', Deno.env.get('CRON_SECRET') ?? '\u0000')) return json({ error: 'unauthorized' }, 401);
  const db = admin();
  await db.rpc('fail_stuck');
  const now = new Date().toISOString();

  // «Semana sin generar»: se programa aquí (no hay semana generada que lo programe).
  const today = formatInTimeZone(now, TZ, 'yyyy-MM-dd');
  const { data: users } = await db.from('settings').select('user_id');
  for (const u of users ?? []) {
    const { data: plans } = await db.from('week_plan').select('week_start, generated_at').eq('user_id', u.user_id).not('generated_at', 'is', null);
    const generated = new Set((plans ?? []).map(p => String(p.week_start)));
    const { data: surg } = await db.from('activity').select('day').eq('user_id', u.user_id).eq('kind', 'cirugia').eq('day', today);
    const reminders = pendingWeekReminders(now, ws => generated.has(ws), new Set((surg ?? []).length ? [today] : []));
    if (reminders.length) {
      await db.from('scheduled_notification').upsert(
        reminders.map(r => ({ user_id: u.user_id, fire_at: r.fireAt, kind: r.kind, title: r.title, body: r.body, data: { weekStart: r.weekStart } })),
        { onConflict: 'user_id,fire_at,kind', ignoreDuplicates: true },
      );
    }
  }

  const { data: claimed, error } = await db.rpc('claim_due', { p_now: now });
  if (error) return json({ error: error.message }, 500);
  const rows = (claimed ?? []) as NotifRow[];
  const byUser = new Map<string, NotifRow[]>();
  rows.forEach(r => byUser.set(r.user_id, [...(byUser.get(r.user_id) ?? []), r]));

  let sent = 0;
  for (const [userId, list] of byUser) {
    const { data: sn } = await db.from('snooze').select('until').eq('user_id', userId).maybeSingle();
    const { data: st } = await db.from('settings').select('rules').eq('user_id', userId).maybeSingle();
    const disabled = ((st?.rules ?? {}) as { disabled?: string[] }).disabled ?? [];
    // Personas ya contactadas desde que se programó el aviso: dejan de «tocar».
    let contacted = new Set<string>();
    if (list.some(r => r.kind === 'persona')) {
      const { data: ps } = await db.from('person').select('id, name, every_days').eq('user_id', userId);
      const { data: cs } = await db.from('contact_log').select('person_id, at').eq('user_id', userId);
      const due = new Set(personsDue(ps ?? [], cs ?? [], formatInTimeZone(now, TZ, 'yyyy-MM-dd')).map(p => p.id));
      contacted = new Set((ps ?? []).map(p => String(p.id)).filter(id => !due.has(id)));
    }
    const { send, cancel, release } = selectDue(list, now, sn?.until ?? null, disabled, contacted);
    if (cancel.length) await db.from('scheduled_notification').update({ status: 'cancelled' }).in('id', cancel.map(r => r.id));
    if (release.length) await db.from('scheduled_notification').update({ status: 'pending' }).in('id', release.map(r => r.id));
    if (!send.length) continue;

    const { data: subs } = await db.from('push_subscription').select('*').eq('user_id', userId);
    const snoozeToken = await signSnooze(userId, Deno.env.get('SNOOZE_SECRET')!);
    for (const n of send) {
      let ok = false;
      for (const s of subs ?? []) {
        const payload = JSON.stringify({ title: n.title, body: n.body, kind: n.kind, data: { ...n.data, snoozeToken } });
        let status = 0;
        try { status = (await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 1800, urgency: 'normal' })).statusCode; }
        catch (e) { status = (e as { statusCode?: number }).statusCode ?? 0; }
        const r = handleSendResult(status);
        if (r === 'sent') ok = true;
        if (r === 'drop_subscription') await db.from('push_subscription').delete().eq('id', s.id);
      }
      await db.from('scheduled_notification').update({ status: ok ? 'sent' : 'failed' }).eq('id', n.id);
      if (ok) sent++;
    }
  }
  return json({ claimed: rows.length, sent });
});

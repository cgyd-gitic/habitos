// Llamada por pg_cron cada 5 minutos: envía los avisos vencidos por Web Push.
import webpush from 'web-push';
import { admin, json } from '../_shared/admin.ts';
import { selectDue, handleSendResult, type NotifRow } from '../_shared/domain/dispatch.ts';
import { safeEqual } from '../_shared/domain/health.ts';
import { signSnooze } from '../_shared/domain/snoozeToken.ts';

webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!);

Deno.serve(async (req) => {
  if (!safeEqual(req.headers.get('x-cron-secret') ?? '', Deno.env.get('CRON_SECRET') ?? '\u0000')) return json({ error: 'unauthorized' }, 401);
  const db = admin();
  await db.rpc('fail_stuck');
  const now = new Date().toISOString();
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
    const { send, cancel, release } = selectDue(list, now, sn?.until ?? null, disabled);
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

// «Silenciar 4 h» desde el propio aviso (token firmado) o desde la app (sesión).
import { admin, cors, json } from '../_shared/admin.ts';
import { userFromRequest } from '../_shared/auth.ts';
import { verifySnooze } from '../_shared/domain/snoozeToken.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const body = await req.json().catch(() => ({}));
  const userId = body.token ? await verifySnooze(String(body.token), Deno.env.get('SNOOZE_SECRET')!) : await userFromRequest(req);
  if (!userId) return json({ error: 'unauthorized' }, 401);
  const until = new Date(Date.now() + 4 * 3600 * 1000).toISOString();
  const { error } = await admin().from('snooze').upsert({ user_id: userId, until });
  if (error) return json({ error: error.message }, 500);
  return json({ until });
});

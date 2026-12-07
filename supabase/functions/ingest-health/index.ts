// Recibe los datos de Apple Salud enviados por el Atajo de iOS.
import { HealthPayloadSchema, normalizeHealth, safeEqual } from '../_shared/domain/health.ts';
import { admin, json } from '../_shared/admin.ts';
import { parseShortcutText, summarize } from '../_shared/domain/shortcutText.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!safeEqual(token, Deno.env.get('HEALTH_INGEST_TOKEN') ?? '\u0000')) return json({ error: 'unauthorized' }, 401);

  // JSON (formato antiguo) o líneas de texto del Atajo ya hecho (q|…, s|…, w|…).
  let body: unknown;
  let summary: ReturnType<typeof summarize> | null = null;
  const raw = await req.text();
  if (raw.trimStart().startsWith('{')) {
    try { body = JSON.parse(raw); } catch { return json({ error: 'json inválido' }, 400); }
  } else {
    const parsedText = parseShortcutText(raw);
    summary = summarize(parsedText);
    body = parsedText;
  }
  const parsed = HealthPayloadSchema.safeParse(body);
  if (!parsed.success) return json({ error: 'payload inválido', issues: parsed.error.issues.slice(0, 5) }, 400);

  const { daily, workouts } = normalizeHealth(parsed.data);
  const userId = Deno.env.get('OWNER_USER_ID')!;
  const db = admin();

  // Por día: solo se escriben las columnas presentes, para no borrar datos con null.
  for (const row of daily) {
    const { error } = await db.from('health_daily').upsert({ ...row, user_id: userId }, { onConflict: 'user_id,day', ignoreDuplicates: false });
    if (error) return json({ error: error.message }, 500);
  }
  if (workouts.length) {
    const { error } = await db.from('health_workout')
      .upsert(workouts.map(w => ({ ...w, user_id: userId })), { onConflict: 'user_id,start_at,type' });
    if (error) return json({ error: error.message }, 500);
  }
  if (summary) {
    // Registro en bruto (máx. 7 días) para poder revisar lo que manda el Atajo.
    await db.from('health_ingest_log').insert({ user_id: userId, raw: raw.slice(0, 200000), summary });
    await db.from('health_ingest_log').delete().lt('created_at', new Date(Date.now() - 7 * 86400000).toISOString());
  }
  return json(summary ?? { days: daily.length, workouts: workouts.length });
});

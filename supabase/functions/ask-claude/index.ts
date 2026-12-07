// Pregunta a Claude con el contexto de salud de los últimos 14 días.
// La clave vive solo como secreto de Supabase (ANTHROPIC_API_KEY); nunca llega al navegador.
import Anthropic from '@anthropic-ai/sdk';
import { admin, cors, json } from '../_shared/admin.ts';
import { userFromRequest } from '../_shared/auth.ts';
import { buildCoachContext, COACH_SYSTEM, parseQuestion, type CoachDay } from '../_shared/domain/coach.ts';

const client = new Anthropic(); // lee ANTHROPIC_API_KEY del entorno
const num = (v: unknown) => (v == null ? null : Number(v));

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const userId = await userFromRequest(req);
  if (!userId) return json({ error: 'unauthorized' }, 401);
  const owner = Deno.env.get('OWNER_USER_ID');
  if (owner && owner !== userId) return json({ error: 'forbidden' }, 403);
  if (!Deno.env.get('ANTHROPIC_API_KEY')) return json({ error: 'Falta el secreto ANTHROPIC_API_KEY en Supabase.' }, 503);

  const question = parseQuestion(await req.json().catch(() => null));
  if (!question) return json({ error: 'Pregunta vacía o demasiado larga (máx. 2000 caracteres).' }, 400);

  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid' }).format(new Date());
  const since = new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10);
  const db = admin();
  const [health, settings] = await Promise.all([
    db.from('health_daily').select('*').eq('user_id', userId).gte('day', since).order('day'),
    db.from('settings').select('sex, height_cm, birth_year').eq('user_id', userId).maybeSingle(),
  ]);
  if (health.error) return json({ error: health.error.message }, 500);
  const days: CoachDay[] = (health.data ?? []).map(r => ({
    day: String(r.day), steps: num(r.steps), sleep_min: num(r.sleep_min), rhr: num(r.rhr), hrv_ms: num(r.hrv_ms),
    weight_kg: num(r.weight_kg), fat_pct: num(r.fat_pct), active_kcal: num(r.active_kcal), exercise_min: num(r.exercise_min),
  }));
  const s = settings.data;
  const context = buildCoachContext({
    today, days,
    profile: s ? { sex: s.sex ?? null, heightCm: num(s.height_cm), birthYear: num(s.birth_year) } : null,
  });

  try {
    const msg = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium' },
      system: COACH_SYSTEM,
      messages: [{ role: 'user', content: `${context}\n\nPregunta: ${question}` }],
    } as Parameters<typeof client.beta.messages.create>[0]);
    if (msg.stop_reason === 'refusal') return json({ answer: 'Claude no ha podido responder a esa pregunta. Prueba a formularla de otra manera.' });
    const answer = msg.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('\n').trim();
    return json({ answer: answer || 'Sin respuesta.' });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return json({ error: 'La clave de Anthropic no es válida.' }, 502);
    if (e instanceof Anthropic.RateLimitError) return json({ error: 'Demasiadas peticiones; prueba en un minuto.' }, 429);
    if (e instanceof Anthropic.APIError) return json({ error: `Error de Claude (${e.status}).` }, 502);
    return json({ error: 'No se pudo contactar con Claude.' }, 502);
  }
});

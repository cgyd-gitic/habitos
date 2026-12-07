// Contexto y validación para preguntar a Claude desde la app.

export interface CoachDay {
  day: string; steps: number | null; sleep_min: number | null; rhr: number | null; hrv_ms: number | null;
  weight_kg: number | null; fat_pct: number | null; active_kcal: number | null; exercise_min: number | null;
}
export interface CoachProfile { sex: 'm' | 'f' | null; heightCm: number | null; birthYear: number | null }

export const MAX_QUESTION = 2000;

export const COACH_SYSTEM = `Eres el asistente personal de salud, deporte y hábitos de la app «Hábitos». La usa una sola persona: un cirujano e investigador que entrena (CrossFit, fuerza, gimnásticos) y tiene guardias y cirugías largas.
Responde en español, claro y breve (máximo unas 200 palabras salvo que pida más), con recomendaciones concretas y prácticas basadas en sus datos cuando los haya.
Si faltan datos, dilo y razona con lo que hay. No diagnostiques: si algo sugiere un problema médico, recomiéndale consultarlo.
No uses tablas; listas cortas si ayudan.`;

export function parseQuestion(body: unknown): string | null {
  const q = (body as { question?: unknown } | null)?.question;
  if (typeof q !== 'string') return null;
  const t = q.trim();
  return t && t.length <= MAX_QUESTION ? t : null;
}

const n = (v: number) => v.toLocaleString('es-ES', { maximumFractionDigits: 1 });

function dayLine(d: CoachDay): string | null {
  const parts: string[] = [];
  if (d.steps != null) parts.push(`pasos ${d.steps}`);
  if (d.sleep_min != null) parts.push(`sueño ${Math.floor(d.sleep_min / 60)} h ${Math.round(d.sleep_min % 60)} min`);
  if (d.rhr != null) parts.push(`FC reposo ${d.rhr}`);
  if (d.hrv_ms != null) parts.push(`VFC ${d.hrv_ms} ms`);
  if (d.weight_kg != null) parts.push(`peso ${n(d.weight_kg)} kg`);
  if (d.fat_pct != null) parts.push(`grasa ${n(d.fat_pct)} %`);
  if (d.active_kcal != null) parts.push(`energía activa ${Math.round(d.active_kcal)} kcal`);
  if (d.exercise_min != null) parts.push(`ejercicio ${d.exercise_min} min`);
  return parts.length ? `${d.day}: ${parts.join(' · ')}` : null;
}

export function buildCoachContext(p: { today: string; profile: CoachProfile | null; days: CoachDay[] }): string {
  const pr = p.profile;
  const bits = pr ? [
    pr.sex === 'm' ? 'hombre' : pr.sex === 'f' ? 'mujer' : null,
    pr.heightCm ? `${pr.heightCm} cm` : null,
    pr.birthYear ? `${Number(p.today.slice(0, 4)) - pr.birthYear} años` : null,
  ].filter(Boolean) : [];
  const lines = [...p.days].sort((a, b) => a.day.localeCompare(b.day)).map(dayLine).filter(Boolean);
  return [
    `Hoy: ${p.today}`,
    `Perfil: ${bits.length ? bits.join(', ') : 'sin completar'}`,
    lines.length ? `Datos de salud (últimos 14 días):\n${lines.join('\n')}` : 'Sin datos de salud en los últimos 14 días.',
  ].join('\n');
}

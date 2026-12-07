/** Gasto energético aproximado (no se registran calorías comidas: solo orienta la planificación). */

/** Metabolismo basal (Mifflin-St Jeor). Sin sexo, talla, peso o edad no se calcula. */
export function bmrKcal(p: { sex: 'm' | 'f' | null; weightKg: number | null; heightCm: number | null; age: number | null }): number | null {
  if (!p.sex || !p.weightKg || !p.heightCm || !p.age) return null;
  return Math.round(10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'm' ? 5 : -161));
}

/** kcal por paso ≈ 0,0005 × peso (≈ 0,04 kcal/paso a 80 kg). */
const KCAL_PER_STEP_PER_KG = 0.0005;
/** Digestión (efecto térmico de los alimentos) ≈ 10 % del basal. */
const TEF = 0.1;

export interface DailyEnergy { bmr: number; active: number; source: 'salud' | 'pasos' | null; total: number }

/** Basal + digestión + actividad: la energía activa de Salud (Polar, Watch) si existe; si no, una estimación por pasos. */
export function dailyEnergy(p: { bmr: number | null; activeKcal?: number | null; steps?: number | null; weightKg: number | null }): DailyEnergy | null {
  if (!p.bmr) return null;
  const fromHealth = p.activeKcal && p.activeKcal > 0 ? Math.round(p.activeKcal) : null;
  const fromSteps = p.steps && p.weightKg ? Math.round(p.steps * KCAL_PER_STEP_PER_KG * p.weightKg) : null;
  const active = fromHealth ?? fromSteps ?? 0;
  return { bmr: p.bmr, active, source: fromHealth ? 'salud' : fromSteps ? 'pasos' : null, total: Math.round(p.bmr * (1 + TEF) + active) };
}

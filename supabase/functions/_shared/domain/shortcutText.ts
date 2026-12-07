/**
 * Formato de texto del Atajo «Hábitos · Salud»: una línea por dato, mucho más fácil de montar en Atajos que un JSON.
 *   q|<métrica>|<inicio ISO>|<valor>      métricas: steps, rhr, hrv, weight, fat (agrupadas por día en el Atajo)
 *   s|<inicio ISO>|<fin ISO>|<estado>      muestras de sueño
 *   w|<inicio ISO>|<fin ISO>|<tipo>        entrenos
 * Las líneas que no se entienden se ignoran.
 */
type Day = { day: string; steps?: number; sleepMin?: number; rhr?: number; hrvMs?: number; weightKg?: number; fatPct?: number };
export interface ShortcutPayload { days: Day[]; workouts: { start: string; end: string; type: string }[] }

const FIELD = { steps: 'steps', rhr: 'rhr', hrv: 'hrvMs', weight: 'weightKg', fat: 'fatPct' } as const;
type Metric = keyof typeof FIELD;

const madridDay = (ms: number) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
const time = (s: string) => { const t = Date.parse(s.trim()); return Number.isNaN(t) ? null : t; };

/** «7.234» (miles), «58,4» (coma decimal), «51 lpm» (con unidad). */
function parseNum(raw: string, integer: boolean): number | null {
  const s = raw.trim().replace(/[^\d.,-]/g, '');
  if (!s) return null;
  const n = integer && /^\d{1,3}([.,]\d{3})+$/.test(s) ? Number(s.replace(/[.,]/g, '')) : Number(s.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
}

const NOT_ASLEEP = /in ?bed|en (la )?cama|awake|despiert/i;
const IN_BED = /in ?bed|en (la )?cama/i;

/** Minutos cubiertos por la unión de intervalos (dos fuentes que se solapan no cuentan doble). */
function unionMinutes(iv: [number, number][]): number {
  const s = [...iv].sort((a, b) => a[0] - b[0]);
  let total = 0, cs = -Infinity, ce = -Infinity;
  for (const [a, b] of s) {
    if (a > ce) { if (ce > cs) total += ce - cs; cs = a; ce = b; } else ce = Math.max(ce, b);
  }
  if (ce > cs) total += ce - cs;
  return Math.round(total / 60000);
}

export function parseShortcutText(text: string): ShortcutPayload {
  const vals = new Map<string, Map<Metric, number[]>>();
  const asleep = new Map<string, [number, number][]>();
  const inBed = new Map<string, [number, number][]>();
  const workouts: ShortcutPayload['workouts'] = [];
  const push = <K, V>(m: Map<K, V[]>, k: K, v: V) => { const a = m.get(k) ?? []; a.push(v); m.set(k, a); };

  for (const line of text.split(/\r?\n/)) {
    const p = line.split('|');
    if (p[0] === 'q' && p.length >= 4 && p[1] in FIELD) {
      const t = time(p[2]); const metric = p[1] as Metric;
      const v = parseNum(p.slice(3).join('|'), metric === 'steps');
      if (t === null || v === null) continue;
      const day = madridDay(t);
      const m = vals.get(day) ?? new Map<Metric, number[]>(); vals.set(day, m);
      push(m, metric, v);
    } else if (p[0] === 's' && p.length >= 4) {
      const a = time(p[1]), b = time(p[2]);
      if (a === null || b === null || b <= a) continue;
      const state = p.slice(3).join('|');
      const day = madridDay(b);
      if (IN_BED.test(state)) push(inBed, day, [a, b] as [number, number]);
      else if (!NOT_ASLEEP.test(state)) push(asleep, day, [a, b] as [number, number]);
    } else if (p[0] === 'w' && p.length >= 4) {
      const a = time(p[1]), b = time(p[2]); const type = p.slice(3).join('|').trim().slice(0, 60);
      if (a === null || b === null || b <= a || !type) continue;
      workouts.push({ start: p[1].trim(), end: p[2].trim(), type });
    }
  }

  const days = new Set([...vals.keys(), ...asleep.keys(), ...inBed.keys()]);
  const out: Day[] = [...days].sort().map(day => {
    const d: Day = { day };
    for (const [metric, xs] of vals.get(day) ?? []) {
      let v = metric === 'steps' ? Math.max(...xs) : xs.reduce((s, x) => s + x, 0) / xs.length;
      if (metric === 'fat' && v <= 1) v *= 100; // Salud guarda la grasa como fracción
      d[FIELD[metric]] = metric === 'steps' ? Math.round(v) : Math.round(v * 10) / 10;
    }
    const sl = asleep.get(day)?.length ? unionMinutes(asleep.get(day)!) : inBed.get(day)?.length ? unionMinutes(inBed.get(day)!) : 0;
    if (sl > 0) d.sleepMin = sl;
    return d;
  });
  return { days: out, workouts };
}

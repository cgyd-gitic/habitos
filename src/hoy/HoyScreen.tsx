import { useState, type ReactNode } from 'react';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import type { Activity, ContextKind } from '@domain/activities.ts';
import { CONTEXT_LABELS } from '@domain/activities.ts';
import type { DayType } from '@domain/week.ts';
import type { Mismatch } from '@domain/today.ts';
import type { HealthDailyRow } from '@domain/health.ts';
import { DRINKS, CAFFEINE_CUTOFF, CAFFEINE_MAX_MG, hydrationMl, type Drink } from '@domain/drinks.ts';
import type { WeightTrend } from '@domain/weightTrend.ts';
import type { Point } from '@domain/healthSeries.ts';
import type { Readiness } from '@domain/patterns.ts';
import type { DailyEnergy } from '@domain/energy.ts';
import { AskClaudeCard } from './AskClaudeCard';
import { Activity as ActivityIcon, BatteryLow, BatteryFull, BatteryMedium, BellOff, Droplets, HeartPulse, Moon, Pill, Scale, Users, Watch, type LucideIcon } from 'lucide-react';
import { chipLabel } from '../semana/DayRow';
import { BarChart, LineChart, dayLabel, longDay } from './charts';
import './hoy.css';

export interface HoyData {
  day: string; dayType: DayType; ctx?: ContextKind; acts: Activity[];
  mismatches: Mismatch[]; waterMl: number; targetMl: number; caffeineMg: number;
  supplements: { id: string; label: string; time: string; taken: boolean }[];
  weight: WeightTrend | null;
  health: Pick<HealthDailyRow, 'sleep_min' | 'hrv_ms' | 'rhr'> | null;
  persons: { id: string; name: string; daysSince: number | null }[];
  meTime: { start: string; label: string }[];
  balance: { workHours: number; otherHours: number };
  charts?: HoyCharts;
  readiness?: Readiness;
  /** null = falta perfil; undefined = no aplica (demo antigua, tests). */
  energy?: DailyEnergy | null;
}
export interface HoyCharts {
  steps: Point[]; sleep: Point[]; rhr: Point[]; hrv: Point[];
  weeklyWeight: { weekStart: string; kg: number | null }[];
  activity: { minutes: number; sessions: number; avgHr: number | null };
}
export interface HoyDeps {
  acceptMove(m: Mismatch): void | Promise<void>;
  enqueueDrink(drinkId: string): void | Promise<void>;
  markSupplement(supplementId: string): void | Promise<void>;
  markContacted(personId: string): void | Promise<void>;
  /** Silencia agua y comida 4 h (en iPhone los avisos no muestran el botón). */
  snooze?(): Promise<void>;
  /** Pregunta a Claude (función ask-claude). */
  ask?(question: string): Promise<string>;
}

const DAY_TYPE: Record<DayType, string> = {
  trabajo: 'Trabajo', cirugia_d1: 'Cirugía · día 1', cirugia_seguimiento: 'Cirugía · seguimiento', congreso: 'Congreso', libre: 'Día libre',
};
const TREND_LABEL = { en_rango: 'en rango', rapido: 'más rápido de lo ideal (+0,25–0,5 %)', lento: 'por debajo del objetivo (+0,25–0,5 %)', faltan_datos: '' } as const;
function trendText(w: WeightTrend): string {
  if (w.pctPerWeek === null) return 'Faltan pesajes: con 3 por semana se ve la tendencia.';
  const pct = `${w.pctPerWeek > 0 ? '+' : ''}${w.pctPerWeek.toLocaleString('es-ES', { maximumFractionDigits: 2 })} %`;
  return `${pct} semanal · ${TREND_LABEL[w.status]}`;
}
function T({ icon: I, children }: { icon: LucideIcon; children: ReactNode }) {
  return <div className="t"><I size={15} strokeWidth={2} aria-hidden="true" />{children}</div>;
}
const kg1 = (v: number) => v.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const thousands = (v: number) => Math.round(v).toLocaleString('es-ES');
const daySeries = (pts: Point[], tick = 'EEEEE') => ({ points: pts.map(p => ({ label: p.day, value: p.value })), ticks: pts.map(p => dayLabel(p.day, tick).toLowerCase().replace(/^./, ch => tick === 'EEEEE' ? ch.toUpperCase() : ch)), names: pts.map(p => longDay(p.day)) });
const lastIdx = (pts: Point[]) => { for (let i = pts.length - 1; i >= 0; i--) if (pts[i].value !== null) return i; return undefined; };
const has = (pts: { value?: number | null; kg?: number | null }[]) => pts.some(p => (p.value ?? p.kg) != null);
function weekDelta(ws: { kg: number | null }[]): string | null {
  const v = ws.map(w => w.kg).filter((k): k is number => k !== null);
  if (v.length < 2) return null;
  const d = Math.round((v[v.length - 1] - v[v.length - 2]) * 10) / 10;
  return `${d > 0 ? '+' : ''}${kg1(d)} kg vs semana anterior`;
}
const READINESS = {
  baja: { icon: BatteryLow, title: 'Recuperación baja', tip: 'Hoy mejor técnica o intensidad moderada, y acostarte antes.' },
  normal: { icon: BatteryMedium, title: 'Recuperación normal', tip: 'Dentro de lo habitual: sigue el plan.' },
  buena: { icon: BatteryFull, title: 'Recuperación buena', tip: 'Buen día para apretar si toca entreno.' },
} as const;
function ReadinessLine({ r }: { r: Readiness }) {
  if (r.status === 'faltan_datos') {
    return <p className="muted readiness-learn">{r.baselineDays < 7 ? `Aprendiendo tu nivel: ${r.baselineDays} de 7 días con VFC.` : 'Sin VFC de hoy todavía.'}</p>;
  }
  const k = READINESS[r.status]; const I = k.icon;
  const parts: string[] = [];
  if (r.hrvDelta !== null && r.hrvDelta !== 0) parts.push(`VFC ${Math.abs(r.hrvDelta)} ms ${r.hrvDelta < 0 ? 'por debajo' : 'por encima'} de tu nivel`);
  if (r.rhrDelta !== null && r.rhrDelta !== 0) parts.push(`FC en reposo ${r.rhrDelta > 0 ? '+' : '−'}${Math.abs(r.rhrDelta)} ppm`);
  return (
    <div className={`readiness ${r.status}`}>
      <I size={20} aria-hidden="true" />
      <div>
        <b>{k.title}</b>
        <p className="muted">{parts.length ? `${parts.join(' · ')}. ` : ''}{k.tip}</p>
      </div>
    </div>
  );
}
const liters = (ml: number) => `${(ml / 1000).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} L`;
const avg = (pts: Point[]) => { const v = pts.map(p => p.value).filter((x): x is number => x !== null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; };
const hm = (min: number) => `${Math.floor(min / 60)}h ${String(Math.round(min % 60)).padStart(2, '0')}`;

export function HoyScreen({ data, deps }: { data: HoyData; deps: HoyDeps }) {
  const [water, setWater] = useState(data.waterMl);
  const [caffeine, setCaffeine] = useState(data.caffeineMg);
  const [showDrinks, setShowDrinks] = useState(false);
  const [drinkHint, setDrinkHint] = useState('');
  const [dismissed, setDismissed] = useState<number[]>([]);
  const [contacted, setContacted] = useState<string[]>([]);
  const [taken, setTaken] = useState<string[]>(() => data.supplements.filter(x => x.taken).map(x => x.id));
  const [snoozedUntil, setSnoozedUntil] = useState('');
  const [snoozeErr, setSnoozeErr] = useState('');
  const inSurgery = data.dayType === 'cirugia_d1' || data.dayType === 'cirugia_seguimiento';
  const date = format(parseISO(data.day), "EEEE d MMM", { locale: es });
  const pct = Math.min(100, Math.round((water / Math.max(data.targetMl, 1)) * 100));
  const drink = (d: Drink) => {
    setWater(w => w + hydrationMl(d.id, d.ml));
    setCaffeine(c => c + d.caffeineMg);
    setShowDrinks(false);
    const now = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });
    if (!d.hydrates) setDrinkHint('El alcohol no cuenta para el agua de hoy.');
    else if (d.caffeineMg >= 30 && now >= CAFFEINE_CUTOFF && !inSurgery) setDrinkHint('Pasadas las 14:00 mejor descafeinado: la cafeína tarda unas 5 h en reducirse a la mitad y afecta al sueño.');
    else setDrinkHint('');
    void deps.enqueueDrink(d.id);
  };
  const pending = data.mismatches.map((m, i) => ({ m, i })).filter(x => !dismissed.includes(x.i));
  const persons = data.persons.filter(p => !contacted.includes(p.id));
  const c = data.charts;

  return (
    <main className="screen">
      <div className="hoy-head">
        <div className="eyebrow" style={{ textTransform: 'capitalize' }}>{date} · {data.ctx ? CONTEXT_LABELS[data.ctx] : DAY_TYPE[data.dayType]}</div>
        <a href="#/ajustes" className="gear" aria-label="Ajustes">⚙︎</a>
      </div>
      <h1 className="title">{greeting(data)}</h1>
      <div className="chips-row">
        {data.acts.map(a => <span key={a.id} className={`chip ${a.kind === 'cirugia' ? 'k' : a.kind === 'trabajo' || a.kind === 'clase' ? 'g' : ''}`}>{chipLabel(a)}</span>)}
      </div>

      {inSurgery && deps.snooze && (
        <div className="card">
          <T icon={BellOff}>Avisos de cirugía</T>
          {snoozedUntil
            ? <p className="mm-text" role="status">Agua y comida en silencio hasta las {snoozedUntil}.</p>
            : <button type="button" className="btn ghost" onClick={async () => {
                setSnoozeErr('');
                try {
                  await deps.snooze!();
                  setSnoozedUntil(new Date(Date.now() + 4 * 3600000).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' }));
                } catch (e) { setSnoozeErr(`No se pudo silenciar: ${(e as Error).message}`); }
              }}>Silenciar 4 h</button>}
          {snoozeErr && <p className="muted">{snoozeErr}</p>}
        </div>
      )}

      {pending.map(({ m, i }) => (
        <div key={i} className="card mismatch">
          <T icon={Watch}>Detectado en Salud</T>
          <p className="mm-text">
            {m.kind === 'moved'
              ? <>Entreno detectado {fmtTime(m.workout.start_at)}{m.workout.avg_hr ? ` · FC media ${m.workout.avg_hr}` : ''}. El plan decía {m.from}. ¿Lo muevo?</>
              : <>Entreno detectado {fmtTime(m.workout.start_at)} que no estaba en el plan. ¿Lo añado?</>}
          </p>
          <div className="mm-actions">
            <button type="button" className="btn ghost" onClick={() => setDismissed(d => [...d, i])}>No</button>
            <button type="button" className="btn" onClick={async () => { await deps.acceptMove(m); setDismissed(d => [...d, i]); }}>
              {m.kind === 'moved' ? 'Sí, muévelo' : 'Sí, añádelo'}
            </button>
          </div>
        </div>
      ))}

      <div className="card dark">
        <T icon={Droplets}>Agua</T>
        <div className="water-row">
          <div className="big">{liters(water)} <span className="of">de {liters(data.targetMl)}</span></div>
          <button type="button" className="chip add" onClick={() => drink(DRINKS[0])}>+250 ml</button>
        </div>
        <div className="bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progreso de agua"><b style={{ width: `${pct}%` }} /></div>
        <div className="drink-foot">
          <button type="button" className="drink-toggle" aria-expanded={showDrinks} onClick={() => setShowDrinks(v => !v)}>Otra bebida</button>
          {caffeine > 0 && <span className={caffeine > CAFFEINE_MAX_MG ? 'caf over' : 'caf'}>Cafeína {caffeine} de {CAFFEINE_MAX_MG} mg</span>}
        </div>
        {showDrinks && (
          <div className="drinks">
            {DRINKS.slice(1).map(d => (
              <button key={d.id} type="button" className="drink" onClick={() => drink(d)}>{d.label} · {d.ml} ml</button>
            ))}
          </div>
        )}
        {drinkHint && <p className="drink-hint" role="status">{drinkHint}</p>}
      </div>

      {c && (
        <div className="card">
          <T icon={ActivityIcon}>Actividad de hoy</T>
          {c.activity.sessions > 0
            ? <><div className="big">{c.activity.minutes} min</div>
                <p className="muted" style={{ marginTop: 2 }}>{c.activity.sessions === 1 ? '1 sesión' : `${c.activity.sessions} sesiones`}{c.activity.avgHr ? ` · FC media ${c.activity.avgHr} ppm` : ''}</p></>
            : <div className="muted">Aún sin entreno registrado en Salud.</div>}
          {data.energy && (
            <p className="energy"><b>Gasto aproximado: {thousands(data.energy.total)} kcal</b>
              <span className="muted"> · basal {thousands(data.energy.bmr)} + actividad {thousands(data.energy.active)}{data.energy.source === 'pasos' ? ' (estimada por pasos)' : data.energy.source === 'salud' ? ' (Salud)' : ''}</span></p>
          )}
          {data.energy === null && <p className="muted energy">Para estimar el gasto, completa sexo, altura y año de nacimiento en Ajustes.</p>}
          {has(c.steps) && (
            <>
              <div className="chart-head"><b>Pasos, últimos 7 días</b><span className="muted">media {thousands(avg(c.steps))}</span></div>
              <BarChart title="Pasos, últimos 7 días" format={thousands} highlight={c.steps.length - 1} {...daySeries(c.steps)} />
            </>
          )}
        </div>
      )}

      <div className="grid2">
        <div className="card">
          <T icon={Moon}>Sueño</T>
          {data.health?.sleep_min ? <div className="big">{hm(data.health.sleep_min)}</div> : <div className="muted">Sin datos de anoche</div>}
        </div>
        <div className="card">
          <T icon={HeartPulse}>VFC</T>
          {data.health?.hrv_ms ? <div className="big">{Math.round(data.health.hrv_ms)} <span className="muted">ms</span></div> : <div className="muted">—</div>}
        </div>
      </div>

      {((c && (has(c.sleep) || has(c.rhr) || has(c.hrv))) || data.readiness) && (
        <div className="card">
          <T icon={HeartPulse}>Recuperación</T>
          {data.readiness && <ReadinessLine r={data.readiness} />}
          {c && has(c.sleep) && <><div className="chart-head"><b>Sueño, últimos 7 días</b><span className="muted">media {hm(avg(c.sleep))}</span></div>
            <BarChart title="Sueño, últimos 7 días" format={hm} highlight={lastIdx(c.sleep)} {...daySeries(c.sleep)} /></>}
          {c && has(c.rhr) && <><div className="chart-head"><b>FC en reposo, 14 días</b><span className="muted">más baja, mejor</span></div>
            <LineChart title="FC en reposo, 14 días" format={v => `${Math.round(v)} ppm`} {...daySeries(c.rhr, 'd MMM')} /></>}
          {c && has(c.hrv) && <><div className="chart-head"><b>VFC, 14 días</b><span className="muted">más alta, mejor</span></div>
            <LineChart title="VFC, 14 días" format={v => `${Math.round(v)} ms`} {...daySeries(c.hrv, 'd MMM')} /></>}
        </div>
      )}

      {data.supplements.length > 0 && (
        <div className="card">
          <T icon={Pill}>Suplementos</T>
          {data.supplements.map(x => (
            <div className="line" key={x.id}>
              <span><span className="muted supp-time">{x.time}</span> {x.label}</span>
              {taken.includes(x.id)
                ? <span className="muted">Tomado: {x.label}</span>
                : <button type="button" className="chip" aria-label={`Tomado: ${x.label}`}
                    onClick={() => { setTaken(t => [...t, x.id]); void deps.markSupplement(x.id); }}>Tomado</button>}
            </div>
          ))}
        </div>
      )}

      {(data.weight || (c && has(c.weeklyWeight))) && (
        <div className="card">
          <T icon={Scale}>Peso · media 7 días</T>
          {data.weight && <div className="big">{kg1(data.weight.avgKg)} kg</div>}
          {data.weight && <p className="muted" style={{ marginTop: 4 }}>{trendText(data.weight)}</p>}
          {c && has(c.weeklyWeight) && (
            <>
              <div className="chart-head"><b>Peso medio por semana</b>{weekDelta(c.weeklyWeight) && <span className="muted">{weekDelta(c.weeklyWeight)}</span>}</div>
              <LineChart title="Peso medio por semana" format={v => `${kg1(v)} kg`}
                points={c.weeklyWeight.map(w => ({ label: w.weekStart, value: w.kg }))}
                ticks={c.weeklyWeight.map(w => dayLabel(w.weekStart, 'd MMM').toLowerCase())}
                names={c.weeklyWeight.map(w => `Semana del ${longDay(w.weekStart)}`)} />
            </>
          )}
        </div>
      )}

      <div className="card">
        <T icon={Users}>Presente</T>
        {persons.map(p => (
          <div key={p.id} className="line">
            <span>{p.name}</span>
            <span className="presente-r">
              <span className="muted">{p.daysSince === null ? 'sin registro' : `hace ${p.daysSince} días`}</span>
              <button type="button" className="chip g" aria-label={`Hecho: ${p.name}`} onClick={() => { setContacted(c => [...c, p.id]); void deps.markContacted(p.id); }}>Hecho</button>
            </span>
          </div>
        ))}
        {data.meTime.map((m, i) => <div key={i} className="line"><span>Tiempo para ti · {m.label}</span><span className="muted">{m.start}</span></div>)}
        {!persons.length && !data.meTime.length && <div className="muted">Nada pendiente hoy.</div>}
        <div className="balance">
          <div className="muted">Trabajo {fmtH(data.balance.workHours)} h · Resto {fmtH(data.balance.otherHours)} h</div>
          <div className="bar light"><b style={{ width: `${Math.round(100 * data.balance.otherHours / Math.max(1, data.balance.workHours + data.balance.otherHours))}%` }} /></div>
        </div>
      </div>

      {deps.ask && <AskClaudeCard ask={deps.ask} />}
    </main>
  );
}

const fmtH = (h: number) => h.toLocaleString('es-ES', { maximumFractionDigits: 1 });
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });

function greeting(d: HoyData): string {
  if (d.dayType === 'cirugia_d1') return 'Día de cirugía. Agua y comida.';
  if (d.dayType === 'cirugia_seguimiento') return 'Seguimiento. Cuida el sueño.';
  if (d.dayType === 'congreso') return 'Congreso. Lo mínimo, bien hecho.';
  const training = d.acts.find(a => ['crossfit', 'cf_equipo', 'fuerza', 'gimnasticos'].includes(a.kind) && !a.optional);
  return training ? `Hoy toca ${chipLabel(training)}.` : 'Buenos días.';
}

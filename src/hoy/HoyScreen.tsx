import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import type { Activity, ContextKind } from '@domain/activities.ts';
import { CONTEXT_LABELS } from '@domain/activities.ts';
import type { DayType } from '@domain/week.ts';
import type { Mismatch } from '@domain/today.ts';
import type { HealthDailyRow } from '@domain/health.ts';
import { DRINKS, CAFFEINE_CUTOFF, CAFFEINE_MAX_MG, hydrationMl, type Drink } from '@domain/drinks.ts';
import type { WeightTrend } from '@domain/weightTrend.ts';
import { chipLabel } from '../semana/DayRow';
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
}
export interface HoyDeps {
  acceptMove(m: Mismatch): void | Promise<void>;
  enqueueDrink(drinkId: string): void | Promise<void>;
  markSupplement(supplementId: string): void | Promise<void>;
  markContacted(personId: string): void | Promise<void>;
  /** Silencia agua y comida 4 h (en iPhone los avisos no muestran el botón). */
  snooze?(): Promise<void>;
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
const liters = (ml: number) => `${(ml / 1000).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} L`;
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
          <div className="t">Avisos de cirugía</div>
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
          <div className="t">Detectado en Salud</div>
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
        <div className="t">Agua</div>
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

      <div className="grid2">
        <div className="card">
          <div className="t">Sueño</div>
          {data.health?.sleep_min ? <div className="big">{hm(data.health.sleep_min)}</div> : <div className="muted">Sin datos de anoche</div>}
        </div>
        <div className="card">
          <div className="t">VFC</div>
          {data.health?.hrv_ms ? <div className="big">{Math.round(data.health.hrv_ms)} <span className="muted">ms</span></div> : <div className="muted">—</div>}
        </div>
      </div>

      {data.supplements.length > 0 && (
        <div className="card">
          <div className="t">Suplementos</div>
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

      {data.weight && (
        <div className="card">
          <div className="t">Peso · media 7 días</div>
          <div className="big">{data.weight.avgKg.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kg</div>
          <p className="muted" style={{ marginTop: 4 }}>{trendText(data.weight)}</p>
        </div>
      )}

      <div className="card">
        <div className="t">Presente</div>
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

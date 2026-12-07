import { useEffect, useState, type ReactNode } from 'react';
import type { NotifKind } from '@domain/notifications.ts';
import type { PushState } from '../push/subscribe';
import { InstallHint } from '../push/InstallHint';
import { TemplateEditor, type Template } from './TemplateEditor';
import { SupplementsCard, type NewSupplement } from './SupplementsCard';
import { PasswordCard } from './PasswordCard';
import type { Supplement } from '@domain/supplements.ts';
import './ajustes.css';

export interface Settings {
  sex: 'm' | 'f' | null;
  height_cm: number | null;
  fallback_weight_kg: number | null;
  birth_year?: number | null;
  wake_time: string;
  disconnect_time: string;
  work_start: string;
  work_end: string;
  rules: { disabled?: NotifKind[] };
}
export interface Person { id: string; name: string; every_days: number }

export const DEFAULT_SETTINGS: Settings = {
  sex: null, height_cm: null, fallback_weight_kg: null,
  wake_time: '06:15', disconnect_time: '22:00', work_start: '08:30', work_end: '18:00', rules: {},
};

export interface AjustesDeps {
  loadSettings(): Promise<Settings | null>;
  saveSettings(s: Settings): Promise<void>;
  loadPersons(): Promise<Person[]>;
  addPerson(p: { name: string; every_days: number }): Promise<Person>;
  removePerson(id: string): Promise<void>;
  loadTemplate(): Promise<Template>;
  saveTemplate(t: Template): Promise<void>;
  pushState(): PushState;
  subscribe(): Promise<PushState>;
  /** Vuelve a programar los avisos ya generados para que el cambio se note al momento. */
  regenerate?(): Promise<void>;
  loadSupplements(): Promise<Supplement[]>;
  addSupplement(s: NewSupplement): Promise<Supplement>;
  removeSupplement(id: string): Promise<void>;
  /** Solo con Supabase: poner o cambiar la contraseña de acceso. */
  setPassword?(pw: string): Promise<void>;
}

export const NOTIF_LABELS: { kind: NotifKind; label: string }[] = [
  { kind: 'agua', label: 'Agua' },
  { kind: 'pausa', label: 'Pausas activas' },
  { kind: 'comida', label: 'Comer en cirugía' },
  { kind: 'persona', label: 'Escribir a alguien' },
  { kind: 'tiempo_para_ti', label: 'Tiempo para ti' },
  { kind: 'desconecta', label: 'Desconecta' },
  { kind: 'planificar', label: 'Planificar el sábado' },
  { kind: 'batch', label: 'Batch cooking del domingo' },
  { kind: 'subir_wod', label: 'Subir los WOD' },
  { kind: 'suplemento', label: 'Suplementos' },
  { kind: 'semana_pendiente', label: 'Semana sin generar' },
];

/** Postgres devuelve las horas como HH:mm:ss. */
export const normalizeSettings = (s: Settings): Settings => ({
  ...s,
  wake_time: s.wake_time.slice(0, 5), disconnect_time: s.disconnect_time.slice(0, 5),
  work_start: s.work_start.slice(0, 5), work_end: s.work_end.slice(0, 5),
  height_cm: s.height_cm == null ? null : Number(s.height_cm),
  fallback_weight_kg: s.fallback_weight_kg == null ? null : Number(s.fallback_weight_kg),
  birth_year: s.birth_year == null ? null : Number(s.birth_year),
  rules: s.rules ?? {},
});

export const parseDecimal = (v: string): number | null => {
  const n = Number(v.trim().replace(',', '.'));
  return v.trim() === '' || Number.isNaN(n) ? null : n;
};

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="line">
      <span>{label}</span>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} className="switch" onClick={() => onChange(!checked)}>
        <i />
      </button>
    </div>
  );
}

function YearField({ value, onCommit }: { value: number | null | undefined; onCommit: (v: number | null) => void }) {
  const [v, setV] = useState(value ? String(value) : '');
  useEffect(() => setV(value ? String(value) : ''), [value]);
  return (
    <div className="line">
      <label htmlFor="birth-year">Año de nacimiento</label>
      <input id="birth-year" className="field narrow" inputMode="numeric" maxLength={4} value={v} onChange={e => setV(e.target.value.replace(/\D/g, ''))}
        onBlur={() => {
          const n = v ? Number(v) : null;
          if (n === null || (n >= 1920 && n <= 2015)) { if (n !== (value ?? null)) onCommit(n); } else setV(value ? String(value) : '');
        }} />
    </div>
  );
}

function TimeField({ label, value, onCommit }: { label: string; value: string; onCommit: (v: string) => void }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const id = `t-${label}`;
  return (
    <div className="line">
      <label htmlFor={id}>{label}</label>
      <input id={id} className="field narrow" type="time" value={v} onChange={e => setV(e.target.value)}
        onBlur={() => { if (HHMM.test(v) && v !== value) onCommit(v); else if (!HHMM.test(v)) setV(value); }} />
    </div>
  );
}

export function PushCard({ deps }: { deps: Pick<AjustesDeps, 'pushState' | 'subscribe'> }) {
  const [st, setSt] = useState<PushState>(() => deps.pushState());
  const [err, setErr] = useState('');
  const msg: Record<PushState, string> = {
    granted: 'Avisos activados en este dispositivo.',
    default: 'Los avisos aún no están activados.',
    denied: 'Has bloqueado los avisos. Actívalos en Ajustes del iPhone › Notificaciones › Hábitos.',
    'needs-install': 'Primero añade la app a la pantalla de inicio.',
    unsupported: 'Este navegador no admite avisos.',
  };
  return (
    <>
      <InstallHint />
      <div className="card">
        <div className="t">Avisos en este dispositivo</div>
        <p className="p">{msg[st]}</p>
        {err && <p className="p err">{err}</p>}
        {st === 'default' && (
          <button type="button" className="btn" onClick={async () => {
            setErr('');
            try { setSt(await deps.subscribe()); } catch (e) { setErr(`No se pudo activar: ${(e as Error).message}`); }
          }}>Activar avisos</button>
        )}
      </div>
    </>
  );
}

export function AtajoCard() {
  return (
    <div className="card">
      <div className="t">Apple Salud</div>
      <p className="p">
        Un Atajo de iPhone envía cada día peso, sueño, VFC y entrenos. Sigue la guía <b>«Atajo de Salud»</b> (docs/atajo-salud.md en el repositorio):
        el token del Atajo es el mismo valor que guardaste como <code>HEALTH_INGEST_TOKEN</code> al desplegar.
      </p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section><h2 className="h2">{title}</h2>{children}</section>;
}

export function AjustesScreen({ deps }: { deps: AjustesDeps }) {
  const [s, setS] = useState<Settings | null>(null);
  const [persons, setPersons] = useState<Person[]>([]);
  const [tpl, setTpl] = useState<Template>({});
  const [supps, setSupps] = useState<Supplement[]>([]);
  const [tplStatus, setTplStatus] = useState('');
  const [name, setName] = useState('');
  const [every, setEvery] = useState('7');
  const [err, setErr] = useState('');

  useEffect(() => {
    let alive = true;
    Promise.all([deps.loadSettings(), deps.loadPersons(), deps.loadTemplate(), deps.loadSupplements()]).then(([st, ps, t, sp]) => {
      if (!alive) return;
      setS(normalizeSettings(st ?? DEFAULT_SETTINGS)); setPersons(ps); setTpl(t); setSupps(sp);
    });
    return () => { alive = false; };
  }, [deps]);

  if (!s) return <main className="screen"><h1 className="title">Ajustes</h1><p className="muted">Cargando…</p></main>;

  const update = async (patch: Partial<Settings>) => {
    const next = { ...s, ...patch };
    setS(next);
    try { await deps.saveSettings(next); setErr(''); await deps.regenerate?.(); } catch (e) { setErr(`No se guardó: ${(e as Error).message}`); }
  };
  const disabled = s.rules.disabled ?? [];
  const toggle = (kind: NotifKind, on: boolean) =>
    update({ rules: { ...s.rules, disabled: on ? disabled.filter(k => k !== kind) : [...disabled, kind] } });

  const add = async () => {
    const n = Number(every);
    if (!name.trim() || !Number.isInteger(n) || n < 1 || n > 90) { setErr('Pon un nombre y una frecuencia entre 1 y 90 días.'); return; }
    setErr('');
    const p = await deps.addPerson({ name: name.trim(), every_days: n });
    setPersons(ps => [...ps, p]); setName(''); setEvery('7');
  };

  return (
    <main className="screen">
      <div className="eyebrow"><a href="#/hoy">‹ Hoy</a></div>
      <h1 className="title">Ajustes</h1>
      {err && <p className="p err" role="alert">{err}</p>}

      <Section title="Perfil">
        <div className="card">
          <YearField value={s.birth_year} onCommit={v => update({ birth_year: v })} />
          <p className="muted" style={{ marginTop: 6 }}>Con el sexo, la altura y el peso sirve para estimar tu gasto diario aproximado.</p>
        </div>
      </Section>

      <Section title="Horario">
        <div className="card">
          <TimeField label="Me levanto" value={s.wake_time} onCommit={v => update({ wake_time: v })} />
          <TimeField label="Desconecto" value={s.disconnect_time} onCommit={v => update({ disconnect_time: v })} />
          <TimeField label="Empiezo a trabajar" value={s.work_start} onCommit={v => update({ work_start: v })} />
          <TimeField label="Termino de trabajar" value={s.work_end} onCommit={v => update({ work_end: v })} />
        </div>
      </Section>

      <Section title="Avisos">
        <div className="card">
          {NOTIF_LABELS.map(n => <Switch key={n.kind} label={n.label} checked={!disabled.includes(n.kind)} onChange={on => toggle(n.kind, on)} />)}
        </div>
        <PushCard deps={deps} />
      </Section>

      <Section title="Personas">
        <div className="card">
          {persons.length === 0 && <p className="muted">Añade a quien quieras escribir con regularidad.</p>}
          {persons.map(p => (
            <div className="line" key={p.id}>
              <span>{p.name}</span>
              <span className="muted">cada {p.every_days} días</span>
              <button type="button" className="link" aria-label={`Quitar a ${p.name}`}
                onClick={async () => { await deps.removePerson(p.id); setPersons(ps => ps.filter(x => x.id !== p.id)); }}>Quitar</button>
            </div>
          ))}
          <div className="person-form">
            <label>Nombre<input className="field" value={name} onChange={e => setName(e.target.value)} /></label>
            <label>Cada cuántos días<input className="field narrow" inputMode="numeric" value={every} onChange={e => setEvery(e.target.value)} /></label>
            <button type="button" className="btn" onClick={add}>Añadir</button>
          </div>
        </div>
      </Section>

      <Section title="Suplementos">
        <SupplementsCard items={supps}
          onAdd={async x => {
            try { const n = await deps.addSupplement(x); setSupps(v => [...v, n]); await deps.regenerate?.(); }
            catch (e) { setErr(`No se guardó: ${(e as Error).message}`); }
          }}
          onRemove={async id => {
            try { await deps.removeSupplement(id); setSupps(v => v.filter(x => x.id !== id)); await deps.regenerate?.(); }
            catch (e) { setErr(`No se guardó: ${(e as Error).message}`); }
          }} />
      </Section>

      <Section title="Semana tipo">
        <p className="muted" style={{ marginBottom: 8 }}>Es la base que se copia cada sábado al planificar.</p>
        <TemplateEditor value={tpl} onChange={t => { setTpl(t); setTplStatus(''); }} />
        <button type="button" className="btn" onClick={async () => {
          try { await deps.saveTemplate(tpl); setTplStatus('Semana tipo guardada'); } catch (e) { setTplStatus(`No se guardó: ${(e as Error).message}`); }
        }}>Guardar semana tipo</button>
        {tplStatus && <p className="muted" role="status" style={{ marginTop: 6 }}>{tplStatus}</p>}
      </Section>

      {deps.setPassword && <div style={{ marginTop: 18 }}><PasswordCard setPassword={deps.setPassword} /></div>}
      <div style={{ marginTop: 18 }}><AtajoCard /></div>
    </main>
  );
}

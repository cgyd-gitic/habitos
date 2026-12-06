import { useEffect, useState, type ReactNode } from 'react';
import { USER_TEMPLATE } from '../demo/template';
import { AtajoCard, DEFAULT_SETTINGS, PushCard, parseDecimal, type AjustesDeps, type Settings } from './AjustesScreen';
import { TemplateEditor, type Template } from './TemplateEditor';
import './ajustes.css';

export function Onboarding({ deps, onDone }: { deps: AjustesDeps; onDone: () => void }) {
  const [step, setStep] = useState(1);
  const [sex, setSex] = useState<'m' | 'f' | null>(null);
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [tpl, setTpl] = useState<Template>({});
  const [err, setErr] = useState('');

  useEffect(() => {
    deps.loadTemplate().then(t => setTpl(Object.values(t).some(a => a.length) ? t : USER_TEMPLATE));
  }, [deps]);

  const saveProfile = async () => {
    const h = parseDecimal(height), w = parseDecimal(weight);
    if (h !== null && (h < 120 || h > 230)) return setErr('La altura debe estar entre 120 y 230 cm.');
    if (w !== null && (w < 30 || w > 250)) return setErr('El peso debe estar entre 30 y 250 kg.');
    const s: Settings = { ...DEFAULT_SETTINGS, sex, height_cm: h === null ? null : Math.round(h), fallback_weight_kg: w };
    try { await deps.saveSettings(s); setErr(''); setStep(2); } catch (e) { setErr(`No se guardó: ${(e as Error).message}`); }
  };
  const saveTemplate = async () => {
    try { await deps.saveTemplate(tpl); setErr(''); setStep(3); } catch (e) { setErr(`No se guardó: ${(e as Error).message}`); }
  };

  return (
    <main className="screen onboarding">
      <div className="eyebrow">Paso {step} de 4</div>
      {err && <p className="p err" role="alert">{err}</p>}

      {step === 1 && (
        <>
          <h1 className="title">Tu perfil</h1>
          <p className="muted" style={{ marginBottom: 10 }}>Sirve para el agua diaria y, más adelante, para el maniquí 3D.</p>
          <div className="card">
            <div className="seg" role="radiogroup" aria-label="Sexo">
              {([['m', 'Hombre'], ['f', 'Mujer']] as const).map(([v, l]) => (
                <button key={v} type="button" role="radio" aria-checked={sex === v} onClick={() => setSex(v)}>{l}</button>
              ))}
            </div>
            <label className="stack">Altura (cm)<input className="field" inputMode="numeric" value={height} onChange={e => setHeight(e.target.value)} /></label>
            <label className="stack">Peso (kg)<input className="field" inputMode="decimal" value={weight} onChange={e => setWeight(e.target.value)} /></label>
            <p className="muted">El peso se actualiza solo con la báscula vía Apple Salud; este es el de reserva.</p>
          </div>
          <button type="button" className="btn" onClick={saveProfile}>Siguiente</button>
        </>
      )}

      {step === 2 && (
        <>
          <h1 className="title">Tu semana tipo</h1>
          <p className="muted" style={{ marginBottom: 10 }}>La he rellenado con lo que me contaste; ajústala si hace falta. Cirugías, congresos y festivos se ponen cada sábado.</p>
          <TemplateEditor value={tpl} onChange={setTpl} />
          <button type="button" className="btn" onClick={saveTemplate}>Siguiente</button>
        </>
      )}

      {step === 3 && (
        <>
          <h1 className="title">Avisos</h1>
          <p className="muted" style={{ marginBottom: 10 }}>Agua, pausas, desconectar y personas. Puedes desactivar cada uno en Ajustes.</p>
          <PushCard deps={deps} />
          <button type="button" className="btn" onClick={() => setStep(4)}>Siguiente</button>
        </>
      )}

      {step === 4 && (
        <>
          <h1 className="title">Apple Salud</h1>
          <AtajoCard />
          <button type="button" className="btn" onClick={onDone}>Empezar</button>
        </>
      )}
    </main>
  );
}

/** Muestra el primer uso si aún no hay ajustes guardados. */
export function SettingsGate({ deps, children }: { deps: AjustesDeps; children: ReactNode }) {
  const [state, setState] = useState<'loading' | 'onboarding' | 'ready'>('loading');
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    deps.loadSettings()
      .then(s => { if (alive) setState(s ? 'ready' : 'onboarding'); })
      .catch(e => { if (alive) setError((e as Error).message); });
    return () => { alive = false; };
  }, [deps]);
  if (error) return <main className="screen"><p className="p err">No se pudo cargar: {error}</p></main>;
  if (state === 'loading') return <main className="screen"><p className="muted">Cargando…</p></main>;
  if (state === 'onboarding') return <Onboarding deps={deps} onDone={() => setState('ready')} />;
  return <>{children}</>;
}

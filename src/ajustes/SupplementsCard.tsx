import { useState } from 'react';
import type { Supplement, SupplementMoment } from '@domain/supplements.ts';

export type NewSupplement = { name: string; dose: string; moment: SupplementMoment };

export const MOMENT_LABELS: Record<SupplementMoment, string> = {
  desayuno: 'Desayuno', pre_entreno: 'Antes de entrenar', post_entreno: 'Después de entrenar',
  comida: 'Comida', cena: 'Cena', dormir: 'Antes de dormir',
};

/** Sugerencias del diseño §8.2 (información con evidencia, no prescripción). */
export const SUGGESTIONS: (NewSupplement & { why: string })[] = [
  { name: 'Creatina monohidrato', dose: '3–5 g', moment: 'post_entreno', why: 'fuerza y masa muscular · evidencia sólida' },
  { name: 'Omega-3 (algas o pescado)', dose: '1–2 g EPA+DHA', moment: 'comida', why: 'si comes poco pescado · evidencia moderada' },
  { name: 'Vitamina D3', dose: '1000–2000 UI', moment: 'comida', why: 'solo si la analítica sale baja' },
  { name: 'Psyllium', dose: '5–10 g', moment: 'cena', why: 'tránsito intestinal · evidencia moderada' },
  { name: 'Magnesio glicinato', dose: '200–400 mg', moment: 'dormir', why: 'sueño si la ingesta es baja · evidencia limitada' },
];

export function SupplementsCard({ items, onAdd, onRemove }: {
  items: Supplement[]; onAdd: (s: NewSupplement) => Promise<void>; onRemove: (id: string) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const [moment, setMoment] = useState<SupplementMoment>('desayuno');
  const [err, setErr] = useState('');
  const has = (n: string) => items.some(i => i.name.toLowerCase() === n.toLowerCase());

  const add = async () => {
    if (!name.trim()) { setErr('Pon el nombre del suplemento.'); return; }
    setErr('');
    await onAdd({ name: name.trim(), dose: dose.trim(), moment });
    setName(''); setDose('');
  };

  return (
    <div className="card">
      {items.length === 0 && <p className="muted">Te aviso a la hora de cada momento (agrupados). En cirugía, dentro del aviso de comida.</p>}
      {items.map(s => (
        <div className="line" key={s.id}>
          <span>{s.dose ? `${s.name} · ${s.dose}` : s.name}</span>
          <span className="muted">{MOMENT_LABELS[s.moment]}</span>
          <button type="button" className="link" aria-label={`Quitar ${s.name}`} onClick={() => onRemove(s.id)}>Quitar</button>
        </div>
      ))}

      {SUGGESTIONS.some(x => !has(x.name)) && <div className="t" style={{ marginTop: 10 }}>Sugeridos (consúltalo con tu médico)</div>}
      <div className="suggest">
        {SUGGESTIONS.filter(x => !has(x.name)).map(x => (
          <button key={x.name} type="button" className="sugg" aria-label={`Añadir ${x.name}`}
            onClick={() => onAdd({ name: x.name, dose: x.dose, moment: x.moment })}>
            <b>+ {x.name}</b><small>{x.dose} · {MOMENT_LABELS[x.moment].toLowerCase()} · {x.why}</small>
          </button>
        ))}
      </div>

      <div className="supp-form">
        <label>Suplemento<input className="field" value={name} onChange={e => setName(e.target.value)} /></label>
        <label>Dosis<input className="field" value={dose} onChange={e => setDose(e.target.value)} placeholder="p. ej. 15 mg" /></label>
        <label>Momento
          <select className="field" value={moment} onChange={e => setMoment(e.target.value as SupplementMoment)}>
            {Object.entries(MOMENT_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <button type="button" className="btn" onClick={add}>Añadir suplemento</button>
      </div>
      {err && <p className="p err">{err}</p>}
    </div>
  );
}

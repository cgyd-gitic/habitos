import { Sparkles } from 'lucide-react';
import type { Insight } from '@domain/patterns.ts';
import { MIN_DAYS_FOR_PATTERNS } from '@domain/patterns.ts';

export interface PatternsSummary { daysWithData: number; insights: Insight[] }

/** «Lo que dicen tus datos»: patrones hábito → resultado con su solidez. Solo informa; no cambia nada solo. */
export function PatternsCard({ p }: { p: PatternsSummary }) {
  return (
    <div className="card patterns">
      <div className="t"><Sparkles size={15} aria-hidden="true" />Lo que dicen tus datos</div>
      {p.insights.map(i => (
        <div className="line pattern" key={i.id}>
          <span>{i.text}</span>
          <span className={`chip ${i.strength === 'probable' ? '' : 'g'}`}>{i.strength === 'probable' ? 'Probable' : 'Indicio'}</span>
        </div>
      ))}
      {!p.insights.length && (
        <p className="muted">
          {p.daysWithData < MIN_DAYS_FOR_PATTERNS
            ? `Llevo ${p.daysWithData} días aprendiendo; con ${MIN_DAYS_FOR_PATTERNS} empiezo a buscar patrones.`
            : 'Aún no hay patrones claros. Apuntar bebidas y tener Salud al día ayuda.'}
        </p>
      )}
      {p.insights.length > 0 && <p className="muted pattern-foot">Basado en tus últimos {p.daysWithData} días de datos. Una relación no prueba la causa.</p>}
    </div>
  );
}

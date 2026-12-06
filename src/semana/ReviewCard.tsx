import type { WeeklyReview } from '@domain/weeklyReview.ts';

const hm = (min: number) => `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
const pct = (p: number) => `${p > 0 ? '+' : ''}${p.toLocaleString('es-ES', { maximumFractionDigits: 2 })} %`;

/** Repaso del sábado: la semana que acaba, en una tarjeta. */
export function ReviewCard({ r }: { r: WeeklyReview }) {
  const rows: [string, string, string?][] = [
    ['Sueño medio', r.sleepAvgMin === null ? 'sin datos' : hm(r.sleepAvgMin), r.sleepAvgMin !== null ? `${r.sleepNights} noches` : undefined],
    ['Entrenos', r.trainingsDone === null ? 'sin datos' : `${r.trainingsDone} de ${r.trainingsPlanned}`],
    ['Personas contactadas', String(r.personsContacted)],
    ['Tiempo para ti', String(r.meTimeCount)],
  ];
  if (r.supplementsExpected > 0) rows.push(['Suplementos', `${r.supplementsTaken} de ${r.supplementsExpected}`]);
  if (r.weight) rows.push(['Peso (media)', r.weight.pctPerWeek === null ? 'faltan pesajes' : pct(r.weight.pctPerWeek), `${r.weight.avgKg.toLocaleString('es-ES')} kg`]);
  return (
    <div className="card review">
      <div className="t">Repaso de la semana</div>
      {rows.map(([k, v, sub]) => (
        <div className="line" key={k}>
          <span>{k}</span>
          <span><b>{v}</b>{sub && <span className="muted"> · {sub}</span>}</span>
        </div>
      ))}
    </div>
  );
}

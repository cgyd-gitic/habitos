import { useState, type PointerEvent } from 'react';
import { format, parseISO, isValid } from 'date-fns';
import { es } from 'date-fns/locale';
import './charts.css';

/** Gráficas de una sola serie en SVG: marcas finas, una escala, tooltip al pasar/tocar y tabla accesible. */
export interface ChartPoint { label: string; value: number | null }

const W = 320;
const PAD = { top: 18, right: 8, bottom: 20, left: 30 };
const ACC = '#0f766e';

export function dayLabel(day: string, pattern = 'EEEEE'): string {
  const d = parseISO(day);
  return isValid(d) ? format(d, pattern, { locale: es }).toUpperCase() : day;
}
export function longDay(day: string): string {
  const d = parseISO(day);
  return isValid(d) ? format(d, "EEE d MMM", { locale: es }) : day;
}

function niceDomain(values: number[], zero: boolean): [number, number] {
  if (!values.length) return [0, 1];
  let lo = zero ? 0 : Math.min(...values);
  let hi = Math.max(...values);
  if (hi === lo) { hi += 1; lo = zero ? 0 : lo - 1; }
  const pad = (hi - lo) * 0.15;
  return [zero ? 0 : lo - pad, hi + pad];
}

interface BaseProps {
  title: string;
  points: ChartPoint[];
  /** Etiqueta corta bajo cada marca (p. ej. inicial del día). */
  ticks: string[];
  /** Texto completo para tooltip y tabla. */
  names: string[];
  format: (v: number) => string;
  height?: number;
  /** Índice destacado (p. ej. hoy) con etiqueta directa. */
  highlight?: number;
}

function SrTable({ title, names, points, format: f }: Pick<BaseProps, 'title' | 'names' | 'points' | 'format'>) {
  return (
    <table className="sr-only" aria-label={title}>
      <tbody>
        {points.map((p, i) => <tr key={i}><th scope="row">{names[i]}</th><td>{p.value === null ? 'sin dato' : f(p.value)}</td></tr>)}
      </tbody>
    </table>
  );
}

function Tip({ x, y, text }: { x: number; y: number; text: string }) {
  return <div className="chart-tip" role="status" style={{ left: `${(x / W) * 100}%`, top: y }}>{text}</div>;
}

function summary(title: string, points: ChartPoint[], f: (v: number) => string): string {
  const vals = points.map(p => p.value).filter((v): v is number => v !== null);
  if (!vals.length) return `${title}: sin datos`;
  return `${title}: último ${f(vals[vals.length - 1])}, mínimo ${f(Math.min(...vals))}, máximo ${f(Math.max(...vals))}`;
}

export function BarChart({ title, points, ticks, names, format: f, height = 120, highlight }: BaseProps) {
  const [hover, setHover] = useState<number | null>(null);
  const vals = points.map(p => p.value).filter((v): v is number => v !== null);
  const [, hi] = niceDomain(vals, true);
  const plotH = height - PAD.top - PAD.bottom;
  const slot = (W - PAD.left - PAD.right) / points.length;
  const bw = Math.min(24, slot * 0.6);
  const y = (v: number) => PAD.top + plotH - (v / hi) * plotH;
  const base = PAD.top + plotH;
  const bar = (x: number, top: number) => {
    const h = base - top; const r = Math.min(4, h, bw / 2);
    return `M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${base} Z`;
  };
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={summary(title, points, f)} onPointerLeave={() => setHover(null)}>
        <line x1={PAD.left} x2={W - PAD.right} y1={base} y2={base} className="axis" />
        <line x1={PAD.left} x2={W - PAD.right} y1={y(hi / 1.15)} y2={y(hi / 1.15)} className="grid" />
        <text x={PAD.left - 4} y={y(hi / 1.15) + 3} className="ylab" textAnchor="end">{f(Math.round(hi / 1.15))}</text>
        {points.map((p, i) => {
          const x = PAD.left + i * slot + (slot - bw) / 2;
          return (
            <g key={i}>
              {p.value !== null && p.value > 0 && (
                <path d={bar(x, y(p.value))} fill={ACC} opacity={highlight === undefined || highlight === i || hover === i ? 1 : 0.45} />
              )}
              {highlight === i && p.value !== null && <text x={x + bw / 2} y={y(p.value) - 5} className="dlab" textAnchor="middle">{f(p.value)}</text>}
              <text x={x + bw / 2} y={height - 5} className="xlab" textAnchor="middle">{ticks[i]}</text>
              <rect x={PAD.left + i * slot} y={PAD.top} width={slot} height={plotH + PAD.bottom} fill="transparent"
                onPointerEnter={() => setHover(i)} onClick={() => setHover(i)} />
            </g>
          );
        })}
      </svg>
      {hover !== null && <Tip x={PAD.left + hover * slot + slot / 2} y={4} text={`${names[hover]} · ${points[hover].value === null ? 'sin dato' : f(points[hover].value!)}`} />}
      <SrTable title={title} names={names} points={points} format={f} />
    </div>
  );
}

export function LineChart({ title, points, ticks, names, format: f, height = 110, highlight }: BaseProps) {
  const [hover, setHover] = useState<number | null>(null);
  const vals = points.map(p => p.value).filter((v): v is number => v !== null);
  const [lo, hi] = niceDomain(vals, false);
  const plotH = height - PAD.top - PAD.bottom;
  const step = points.length > 1 ? (W - PAD.left - PAD.right) / (points.length - 1) : 0;
  const x = (i: number) => PAD.left + i * step;
  const y = (v: number) => PAD.top + plotH - ((v - lo) / (hi - lo)) * plotH;
  // Tramos continuos: los huecos (null) cortan la línea.
  const segs: string[] = [];
  let cur = '';
  points.forEach((p, i) => {
    if (p.value === null) { if (cur) segs.push(cur); cur = ''; return; }
    cur += `${cur ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)} `;
  });
  if (cur) segs.push(cur);
  const last = [...points.keys()].reverse().find(i => points[i].value !== null);
  const mark = hover !== null && points[hover].value !== null ? hover : (highlight ?? last);
  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / Math.max(1, r.width)) * (W - PAD.left - PAD.right + step) - step / 2;
    setHover(Math.max(0, Math.min(points.length - 1, Math.round(px / Math.max(step, 1)))));
  };
  const showTick = (i: number) => points.length <= 5 || i === 0 || i === points.length - 1 || i === Math.floor((points.length - 1) / 2);
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={summary(title, points, f)} onPointerLeave={() => setHover(null)}>
        {vals.length > 0 && [lo + (hi - lo) * 0.15, hi - (hi - lo) * 0.15].map((g, k) => (
          <g key={k}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(g)} y2={y(g)} className="grid" />
            <text x={PAD.left - 4} y={y(g) + 3} className="ylab" textAnchor="end">{f(g)}</text>
          </g>
        ))}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plotH} className="cross" />}
        {segs.map((d, k) => <path key={k} d={d} fill="none" stroke={ACC} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />)}
        {segs.length === 0 && <text x={W / 2} y={height / 2} className="xlab" textAnchor="middle">Sin datos todavía</text>}
        {/* Puntos sueltos (rodeados de huecos) no forman línea: se dibujan como marca. */}
        {points.map((p, i) => p.value !== null && points[i - 1]?.value == null && points[i + 1]?.value == null && i !== mark
          ? <circle key={i} cx={x(i)} cy={y(p.value)} r={3} fill={ACC} /> : null)}
        {mark !== undefined && points[mark].value !== null && (
          <circle cx={x(mark)} cy={y(points[mark].value!)} r={4.5} fill={ACC} stroke="#fff" strokeWidth={2} />
        )}
        {points.map((_, i) => showTick(i) && <text key={i} x={x(i)} y={height - 5} className="xlab" textAnchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}>{ticks[i]}</text>)}
        <rect x={PAD.left - step / 2} y={PAD.top} width={W - PAD.left - PAD.right + step} height={plotH} fill="transparent"
          onPointerMove={onMove} onPointerDown={onMove} />
      </svg>
      {hover !== null && <Tip x={x(hover)} y={4} text={`${names[hover]} · ${points[hover].value === null ? 'sin dato' : f(points[hover].value!)}`} />}
      <SrTable title={title} names={names} points={points} format={f} />
    </div>
  );
}

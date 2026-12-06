import { useState, type ReactNode } from 'react';
import type { Activity } from '@domain/activities.ts';
import { ACTIVITY_DEFAULTS } from '@domain/activities.ts';
import { SURGERY, type Equipment } from '@domain/week.ts';

function Sheet({ title, eyebrow, children, onClose }: { title: string; eyebrow: string; children: ReactNode; onClose: () => void }) {
  return (
    <>
      <div className="sheet-dim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-label={title}>
        <div className="grab" />
        <div className="eyebrow">{eyebrow}</div>
        <h2 className="title" style={{ fontSize: 22 }}>{title}</h2>
        {children}
      </div>
    </>
  );
}

function Actions({ onSave, onDelete }: { onSave?: () => void; onDelete?: () => void }) {
  return (
    <div className="actions">
      {onDelete ? <button type="button" className="btn ghost" onClick={onDelete}>Eliminar</button> : <span />}
      {onSave && <button type="button" className="btn" onClick={onSave}>Guardar</button>}
    </div>
  );
}

export function ActivitySheet({ act, onSave, onDelete, onClose }: { act: Activity; onSave: (a: Activity) => void; onDelete: () => void; onClose: () => void }) {
  const [start, setStart] = useState(act.start ?? '');
  const [end, setEnd] = useState(act.end ?? '');
  const [optional, setOptional] = useState(act.optional);
  return (
    <Sheet title={ACTIVITY_DEFAULTS[act.kind].label} eyebrow="Etiqueta" onClose={onClose}>
      <label className="field">Inicio<input type="time" value={start} onChange={e => setStart(e.target.value)} /></label>
      <label className="field">Fin<input type="time" value={end} onChange={e => setEnd(e.target.value)} /></label>
      <label className="field">Opcional («a veces»)<input type="checkbox" checked={optional} onChange={e => setOptional(e.target.checked)} /></label>
      <Actions onSave={() => onSave({ ...act, start: start || undefined, end: end || undefined, optional })} onDelete={onDelete} />
    </Sheet>
  );
}

export function SurgerySheet({ head, editable, onSave, onDelete, onClose }: {
  head: Activity; editable: boolean; onSave: (h: Activity) => void; onDelete: () => void; onClose: () => void;
}) {
  const initial = typeof head.details.followUpDays === 'number' ? head.details.followUpDays : SURGERY.defaultFollowUp;
  const [follow, setFollow] = useState(initial);
  const [day, setDay] = useState(head.day);
  return (
    <Sheet title="Cirugía experimental" eyebrow="Etiqueta" onClose={onClose}>
      <label className="field">Día 1 · empieza {SURGERY.d1Start}
        <input type="date" value={day} disabled={!editable} onChange={e => setDay(e.target.value)} /></label>
      <div className="field">Termina<span className="muted">día siguiente · {SURGERY.d1End}</span></div>
      <div className="field">Días de seguimiento
        <span className="stepper">
          <button type="button" aria-label="Menos días" disabled={!editable} onClick={() => setFollow(f => Math.max(0, f - 1))}>−</button>
          <span aria-live="polite">{follow}</span>
          <button type="button" aria-label="Más días" disabled={!editable} onClick={() => setFollow(f => Math.min(14, f + 1))}>+</button>
        </span>
      </div>
      <div className="field">Horario seguimiento<span className="muted">{SURGERY.followStart} – {SURGERY.followEnd}</span></div>
      <p className="muted" style={{ margin: '8px 0', lineHeight: 1.4 }}>
        {editable ? 'Mientras dure: sin pausas activas, más agua, comida de guardia y entreno solo si has dormido ≥ 6 h.'
          : 'Empezó la semana anterior: se edita desde esa semana.'}
      </p>
      {editable && <Actions onSave={() => onSave({ ...head, day, details: { ...head.details, followUpDays: follow } })} onDelete={onDelete} />}
    </Sheet>
  );
}

export function CongressSheet({ days, editable, onSave, onDelete, onClose }: {
  days: Activity[]; editable: boolean; onSave: (v: { start: string; end: string; equipment: Equipment; travel: boolean }) => void; onDelete: () => void; onClose: () => void;
}) {
  const d = days[0].details as { equipment?: Equipment; travel?: boolean };
  const [start, setStart] = useState(days[0].day);
  const [end, setEnd] = useState(days[days.length - 1].day);
  const [equipment, setEquipment] = useState<Equipment>(d.equipment ?? 'nada');
  const [travel, setTravel] = useState(Boolean(d.travel));
  return (
    <Sheet title="Congreso" eyebrow="Etiqueta" onClose={onClose}>
      <label className="field">Empieza<input type="date" value={start} disabled={!editable} onChange={e => setStart(e.target.value)} /></label>
      <label className="field">Termina<input type="date" value={end} min={start} disabled={!editable} onChange={e => setEnd(e.target.value)} /></label>
      <label className="field">Viaje<input type="checkbox" checked={travel} disabled={!editable} onChange={e => setTravel(e.target.checked)} /></label>
      <label className="field">Para entrenar
        <select value={equipment} disabled={!editable} onChange={e => setEquipment(e.target.value as Equipment)}>
          <option value="gimnasio">Gimnasio</option><option value="mancuernas">Mancuernas</option><option value="nada">Nada</option>
        </select>
      </label>
      {editable && <Actions onSave={() => onSave({ start, end: end < start ? start : end, equipment, travel })} onDelete={onDelete} />}
    </Sheet>
  );
}

export function SimpleSheet({ title, onDelete, onClose }: { title: string; onDelete: () => void; onClose: () => void }) {
  return (
    <Sheet title={title} eyebrow="Contexto del día" onClose={onClose}>
      <p className="muted" style={{ lineHeight: 1.4 }}>Sirve de referencia: no hay trabajo ni pausas, y los entrenos siguen si los tienes.</p>
      <Actions onDelete={onDelete} />
    </Sheet>
  );
}

export function MeTimeSheet({ initial, onSave, onDelete, onClose }: {
  initial: { start: string; label: string }; onSave: (v: { start: string; label: string }) => void; onDelete?: () => void; onClose: () => void;
}) {
  const [start, setStart] = useState(initial.start);
  const [label, setLabel] = useState(initial.label);
  return (
    <Sheet title="Tiempo para ti" eyebrow="Presente" onClose={onClose}>
      <label className="field">Hora<input type="time" value={start} onChange={e => setStart(e.target.value)} /></label>
      <label className="field">Qué<input value={label} placeholder="Leer, quedar, pasear…" onChange={e => setLabel(e.target.value)} /></label>
      <Actions onSave={() => onSave({ start, label: label || 'Tiempo para ti' })} onDelete={onDelete} />
    </Sheet>
  );
}

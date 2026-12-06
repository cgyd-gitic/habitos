import { useState } from 'react';
import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import type { Activity, ActivityKind } from '@domain/activities.ts';
import { ACTIVITY_DEFAULTS, newId } from '@domain/activities.ts';
import { Tray, TRAY } from '../semana/Tray';

export type Template = Record<number, Activity[]>;

const DAY_NAMES = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
/** En la semana tipo solo van actividades fijas; cirugías, congresos y festivos se ponen cada sábado. */
const TEMPLATE_ITEMS = TRAY.filter(t => !['cirugia', 'congreso', 'festivo', 'vacaciones', 'tiempo_para_ti'].includes(t.kind));

function Row({ weekday, acts, placing, onPlace, onRemove }: {
  weekday: number; acts: Activity[]; placing: boolean; onPlace: () => void; onRemove: (id: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `wd-${weekday}` });
  const letter = DAY_NAMES[weekday - 1];
  return (
    <div ref={setNodeRef} className={`wd ${placing ? 'placing' : ''} ${isOver ? 'over' : ''}`}>
      {placing
        ? <button type="button" className="wd-place" onClick={onPlace} aria-label={`Colocar en ${letter}`}><b>{letter}</b></button>
        : <b>{letter}</b>}
      <div className="chips">
        {acts.map(a => (
          <span key={a.id} className={`chip ${a.kind === 'trabajo' || a.kind === 'clase' ? 'g' : a.kind === 'piscina' ? 'f' : ''}`}
            style={a.optional ? { outline: '1.5px dashed currentColor', background: 'transparent' } : undefined}>
            {ACTIVITY_DEFAULTS[a.kind].label}
            <button type="button" className="chip-x" aria-label={`Quitar ${ACTIVITY_DEFAULTS[a.kind].label} del ${letter}`} onClick={() => onRemove(a.id)}>×</button>
          </span>
        ))}
      </div>
    </div>
  );
}

export function TemplateEditor({ value, onChange }: { value: Template; onChange: (t: Template) => void }) {
  const [selected, setSelected] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const place = (trayId: string, weekday: number) => {
    setSelected(null);
    const item = TEMPLATE_ITEMS.find(t => t.id === trayId);
    if (!item) return;
    const kind = item.kind as ActivityKind;
    const d = ACTIVITY_DEFAULTS[kind];
    const act: Activity = { id: newId(), day: '', kind, start: d.start, end: d.end, optional: false, details: {} };
    onChange({ ...value, [weekday]: [...(value[weekday] ?? []), act] });
  };
  const remove = (weekday: number, id: string) => onChange({ ...value, [weekday]: (value[weekday] ?? []).filter(a => a.id !== id) });
  const onDragEnd = (e: DragEndEvent) => {
    const id = String(e.active.id).replace(/^tray:/, '');
    if (e.over) place(id, Number(String(e.over.id).replace('wd-', '')));
  };

  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
      <Tray selected={selected} onSelect={setSelected} items={TEMPLATE_ITEMS} />
      <div className="card" style={{ padding: '4px 12px' }}>
        {[1, 2, 3, 4, 5, 6, 7].map(wd => (
          <Row key={wd} weekday={wd} acts={value[wd] ?? []} placing={selected !== null}
            onPlace={() => selected && place(selected, wd)} onRemove={id => remove(wd, id)} />
        ))}
      </div>
    </DndContext>
  );
}

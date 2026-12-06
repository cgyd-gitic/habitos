import { useDraggable } from '@dnd-kit/core';
import type { ActivityKind } from '@domain/activities.ts';

export type TrayItem = { id: string; label: string; tone: '' | 'g' | 'k' | 'f'; kind: ActivityKind | 'festivo' | 'vacaciones' | 'tiempo_para_ti' };

export const TRAY: TrayItem[] = [
  { id: 'crossfit', label: 'CrossFit', tone: '', kind: 'crossfit' },
  { id: 'cf_equipo', label: 'CF equipo', tone: '', kind: 'cf_equipo' },
  { id: 'fuerza', label: 'Fuerza', tone: '', kind: 'fuerza' },
  { id: 'gimnasticos', label: 'Gimnásticos', tone: '', kind: 'gimnasticos' },
  { id: 'entreno_libre', label: 'Entreno libre', tone: '', kind: 'entreno_libre' },
  { id: 'piscina', label: 'Piscina', tone: 'f', kind: 'piscina' },
  { id: 'trabajo', label: 'Trabajo', tone: 'g', kind: 'trabajo' },
  { id: 'cirugia', label: 'Cirugía', tone: 'k', kind: 'cirugia' },
  { id: 'clase', label: 'Clase', tone: 'g', kind: 'clase' },
  { id: 'congreso', label: 'Congreso', tone: 'g', kind: 'congreso' },
  { id: 'festivo', label: 'Festivo', tone: 'f', kind: 'festivo' },
  { id: 'vacaciones', label: 'Vacaciones', tone: 'f', kind: 'vacaciones' },
  { id: 'tiempo_para_ti', label: 'Tiempo para ti', tone: '', kind: 'tiempo_para_ti' },
];

function TrayChip({ item, selected, onSelect }: { item: TrayItem; selected: boolean; onSelect: () => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: `tray:${item.id}` });
  const style = transform ? { transform: `translate(${transform.x}px, ${transform.y}px)`, zIndex: 30, position: 'relative' as const } : undefined;
  return (
    <button ref={setNodeRef} type="button" className={`chip ${item.tone}`} {...listeners} {...attributes}
      aria-pressed={selected} aria-describedby={undefined} style={{ ...style, opacity: isDragging ? 0.85 : 1 }} onClick={onSelect}>
      {item.label}
    </button>
  );
}

export function Tray({ selected, onSelect, items = TRAY }: { selected: string | null; onSelect: (id: string | null) => void; items?: TrayItem[] }) {
  return (
    <div className="tray">
      <div className="t muted" style={{ marginBottom: 8 }}>{selected ? 'Toca un día para colocarla' : 'Arrastra a un día (o toca y luego el día)'}</div>
      <div className="chips">
        {items.map(t => <TrayChip key={t.id} item={t} selected={selected === t.id} onSelect={() => onSelect(selected === t.id ? null : t.id)} />)}
      </div>
    </div>
  );
}

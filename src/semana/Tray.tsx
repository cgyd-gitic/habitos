import { useDraggable } from '@dnd-kit/core';
import type { ActivityKind } from '@domain/activities.ts';

export type TrayItem = { id: string; label: string; tone: '' | 'g' | 'k' | 'f'; kind: ActivityKind | 'festivo' | 'vacaciones' | 'tiempo_para_ti' };

export type TrayGroup = 'especial' | 'trabajo' | 'entreno' | 'para_ti';
/** Orden en que se planifica: primero los días especiales, luego lo fijo (trabajo), después los entrenos y al final el tiempo para ti. */
export const TRAY_GROUPS: { id: TrayGroup; label: string }[] = [
  { id: 'especial', label: 'Días especiales' },
  { id: 'trabajo', label: 'Trabajo' },
  { id: 'entreno', label: 'Entreno' },
  { id: 'para_ti', label: 'Para ti' },
];

export const TRAY: (TrayItem & { group: TrayGroup })[] = [
  { id: 'festivo', label: 'Festivo', tone: 'f', kind: 'festivo', group: 'especial' },
  { id: 'vacaciones', label: 'Vacaciones', tone: 'f', kind: 'vacaciones', group: 'especial' },
  { id: 'trabajo', label: 'Trabajo', tone: 'g', kind: 'trabajo', group: 'trabajo' },
  { id: 'cirugia', label: 'Cirugía', tone: 'k', kind: 'cirugia', group: 'trabajo' },
  { id: 'clase', label: 'Clase', tone: 'g', kind: 'clase', group: 'trabajo' },
  { id: 'congreso', label: 'Congreso', tone: 'g', kind: 'congreso', group: 'trabajo' },
  { id: 'crossfit', label: 'CrossFit', tone: '', kind: 'crossfit', group: 'entreno' },
  { id: 'cf_equipo', label: 'CF equipo', tone: '', kind: 'cf_equipo', group: 'entreno' },
  { id: 'fuerza', label: 'Fuerza', tone: '', kind: 'fuerza', group: 'entreno' },
  { id: 'gimnasticos', label: 'Gimnásticos', tone: '', kind: 'gimnasticos', group: 'entreno' },
  { id: 'piscina', label: 'Piscina', tone: 'f', kind: 'piscina', group: 'entreno' },
  { id: 'entreno_libre', label: 'Entreno libre', tone: '', kind: 'entreno_libre', group: 'entreno' },
  { id: 'tiempo_para_ti', label: 'Tiempo para ti', tone: '', kind: 'tiempo_para_ti', group: 'para_ti' },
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

export function Tray({ selected, onSelect, items = TRAY }: { selected: string | null; onSelect: (id: string | null) => void; items?: (TrayItem & { group?: TrayGroup })[] }) {
  return (
    <div className="tray">
      <div className="t muted" style={{ marginBottom: 6 }}>{selected ? 'Toca un día para colocarla' : 'Arrastra a un día (o toca y luego el día)'}</div>
      {TRAY_GROUPS.map(g => {
        const its = items.filter(t => (t.group ?? 'entreno') === g.id);
        if (!its.length) return null;
        return (
          <div key={g.id} className="tray-group" role="group" aria-label={g.label}>
            <span className="tray-label" aria-hidden="true">{g.label}</span>
            <div className="chips">
              {its.map(t => <TrayChip key={t.id} item={t} selected={selected === t.id} onSelect={() => onSelect(selected === t.id ? null : t.id)} />)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

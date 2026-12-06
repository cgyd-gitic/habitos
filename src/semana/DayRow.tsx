import { useDroppable } from '@dnd-kit/core';
import { format, parseISO } from 'date-fns';
import type { Activity, ContextKind } from '@domain/activities.ts';
import { ACTIVITY_DEFAULTS, CONTEXT_LABELS, isTraining } from '@domain/activities.ts';
import { TagChip } from './TagChip';

const DAY_LETTER = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

export function chipLabel(a: Activity): string {
  if (a.kind === 'cirugia') {
    const phase = a.details.phase;
    if (phase === 'dia1') return 'Cirugía experimental';
    if (phase === 'dia1_fin') return 'Cirugía · hasta 20:30';
    return 'Cirugía · seguimiento';
  }
  return ACTIVITY_DEFAULTS[a.kind].label;
}

const tone = (a: Activity): '' | 'g' | 'k' | 'f' =>
  a.kind === 'cirugia' ? 'k' : a.kind === 'piscina' ? 'f' : isTraining(a.kind) ? '' : 'g';

export function DayRow({ day, index, acts, ctx, meTime, placing, onPlace, onInfo, onInfoCtx, onInfoMe }: {
  day: string; index: number; acts: Activity[]; ctx?: ContextKind; meTime: { id: string; start: string; label: string }[];
  placing: boolean; onPlace: () => void; onInfo: (a: Activity) => void; onInfoCtx: () => void; onInfoMe: (id: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: day });
  return (
    <div ref={setNodeRef} data-testid={`day-${day}`} className={`wd ${placing ? 'placing' : ''} ${isOver ? 'over' : ''}`}
      onClick={placing ? onPlace : undefined} role={placing ? 'button' : undefined} aria-label={placing ? `Colocar el ${format(parseISO(day), 'd')}` : undefined}>
      <b>{DAY_LETTER[index]}<small>{format(parseISO(day), 'd')}</small></b>
      <div className="chips">
        {ctx && <TagChip label={CONTEXT_LABELS[ctx]} tone="f" onInfo={onInfoCtx} />}
        {acts.map(a => <TagChip key={a.id} label={chipLabel(a)} tone={tone(a)} optional={a.optional} onInfo={() => onInfo(a)} />)}
        {meTime.map(m => <TagChip key={m.id} label={m.label || 'Tiempo para ti'} onInfo={() => onInfoMe(m.id)} />)}
      </div>
    </div>
  );
}

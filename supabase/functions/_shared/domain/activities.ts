export type ActivityKind =
  | 'crossfit' | 'cf_equipo' | 'fuerza' | 'gimnasticos' | 'piscina' | 'entreno_libre'
  | 'trabajo' | 'clase' | 'cirugia' | 'congreso';

export type ContextKind = 'festivo' | 'vacaciones';

export interface Activity {
  id: string;
  day: string; // yyyy-MM-dd (hora de Madrid)
  kind: ActivityKind;
  start?: string; // HH:mm
  end?: string;
  optional: boolean;
  blockId?: string;
  details: Record<string, unknown>;
}

export type ActivityGroup = 'entreno' | 'trabajo' | 'bloque' | 'otro';

export const ACTIVITY_DEFAULTS: Record<ActivityKind, { label: string; start?: string; end?: string; group: ActivityGroup }> = {
  crossfit: { label: 'CrossFit', start: '07:00', end: '08:00', group: 'entreno' },
  cf_equipo: { label: 'CF equipo', start: '07:00', end: '08:00', group: 'entreno' },
  fuerza: { label: 'Fuerza', start: '19:00', end: '19:50', group: 'entreno' },
  gimnasticos: { label: 'Gimnásticos', start: '19:00', end: '20:00', group: 'entreno' },
  piscina: { label: 'Piscina', group: 'entreno' },
  entreno_libre: { label: 'Entreno libre', group: 'entreno' },
  trabajo: { label: 'Trabajo', group: 'trabajo' },
  clase: { label: 'Clase', group: 'otro' },
  cirugia: { label: 'Cirugía experimental', group: 'bloque' },
  congreso: { label: 'Congreso', group: 'bloque' },
};

export const CONTEXT_LABELS: Record<ContextKind, string> = { festivo: 'Festivo', vacaciones: 'Vacaciones' };

export const isTraining = (k: ActivityKind) => ACTIVITY_DEFAULTS[k].group === 'entreno';

let counter = 0;
export const newId = () =>
  (globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${counter++}`);

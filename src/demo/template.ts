import type { Activity, ActivityKind } from '@domain/activities.ts';

const t = (kind: ActivityKind, extra: Partial<Activity> = {}): Activity =>
  ({ id: `tpl-${kind}-${Math.random().toString(36).slice(2, 7)}`, day: '', kind, optional: false, details: {}, ...extra });

/** Semana tipo del usuario (spec §1): 1 = lunes … 7 = domingo. */
export const USER_TEMPLATE: Record<number, Activity[]> = {
  1: [t('crossfit'), t('trabajo')],
  2: [t('crossfit'), t('trabajo'), t('gimnasticos', { optional: true })],
  3: [t('crossfit'), t('trabajo')],
  4: [t('crossfit'), t('trabajo'), t('fuerza')],
  5: [t('cf_equipo'), t('crossfit', { start: '08:00', end: '09:00' }), t('trabajo')],
  6: [t('cf_equipo', { optional: true })],
  7: [t('piscina', { optional: true })],
};

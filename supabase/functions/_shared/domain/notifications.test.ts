import { formatInTimeZone } from 'date-fns-tz';
import { planDay, waterTargetMl, type NotifSettings } from './notifications.ts';
import type { Activity, ActivityKind } from './activities.ts';

const act = (day: string, kind: ActivityKind, start?: string, end?: string, details: Record<string, unknown> = {}): Activity =>
  ({ id: `${day}-${kind}-${start}`, day, kind, start, end, optional: false, details });

const S: NotifSettings = { wake: '06:15', disconnect: '22:00', workStart: '08:30', workEnd: '18:00', disabled: [] };
const NO_EXTRAS = { personsDue: [], meTime: [], trainedYesterday: false };
const TRABAJO_DAY = [act('2026-12-07', 'crossfit', '07:00', '08:00'), act('2026-12-07', 'trabajo')];
const SURGERY_D1 = [act('2026-12-09', 'cirugia', '08:00', '24:00', { phase: 'dia1' })];
const FREE_DAY: Activity[] = [];
const toMadridHHmm = (iso: string) => formatInTimeZone(iso, 'Europe/Madrid', 'HH:mm');

test('objetivo de agua: 80 kg y 60 min de entreno = 3400 ml', () => expect(waterTargetMl(80, 60)).toBe(3400));
test('objetivo de agua redondea a 50 ml', () => expect(waterTargetMl(77, 0)).toBe(2700));

test('día de trabajo: 7 de agua, pausas y desconecta a las 22:00 Madrid', () => {
  const n = planDay('2026-12-07', TRABAJO_DAY, undefined, 80, S, NO_EXTRAS);
  expect(n.filter(x => x.kind === 'agua')).toHaveLength(7);
  expect(n.some(x => x.kind === 'pausa')).toBe(true);
  expect(n.find(x => x.kind === 'desconecta')!.fireAt).toBe('2026-12-07T21:00:00.000Z');
});

test('pausas cada 55 min desde las 09:25 y nunca después del fin de la jornada', () => {
  const p = planDay('2026-12-07', TRABAJO_DAY, undefined, 80, S, NO_EXTRAS).filter(x => x.kind === 'pausa').map(x => toMadridHHmm(x.fireAt));
  expect(p[0]).toBe('09:25');
  expect(p[1]).toBe('10:20');
  expect(p.every(t => t <= '18:00')).toBe(true);
});

test('pausas evitan ±30 min alrededor de otra actividad', () => {
  const day = [...TRABAJO_DAY, act('2026-12-07', 'clase', '10:00', '11:00')];
  const p = planDay('2026-12-07', day, undefined, 80, S, NO_EXTRAS).filter(x => x.kind === 'pausa').map(x => toMadridHHmm(x.fireAt));
  expect(p.some(t => t >= '09:30' && t <= '11:30')).toBe(false);
});

test('cirugía día 1: sin pausas, agua cada 150 min silenciosa, incluso de noche', () => {
  const n = planDay('2026-12-09', SURGERY_D1, undefined, 80, S, NO_EXTRAS);
  expect(n.some(x => x.kind === 'pausa' || x.kind === 'desconecta')).toBe(false);
  const agua = n.filter(x => x.kind === 'agua');
  expect(agua.map(x => toMadridHHmm(x.fireAt))).toEqual(['08:00', '10:30', '13:00', '15:30', '18:00', '20:30', '23:00']);
  expect(agua.every(x => x.data?.silent)).toBe(true);
  expect(agua.some(x => x.fireAt >= '2026-12-09T21:00:00.000Z')).toBe(true);
});

test('cirugía: 3 avisos de comida a +4, +8 y +12 h', () => {
  const c = planDay('2026-12-09', SURGERY_D1, undefined, 80, S, NO_EXTRAS).filter(x => x.kind === 'comida');
  expect(c.map(x => toMadridHHmm(x.fireAt))).toEqual(['12:00', '16:00', '20:00']);
});

test('cirugía: nunca avisos de personas', () => {
  const n = planDay('2026-12-09', SURGERY_D1, undefined, 80, S, { ...NO_EXTRAS, personsDue: [{ id: 'p', name: 'Mamá' }] });
  expect(n.some(x => x.kind === 'persona')).toBe(false);
});

test('festivo: sin pausas', () =>
  expect(planDay('2026-12-08', TRABAJO_DAY.map(x => ({ ...x, day: '2026-12-08' })), 'festivo', 80, S, NO_EXTRAS).some(x => x.kind === 'pausa')).toBe(false));

test('cambio de hora: desconecta a las 22:00 locales el 29 mar y el 25 oct 2026', () => {
  expect(planDay('2026-03-29', FREE_DAY, undefined, 80, S, NO_EXTRAS).find(x => x.kind === 'desconecta')!.fireAt).toBe('2026-03-29T20:00:00.000Z');
  expect(planDay('2026-10-25', FREE_DAY, undefined, 80, S, NO_EXTRAS).find(x => x.kind === 'desconecta')!.fireAt).toBe('2026-10-25T21:00:00.000Z');
});

test('nada entre 22:00 y 06:15 en día normal', () => {
  const n = planDay('2026-12-07', TRABAJO_DAY, undefined, 80, { ...S, workEnd: '23:30' },
    { ...NO_EXTRAS, personsDue: [{ id: 'p', name: 'Mamá' }], meTime: [{ start: '22:30', label: 'Leer' }] });
  expect(n.every(x => toMadridHHmm(x.fireAt) >= '06:15' && toMadridHHmm(x.fireAt) <= '22:00')).toBe(true);
});

test('persona: un aviso a las 18:30 en día de trabajo y 12:30 en día libre', () => {
  const extras = { ...NO_EXTRAS, personsDue: [{ id: 'a', name: 'Luis' }, { id: 'b', name: 'Mamá' }] };
  const w = planDay('2026-12-07', TRABAJO_DAY, undefined, 80, S, extras).filter(x => x.kind === 'persona');
  expect(w).toHaveLength(1);
  expect(toMadridHHmm(w[0].fireAt)).toBe('18:30');
  expect(w[0].body).toContain('Luis');
  const f = planDay('2026-12-13', FREE_DAY, undefined, 80, S, extras).filter(x => x.kind === 'persona');
  expect(toMadridHHmm(f[0].fireAt)).toBe('12:30');
});

test('sábado planificar 09:30, domingo batch 10:00', () => {
  expect(toMadridHHmm(planDay('2026-12-12', FREE_DAY, undefined, 80, S, NO_EXTRAS).find(x => x.kind === 'planificar')!.fireAt)).toBe('09:30');
  expect(toMadridHHmm(planDay('2026-12-13', FREE_DAY, undefined, 80, S, NO_EXTRAS).find(x => x.kind === 'batch')!.fireAt)).toBe('10:00');
  expect(planDay('2026-12-07', TRABAJO_DAY, undefined, 80, S, NO_EXTRAS).some(x => x.kind === 'planificar' || x.kind === 'batch')).toBe(false);
});

test('subir WOD a las 09:15 si entrenó ayer y no es cirugía', () => {
  expect(toMadridHHmm(planDay('2026-12-08', FREE_DAY, undefined, 80, S, { ...NO_EXTRAS, trainedYesterday: true }).find(x => x.kind === 'subir_wod')!.fireAt)).toBe('09:15');
  expect(planDay('2026-12-09', SURGERY_D1, undefined, 80, S, { ...NO_EXTRAS, trainedYesterday: true }).some(x => x.kind === 'subir_wod')).toBe(false);
});

test('tiempo para ti a su hora', () => {
  const n = planDay('2026-12-13', FREE_DAY, undefined, 80, S, { ...NO_EXTRAS, meTime: [{ start: '17:00', label: 'Paseo' }] });
  expect(toMadridHHmm(n.find(x => x.kind === 'tiempo_para_ti')!.fireAt)).toBe('17:00');
});

test('disabled elimina el tipo', () =>
  expect(planDay('2026-12-07', TRABAJO_DAY, undefined, 80, { ...S, disabled: ['agua'] }, NO_EXTRAS).some(x => x.kind === 'agua')).toBe(false));

test('cirugía en sábado: durante la cirugía solo agua y comida (sin «Planifica tu semana» a las 09:30)', () => {
  const sat = [act('2026-12-12', 'cirugia', '08:00', '24:00', { phase: 'dia1' })];
  const n = planDay('2026-12-12', sat, undefined, 80, S, { ...NO_EXTRAS, meTime: [{ start: '19:00', label: 'Leer' }] });
  expect([...new Set(n.map(x => x.kind))].sort()).toEqual(['agua', 'comida']);
});

test('seguimiento de cirugía en domingo: sin batch a las 10:00 pero desconecta a las 22:00 sigue', () => {
  const sun = [act('2026-12-13', 'cirugia', '08:30', '20:30', { phase: 'seguimiento' })];
  const kinds = planDay('2026-12-13', sun, undefined, 80, S, NO_EXTRAS).map(x => x.kind);
  expect(kinds).not.toContain('batch');
  expect(kinds).toContain('desconecta');
});

test('tiempo para ti protegido: ningún otro aviso ±30 min alrededor de su inicio', () => {
  const n = planDay('2026-12-07', TRABAJO_DAY, undefined, 80, S, { ...NO_EXTRAS, meTime: [{ start: '19:00', label: 'Leer' }] });
  const near = n.filter(x => x.kind !== 'tiempo_para_ti').map(x => toMadridHHmm(x.fireAt)).filter(t => t >= '18:30' && t <= '19:30');
  expect(near).toEqual([]);
  expect(n.some(x => x.kind === 'tiempo_para_ti')).toBe(true);
});

const sup = (id: string, name: string, dose: string, moment: import('./supplements.ts').SupplementMoment) => ({ id, name, dose, moment, active: true });
const SUPPS = [sup('1', 'Creatina', '5 g', 'post_entreno'), sup('2', 'Omega-3', '1 g', 'comida'), sup('3', 'Magnesio', '300 mg', 'dormir'), sup('4', 'Vitamina D3', '1000 UI', 'desayuno')];
const suppAt = (n: ReturnType<typeof planDay>) => n.filter(x => x.kind === 'suplemento').map(x => [toMadridHHmm(x.fireAt), x.body]);

test('suplementos: a la hora de su momento y agrupados', () => {
  expect(suppAt(planDay('2026-12-07', TRABAJO_DAY, undefined, 80, S, { ...NO_EXTRAS, supplements: SUPPS }))).toEqual([
    ['07:00', 'Vitamina D3 1000 UI'],
    ['08:15', 'Creatina 5 g'],
    ['14:00', 'Omega-3 1 g'],
    ['21:30', 'Magnesio 300 mg'],
  ]);
});

test('sin entreno, lo de post-entreno va con la comida y lo de pre-entreno no se avisa', () => {
  const s = [...SUPPS, sup('5', 'Cafeína', '100 mg', 'pre_entreno')];
  const r = suppAt(planDay('2026-12-07', FREE_DAY, undefined, 80, S, { ...NO_EXTRAS, supplements: s }));
  expect(r).toContainEqual(['14:00', 'Creatina 5 g · Omega-3 1 g']);
  expect(r.some(([, b]) => b.includes('Cafeína'))).toBe(false);
});

test('suplementos inactivos no se avisan', () => {
  const r = suppAt(planDay('2026-12-07', FREE_DAY, undefined, 80, S, { ...NO_EXTRAS, supplements: [{ ...SUPPS[1], active: false }] }));
  expect(r).toEqual([]);
});

test('en cirugía no hay aviso propio: los suplementos van en el primer aviso de comida', () => {
  const n = planDay('2026-12-09', SURGERY_D1, undefined, 80, S, { ...NO_EXTRAS, supplements: SUPPS });
  expect(n.some(x => x.kind === 'suplemento')).toBe(false);
  expect(n.find(x => x.kind === 'comida')!.body).toMatch(/Toma también: Vitamina D3 1000 UI · Creatina 5 g · Omega-3 1 g · Magnesio 300 mg/);
});

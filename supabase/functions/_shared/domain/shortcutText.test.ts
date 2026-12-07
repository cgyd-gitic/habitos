import { parseShortcutText } from './shortcutText.ts';
import { HealthPayloadSchema } from './health.ts';

const TXT = [
  'habitos-v1',
  'q|steps|2026-12-06T00:00:00+01:00|7.234',
  'q|steps|2026-12-05T00:00:00+01:00|10512',
  'q|rhr|2026-12-06T00:00:00+01:00|52',
  'q|hrv|2026-12-06T00:00:00+01:00|58,4',
  'q|weight|2026-12-06T00:00:00+01:00|78,4',
  'q|fat|2026-12-06T00:00:00+01:00|0,182',
  // Sueño de la noche del 5 al 6: dos fuentes que se solapan (no se suman dos veces) y un rato «En cama».
  's|2026-12-05T23:00:00+01:00|2026-12-06T03:00:00+01:00|Dormido',
  's|2026-12-06T02:00:00+01:00|2026-12-06T06:00:00+01:00|Asleep (Core)',
  's|2026-12-05T22:30:00+01:00|2026-12-06T06:15:00+01:00|En cama',
  's|2026-12-06T03:10:00+01:00|2026-12-06T03:20:00+01:00|Despierto',
  'w|2026-12-06T07:00:00+01:00|2026-12-06T08:00:00+01:00|Entrenamiento funcional de fuerza',
  '',
  'basura que no entiendo',
].join('\n');

test('convierte las líneas del Atajo en días y entrenos válidos', () => {
  const p = parseShortcutText(TXT);
  expect(p.days).toEqual([
    { day: '2026-12-05', steps: 10512 },
    { day: '2026-12-06', steps: 7234, rhr: 52, hrvMs: 58.4, weightKg: 78.4, fatPct: 18.2, sleepMin: 420 },
  ]);
  expect(p.workouts).toEqual([{ start: '2026-12-06T07:00:00+01:00', end: '2026-12-06T08:00:00+01:00', type: 'Entrenamiento funcional de fuerza' }]);
  expect(HealthPayloadSchema.safeParse(p).success).toBe(true);
});

test('si solo hay «En cama», se usa como sueño', () => {
  const p = parseShortcutText('s|2026-12-05T23:30:00+01:00|2026-12-06T06:30:00+01:00|In Bed');
  expect(p.days).toEqual([{ day: '2026-12-06', sleepMin: 420 }]);
});

test('valores vacíos o con unidad no rompen nada', () => {
  const p = parseShortcutText('q|hrv|2026-12-06T00:00:00+01:00|\nq|rhr|2026-12-06T00:00:00+01:00|51 lpm\nq|weight|fecha-mala|78');
  expect(p.days).toEqual([{ day: '2026-12-06', rhr: 51 }]);
});

test('descarta valores imposibles (señal de que el filtro de tipo del Atajo falló)', () => {
  const p = parseShortcutText([
    'q|rhr|2026-12-06T00:00:00+01:00|16', 'q|hrv|2026-12-06T00:00:00+01:00|1200', 'q|weight|2026-12-06T00:00:00+01:00|16',
    'q|fat|2026-12-06T00:00:00+01:00|85', 'q|steps|2026-12-06T00:00:00+01:00|85',
  ].join('\n'));
  expect(p.days).toEqual([{ day: '2026-12-06', steps: 85 }]);
});

test('el sueño también se entiende con códigos numéricos de Salud (0 en cama, 2 despierto, resto dormido)', () => {
  const p = parseShortcutText([
    's|2026-12-05T23:00:00+01:00|2026-12-06T05:00:00+01:00|3',
    's|2026-12-06T05:00:00+01:00|2026-12-06T05:30:00+01:00|2',
    's|2026-12-05T22:30:00+01:00|2026-12-06T06:00:00+01:00|0',
  ].join('\n'));
  expect(p.days).toEqual([{ day: '2026-12-06', sleepMin: 360 }]);
});

test('un entreno cuyo tipo es solo un número no es un entreno', () => {
  expect(parseShortcutText('w|2026-12-06T07:00:00+01:00|2026-12-06T08:00:00+01:00|16').workouts).toEqual([]);
});

test('resumen por dato para la notificación del Atajo', async () => {
  const { summarize } = await import('./shortcutText.ts');
  expect(summarize(parseShortcutText(TXT))).toEqual({ dias: 2, pasos: 2, sueno: 1, fcReposo: 1, vfc: 1, peso: 1, grasa: 1, energiaActiva: 0, ejercicio: 0, entrenos: 1 });
});

test('energía activa y minutos de ejercicio por día', () => {
  const p = parseShortcutText('q|steps|2026-12-06T00:00:00+01:00|12000\nq|active|2026-12-06T06:30:00+01:00|642,5\nq|exercise|2026-12-06T07:00:00+01:00|58');
  expect(p.days).toEqual([{ day: '2026-12-06', steps: 12000, activeKcal: 642.5, exerciseMin: 58 }]);
});

test('si un dato vale exactamente lo mismo que los pasos, es que el Atajo devolvió pasos: se descarta', () => {
  const p = parseShortcutText('q|steps|2026-12-06T00:00:00+01:00|2698\nq|active|2026-12-06T00:00:00+01:00|2698\nq|hrv|2026-12-06T00:00:00+01:00|45');
  expect(p.days).toEqual([{ day: '2026-12-06', steps: 2698, hrvMs: 45 }]);
});

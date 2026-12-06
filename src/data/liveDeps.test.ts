import type { DbPort, Row } from './db';
import { loadHoyRaw } from './hoyRepo';
import { ajustesRepo, meTimeRepo, sendOp } from './liveDeps';

function fakeDb(seed: Record<string, Row[]> = {}) {
  const calls: { op: string; table: string; arg: unknown; extra?: unknown }[] = [];
  const db: DbPort & { calls: typeof calls } = {
    calls,
    async select(table) { return seed[table] ?? []; },
    async upsert(table, row, onConflict) { calls.push({ op: 'upsert', table, arg: row, extra: onConflict }); return { id: 'new', ...row }; },
    async insert(table, rows) { calls.push({ op: 'insert', table, arg: rows }); },
    async remove(table, match) { calls.push({ op: 'remove', table, arg: match }); },
    async rpc(fn, args) { calls.push({ op: 'rpc', table: fn, arg: args }); return { id: 'plan-1', version: 1 }; },
  };
  return db;
}

test('sendOp de agua hace upsert idempotente por client_id', async () => {
  const db = fakeDb();
  await sendOp({ table: 'water_log', clientId: 'c1', row: { day: '2026-12-07', ml: 250, client_id: 'c1' } }, db);
  expect(db.calls[0]).toMatchObject({ op: 'upsert', table: 'water_log', extra: 'client_id' });
});

test('sendOp de contacto inserta la fila', async () => {
  const db = fakeDb();
  await sendOp({ table: 'contact_log', clientId: 'c2', row: { person_id: 'p1', at: '2026-12-07T10:00:00Z' } }, db);
  expect(db.calls[0]).toMatchObject({ op: 'insert', table: 'contact_log', arg: [{ person_id: 'p1', at: '2026-12-07T10:00:00Z' }] });
});

test('me_time se lee como {day, start, label} y se reescribe la semana', async () => {
  const db = fakeDb({ me_time: [{ id: 'm1', day: '2026-12-09', start_at: '19:30:00', label: 'Leer' }] });
  const r = meTimeRepo(db);
  expect(await r.loadMeTime('2026-12-07')).toEqual([{ id: 'm1', day: '2026-12-09', start: '19:30', label: 'Leer' }]);
  await r.saveMeTime('2026-12-07', [{ id: 'x', day: '2026-12-10', start: '18:00', label: 'Paseo' }]);
  expect(db.calls).toEqual([
    { op: 'rpc', table: 'save_me_time', arg: { p_week_start: '2026-12-07', p_items: [{ day: '2026-12-10', start_at: '18:00', label: 'Paseo' }] } },
  ]);
});

test('loadHoyRaw adapta me_time de la base de datos', async () => {
  const db = fakeDb({ me_time: [{ id: 'm1', day: '2026-12-09', start_at: '19:30:00', label: 'Leer' }] });
  const raw = await loadHoyRaw('2026-12-09', db);
  expect(raw.meTime).toEqual([{ day: '2026-12-09', start: '19:30', label: 'Leer' }]);
});

test('ajustes: sin fila de settings devuelve null (primer uso)', async () => {
  expect(await ajustesRepo(fakeDb()).loadSettings()).toBeNull();
});

test('ajustes: guardar settings hace upsert por user_id', async () => {
  const db = fakeDb();
  await ajustesRepo(db).saveSettings({ sex: 'm', height_cm: 178, fallback_weight_kg: 78.5, wake_time: '06:15', disconnect_time: '22:00', work_start: '08:30', work_end: '18:00', rules: {} });
  expect(db.calls[0]).toMatchObject({ op: 'upsert', table: 'settings', extra: 'user_id', arg: { sex: 'm', height_cm: 178 } });
});

test('ajustes: añadir persona devuelve la fila creada', async () => {
  const db = fakeDb();
  expect(await ajustesRepo(db).addPerson({ name: 'Mamá', every_days: 5 })).toEqual({ id: 'new', name: 'Mamá', every_days: 5 });
});

test('aceptar un movimiento en Hoy vuelve a generar los avisos de esa semana', async () => {
  const { liveDeps } = await import('./liveDeps');
  const gen = vi.fn(async () => ({ count: 0 }));
  const deps = liveDeps(fakeDb(), gen);
  const raw = { day: '2026-12-09', week: { plan: null, activities: [], blocks: [], contexts: {} }, template: {}, healthDays: [], workouts: [], waterLogs: [], persons: [], contacts: [], meTime: [], fallbackWeightKg: 75 };
  await deps.hoy.acceptMove(raw, { kind: 'unplanned', workout: { start_at: '2026-12-09T17:00:00Z', end_at: '2026-12-09T18:00:00Z', type: 'HIIT' } } as never);
  expect(gen).toHaveBeenCalledWith('2026-12-07');
});

test('el repaso carga la semana y sus datos de Salud', async () => {
  const { reviewRepo } = await import('./liveDeps');
  const db = fakeDb({
    health_daily: [{ day: '2026-11-30', sleep_min: 400 }, { day: '2026-12-01', sleep_min: 420, weight_kg: 78 }],
    contact_log: [{ person_id: 'p1', at: '2026-12-02T18:00:00Z' }],
    me_time: [{ day: '2026-12-03', start_at: '19:00:00', label: 'Leer' }],
  });
  const r = await reviewRepo(db).loadReview('2026-11-30');
  expect(r).toMatchObject({ sleepAvgMin: 410, personsContacted: 1, meTimeCount: 1 });
});

test('patternsRepo lee 90 días y resume cuántos días tienen datos', async () => {
  const { patternsRepo } = await import('./liveDeps');
  const db = fakeDb({ health_daily: [{ day: '2026-12-05', hrv_ms: 50 }, { day: '2026-12-06', sleep_min: 400 }], settings: [{ fallback_weight_kg: 80 }] });
  const selects: string[] = [];
  const orig = db.select.bind(db);
  db.select = async (t, f) => { selects.push(t); return orig(t, f); };
  expect(await patternsRepo(db).loadPatterns('2026-12-06')).toEqual({ daysWithData: 2, insights: [] });
  expect(selects).toEqual(expect.arrayContaining(['health_daily', 'health_workout', 'activity', 'water_log', 'me_time']));
});

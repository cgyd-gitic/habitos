# Fase 1 — Base, Semana, Hoy, Avisos y Salud · Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Una PWA instalable en el iPhone donde el usuario planifica su semana el sábado (etiquetas arrastrables, cirugías y congresos multidía), ve su día en «Hoy» (agua, sueño, plan frente a Salud, Presente) y recibe avisos push que respetan el tipo de día.

**Architecture:** Frontend React + TypeScript (Vite) servido como PWA estática desde GitHub Pages. Supabase alojado (Postgres + Auth + Edge Functions + pg_cron) como backend; no hay Supabase local (no hay Docker). La lógica de dominio es TypeScript puro en `supabase/functions/_shared/domain/`, compartida por el frontend (alias `@domain`) y por las Edge Functions (Deno), y probada con Vitest.

**Tech Stack:** Node 22, Vite 6, React 19, TypeScript 5 (strict), Vitest + Testing Library, `vite-plugin-pwa` (injectManifest), `@dnd-kit/core`, `@supabase/supabase-js` v2, `zod`, `idb-keyval`, `date-fns` + `date-fns-tz`, Supabase CLI, Deno (Edge Functions), `npm:web-push` en Deno.

**Spec:** `docs/2026-12-06-app-habitos-design.md` (aprobado). Bocetos: `bocetos/bocetos-v4.html`.

**Fuera de esta fase** (planes propios después): Fase 2 Entreno (WODs con IA, generación y registro); Fase 3 Cuerpo (báscula, medidas, maniquí MakeHuman, fotos); Fase 4 Despensa y nutrición (menú, batch, compra, «Comí fuera»). En esta fase, «Generar semana» solo genera avisos.

## Global Constraints

- Zona horaria de todo cálculo: `Europe/Madrid`. Las fechas se guardan en UTC (`timestamptz`); los días de calendario como `date` en hora de Madrid.
- Idioma de la interfaz y los avisos: español.
- Estilo «Claro deportivo»: fondo `#f6f7f4`, tarjetas `#ffffff`, énfasis `#111111`; acento Petróleo `--acc: #0f766e`, `--acc-soft: #d5f0ec`, `--acc-ink: #0b524c`, `--on-dark: #5fd3c6`. Tipografía Space Grotesk. Texto funcional ≥ 11 px; contraste WCAG AA.
- Navegación inferior fija: Hoy · Semana · Entreno · Cuerpo · Despensa (Entreno, Cuerpo y Despensa muestran «Próximamente» en esta fase).
- Silencio de avisos 22:00–06:15 salvo bloque de cirugía. Aviso «Desconecta» a las 22:00.
- Cirugía: día 1 empieza 08:00 y termina 20:30 del día siguiente (36,5 h); seguimiento por defecto 6 días, 08:30–20:30, editable.
- Agua: objetivo = 35 ml × kg + 600 ml por hora de entreno planificado (valor elegido dentro del 0,5–0,75 L del spec).
- Secretos nunca en el repositorio: solo `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en el frontend. Service role, VAPID privada y `HEALTH_INGEST_TOKEN` solo en secretos de Supabase.
- Un único usuario; todas las tablas con RLS `user_id = auth.uid()`.
- Repositorio público en el GitHub del usuario; despliegue en GitHub Pages con base `/<repo>/`.
- La app nunca cambia el plan sin confirmación del usuario.
- Coste cero: capas gratuitas.

## Review Focus

1. **Cambio de hora (último domingo de octubre / marzo):** los avisos deben salir a la hora local correcta. Test en Task 4 con el 29 mar 2026 y el 25 oct 2026.
2. **Cirugía que cruza de semana o se alarga después del sábado:** los días de seguimiento aparecen en la semana siguiente y sustituyen a Trabajo y Clase. Tests en Task 3.
3. **Datos de Salud repetidos, parciales o ausentes:** reenviar el mismo payload no duplica nada, y un día sin datos no se interpreta como «0 actividad». Tests en Task 8 y Task 9.
4. **Suscripción push caducada (404/410):** se borra la suscripción y se sigue con el resto, sin reintentos infinitos. Test en Task 7.
5. **Ejecuciones de cron solapadas:** un aviso nunca se envía dos veces. Test en Task 7 (`claimDue` atómico).

---

### Task 0: Prerrequisitos (lo hace el usuario con ayuda)

No es código. Se completa antes de la Task 1.

- [ ] **Step 1:** Instalar herramientas: `brew install node@22 deno supabase/tap/supabase gh`. Verificar con `node -v` (≥ 22), `deno --version`, `supabase --version` y `gh --version`.
- [ ] **Step 2:** `gh auth login` (lo hace el usuario). Crear el repositorio público `habitos` con `gh repo create habitos --public`.
- [ ] **Step 3:** El usuario crea una cuenta y un proyecto gratuito en supabase.com (región EU West), y apunta el `Project URL`, la `anon key` y el `project ref`. Después ejecuta `supabase login` y `supabase link --project-ref <ref>`.
- [ ] **Step 4:** Activar en el panel de Supabase las extensiones `pg_cron` y `pg_net`, y en Auth el inicio de sesión por email (magic link) con el email del usuario.

---

### Task 1: Esqueleto PWA, estilos y navegación

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx`, `src/app/App.tsx`, `src/app/TabBar.tsx`, `src/app/theme.css`, `src/sw.ts`, `public/manifest.webmanifest`, `public/icons/*`, `src/app/App.test.tsx`, `vitest.config.ts`, `.github/workflows/deploy.yml`, `.gitignore`, `.env.example`

**Interfaces:**
- Produces: `type Tab = 'hoy' | 'semana' | 'entreno' | 'cuerpo' | 'despensa'`; `<App />` with hash routing (`#/hoy` by default); alias `@domain` → `supabase/functions/_shared/domain`.

- [ ] **Step 1: Write the failing test** in `src/app/App.test.tsx`

```tsx
test('muestra las 5 pestañas y abre Hoy por defecto', () => {
  render(<App />);
  for (const name of ['Hoy', 'Semana', 'Entreno', 'Cuerpo', 'Despensa'])
    expect(screen.getByRole('link', { name })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Hoy' })).toHaveAttribute('aria-current', 'page');
});
test('Entreno muestra Próximamente en fase 1', async () => {
  render(<App />);
  await userEvent.click(screen.getByRole('link', { name: 'Entreno' }));
  expect(screen.getByText('Próximamente')).toBeInTheDocument();
});
```

- [ ] **Step 2:** Run `npx vitest run src/app` → FAIL (App no existe).
- [ ] **Step 3:** Scaffold Vite React TS. Add `theme.css` with the Global Constraints tokens, `TabBar` (fixed bottom, 60 px), and `vite-plugin-pwa` in `injectManifest` mode with `src/sw.ts`. Manifest: `name: "Hábitos"`, `display: "standalone"`, `theme_color: "#0f766e"`, `background_color: "#f6f7f4"`, and 192/512/maskable icons. `base` comes from `process.env.BASE_PATH ?? '/'`.
- [ ] **Step 4:** Run `npx vitest run src/app` → PASS. Run `npm run build` → creates `dist/` with `manifest.webmanifest` and `sw.js`.
- [ ] **Step 5:** `deploy.yml`: on push to `main`, run `npm ci && npm test -- --run && npm run build` with `BASE_PATH=/habitos/` and repository secrets `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`, then publish with `actions/deploy-pages`.
- [ ] **Step 6: Commit** `feat: esqueleto PWA con navegación y estilos`

---

### Task 2: Esquema de base de datos y RLS

**Files:**
- Create: `supabase/migrations/20261207000000_fase1.sql`, `supabase/tests/rls.test.sql`

**Interfaces:**
- Produces tables (all with `id uuid pk default gen_random_uuid()`, `user_id uuid not null default auth.uid() references auth.users`, `created_at timestamptz default now()`):
  - `settings(user_id pk, sex text check in ('m','f'), height_cm int, fallback_weight_kg numeric, wake_time time default '06:15', disconnect_time time default '22:00', work_start time default '08:30', work_end time default '18:00', rules jsonb default '{}')`
  - `week_template(weekday smallint 1–7, activities jsonb)` — one row per weekday
  - `week_plan(week_start date, version int default 1, generated_at timestamptz, unique(user_id, week_start))`
  - `activity(week_plan_id, day date, kind text, details jsonb, block_id uuid null, optional bool default false, sort smallint)`
  - `day_context(day date, kind text check in ('festivo','vacaciones'), unique(user_id, day))`
  - `health_daily(day date, steps int, sleep_min int, rhr int, hrv_ms numeric, weight_kg numeric, fat_pct numeric, unique(user_id, day))`
  - `health_workout(start_at timestamptz, end_at timestamptz, type text, avg_hr int, source text, unique(user_id, start_at, type))`
  - `water_log(day date, ml int, logged_at timestamptz, client_id text unique)`
  - `person(name text, every_days int)` · `contact_log(person_id, at timestamptz)` · `me_time(day date, start_at time, label text)`
  - `push_subscription(endpoint text unique, p256dh text, auth text)`
  - `scheduled_notification(fire_at timestamptz, kind text, title text, body text, data jsonb, status text default 'pending' check in ('pending','sending','sent','cancelled','failed'), unique(user_id, fire_at, kind))`
  - `snooze(until timestamptz)`

- [ ] **Step 1: Write the failing pgTAP test** `supabase/tests/rls.test.sql`: as user A, insert an `activity`; as user B, `select count(*) from activity` = 0; inserting a duplicate `health_daily(day)` for the same user fails with a unique violation.
- [ ] **Step 2:** `supabase test db --linked` → FAIL (tables do not exist).
- [ ] **Step 3:** Write the migration: tables, indexes on `(user_id, day)` and `(status, fire_at)`, `enable row level security` plus `using (user_id = auth.uid()) with check (user_id = auth.uid())` policies on every table.
- [ ] **Step 4:** `supabase db push` then `supabase test db --linked` → PASS.
- [ ] **Step 5: Commit** `feat: esquema fase 1 con RLS`

---

### Task 3: Dominio de la semana (actividades, bloques y tipo de día)

**Files:**
- Create: `supabase/functions/_shared/domain/activities.ts`, `supabase/functions/_shared/domain/week.ts`, `supabase/functions/_shared/domain/week.test.ts`

**Interfaces:**
- Produces:
  - `type ActivityKind = 'crossfit'|'cf_equipo'|'fuerza'|'gimnasticos'|'piscina'|'entreno_libre'|'trabajo'|'clase'|'cirugia'|'congreso'`
  - `type ContextKind = 'festivo'|'vacaciones'`
  - `interface Activity { id: string; day: string /* yyyy-MM-dd */; kind: ActivityKind; start?: string /* HH:mm */; end?: string; optional: boolean; blockId?: string; details: Record<string, unknown> }`
  - `const ACTIVITY_DEFAULTS: Record<ActivityKind, { label: string; start?: string; end?: string; group: 'entreno'|'trabajo'|'bloque'|'otro' }>`. CrossFit `07:00–08:00`, CF equipo `07:00–08:00`, Gimnásticos `19:00–20:00`, Fuerza `19:00–19:50`, Trabajo uses `settings.work_start/work_end`.
  - `expandSurgery(startDay: string, followUpDays = 6): SurgerySegment[]` where `SurgerySegment = { day: string; phase: 'dia1'|'dia1_fin'|'seguimiento'; start: string; end: string }`
  - `expandCongress(startDay: string, endDay: string, equipment: 'gimnasio'|'mancuernas'|'nada', travel: boolean): Activity[]`
  - `applyBlocks(weekDays: Activity[], blocks: Activity[]): Activity[]`. Block days remove `trabajo` and `clase`, and mark that day's training as `optional: true`.
  - `type DayType = 'trabajo'|'cirugia_d1'|'cirugia_seguimiento'|'congreso'|'libre'`
  - `classifyDay(day: string, acts: Activity[], ctx?: ContextKind): DayType`
  - `buildWeek(weekStart: string, template: Record<number, Activity[]>, blocks: Activity[], contexts: Record<string, ContextKind>): Activity[]`. Blocks that started in previous weeks are included if they reach into this week.

- [ ] **Step 1: Write the failing tests** in `week.test.ts`

```ts
test('cirugía: día 1 08:00 → 20:30 del día siguiente y 6 días de seguimiento', () => {
  const s = expandSurgery('2026-12-09');
  expect(s[0]).toEqual({ day: '2026-12-09', phase: 'dia1', start: '08:00', end: '24:00' });
  expect(s[1]).toEqual({ day: '2026-12-10', phase: 'dia1_fin', start: '00:00', end: '20:30' });
  expect(s.slice(2).map(x => x.day)).toEqual(['2026-12-11','2026-12-12','2026-12-13','2026-12-14','2026-12-15','2026-12-16']);
  expect(s[2]).toMatchObject({ phase: 'seguimiento', start: '08:30', end: '20:30' });
});
test('cirugía con 3 días de seguimiento', () => expect(expandSurgery('2026-12-09', 3)).toHaveLength(5));
test('el bloque cruza a la semana siguiente', () => {
  const next = buildWeek('2026-12-14', TEMPLATE, [surgeryBlock('2026-12-09', 6)], {});
  expect(next.filter(a => a.day === '2026-12-14' && a.kind === 'trabajo')).toHaveLength(0);
  expect(classifyDay('2026-12-16', next)).toBe('cirugia_seguimiento');
  expect(classifyDay('2026-12-17', next)).toBe('trabajo');
});
test('el bloque sustituye Trabajo y Clase y vuelve opcional el entreno', () => {
  const w = buildWeek('2026-12-07', TEMPLATE, [surgeryBlock('2026-12-09', 6)], {});
  const fri = w.filter(a => a.day === '2026-12-11');
  expect(fri.some(a => a.kind === 'trabajo' || a.kind === 'clase')).toBe(false);
  expect(fri.find(a => a.kind === 'cf_equipo')?.optional).toBe(true);
});
test('festivo no quita el entreno pero el día no es de trabajo', () => {
  const w = buildWeek('2026-12-07', TEMPLATE, [], { '2026-12-08': 'festivo' });
  expect(w.some(a => a.day === '2026-12-08' && a.kind === 'crossfit')).toBe(true);
  expect(classifyDay('2026-12-08', w, 'festivo')).toBe('libre');
});
test('congreso: días intermedios tipo congreso', () => {
  const w = buildWeek('2026-12-07', TEMPLATE, expandCongress('2026-12-10','2026-12-12','gimnasio', true), {});
  expect(classifyDay('2026-12-11', w)).toBe('congreso');
});
```

`TEMPLATE` is a test fixture: L CrossFit + Trabajo + Clase; M CrossFit + Trabajo; X CrossFit + Trabajo + Clase; J CrossFit + Trabajo + Fuerza; V CF equipo + CrossFit (08:00) + Trabajo + Clase; S CF equipo optional; D nothing.

- [ ] **Step 2:** `npx vitest run supabase/functions/_shared/domain/week.test.ts` → FAIL.
- [ ] **Step 3:** Implement the signatures from the Interfaces block. Date arithmetic with `date-fns` on `yyyy-MM-dd` strings, never with `Date` in local time.
- [ ] **Step 4:** Run the tests → PASS.
- [ ] **Step 5: Commit** `feat: dominio de semana con cirugías, congresos y contextos`

---

### Task 4: Planificador de avisos (función pura)

**Files:**
- Create: `supabase/functions/_shared/domain/notifications.ts`, `supabase/functions/_shared/domain/notifications.test.ts`

**Interfaces:**
- Consumes: `Activity`, `DayType`, `classifyDay` (Task 3).
- Produces:
  - `interface PlannedNotification { fireAt: string /* ISO UTC */; kind: 'agua'|'pausa'|'persona'|'tiempo_para_ti'|'desconecta'|'planificar'|'batch'|'subir_wod'|'comida'; title: string; body: string; data?: Record<string, unknown> }`
  - `interface NotifSettings { wake: string; disconnect: string; workStart: string; workEnd: string; disabled: PlannedNotification['kind'][] }`
  - `waterTargetMl(weightKg: number, trainingMinutes: number): number` = `round(35*kg + 600*min/60)`, rounded to the nearest 50 ml
  - `planDay(day: string, acts: Activity[], ctx: ContextKind|undefined, weightKg: number, s: NotifSettings, extras: { personsDue: {id:string;name:string}[]; meTime: {start:string;label:string}[]; trainedYesterday: boolean }): PlannedNotification[]`

Rules:

| Rule | Value |
|---|---|
| Agua (normal) | 7 avisos a 07:30, 09:30, 11:00, 12:30, 14:30, 16:30, 19:00; cuerpo con ml por toma = objetivo/7 redondeado a 50 |
| Agua (cirugía) | cada 150 min desde inicio de bloque del día hasta su fin; `data.silent = true` |
| Comida (cirugía) | 3 avisos: +4 h, +8 h, +12 h desde el inicio del bloque del día; `data.silent = true` |
| Pausa | solo si `DayType === 'trabajo'`: cada 55 min entre `workStart+55` y `workEnd`, saltando ±30 min alrededor de cualquier otra actividad |
| Desconecta | `disconnect` (22:00) todos los días excepto si hay bloque de cirugía activo a esa hora |
| Silencio | ninguno entre `disconnect` y `wake` salvo agua/comida de cirugía |
| Persona | a las 18:30 (o 12:30 si es día libre) un aviso por persona vencida, máximo 1 por día |
| Tiempo para ti | a la hora de inicio de cada `meTime` |
| Planificar | sábados 09:30 |
| Batch | domingos 10:00 |
| Subir WOD | 09:15 si `trainedYesterday` y el día no es cirugía |
| `disabled` | elimina esos tipos |

- [ ] **Step 1: Write the failing tests**

```ts
test('objetivo de agua: 80 kg y 60 min de entreno = 3400 ml', () => expect(waterTargetMl(80, 60)).toBe(3400));
test('día de trabajo: 7 de agua, pausas y desconecta a las 22:00 Madrid', () => {
  const n = planDay('2026-12-07', TRABAJO_DAY, undefined, 80, S, NO_EXTRAS);
  expect(n.filter(x => x.kind === 'agua')).toHaveLength(7);
  expect(n.some(x => x.kind === 'pausa')).toBe(true);
  expect(n.find(x => x.kind === 'desconecta')!.fireAt).toBe('2026-12-07T21:00:00.000Z');
});
test('cirugía día 1: sin pausas, agua cada 150 min silenciosa, incluso de noche', () => {
  const n = planDay('2026-12-09', SURGERY_D1, undefined, 80, S, NO_EXTRAS);
  expect(n.some(x => x.kind === 'pausa' || x.kind === 'desconecta')).toBe(false);
  const agua = n.filter(x => x.kind === 'agua');
  expect(agua.every(x => x.data?.silent)).toBe(true);
  expect(agua.some(x => x.fireAt >= '2026-12-09T21:00:00.000Z')).toBe(true);
});
test('festivo: sin pausas', () =>
  expect(planDay('2026-12-08', TRABAJO_DAY, 'festivo', 80, S, NO_EXTRAS).some(x => x.kind === 'pausa')).toBe(false));
test('cambio de hora: desconecta a las 22:00 locales el 29 mar y el 25 oct 2026', () => {
  expect(planDay('2026-03-29', FREE_DAY, undefined, 80, S, NO_EXTRAS).find(x => x.kind === 'desconecta')!.fireAt).toBe('2026-03-29T20:00:00.000Z');
  expect(planDay('2026-10-25', FREE_DAY, undefined, 80, S, NO_EXTRAS).find(x => x.kind === 'desconecta')!.fireAt).toBe('2026-10-25T21:00:00.000Z');
});
test('nada entre 22:00 y 06:15 en día normal', () => {
  const n = planDay('2026-12-07', TRABAJO_DAY, undefined, 80, S, { ...NO_EXTRAS, personsDue: [{ id: 'p', name: 'Mamá' }] });
  expect(n.every(x => toMadridHHmm(x.fireAt) >= '06:15' && toMadridHHmm(x.fireAt) <= '22:00')).toBe(true);
});
test('disabled elimina el tipo', () =>
  expect(planDay('2026-12-07', TRABAJO_DAY, undefined, 80, { ...S, disabled: ['agua'] }, NO_EXTRAS).some(x => x.kind === 'agua')).toBe(false));
```

- [ ] **Step 2:** `npx vitest run supabase/functions/_shared/domain/notifications.test.ts` → FAIL.
- [ ] **Step 3:** Implement with `date-fns-tz` `fromZonedTime(\`${day}T${hhmm}\`, 'Europe/Madrid')`.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat: planificador de avisos por tipo de día`

---

### Task 5: Cliente de datos, sesión y cola sin conexión

**Files:**
- Create: `src/data/supabase.ts`, `src/data/auth.tsx`, `src/data/weekRepo.ts`, `src/data/offlineQueue.ts`, `src/data/offlineQueue.test.ts`, `src/data/weekRepo.test.ts`

**Interfaces:**
- Consumes: tables from Task 2; `Activity` from Task 3.
- Produces:
  - `supabase` client from `import.meta.env`
  - `<AuthGate>`: shows magic-link login if there is no session
  - `loadWeek(weekStart: string): Promise<{ plan: WeekPlanRow|null; activities: Activity[]; contexts: Record<string, ContextKind> }>`
  - `saveWeek(weekStart: string, activities: Activity[], contexts: Record<string, ContextKind>): Promise<void>`: replaces the week's activities and increments `version`
  - `loadTemplate()` / `saveTemplate(t: Record<number, Activity[]>)`
  - `enqueue(op: { table: 'water_log'; row: Record<string, unknown>; clientId: string }): Promise<void>`, `flush(send: (op) => Promise<void>): Promise<number>`: FIFO in IndexedDB (`idb-keyval`), retried on `online`; `client_id` makes inserts idempotent

- [ ] **Step 1: Write the failing tests**

```ts
test('la cola guarda sin red y envía en orden al volver', async () => {
  await enqueue(op('a')); await enqueue(op('b'));
  const sent: string[] = [];
  expect(await flush(async o => { sent.push(o.clientId); })).toBe(2);
  expect(sent).toEqual(['a', 'b']);
});
test('si un envío falla, se conserva y no se pierde lo posterior', async () => {
  await enqueue(op('a')); await enqueue(op('b'));
  await flush(async o => { if (o.clientId === 'a') throw new Error('offline'); });
  expect((await pending()).map(o => o.clientId)).toEqual(['a', 'b']);
});
test('saveWeek mapea Activity → filas e incrementa versión', async () => {
  const db = fakeSupabase(); await saveWeek('2026-12-07', [ACT], {}, db);
  expect(db.calls.upsert[0]).toMatchObject({ table: 'week_plan', row: { week_start: '2026-12-07' } });
  expect(db.calls.insert[0].rows[0]).toMatchObject({ day: ACT.day, kind: 'crossfit' });
});
```

(`saveWeek` takes an optional `db` parameter for testing; `fake-indexeddb` in Vitest.)

- [ ] **Step 2:** Run `npx vitest run src/data` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat: capa de datos, sesión y cola sin conexión`

---

### Task 6: Pantalla Semana

**Files:**
- Create: `src/semana/SemanaScreen.tsx`, `src/semana/DayRow.tsx`, `src/semana/TagChip.tsx`, `src/semana/Tray.tsx`, `src/semana/DetailSheet.tsx`, `src/semana/SemanaScreen.test.tsx`

**Interfaces:**
- Consumes: `buildWeek`, `expandSurgery`, `expandCongress`, `ACTIVITY_DEFAULTS` (Task 3); `loadWeek`, `saveWeek`, `loadTemplate` (Task 5); `generateWeek()` (Task 7).
- Produces: `<SemanaScreen weekStart?: string />`; by default it shows the next week if today is Saturday or Sunday, otherwise the current week.

Behavior (bocetos v4):
- Tray with every `ActivityKind` plus `Festivo`, `Vacaciones` and **`Tiempo para ti`** (on drop it asks for time and label and saves to `me_time`, not `activity`); drag and drop with `@dnd-kit` (pointer and keyboard sensors).
- Chips show only the label and an ⓘ button (`aria-label="Detalles de <label>"`).
- `DetailSheet`:
  - CrossFit / Trabajo / Clase: start and end times.
  - Cirugía: start day, read-only end time «día siguiente 20:30», follow-up days stepper (− / +, 0–14, default 6), follow-up hours (08:30–20:30).
  - Congreso: start and end, travel yes/no, equipment (gimnasio / mancuernas / nada).
  - Every chip: Eliminar.
- Multi-day blocks render as one black card spanning their days. Days from a block that started the week before are shown as «Cirugía · seguimiento».
- «Generar semana» button: `saveWeek` then `generateWeek(weekStart)`, then shows «Semana lista · N avisos programados».

- [ ] **Step 1: Write the failing tests** (Testing Library + keyboard drag)

```tsx
test('arrastrar CrossFit al martes crea la etiqueta sin hora visible', async () => {
  renderSemana(EMPTY_WEEK);
  await keyboardDrag(screen.getByRole('button', { name: 'CrossFit' }), screen.getByTestId('day-2026-12-08'));
  const chip = within(screen.getByTestId('day-2026-12-08')).getByText('CrossFit');
  expect(chip).toBeVisible();
  expect(within(screen.getByTestId('day-2026-12-08')).queryByText('07:00')).toBeNull();
});
test('ⓘ de cirugía: cambiar seguimiento a 3 días recoloca la semana', async () => {
  renderSemana(WEEK_WITH_SURGERY_WED);
  await userEvent.click(screen.getByRole('button', { name: 'Detalles de Cirugía experimental' }));
  await userEvent.click(screen.getByRole('button', { name: 'Menos días' }));
  await userEvent.click(screen.getByRole('button', { name: 'Menos días' }));
  await userEvent.click(screen.getByRole('button', { name: 'Menos días' }));
  await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
  expect(within(screen.getByTestId('day-2026-12-13')).queryByText(/seguimiento/)).toBeNull();
  expect(within(screen.getByTestId('day-2026-12-13')).getByText('Trabajo')).toBeVisible();
});
test('Festivo convive con CrossFit', async () => {
  renderSemana(TEMPLATE_WEEK);
  await keyboardDrag(screen.getByRole('button', { name: 'Festivo' }), screen.getByTestId('day-2026-12-08'));
  const d = within(screen.getByTestId('day-2026-12-08'));
  expect(d.getByText('Festivo')).toBeVisible(); expect(d.getByText('CrossFit')).toBeVisible();
});
test('Generar semana guarda y muestra el número de avisos', async () => {
  const gen = vi.fn().mockResolvedValue({ count: 42 });
  renderSemana(TEMPLATE_WEEK, { generateWeek: gen });
  await userEvent.click(screen.getByRole('button', { name: /Generar semana/ }));
  expect(await screen.findByText('Semana lista · 42 avisos programados')).toBeVisible();
});
```

(Dependencies are injected through props or context to allow fakes; fixtures use the 7–13 Dec 2026 week.)

- [ ] **Step 2:** Run `npx vitest run src/semana` → FAIL.
- [ ] **Step 3:** Implement following the Global Constraints styles.
- [ ] **Step 4:** Run → PASS. Check visually with `npm run dev` at a 390×844 viewport against `bocetos/bocetos-v4.html`.
- [ ] **Step 5: Commit** `feat: pantalla Semana con etiquetas arrastrables y bloques`

---

### Task 7: Avisos push de extremo a extremo

**Files:**
- Create: `supabase/functions/_shared/domain/dispatch.ts`, `supabase/functions/_shared/domain/dispatch.test.ts`, `supabase/functions/generate-week/index.ts`, `supabase/functions/push-dispatch/index.ts`, `supabase/functions/snooze/index.ts`, `supabase/migrations/20261207000100_cron.sql`, `src/push/subscribe.ts`, `src/push/InstallHint.tsx`, `src/sw.ts` (modify)
- Test: `dispatch.test.ts`

**Interfaces:**
- Consumes: `planDay` (Task 4), `buildWeek`/`classifyDay` (Task 3), tables (Task 2).
- Produces:
  - Edge `generate-week` (POST `{ weekStart }`, user JWT): runs `planDay` for each of the 7 days (and for block days that spill into the next week), deletes that week's `pending` rows from `scheduled_notification` and inserts the new ones. Returns `{ count }`. Frontend: `generateWeek(weekStart): Promise<{count:number}>` in `src/data/weekRepo.ts`.
  - `selectDue(rows: NotifRow[], now: string, snoozeUntil: string|null): NotifRow[]`: pending with `fire_at <= now` and `fire_at > now - 30 min` (older ones are marked `cancelled`). During a snooze, only drops kinds `agua` and `comida`.
  - SQL function `claim_due(now timestamptz) returns setof scheduled_notification`: `update ... set status='sending' where status='pending' and fire_at <= now ... returning *` using `for update skip locked`.
  - `handleSendResult(status: number): 'sent'|'drop_subscription'|'failed'`: 201/200 → sent; 404/410 → drop_subscription; anything else → failed.
  - Edge `push-dispatch`: called by `pg_cron` every 5 min via `pg_net` with the service key. Uses `claim_due` → `selectDue` → `web-push` to every subscription → updates status.
  - Edge `snooze` (POST, JWT): `snooze.until = now + 4 h`.
  - SW: on `push`, `showNotification(title, { body, silent: data.silent, actions: [{ action: 'snooze', title: 'Silenciar 4 h' }] })` (actions only in cirugía); `notificationclick` with action `snooze` → `fetch('/functions/v1/snooze')` using the stored token.
  - `subscribe()`: `Notification.requestPermission()` then `pushManager.subscribe({ applicationServerKey: VITE_VAPID_PUBLIC_KEY })` then upsert into `push_subscription`. `InstallHint` shows install instructions if `!navigator.standalone` on iOS.

- [ ] **Step 1: Write the failing tests**

```ts
test('selectDue: solo vencidos y no más de 30 min de retraso', () => {
  const r = selectDue([row('09:00'), row('09:40'), row('10:10')], at('10:00'), null);
  expect(r.map(x => x.fire_at)).toEqual([at('09:40')]);
});
test('snooze: descarta agua y comida, mantiene el resto', () => {
  const r = selectDue([row('09:55','agua'), row('09:55','persona')], at('10:00'), at('12:00'));
  expect(r.map(x => x.kind)).toEqual(['persona']);
});
test('410 elimina la suscripción', () => expect(handleSendResult(410)).toBe('drop_subscription'));
test('500 marca failed sin borrar', () => expect(handleSendResult(500)).toBe('failed'));
```

Also add `supabase/tests/claim_due.test.sql` (pgTAP): two consecutive `claim_due(now())` calls in the same transaction; the second returns 0 rows.

- [ ] **Step 2:** Run `npx vitest run supabase/functions/_shared/domain/dispatch.test.ts` and `supabase test db --linked` → FAIL.
- [ ] **Step 3:** Implement. Generate VAPID keys with `npx web-push generate-vapid-keys` and store them with `supabase secrets set VAPID_PUBLIC_KEY=… VAPID_PRIVATE_KEY=… VAPID_SUBJECT=mailto:<email del usuario>`. Put only the public key in `VITE_VAPID_PUBLIC_KEY`.
- [ ] **Step 4:** Run tests → PASS. Run `supabase functions deploy generate-week push-dispatch snooze --use-api`.
- [ ] **Step 5: Manual verification on the iPhone:** install the PWA on the home screen, allow notifications, insert a `scheduled_notification` due in 2 min, and receive it.
- [ ] **Step 6: Commit** `feat: avisos push programados con silenciar 4 h`

---

### Task 8: Ingesta de Apple Salud

**Files:**
- Create: `supabase/functions/_shared/domain/health.ts`, `supabase/functions/_shared/domain/health.test.ts`, `supabase/functions/ingest-health/index.ts`, `docs/atajo-salud.md`

**Interfaces:**
- Produces:
  - `HealthPayloadSchema` (zod): `{ days: { day: string; steps?: number; sleepMin?: number; rhr?: number; hrvMs?: number; weightKg?: number; fatPct?: number }[]; workouts: { start: string; end: string; type: string; avgHr?: number; source?: string }[] }`. Maximum 120 days per request.
  - `normalizeHealth(p: HealthPayload): { daily: HealthDailyRow[]; workouts: HealthWorkoutRow[] }`: drops undefined fields (does not overwrite existing values with null), dedupes workouts by `(start, type)`, converts dates to UTC.
  - Edge `ingest-health` (POST): header `Authorization: Bearer <HEALTH_INGEST_TOKEN>` compared in constant time; 401 otherwise. Upserts on `(user_id, day)` (only non-null columns) and `(user_id, start_at, type)`. `user_id` comes from secret `OWNER_USER_ID`. Responds `{ days, workouts }`.

- [ ] **Step 1: Write the failing tests**

```ts
test('payload válido se normaliza; campos ausentes no se convierten en null', () => {
  const { daily } = normalizeHealth({ days: [{ day: '2026-12-07', steps: 9000 }], workouts: [] });
  expect(daily[0]).toEqual({ day: '2026-12-07', steps: 9000 });
});
test('entrenos duplicados en el mismo payload se deduplican', () =>
  expect(normalizeHealth({ days: [], workouts: [W, W] }).workouts).toHaveLength(1));
test('más de 120 días se rechaza', () =>
  expect(HealthPayloadSchema.safeParse({ days: Array(121).fill({ day: '2026-01-01' }), workouts: [] }).success).toBe(false));
test('hora con zona del Atajo se convierte a UTC', () =>
  expect(normalizeHealth({ days: [], workouts: [{ ...W, start: '2026-12-08T10:12:00+01:00' }] }).workouts[0].start_at).toBe('2026-12-08T09:12:00.000Z'));
```

- [ ] **Step 2:** Run `npx vitest run supabase/functions/_shared/domain/health.test.ts` → FAIL.
- [ ] **Step 3:** Implement. Set the secrets `HEALTH_INGEST_TOKEN` (32 random bytes in base64url) and `OWNER_USER_ID`.
- [ ] **Step 4:** Run → PASS. Deploy. `curl` the same payload twice → `select count(*) from health_workout` does not change the second time.
- [ ] **Step 5:** Write `docs/atajo-salud.md` with numbered steps: Atajo actions (find health samples for the last 2 days, or 90 on first sync; build the JSON; «Obtener contenido de URL» with POST), and three automations: open the app «Hábitos», stop alarm, connect charger. Sleep comes from Sleep Cycle through Salud.
- [ ] **Step 6: Commit** `feat: ingesta de Apple Salud vía Atajo`

---

### Task 9: Pantalla Hoy (plan frente a Salud, agua, Presente)

**Files:**
- Create: `supabase/functions/_shared/domain/today.ts`, `supabase/functions/_shared/domain/today.test.ts`, `src/hoy/HoyScreen.tsx`, `src/hoy/MismatchCard.tsx`, `src/hoy/WaterCard.tsx`, `src/hoy/PresenteCard.tsx`, `src/hoy/HoyScreen.test.tsx`

**Interfaces:**
- Consumes: `buildWeek`/`classifyDay` (Task 3), `waterTargetMl` (Task 4), `loadWeek`/`saveWeek`/`enqueue` (Task 5), `health_*` (Task 8).
- Produces:
  - `detectMismatches(day: string, acts: Activity[], workouts: HealthWorkoutRow[]): Mismatch[]` with `Mismatch = { kind: 'moved'; activityId: string; from: string; to: string; workout: HealthWorkoutRow } | { kind: 'unplanned'; workout: HealthWorkoutRow }`. A workout ≥ 20 min matches the closest planned training on that day. If its start differs by more than 60 min → `moved`; if there is none → `unplanned`. No workouts → `[]` (never «you did nothing»).
  - `personsDue(persons: {id:string;name:string;every_days:number}[], logs: {person_id:string;at:string}[], today: string): {id:string;name:string;daysSince:number|null}[]`: due if `daysSince >= every_days` or never contacted; sorted by most overdue.
  - `weeklyBalance(acts: Activity[], workouts: HealthWorkoutRow[], meTime: {day:string}[]): { workHours: number; otherHours: number }`: trabajo, clase and cirugía count as work (cirugía d1 = 36.5 h); workouts (from Salud when present, otherwise from the plan) and tiempo para ti count 1 h each as «resto». Shown in `PresenteCard` as a neutral bar «Trabajo X h · Resto Y h».
  - `<HoyScreen />`: header (date, day type, chips); `MismatchCard` with «Sí, muévelo» / «No» buttons (only «Sí» calls `saveWeek`); `WaterCard` (progress against `waterTargetMl`, +250 ml button through `enqueue`, works offline); sleep and HRV card (shows «Sin datos de anoche» if missing); `PresenteCard` (persons due with «Hecho» → `contact_log`; today's `me_time`).

- [ ] **Step 1: Write the failing tests**

```ts
test('entreno a las 10:12 con CrossFit planificado a las 07:00 → moved', () => {
  const m = detectMismatches('2026-12-08', [CF_0700], [workout('2026-12-08T09:12:00Z', 53)]);
  expect(m).toEqual([expect.objectContaining({ kind: 'moved', from: '07:00', to: '10:12' })]);
});
test('entreno a las 07:20 → sin aviso', () =>
  expect(detectMismatches('2026-12-08', [CF_0700], [workout('2026-12-08T06:20:00Z', 55)])).toEqual([]));
test('sin datos de Salud → ninguna sugerencia', () => expect(detectMismatches('2026-12-08', [CF_0700], [])).toEqual([]));
test('entreno sin plan → unplanned', () =>
  expect(detectMismatches('2026-12-13', [], [workout('2026-12-13T10:00:00Z', 40)])[0].kind).toBe('unplanned'));
test('persona vencida y nunca contactada', () => {
  const r = personsDue([{ id: 'a', name: 'Mamá', every_days: 5 }, { id: 'b', name: 'Marc', every_days: 7 }],
    [{ person_id: 'a', at: '2026-12-01T18:00:00Z' }], '2026-12-07');
  expect(r.map(x => [x.name, x.daysSince])).toEqual([['Marc', null], ['Mamá', 6]]);
});
```

```tsx
test('balance: el bloque de cirugía d1 cuenta 36,5 h de trabajo', () =>
  expect(weeklyBalance(SURGERY_WEEK_ACTS, [], []).workHours).toBeGreaterThanOrEqual(36.5));
test('«No» no modifica el plan', async () => {
  const save = vi.fn(); renderHoy({ mismatches: [MOVED], saveWeek: save });
  await userEvent.click(screen.getByRole('button', { name: 'No' }));
  expect(save).not.toHaveBeenCalled();
});
test('+250 ml sin conexión se encola y suma en pantalla', async () => {
  const enq = vi.fn(); renderHoy({ online: false, enqueue: enq, waterMl: 1000, targetMl: 3400 });
  await userEvent.click(screen.getByRole('button', { name: '+250 ml' }));
  expect(enq).toHaveBeenCalledWith(expect.objectContaining({ table: 'water_log' }));
  expect(screen.getByText(/1,25 L/)).toBeVisible();
});
test('sin sueño de anoche muestra «Sin datos de anoche»', () => {
  renderHoy({ health: null }); expect(screen.getByText('Sin datos de anoche')).toBeVisible();
});
```

- [ ] **Step 2:** Run `npx vitest run supabase/functions/_shared/domain/today.test.ts src/hoy` → FAIL.
- [ ] **Step 3:** Implement following bocetos v4 («Hoy» screen).
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat: pantalla Hoy con plan frente a Salud, agua y Presente`

---

### Task 10: Ajustes y primer uso

**Files:**
- Create: `src/ajustes/AjustesScreen.tsx`, `src/ajustes/Onboarding.tsx`, `src/ajustes/AjustesScreen.test.tsx`; Modify: `src/app/App.tsx` (gear icon in the Hoy header → `#/ajustes`; onboarding if `settings` does not exist)

**Interfaces:**
- Consumes: `settings`, `week_template`, `person` tables; `subscribe()` and `InstallHint` (Task 7); `saveTemplate` (Task 5).
- Produces: settings saved in `settings` (sex m/f, height, fallback weight, wake, disconnect, work hours, `rules.disabled: string[]`), people list (name and «cada N días»), editable week template (reuses `DayRow` and `Tray` from Task 6). Onboarding in 4 steps: profile → week template → install on home screen and allow notifications → install the Salud Atajo (link to `docs/atajo-salud.md` and copy-token button).

- [ ] **Step 1: Write the failing tests**

```tsx
test('desactivar «Pausas activas» lo guarda en rules.disabled', async () => {
  const save = vi.fn(); renderAjustes({ saveSettings: save });
  await userEvent.click(screen.getByRole('switch', { name: 'Pausas activas' }));
  expect(save).toHaveBeenCalledWith(expect.objectContaining({ rules: { disabled: ['pausa'] } }));
});
test('añadir persona con frecuencia', async () => {
  const add = vi.fn(); renderAjustes({ addPerson: add });
  await userEvent.type(screen.getByLabelText('Nombre'), 'Mamá');
  await userEvent.clear(screen.getByLabelText('Cada cuántos días')); await userEvent.type(screen.getByLabelText('Cada cuántos días'), '5');
  await userEvent.click(screen.getByRole('button', { name: 'Añadir' }));
  expect(add).toHaveBeenCalledWith({ name: 'Mamá', every_days: 5 });
});
test('sin settings se muestra el primer uso', () => { renderApp({ settings: null }); expect(screen.getByText('Paso 1 de 4')).toBeVisible(); });
```

- [ ] **Step 2:** Run `npx vitest run src/ajustes` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat: ajustes y primer uso`

---

### Task 11: Despliegue y verificación de extremo a extremo

**Files:**
- Modify: `README.md` (setup and operations in Spanish), `.env.example`

- [ ] **Step 1:** Add the GitHub secrets `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `VITE_VAPID_PUBLIC_KEY`. Enable Pages with the «GitHub Actions» source.
- [ ] **Step 2:** `git push origin main` → the Actions workflow is green and `https://<usuario>.github.io/habitos/` loads.
- [ ] **Step 3:** In Supabase → Auth → URL Configuration, add the Pages URL as Site URL and Redirect URL.
- [ ] **Step 4: Checklist on the iPhone** (the user runs it with guidance):
  1. Log in with the magic link.
  2. Complete onboarding.
  3. Install on the home screen.
  4. Allow notifications.
  5. Run the Atajo → data shows up in Hoy.
  6. Plan a week with a surgery on Wednesday → «Generar semana».
  7. Receive a water reminder.
  8. Use «Silenciar 4 h» on a surgery reminder.
- [ ] **Step 5:** `npx vitest run` passes entirely and `supabase test db --linked` passes.
- [ ] **Step 6: Commit** `docs: guía de puesta en marcha`

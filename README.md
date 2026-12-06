# Hábitos

App personal (PWA) para organizar la semana, entrenos, salud y «estar presente». Funciona en el iPhone desde la pantalla de inicio, con avisos push y datos de Apple Salud.

- **Web:** React + Vite, publicada en GitHub Pages.
- **Datos:** Supabase (Postgres con RLS, login por enlace mágico, Edge Functions y pg_cron).
- Sin Supabase configurado la app arranca en **modo demostración** (datos en memoria).

## Desarrollo

```bash
npm install
npm run dev        # http://localhost:5173
npx vitest run     # tests
npm run build
```

Copia `.env.example` a `.env.local` y rellena los tres valores públicos. **Nunca** pongas la service role key ni claves privadas en el repositorio ni en `.env.local`.

## Puesta en marcha (una vez)

### 1. Supabase

1. Crea un proyecto (región EU West). En **Database → Extensions** activa `pg_cron` y `pg_net`. En **Auth → Providers** deja activado Email.
2. Enlaza y sube el esquema:
   ```bash
   npx supabase login
   npx supabase link --project-ref <PROJECT_REF>
   npx supabase db push
   ```
3. Comprueba la seguridad: pega `supabase/tests/rls.test.sql` y `supabase/tests/claim_due.test.sql` en el SQL Editor; todas las líneas deben salir `ok`.
4. Genera las claves VAPID (avisos push):
   ```bash
   npx web-push generate-vapid-keys
   ```
5. Guarda los secretos de las funciones (los valores largos, invéntalos con `openssl rand -hex 32`):
   ```bash
   npx supabase secrets set \
     VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:tu-correo \
     HEALTH_INGEST_TOKEN=... CRON_SECRET=... SNOOZE_SECRET=... \
     OWNER_USER_ID=<tu id de usuario, en Auth → Users tras el primer login>
   ```
6. Despliega las funciones:
   ```bash
   npx supabase functions deploy ingest-health generate-week push-dispatch snooze --use-api
   ```
7. Programa el envío de avisos: abre `supabase/cron.sql`, sustituye `<PROJECT_REF>` y `<CRON_SECRET>` y ejecútalo en el SQL Editor.

### 2. GitHub Pages

1. En el repositorio: **Settings → Secrets and variables → Actions**, crea `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` y `VITE_VAPID_PUBLIC_KEY`.
2. **Settings → Pages → Source: GitHub Actions.**
3. Cada `push` a `main` ejecuta los tests y publica en `https://<usuario>.github.io/habitos/`.
4. En Supabase → **Auth → URL Configuration** pon esa URL como *Site URL* y como *Redirect URL*.

### 3. iPhone

1. Abre la URL en Safari y entra con el enlace mágico (ábrelo en el mismo iPhone).
2. Completa el primer uso (perfil, semana tipo, avisos, Salud).
3. **Compartir → Añadir a pantalla de inicio**, y abre la app desde el icono.
4. **Ajustes → Activar avisos** y permite las notificaciones.
5. Crea el Atajo de Salud siguiendo [docs/atajo-salud.md](docs/atajo-salud.md) con tu `HEALTH_INGEST_TOKEN`; ejecútalo y comprueba que Hoy muestra el sueño.
6. El sábado, en **Semana**, coloca las actividades y pulsa **Generar semana →**.

## Uso semanal

- **Sábado:** planificar la semana (aviso a las 09:30). Cirugías, congresos y festivos se arrastran al día; ⓘ abre los detalles.
- **Domingo:** batch cooking (aviso a las 10:00).
- **Día siguiente a un WOD:** subir los entrenos de Cross Hero (aviso a las 09:15).
- En cirugía, los avisos de agua/comida son silenciosos y tienen **Silenciar 4 h**.

## Estructura

| Carpeta | Qué hay |
|---|---|
| `src/` | la app (pantallas Hoy, Semana, Ajustes; cola sin conexión; service worker) |
| `supabase/functions/_shared/domain/` | lógica pura compartida (semana, avisos, salud, Hoy) con tests |
| `supabase/functions/` | Edge Functions: `ingest-health`, `generate-week`, `push-dispatch`, `snooze` |
| `supabase/migrations/` | esquema y RLS |
| `docs/` | diseño, plan, guía del Atajo y bocetos |

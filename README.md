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
3. Comprueba la seguridad: activa la extensión `pgtap` (Database → Extensions) y pega `supabase/tests/rls.test.sql`, `claim_due.test.sql` y `save_week.test.sql` en el SQL Editor; todas las líneas deben salir `ok`.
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
   (Cada función usa `supabase/functions/deno.json` como mapa de importaciones, configurado en `supabase/config.toml`.)
7. Programa el envío de avisos: abre `supabase/cron.sql`, sustituye `<PROJECT_REF>` y `<CRON_SECRET>` y ejecútalo en el SQL Editor.

### 2. GitHub Pages

1. En el repositorio: **Settings → Secrets and variables → Actions**, crea `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` y `VITE_VAPID_PUBLIC_KEY`.
2. **Settings → Pages → Source: GitHub Actions.**
3. Cada `push` a `main` ejecuta los tests y publica en `https://<usuario>.github.io/habitos/`.
4. En Supabase → **Auth → URL Configuration** pon esa URL como *Site URL* y como *Redirect URL*.
5. Acceso: la primera vez entra en el ordenador con **Enviarme un enlace** y pon una contraseña en **Ajustes → Contraseña**. En el iPhone la app instalada no comparte sesión con Safari, así que allí se entra con email y contraseña. (Supabase solo deja añadir el código de 6 dígitos al correo si configuras tu propio SMTP.)
6. Cuando ya hayas entrado, en **Auth → Sign In / Providers** desactiva *Allow new users to sign up*: así nadie más puede crearse cuenta.

### 3. iPhone

1. Abre la URL en Safari, **Compartir → Añadir a pantalla de inicio**, y abre la app desde el icono.
2. Entra con tu **email y contraseña** (la que pusiste en Ajustes desde el ordenador).
3. Completa el primer uso (perfil, semana tipo, avisos, Salud) y permite las notificaciones.
4. Si algún día dejan de llegar avisos, abre la app: vuelve a registrar el dispositivo sola.
5. Crea el Atajo de Salud siguiendo [docs/atajo-salud.md](docs/atajo-salud.md) con tu `HEALTH_INGEST_TOKEN`; ejecútalo y comprueba que Hoy muestra el sueño.
6. (Opcional) Activa «Pregunta a Claude» siguiendo [docs/claude.md](docs/claude.md): guarda tu `ANTHROPIC_API_KEY` como secreto de Supabase.
7. El sábado, en **Semana**, coloca las actividades y pulsa **Generar semana →**.

## Uso semanal

- **Sábado:** planificar la semana (aviso a las 09:30). Cirugías, congresos y festivos se arrastran al día; ⓘ abre los detalles.
- **Domingo:** batch cooking (aviso a las 10:00).
- **Día siguiente a un WOD:** subir los entrenos de Cross Hero (aviso a las 09:15).
- En cirugía solo hay avisos de agua y comida, silenciosos. Para silenciarlos 4 h usa el botón **Silenciar 4 h** de Hoy (en iPhone los avisos no muestran botones).
- «Tiempo para ti» está protegido: ningún otro aviso 30 min antes o después.
- **Bebidas:** «+250 ml» apunta agua; «Otra bebida» apunta café, batido, té… con cantidades aproximadas. Todo lo que no lleva alcohol cuenta para el agua; la cafeína se suma (máx. 400 mg/día).
- **Suplementos:** en Ajustes, con sugerencias con evidencia; aviso a la hora de cada momento.
- **Semana sin generar:** aviso el sábado 20:00 y el domingo 12:00 y 20:00 (y el lunes 08:00 si sigue sin generar).
- Los cambios en Ajustes vuelven a programar los avisos de la semana al momento.

## Patrones personales

La app aprende de tus propios datos (últimos 90 días, calculado en el móvil; nada sale a terceros):
- **Hoy → Recuperación**: compara la VFC y la FC en reposo de hoy con tu nivel de los 28 días anteriores y sugiere intensidad.
- **Semana → Lo que dicen tus datos**: relaciones hábito → resultado (cafeína de tarde, sueño corto, entrenar, agua, pasos, tiempo para ti, recuperación tras cirugía), solo si hay al menos 5 días en cada grupo y la diferencia importa. Detalle en `docs/2026-12-06-app-habitos-design.md` §13.

## Estructura

| Carpeta | Qué hay |
|---|---|
| `src/` | la app (pantallas Hoy, Semana, Ajustes; cola sin conexión; service worker) |
| `supabase/functions/_shared/domain/` | lógica pura compartida (semana, avisos, salud, Hoy) con tests |
| `supabase/functions/` | Edge Functions: `ingest-health`, `generate-week`, `push-dispatch`, `snooze` |
| `supabase/migrations/` | esquema y RLS |
| `docs/` | diseño, plan, guía del Atajo y bocetos |

# App personal de salud, deporte y hábitos — Documento de diseño

Fecha: 6 dic 2026 · Estado: **aprobado** (6 dic 2026)
Bocetos de referencia: `bocetos/bocetos-v4.html` (pantallas) y `bocetos/prueba-maniqui-3d.html` (prueba 3D, desechable).

---

## 1. Intención y porqué

Una app **de uso personal** (un único usuario) para recuperar y sostener hábitos en una vida con horarios muy cambiantes: CrossFit casi diario a las 7:00, trabajo de investigación (oficina y laboratorio), **cirugías experimentales** con jornada de 36,5 h seguida de varios días de 8:30 a 20:30, clases particulares provisionales y congresos.

Objetivos del usuario, en sus palabras resumidas:

- **Físico:** ganar masa muscular y definirla (body building) y mejorar el rendimiento. Prioridad: **pierna, glúteo y hombro/brazo**.
- **Organización:** planificar la semana, la compra (registrando lo que se compra y cuánto, para saber qué comprar) y las comidas (batch cooking del domingo frente a lo que se cocina fresco).
- **Salud:** intestino, piel, pelo, salud mental y vitalidad masculina; suplementos **con evidencia**.
- **Entreno:** a partir de los WODs de CrossFit, generar la sesión de fuerza libre del jueves (50 min).
- **Estar presente:** contestar más a familia y amigos, tener tiempo para sí, y notar que hace cosas más allá del trabajo.

El éxito es que la app **se adapte a la semana real** (cirugías, festivos, congresos) con muy poca fricción, en vez de exigir disciplina en una agenda que no existe.

## 2. Objetivos, no-objetivos y anti-objetivos

**Objetivos**
1. Planificación semanal del sábado en 10–15 min que genere menú, batch cooking, lista de la compra y avisos.
2. Avisos push fiables en iPhone (agua, pausas, personas, rutinas) que respeten el tipo de día.
3. Entreno de fuerza generado automáticamente según la carga de la semana, con registro de pesos y repeticiones.
4. Seguimiento corporal: peso y composición (báscula), medidas con cinta, **maniquí 3D realista** comparando fechas, fotos de progreso.
5. Integración con Apple Salud para conocer la actividad real y corregir el plan.
6. Bloque «Presente» dentro de «Hoy».

**No-objetivos**
- Registro diario de calorías o macros (el usuario eligió **solo planificar**).
- Uso por otras personas, social, multiusuario o publicación en App Store.
- Cálculo de RPE por parte del usuario.
- Diagnóstico médico. Los suplementos son información con evidencia, no prescripción.

**Anti-objetivos** (fracaso aunque «funcione»)
- Avisos que molesten durante una cirugía (solo se permiten agua y comida, discretos; ver §7.2) o que se conviertan en ruido que acaba silenciado.
- Que planificar la semana cueste más de lo que ahorra.
- Que la app empuje a usar el móvil a las 22:30 (hora de dormir).
- Un maniquí 3D que se deforme de forma desproporcionada o poco realista.
- Que la app cambie el plan sin preguntar.

## 3. Restricciones

- **Plataforma:** iPhone con Apple Watch (que no lleva al entrenar por las calleras). Uso principal en móvil; útil también en el ordenador.
- **Apple Salud no es accesible desde web.** Solo llega mediante un Atajo de iOS.
- **Push en iOS desde web** solo funciona si la PWA está **añadida a la pantalla de inicio** (iOS 16.4+), y requiere servidor que firme con VAPID.
- **Coste:** prácticamente cero (capas gratuitas). Excepción aceptada: API de Claude para leer WODs, céntimos al mes.
- **Mantenimiento:** el usuario debe poder mantenerla; código claro, un único repositorio en su GitHub.
- **Privacidad:** datos de salud y **fotos corporales** — almacenamiento privado, nunca públicos.
- **Dispositivos que va a comprar:** Polar Verity Sense (sensor óptico en el bíceps, para registrar entrenos sin reloj) y báscula **Withings Body Smart**. Ambos sincronizan con Apple Salud.

## 4. Enfoques considerados

| Enfoque | A favor | En contra |
|---|---|---|
| A. Google Apps Script + Sheets | Gratis, el usuario lo conoce, datos visibles en hoja | No puede firmar web push (sin ECDSA), interfaz limitada, lento |
| **B. PWA + Supabase (elegido)** | Interfaz cuidada, push reales en iPhone, base de datos y funciones programadas gratis, fácil de mantener | Salud solo vía Atajo; hay que «instalar» la PWA en inicio |
| C. App nativa iOS (SwiftUI) | Acceso directo a HealthKit y notificaciones nativas | Xcode, firma cada 7 días o 99 €/año, mucho más complejo de mantener |

**Elegido B por el usuario.** Sheets se podrá usar como exportación si se quiere ver los datos en tabla.

## 5. Arquitectura (decidida)

```
iPhone ──(PWA, pantalla de inicio)──► Frontend estático (GitHub Pages)
   │                                        │
   │ Atajo iOS (cada noche + al abrir)      │ supabase-js (auth + datos)
   ▼                                        ▼
Edge Function /ingest-health ───────► Supabase: Postgres + Storage (fotos) + Auth
                                            │
                           pg_cron ──► Edge Function /push-dispatch ──► Web Push (VAPID) ──► iPhone
                                            │
                           Edge Function /parse-wod ──► API de Claude (texto o captura → JSON)
```

- **Frontend:** PWA estática en **GitHub Pages**, con el código en un **repositorio público** del GitHub gratuito del usuario (decisión del usuario: uso personal, gratuito, sin comercializar). Service worker para push.
- **Secretos fuera del repositorio:** en el código solo va la clave pública (anon) de Supabase, protegida por Row Level Security. La clave de servicio de Supabase, la clave de la API de Claude, las claves VAPID privadas y el token del Atajo viven solo en los secretos de Supabase. Ningún dato personal, foto ni medida se sube al repositorio.
- **Sin conexión** *(llamada del diseñador)*: lectura de Hoy, Semana y la sesión de entreno; **escritura sin conexión** para series (kg, reps), agua y casillas de hecho, con cola local que se sincroniza al volver la red (gana el último cambio). El resto requiere conexión.
- **Backend:** Supabase — Postgres (datos), Storage privado (fotos de progreso), Auth (un solo usuario), Edge Functions y `pg_cron`.
- **Avisos:** `pg_cron` ejecuta cada minuto (o cada 5) una función que calcula los avisos que tocan según el plan del día y los envía por Web Push.
- **Salud:** Atajo de iOS que lee de Salud y hace POST a `/ingest-health` con un token personal.
- **WODs:** el usuario pega texto o sube captura de Cross Hero; `/parse-wod` llama a la API de Claude y devuelve ejercicios estructurados para revisar y confirmar.
- **3D:** three.js en el navegador con **malla y morphs de MakeHuman** (activos CC0) incluidos en la app.

## 6. Diseño visual (decidido)

- Estilo **«Claro deportivo»**: fondo claro `#f6f7f4`, tarjetas blancas, tipografía geométrica sans-serif (en bocetos Space Grotesk; se puede revisar), negro para tarjetas de énfasis.
- **Acento: Petróleo** `#0f766e` (suave `#d5f0ec`, tinta `#0b524c`, sobre oscuro `#5fd3c6`).
- Navegación inferior de 5 pestañas: **Hoy · Semana · Entreno · Cuerpo · Despensa**.
- Texto funcional ≥ 11 px y contraste AA.

## 7. Funcionalidades

### 7.1 Semana (planificación del sábado)

- Parte de una **plantilla semanal** (la semana tipo del usuario) y el sábado se ajusta. Aviso el sábado por la mañana para planificar.
- Las actividades son **etiquetas que se arrastran** desde una bandeja a cada día. La etiqueta muestra solo el nombre; la **ⓘ** abre los detalles (hora, lugar, tipo, duración).
- Catálogo de etiquetas:
  - **Entreno:** CrossFit (7:00 por defecto, editable), CF equipo, Fuerza (generada), Gimnásticos, Piscina, Entreno libre.
  - **Trabajo:** une oficina y laboratorio (mismas reglas de pausas).
  - **Cirugía experimental:** bloque de varios días. Día 1 empieza 8:00 y termina 20:30 del día siguiente (36,5 h). Le siguen **N días de seguimiento** (por defecto 6) de 8:30 a 20:30, editables con − / +. Si cambia la duración, la semana se recoloca. **Puede continuar en la semana siguiente**: el bloque se arrastra entre semanas.
  - **Congreso:** bloque de varios días (inicio y fin), opción de viaje y **equipamiento disponible** (gimnasio de hotel / mancuernas / nada).
  - **Clase** (particulares).
  - **Festivo** y **Vacaciones:** etiquetas de **contexto**. No sustituyen a otras actividades (puede haber entreno); sirven de referencia: sin pausas de trabajo, horario CrossFit posiblemente distinto, más peso a lo que diga Salud.
- Al pulsar **Generar semana**: menú, raciones de batch cooking, comidas frescas, snacks de guardia, lista de la compra y programación de avisos.

### 7.2 Tipos de día y sus reglas

| Tipo | Pausas activas | Agua | Comida | Entreno |
|---|---|---|---|---|
| Trabajo | cada 50–60 min en horario laboral | normal | batch + fresco | según plan |
| Cirugía día 1 (36,5 h) | no | más frecuente, avisos cortos | comida de guardia, tuppers y snacks | no |
| Cirugía seguimiento | no | más frecuente | tuppers | solo si sueño ≥ 6 h; versión suave |
| Congreso | no | normal | flexible, mínimos de proteína y agua | opcional, adaptado al equipamiento |
| Festivo / Vacaciones | no | normal | según plan | posible; horario flexible |

Sin avisos de ningún tipo entre la hora de «desconecta» (22:00) y las 6:15, salvo durante una cirugía.

**Avisos durante la cirugía** *(llamada del diseñador)*: todo el bloque de 36,5 h y los días de seguimiento se tratan igual. Solo agua y comida, cada 2–3 h como máximo, con aviso discreto (sin sonido insistente) y un botón **«Silenciar 4 h»** en la propia notificación para cuando se está operando. No hace falta introducir las ventanas de quirófano.

**Cambios de la semana después del sábado** *(llamada del diseñador)*:
- Si una cirugía se alarga o se acorta, o se añade un congreso, los días de seguimiento o de congreso **se superponen** a lo que hubiera: sustituyen a «Trabajo» y a «Clase», y los entrenos de esos días pasan a «opcional, según sueño». Nada se desplaza a otros días.
- Al cambiar algo, se regeneran **al momento** los avisos y la sesión de fuerza. El **menú** se reajusta usando lo que ya hay en la despensa; si falta algo, se crea una **mini-lista de compra extra** en lugar de rehacer la del sábado. El plan guarda versión (original frente a ajustado) para el balance semanal.

### 7.3 Hoy

- Encabezado con fecha, tipo de día y etiquetas.
- **Plan frente a realidad (Salud):** si Salud registra un entreno a otra hora o un día no planificado, la app lo muestra y **pregunta** antes de mover el plan («Entreno detectado 10:12–11:05. El plan decía 7:00. ¿Lo muevo?»).
- Tarjetas: agua (progreso frente al objetivo), sueño y VFC de la noche, comidas del día (batch/fresco), pausas, y **Presente**.
- **Presente** (dentro de Hoy):
  - **Personas importantes**: el usuario elige quién y cada cuántos días quiere saber de esa persona; aviso amable en un hueco libre, nunca en cirugía. Marcar «hecho» reinicia el contador.
  - **Tiempo para ti**: 1–2 huecos semanales reservados el sábado (leer, quedar, pasear); se protegen de avisos.
  - **Balance semanal**: horas de trabajo frente a resto de actividades (estimado del plan y de Salud), sin juicio.

### 7.4 Entreno

- **Entrada de WODs:** al día siguiente, tras entrenar (no a las 22:30, que es hora de dormir). Pegar texto o subir captura de Cross Hero → la IA devuelve ejercicios, patrones (sentadilla, bisagra, empuje, tirón, metcon), grupos musculares y cargas si aparecen → el usuario revisa y confirma.
- **Mapa de carga semanal** por grupo muscular (de lunes a miércoles para el jueves).
- **Generación automática de la sesión de fuerza** (jueves 19:00, 50 min; también congresos/vacaciones según equipamiento):
  1. Prioriza **pierna, glúteo y hombro/brazo**.
  2. Evita grupos cargados con intensidad alta en las 48 h previas.
  3. **Progresión:** según lo registrado la última vez.
  4. Si hubo cirugía o sueño < 6 h, versión suave.
- **Registro:** por serie, campos **separados** de **kg** y **repeticiones**, junto a lo hecho la vez anterior; marca de serie hecha; temporizador de descanso.
- **Sin RPE:** al terminar cada ejercicio, una pregunta: **«¿Cuántas más podrías haber hecho?» — Ninguna / 1–2 / 3 o más.** Regla de progresión (llamada del builder a afinar): todas las series completadas y «3 o más» → +2,5–5 kg; «1–2» → mismo peso, +1 rep; «Ninguna» o series incompletas → mantener o −5 %.
- Gimnásticos y Piscina se registran pero no se generan.

### 7.5 Cuerpo

- **Peso y composición:** desde la báscula Withings Body Smart vía Salud. Mostrar tendencia (media móvil de 7 días), no el valor diario. El % de grasa por bioimpedancia es orientativo.
- **Medidas con cinta** cada 2–4 semanas (aviso): cuello, hombros (contorno), pecho, brazo (contraído o relajado, siempre igual), cintura (a la altura del ombligo), cadera/glúteo, muslo (punto medio), gemelo. Guía visual de dónde medir.
- **Maniquí 3D realista:**
  - Malla y **morphs de MakeHuman** (CC0): selector **hombre / mujer**, altura y peso como base.
  - **Las medidas deben reproducirse correctamente:** la app mide los perímetros sobre la propia malla (anillos de vértices en cada zona) y ajusta los morphs de medida hasta que coinciden con lo medido con cinta (resolución iterativa con límites).
  - **Sin deformaciones desproporcionadas:** solo se usan morphs anatómicos de MakeHuman (no desplazamientos libres por zona); valores limitados a rangos plausibles; transiciones suaves entre zonas; si una medida es incoherente con las demás (posible error al medir), se avisa en vez de deformar.
  - Vistas: **Hoy / fecha anterior / Comparar** (anterior como malla translúcida superpuesta); girar con el dedo; lista de cambios por zona.
- **Fotos de progreso:** frontal, lateral y espalda, misma luz; comparación lado a lado por fechas. Almacenamiento privado.

### 7.6 Despensa y compra

- **Lista de la compra** = ingredientes del menú generado − lo que hay en casa (stock).
- Al comprar: marcar artículos y **cantidad aproximada** (g, kg, ud). Al cocinar/consumir, el stock baja según el menú.
- **Historial:** consumo medio semanal por alimento (p. ej. «pollo 1,6 kg/sem») para sugerir cantidades.
- Agrupada por secciones (proteína, hidratos, verdura, fruta, lácteos, despensa).

### 7.7 Nutrición (solo planificación)

**Estructura diaria de comidas** (del usuario): pre-entreno ligero (antes de CrossFit) · batido post-entreno con avena · media mañana · comida · merienda · cena. En días sin CrossFit a primera hora, el pre-entreno desaparece y el batido pasa a desayuno.

**Restricciones** (del usuario): **alergia al atún** (excluido siempre, incluidas latas, salsas y mezclas); **intolerancia a la lactosa** (lácteos sin lactosa o vegetales; proteína en polvo aislada (WPI) o vegetal); **pescado poco frecuente** por el olor: máximo 1 vez cada 1–2 semanas, en recetas de olor bajo (horno en papillote, air fryer) y nunca en el tupper del trabajo.

**Equipo de cocina** (del usuario): robot de cocina Cecotec, horno y air fryer pequeña. Las recetas de batch se escriben para estos aparatos (lotes que quepan en la air fryer pequeña; guisos y cremas en el robot).

**Batch cooking:** solo para el usuario.

**Comer fuera / comedor** (petición del usuario): botón **«Comí fuera»** en la comida del día. Opción rápida (ligero / normal / abundante + tipo de plato) o **foto del plato**, que la IA convierte en una **estimación aproximada** de calorías y proteína. No es un registro diario: solo sirve para (a) reajustar el resto del día (p. ej. más proteína en la cena), (b) devolver a la despensa el tupper no consumido y (c) tenerlo en cuenta en la revisión de peso.

- Objetivos calculados a partir del peso (media 7 días) y la carga de entreno: **proteína ≈ 1,6–2,2 g/kg/día**, superávit moderado para ganar músculo.
- Revisión automática: si en 2–3 semanas la ganancia de peso está fuera de **0,25–0,5 % del peso por semana**, propone ajustar raciones.
- Recetas marcadas como **batch** (aguantan 3–4 días en nevera o se congelan) o **fresco** (pescado, huevos, ensaladas), con tiempo de preparación. Las semanas con cirugía generan más tuppers y snacks de guardia.
- Cuidado intestinal en el menú: variedad de vegetales (objetivo orientativo de 30 plantas distintas por semana), fibra, legumbres y fermentados.

### 7.8 Avisos push

| Aviso | Cuándo | Notas |
|---|---|---|
| Agua | 6–8 veces, 7:00–20:00 | Objetivo ≈ 35 ml/kg + 0,5–0,75 L por hora de entreno; en cirugía más frecuentes |
| Pausa activa | cada 50–60 min en horario de Trabajo | nunca en cirugía, congreso, festivo |
| Personas importantes | en hueco libre | según la frecuencia elegida |
| Tiempo para ti | al inicio del hueco reservado | |
| Desconecta | 22:00 | rutina de sueño (levantarse 6:15) |
| Planificar semana | sábado por la mañana | |
| Batch cooking | domingo | con la lista de preparaciones |
| Subir WOD | día siguiente, tras entrenar | |
| Medidas y fotos | cada 2–4 semanas | |
| Suplementos | con la comida que toque | opcional |

Todos se pueden activar/desactivar y ajustar en Ajustes.

### 7.9 Integración con Apple Salud (Atajo de iOS)

- Un único Atajo. *(Llamada del diseñador)*: iOS bloquea los datos de Salud con el móvil bloqueado, así que el Atajo se ejecuta **al abrir la app**, **al apagar la alarma de la mañana** y **al conectar el cargador por la noche** (automatizaciones de Atajos). Se toleran días sin datos: la app nunca da por hecho que «no hiciste nada» si no llegó información.
- **Primera sincronización:** el Atajo envía el histórico disponible (p. ej. últimos 90 días de peso, entrenos y sueño) para no partir de cero. No hay otros datos que importar.
- **Sueño:** viene de **Sleep Cycle**, que escribe en Salud. Envía de las últimas 24–48 h: pasos, entrenos (inicio, fin, tipo, FC media — incluidos los del Polar Verity Sense), sueño, FC en reposo, VFC, peso y % de grasa.
- Autenticación con un token personal largo guardado en el Atajo; el endpoint solo acepta ese token.
- La app da instrucciones paso a paso (o un enlace iCloud al Atajo) para instalarlo.

## 8. Recomendaciones (contenido de la app)

### 8.1 Dispositivos
- **Báscula:** Withings Body Smart (elegida). Pesarse en ayunas, tras el baño, mismas condiciones.
- **Entreno sin reloj:** Polar Verity Sense en la parte alta del brazo (elegido). Comprobar talla de la banda en la tienda. Iniciar la sesión en la app Polar Flow y activar la sincronización con Salud.

### 8.2 Suplementos (información, consultar con el médico)

| Nivel de evidencia | Suplemento | Para qué | Dosis habitual | Referencia |
|---|---|---|---|---|
| Sólida | Creatina monohidrato | fuerza, masa muscular | 3–5 g/día | Kreider et al., JISSN 2017 (posición ISSN) |
| Sólida | Proteína whey **aislada (WPI, casi sin lactosa)** o vegetal | llegar a 1,6–2,2 g/kg si la dieta no basta | según déficit | Morton et al., Br J Sports Med 2018 (metaanálisis) |
| Sólida si hay déficit | Vitamina D3 | hueso, músculo, inmunidad | 1000–2000 UI/día, ajustar por analítica | guías de la Endocrine Society (2024: no suplementar sin indicación en adultos sanos <75 años; útil si 25-OH-D baja) |
| Moderada (más relevante: come poco pescado) | Omega-3 (EPA+DHA), aceite de pescado o **de algas** | salud cardiovascular, posible apoyo en inflamación y ánimo | 1–2 g/día EPA+DHA | revisiones Cochrane y metaanálisis variados (efecto modesto) |
| Moderada | Psyllium / fibra soluble | tránsito y salud intestinal | 5–10 g/día | McRorie, Nutr Today 2015; guías de estreñimiento |
| Moderada-baja | Magnesio (glicinato/citrato) | sueño y calambres si la ingesta es baja | 200–400 mg/día | evidencia limitada en sueño |
| Baja / solo con déficit | Zinc, hierro, B12, colágeno, probióticos genéricos | pelo/piel/intestino | solo si analítica o indicación | — |

- **Pelo:** ningún suplemento tiene buena evidencia salvo déficit (hierro/ferritina, vitamina D, zinc). Ante caída androgénética, valorar con dermatología.
- **Analítica de partida recomendada:** 25-OH vitamina D, ferritina, B12, testosterona total y libre, TSH, perfil lipídico, glucosa/HbA1c.
- Las referencias deben verificarse y enlazarse en la versión final (ver §10).

### 8.3 Hábitos de base
- Sueño: 7,5–8 h → cama ~22:15. WODs al día siguiente.
- Cafeína: no después de las 14:00 en días normales.
- Luz natural por la mañana (trayecto en transporte público).

## 9. Datos (orientativo)

Tablas principales: `week_template`, `week_plan` (semana), `activity` (etiqueta en un día, con tipo y detalles; bloques multidía con `block_id`), `day_context` (festivo/vacaciones), `health_daily` y `health_workout` (de Salud), `wod` y `wod_exercise`, `strength_session`, `set_log` (kg, reps), `exercise_feedback` (ninguna/1–2/3+), `body_measurement`, `body_weight`, `progress_photo`, `recipe` (batch/fresco), `meal_plan`, `pantry_item`, `purchase`, `person` (presente) y `contact_log`, `me_time`, `push_subscription`, `notification_rule`, `settings` (sexo, altura, peso objetivo, horarios).

## 10. Lo que se deja al builder

- Elección de framework frontend (ligero; React+Vite o Svelte son razonables) y librería de componentes.
- Algoritmo concreto de generación de entreno: biblioteca de ejercicios, mapa ejercicio → grupos musculares, reglas exactas de progresión (partiendo de §7.4).
- Biblioteca inicial de recetas (batch/fresco) y cálculo de raciones.
- Resolución de medidas → morphs de MakeHuman (qué morphs, anillos de medición, límites), garantizando §7.5. *(Llamada del diseñador)*: el criterio de «correcto» es que cada perímetro medido sobre el modelo quede a **±1 cm** de lo medido con cinta; acabado como en la prueba 3D (escultura gris, sin piel, pelo ni cara detallada), validado por el usuario.
- Diseño final de la pantalla de Ajustes y onboarding (instalar PWA, permitir notificaciones, instalar Atajo, datos iniciales).
- Verificar y enlazar las referencias de suplementos.
- Exportación opcional a Google Sheets.

## 11. Cambios pedidos tras la fase 1 (7 dic 2026)

1. **Horario de verano:** toda hora guardada o borrada se calcula en Europe/Madrid (nunca un desfase fijo).
2. **Personas:** el recordatorio se calcula día a día (la persona «toca» cuando han pasado sus N días desde el último contacto) y se cancela al enviarlo si ya la marcaste como «Hecho». Como mucho un recordatorio cada 3 días por persona.
3. **Semana sin generar:** si la semana siguiente no está generada, aviso el sábado 20:00, el domingo 12:00 y el domingo 20:00; si la semana en curso no lo está, el lunes 08:00. No se manda durante una cirugía.
4. **Guardado atómico:** guardar la semana y «Tiempo para ti» es una sola transacción en la base de datos: o se guarda todo o nada (si se corta la conexión, la semana anterior queda intacta y se puede reintentar).
5. **Bebidas:** el registro de agua pasa a ser de bebidas con cantidades aproximadas: agua, café, café con leche sin lactosa, descafeinado, té, infusión, batido post-entreno, bebida isotónica, refresco y cerveza. Todas las bebidas sin alcohol cuentan para la hidratación (el café en dosis habituales hidrata casi como el agua; Killer et al., PLoS One 2014; Maughan et al., AJCN 2016); el alcohol no cuenta. Se suma la cafeína del día frente al máximo de 400 mg (EFSA 2015) y se recuerda evitarla después de las 14:00 (§8.3).
6. **Suplementos:** lista editable (nombre, dosis, momento: desayuno, pre-entreno, post-entreno, comida, cena o antes de dormir) con sugerencias de §8.2 de un toque. Recordatorio agrupado a la hora del momento (desayuno = levantarse + 45 min, pre = 30 min antes del entreno, post = 15 min después —o en la comida si no hay entreno—, comida 14:00, cena 21:00, dormir = desconectar − 30 min). En cirugía no hay aviso propio: se añade al aviso de comida. Información, no prescripción.

## 12. Recomendaciones aprobadas (7 dic 2026)

- **Proteína sin contar calorías (fase 4, Despensa/nutrición):** la proteína del día se calcula sola a partir del menú planificado (tuppers y comidas frescas). Si no se come lo planificado, un botón **«Comí fuera»** en Hoy permite hacer una foto o escribir una línea y una IA (Claude, desde una Edge Function con la clave guardada como secreto) estima proteína aproximada; nunca se piden gramos ni calorías. Objetivo orientativo 1,6–2,2 g/kg (Morton et al., BJSM 2018).
- **Peso como tendencia (ya):** Hoy muestra la media de 7 días frente a la de los 7 anteriores y el cambio en %; el objetivo de ganancia limpia es +0,25–0,5 %/semana. Con menos de 3 pesajes en una ventana se indica que faltan datos.
- **Volumen por grupo prioritario (fase 2, Entreno):** series efectivas semanales de pierna, glúteo y hombro/brazo (objetivo 10–20), sumando CrossFit y fuerza, con progresión de cargas.
- **Repaso del sábado (ya):** al planificar, Semana muestra la semana que acaba: sueño medio, entrenos hechos frente a planificados, personas contactadas, «Tiempo para ti», suplementos tomados y tendencia de peso.
- **Suplementos tomados (ya):** Hoy lista los suplementos del día con su hora y un botón «Tomado»; funciona sin conexión.

## 13. Patrones personales (aprendizaje con tus datos, 6 dic 2026)

**Por qué:** que la app conozca cada vez mejor tus hábitos y ajuste lo que necesitas, sin cajas negras: cada conclusión dice de qué datos sale.

**Enfoque elegido:** estadística personal explicable que se recalcula en el dispositivo cada vez que abres la app (los datos ya están en tu Supabase; nada sale a terceros). Un modelo predictivo se deja para cuando haya meses de datos.

1. **Línea base personal**: mediana y desviación robusta de los 28 días anteriores para VFC y FC en reposo (mínimo 7 días).
2. **Estado de recuperación de hoy** (Hoy → Recuperación): VFC ≥1 desviación por debajo de tu base o FC en reposo ≥1,5 por encima → «baja» (sugerencia: técnica o intensidad moderada y dormir antes); VFC por encima y FC no elevada → «buena»; resto «normal». Solo sugiere, nunca cambia el plan.
3. **Detector de patrones hábito → resultado** (repaso del sábado, «Lo que dicen tus datos»): compara los días con y sin un hábito y su efecto esa noche o la mañana siguiente:
   cafeína después de las 14:00 → sueño; noches de menos de 6 h → VFC; entrenar → VFC del día siguiente; llegar al 90 % del agua → VFC del día siguiente; ≥10 000 pasos → sueño; tiempo para ti → VFC del día siguiente; y cuántos días tarda la VFC en volver a tu nivel tras una cirugía.
   Reglas: al menos 5 días en cada grupo, diferencia práctica mínima (15 min de sueño, 3 ms de VFC) y t de Welch ≥ 2. Con t ≥ 2,5 y ≥ 8 días por grupo se marca «probable»; si no, «indicio». Máximo 3 conclusiones, las más sólidas primero, con el número de días en que se basa.
4. **Siempre aprendiendo**: se recalcula con los últimos 90 días; mientras no haya bastante, la tarjeta dice cuántos días lleva y cuántos faltan.

**Fuera de esta entrega:** cambiar avisos automáticamente (se propondrán como sugerencia que aceptas), modelo predictivo, volumen por grupo muscular (fase 2).

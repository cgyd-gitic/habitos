# Atajo «Hábitos · Salud»

Este Atajo de iOS lee tus datos de Apple Salud y los envía a la app. Necesitas dos datos, que encontrarás en **Ajustes → Salud** dentro de la app:

- **URL:** `https://<project-ref>.supabase.co/functions/v1/ingest-health`
- **Token:** tu clave personal. No la compartas con nadie: quien la tenga puede escribir datos en tu cuenta.

Para el sueño, Sleep Cycle debe tener activada la escritura en Salud: *Sleep Cycle → Ajustes → Apple Salud*. El Polar Verity Sense y la báscula Withings también escriben en Salud desde sus apps (Polar Flow y Withings Health Mate).

## Forma rápida: Atajos ya hechos

Se generan con `node tools/build-shortcut.mjs <project-ref> atajos` y se firman en el Mac (`shortcuts sign --mode anyone`). No llevan el token: lo piden al añadirlos.

1. Pasa al iPhone por AirDrop `atajos/Habitos-Salud.shortcut`. (Los entrenos no se pueden leer con «Buscar muestras de salud»: iOS no ofrece ese tipo.)
2. En el iPhone pulsa **Añadir atajo**. Cuando pida el token, pégalo (si lo copiaste en el Mac, se pega en el iPhone con el portapapeles compartido).
3. Ejecútalo una vez a mano y pulsa **Permitir** en los permisos de Salud (todos) y de conexión con supabase.co. Debe salir una notificación con lo recibido, p. ej. `{"dias":7,"pasos":7,"sueno":2,…}`. Los últimos envíos en bruto quedan 7 días en la tabla `health_ingest_log` para poder revisarlos.
4. Crea las automatizaciones de la sección 2.

Envía una línea por dato (`q|steps|<fecha>|<valor>`, `s|…` para el sueño, `w|…` para los entrenos); el servidor junta el sueño por noche sin contar dos veces lo que registran dos aparatos a la vez.

Si al ejecutarlo alguna búsqueda de Salud sale en rojo o vacía, abre el atajo y en esa acción elige el **Tipo** correcto en la lista (Pasos, FC en reposo, VFC, Peso, Grasa corporal, Análisis del sueño, Energía activa, Minutos de ejercicio). La energía activa y los minutos de ejercicio (que incluyen tus entrenos) sirven para estimar el gasto calórico del día en Hoy.

## 1. Crear el Atajo a mano (alternativa)

En la app **Atajos**, pulsa **+** y nombra el atajo «Hábitos · Salud». Añade las acciones en este orden:

1. **Número**: `2`. Son los días hacia atrás. La primera vez cambia a `90` para traer tu histórico, y después vuelve a dejar `2`.
2. **Ajustar fecha**: resta *Número* días a la *Fecha actual*. Guárdalo en la variable `desde`.
3. Para cada dato de la tabla, añade **Buscar muestras de salud** con estos filtros:
   - Tipo: el de la tabla.
   - Fecha de inicio: posterior a `desde`.
   - Agrupar por: **Día**.
   - Orden: Fecha de inicio.

   Guarda cada resultado en su variable.

   | Variable | Tipo de muestra | Unidad |
   |---|---|---|
   | `pasos` | Pasos | recuento |
   | `sueno` | Análisis del sueño (Dormido) | minutos |
   | `fcr` | Frecuencia cardiaca en reposo | lpm |
   | `vfc` | Variabilidad de la frecuencia cardiaca | ms |
   | `peso` | Peso corporal | kg |
   | `grasa` | Porcentaje de grasa corporal | % |

4. **Buscar entrenamientos**, con fecha posterior a `desde`. Guárdalo en `entrenos`.
5. Construye el texto JSON con **Repetir con cada** y **Texto**:
   - Para cada día: `{"day":"<Fecha con formato aaaa-MM-dd>","steps":"<pasos>","sleepMin":"<sueño>","rhr":"<fcr>","hrvMs":"<vfc>","weightKg":"<peso>","fatPct":"<grasa>"}`. Pon cada valor **entre comillas**: si un dato no existe ese día queda `""` y la app lo trata como «sin dato», nunca como 0. Se admite la coma decimal (`"78,4"`).
   - Para cada entreno: `{"start":"<Fecha de inicio ISO 8601>","end":"<Fecha de fin ISO 8601>","type":"<Tipo>","avgHr":<FC media>,"source":"<Origen>"}`.
   - Junta todo con **Combinar texto** en: `{"days":[ … ],"workouts":[ … ]}`.
6. **Obtener contenido de URL**:
   - URL: la de arriba.
   - Método: **POST**.
   - Cabeceras: `Authorization` = `Bearer <tu token>` y `Content-Type` = `application/json`.
   - Cuerpo de la solicitud: **Archivo**, con el texto del paso 5.
7. Opcional: **Mostrar notificación** con el resultado. La respuesta es del tipo `{"days":2,"workouts":1}`.

> Los números con coma («78,4») se aceptan. Si envías los mismos datos varias veces no se duplica nada.

## 2. Automatizaciones

iOS no deja leer Salud con el iPhone bloqueado, así que el Atajo se lanza en momentos en que el móvil está en uso. (Las apps web añadidas a la pantalla de inicio no aparecen en «Al abrir la app».) En **Atajos → Automatización → +**, crea estas dos con **Ejecutar inmediatamente**:

1. **Alarma → Al detener** la alarma de la mañana → ejecutar «Hábitos · Salud».
2. **Cargador → Al conectarse** → ejecutar «Hábitos · Salud».

## 3. Comprobar

Ejecuta el Atajo a mano. Después, en la pestaña **Hoy** de la app, la tarjeta de sueño debería mostrar las horas de anoche. Si pone «Sin datos de anoche»:

- Revisa que Sleep Cycle escribe en Salud.
- Revisa que el token del Atajo es el mismo que el de la app.

## Alternativa sin construir el Atajo

La app **Health Auto Export** (de pago) puede enviar los mismos datos automáticamente a una URL («REST API»). Si la usas, configura la misma URL y la misma cabecera `Authorization`. El formato que envía es distinto, así que avísame si eliges esta opción para adaptar la función.

# Atajo «Hábitos · Salud»

Este Atajo de iOS lee tus datos de Apple Salud y los envía a la app. Necesitas dos datos, que encontrarás en **Ajustes → Salud** dentro de la app:

- **URL:** `https://<project-ref>.supabase.co/functions/v1/ingest-health`
- **Token:** tu clave personal. No la compartas con nadie: quien la tenga puede escribir datos en tu cuenta.

Para el sueño, Sleep Cycle debe tener activada la escritura en Salud: *Sleep Cycle → Ajustes → Apple Salud*. El Polar Verity Sense y la báscula Withings también escriben en Salud desde sus apps (Polar Flow y Withings Health Mate).

## 1. Crear el Atajo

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

iOS no deja leer Salud con el iPhone bloqueado, así que el Atajo se lanza en momentos en que el móvil está en uso. En **Atajos → Automatización**, crea estas tres, todas con **Ejecutar inmediatamente** y sin pedir confirmación:

1. **Al abrir la app** «Hábitos» (la PWA instalada) → ejecutar «Hábitos · Salud».
2. **Alarma → Al detener** la alarma de las 6:15 → ejecutar «Hábitos · Salud».
3. **Cargador → Al conectarse** → ejecutar «Hábitos · Salud».

## 3. Comprobar

Ejecuta el Atajo a mano. Después, en la pestaña **Hoy** de la app, la tarjeta de sueño debería mostrar las horas de anoche. Si pone «Sin datos de anoche»:

- Revisa que Sleep Cycle escribe en Salud.
- Revisa que el token del Atajo es el mismo que el de la app.

## Alternativa sin construir el Atajo

La app **Health Auto Export** (de pago) puede enviar los mismos datos automáticamente a una URL («REST API»). Si la usas, configura la misma URL y la misma cabecera `Authorization`. El formato que envía es distinto, así que avísame si eliges esta opción para adaptar la función.

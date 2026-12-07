# Claude dentro de la app

La pantalla **Hoy** tiene al final la tarjeta **Pregunta a Claude**. Envía tu pregunta junto con un resumen de tus datos de los últimos 14 días (pasos, sueño, FC en reposo, VFC, peso, grasa, energía activa, ejercicio) y tu perfil (sexo, altura, edad).

## Cómo funciona

- La app llama a la función de Supabase `ask-claude`. Solo acepta tu sesión: usuarios sin sesión → 401; cualquier usuario que no sea `OWNER_USER_ID` → 403.
- La función llama a la API de Anthropic con el modelo `claude-opus-5-5`. Tiene activada la *reserva automática*: si ese modelo declina la pregunta, la API la reintenta sola con otro modelo.
- La clave **nunca** llega al navegador ni al repositorio: es un secreto de Supabase.

## Puesta en marcha (lo haces tú, una vez)

1. **Crea una cuenta en la consola de Anthropic** (<https://console.anthropic.com>). Es independiente de tu suscripción de Claude.ai: la API se paga aparte, por uso. Añade un método de pago o crédito en *Billing*.
   - Pon un límite de gasto mensual en *Limits* (por ejemplo, 10 $).
2. **Crea una API key** en *API keys*. Ponle un nombre como «habitos» y cópiala; empieza por `sk-ant-`.
3. **Guárdala como secreto de Supabase.** Tienes dos maneras:
   - en el panel de Supabase: Edge Functions → Secrets → *Add new secret*, nombre `ANTHROPIC_API_KEY`;
   - o en tu Terminal, desde la carpeta del proyecto:
     ```bash
     supabase secrets set ANTHROPIC_API_KEY=sk-ant-…
     ```
   No hace falta volver a desplegar nada.
4. Abre la app → Hoy → Pregunta a Claude.

## Coste aproximado

Cada pregunta envía unos 1.000–2.000 tokens y recibe unos pocos cientos. Con Opus 5.5 (4 $/20 $ por millón de tokens de entrada/salida) eso son unos céntimos por pregunta.

## Errores

| Mensaje | Causa |
|---|---|
| Falta el secreto ANTHROPIC_API_KEY | No has hecho el paso 3. |
| La clave de Anthropic no es válida | La clave está mal copiada o revocada. |
| Demasiadas peticiones | Límite de la API; espera un minuto. |

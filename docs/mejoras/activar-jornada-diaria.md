# Encender los retos escritos por OpenAI

El código crea cada noche el reto del día siguiente con tres preguntas nuevas ([0017](../decisiones/0017-jornada-diaria-generada-con-openai.md)), pero **está sin activar y nunca se ha probado contra OpenAI de verdad**.

**Fecha límite: el 28-3-2027** se acaban los retos escritos a mano ([0145](../decisiones/0145-jornadas-a-mano-hasta-marzo.md)). Los días que ya tienen reto a mano no se generan, así que se puede encender antes sin que cambie nada en ellos. Tampoco saldrán hasta entonces los lunes de la comunidad.

Los secretos `CRON_SECRET` (Vercel) y `cron_secret` (Supabase) ya están puestos.

**No escribas la clave de OpenAI en el repositorio ni en un chat.**

## Pasos

1. **Crear la clave** (Luis), en platform.openai.com. La suscripción de ChatGPT no sirve: la API se paga aparte.
   - En *Settings › Billing*, saldo prepagado. En *Limits*, un límite de gasto al mes.
   - Comprueba que la cuenta puede usar `gpt-5`, el modelo por defecto, o elige otro con `OPENAI_MODEL`.
   - Guárdala en el gestor de contraseñas: solo se ve una vez.
2. **Probar sin guardar nada** (Luis). Añade `OPENAI_API_KEY=…` a tu `.env` y ejecuta:

   ```bash
   node --env-file=.env scripts/generar-jornada.mjs --prueba
   ```

   Enseña el reto de mañana. Si falla, pasa el mensaje a un agente, sin la clave.
3. **Aplicar la migración** `20261110120000_jornadas_generadas` en el editor SQL de Supabase (Luis). Deja guardar retos de origen `ia` y programa la llamada de las 00:01 de Madrid. **Si la web ya tiene dominio propio, cambia antes la dirección que lleva dentro.**
4. **Poner `OPENAI_API_KEY` en Vercel**, solo en Production, y volver a desplegar.
   - La misma clave enciende el filtro de las preguntas de la comunidad. Antes hay que exigir el permiso del jugador en el servidor ([mejoras](README.md#antes-de-publicar-la-app)).
5. **Comprobar a la mañana siguiente**, en el editor SQL:

   ```sql
   select * from cron.job_run_details order by start_time desc limit 5;
   select * from net._http_response order by created desc limit 5;
   select id, source from public.days where source = 'ia' order by id desc limit 5;
   ```

   Mientras haya retos a mano, la última consulta sale vacía y es normal. Lee las preguntas del primer reto generado antes de fiarte.

## Al terminar

Anota la migración y la variable en la tabla «Cambios» de [servicios](../servicios.md#cambios), pon la migración como aplicada en [base de datos](../base-de-datos.md), cambia la fila en [estado](../estado.md) y borra esta guía.

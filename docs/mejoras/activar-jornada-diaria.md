# Encender los lunes de la comunidad y los retos de OpenAI

Con esto, cada lunes sale el reto con las preguntas más votadas ([0172](../decisiones/0172-lunes-de-la-comunidad-de-verdad.md)). Desde el 29-3-2027, cuando se acaban los retos escritos a mano, también se escribe solo el de cada día ([0017](../decisiones/0017-jornada-diaria-generada-con-openai.md)).

Lo hace Luis. **Hasta terminar, la comunidad está en pausa y no se cobra a nadie.** Si se hace antes del domingo 3 de enero, la primera ronda puede ser la del lunes 4. **Nunca se ha probado contra OpenAI de verdad:** mira bien el primer lunes.

**No escribas la clave de OpenAI en el repositorio ni en un chat.**

## Pasos

Antes, esta versión tiene que estar publicada en `main`.

1. **Pegar el SQL.** En Supabase, abre *SQL Editor*, pega entero el archivo [`20261231120000_jornadas_de_la_comunidad.sql`](../../supabase/migrations/20261231120000_jornadas_de_la_comunidad.sql) y pulsa *Run*. Tiene que decir *Success*. Pegarlo dos veces no estropea nada. Si la web ya tiene otra dirección, cambia antes las dos que lleva dentro.
2. **Crear la clave.** En [platform.openai.com](https://platform.openai.com), con una cuenta que pague la API: la suscripción de ChatGPT no sirve.
   - En *Billing*, mete 10 $ y **deja apagada la recarga automática**. Así no se puede gastar más de lo que has metido.
   - En *Limits*, pon además un aviso de 10 $ al mes. Súbelo a 30 $ en abril.
   - En *API keys*, crea una y guárdala en el gestor de contraseñas: solo se ve una vez.
3. **Ponerla en Vercel.** En el proyecto, *Settings › Environment Variables*, añade `OPENAI_API_KEY` solo en *Production*.
4. **Volver a desplegar.** En *Deployments*, abre el último de producción y elige *Redeploy*. Sin esto, la clave no se usa.

## Cómo saber que funciona

- **En unos minutos:** abre *Comunidad* en la web. Si ya no dice que está en pausa y deja proponer, está encendida. Si sigue en pausa, falta uno de los pasos.
- **El reloj:** pega esto en el editor SQL. Tiene que salir `1`; no enseña el secreto. Con `0`, la web parece encendida pero Supabase no llama al reloj y solo queda el intento diario de Vercel: díselo a un agente.

  ```sql
  select count(*) from vault.decrypted_secrets where name = 'cron_secret' and nullif(trim(decrypted_secret), '') is not null;
  ```

- **Si no hay votos en la ronda:** no pasa nada. Ese lunes sale el reto escrito a mano.
- **El domingo:** pega esto. Dice cómo está el lunes: con `ia`, 3 preguntas y al menos una de la comunidad, está listo.

  ```sql
  select d.id, d.source, count(q.id) as preguntas, count(q.content->'community'->>'proposal') as de_la_comunidad
    from public.days d left join public.questions q on q.day_id = d.id
   where d.id = date_trunc('week', (now() at time zone 'Europe/Madrid')::date + 1)::date
   group by d.id, d.source;
  ```

  Si había votos y sigue en `piloto` o no sale ninguna fila, mira qué ha contestado la web. `pendiente` quiere decir que lo volverá a intentar ese mismo domingo, hasta las 22:11 de Madrid en verano y las 23:01 en invierno:

  ```sql
  select created, status_code, content from net._http_response order by created desc limit 5;
  ```

- **El lunes por la mañana:** juega el reto y comprueba que las cifras y las fuentes tienen sentido.

Para apagarlo, quita `OPENAI_API_KEY` de Vercel y vuelve a desplegar: la comunidad se pone en pausa sola.

## Cuánto cuesta

Es un cálculo, no una factura. Precios de [OpenAI](https://developers.openai.com/api/docs/pricing.md), mirados el 31-12-2026.

| Qué | Cálculo | Al mes |
| --- | --- | --- |
| Resolver las preguntas del lunes | Cada una, entre 0,15 y 0,25 $: hasta 6 búsquedas (0,06 $), unos 60.000 tokens leídos (0,12 $) y 5.000 escritos (0,05 $). De 3 a 6 por semana | De 2 a 6 $ |
| Filtrar lo que se propone | Unos 0,0035 $ por propuesta | 0,35 $ por cada 100 |
| El reto de cada día, desde el 29-3-2027 | Unos 0,50 $ por reto | 15 $ |

Un domingo en que todo falle repite los intentos y puede costar varias veces más. Por eso conviene el saldo sin recarga automática. Si se acaba el saldo, los lunes sin resolver se quedan con el reto escrito a mano y los votos pasan a la ronda siguiente. **Desde el 29 de marzo ya no hay reto escrito a mano:** sin saldo, ese día la web no tiene reto.

## Al terminar

Díselo a un agente para que anote la migración y la variable en [servicios](../servicios.md#cambios), marque la migración como aplicada en [base de datos](../base-de-datos.md), cambie las filas de [estado](../estado.md) y borre esta guía.

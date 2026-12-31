# Base de datos: contenido y respuestas

Jornadas, preguntas, fotos, respuestas de los jugadores y resultado del día. Vuelve al [índice](../base-de-datos.md).

```text
days (1) ──< questions (3 por día) ──< answers (1 por pregunta y jugador)
```

## `days`

Una fila por jornada publicada.

| Columna | Reglas | Qué es |
| --- | --- | --- |
| `id` | `date`, clave primaria | Fecha de la jornada en `Europe/Madrid`. Es el `day.id` de la app. |
| `name`, `theme` | texto | Día de la semana y lema. |
| `source` | `piloto` o `banco-editorial` | `piloto`: escrita a mano (`content/archivo/`, `dist/questions.json` y `content/jornadas/`). `banco-editorial`: sale de `content-engine.mjs`. |

`source = 'ia'` (jornadas generadas con OpenAI) **todavía no se admite**: lo añade la migración `20261231120000_jornadas_de_la_comunidad`, sin aplicar.

La misma migración crea `save_generated_day(p_day, p_questions, p_source, p_prize)`, solo para `service_role`: guarda la jornada y sus tres preguntas de una vez y quita las que hubiera. Si son de la comunidad, en la misma transacción comprueba que sus propuestas siguen pudiendo salir, les pone el apodo, el avatar y los votos que tienen, las marca `publicada` y paga `p_prize` a cada autor. Devuelve `{saved: true}`; `{saved: false, reason}` si ya tenía respuestas o ya estaba generada, o `{saved: false, retry: true, reason}` si una elegida ha cambiado. Con `p_day` nulo responde `{ready: true}`, y así sabe el servidor que está puesta.

## `questions`

| Columna | Reglas | Qué es |
| --- | --- | --- |
| `id` | texto, clave primaria | El mismo que en la app (`piloto-v2-1`, `daily-v1-…`, `ia-<fecha>-<posición>`, `comunidad-<fecha>-<n>`). |
| `day_id` | → `days.id` | No se puede borrar un día con preguntas. |
| `position` | 1 a 3, única por día | Orden dentro de la jornada. |
| `revision` | entero, por defecto 1 | Sube cuando se corrige una pregunta ya publicada. |
| `answer` | mayor que 0 | La cifra con la que se puntúa. |
| `content` | `jsonb` | El objeto entero que usa la interfaz: fuentes, imagen y licencia, supuestos y razonamiento. |

`title` y `unit` están también en `content`. No se puede borrar una pregunta con respuestas.

## `answers`

| Columna | Reglas | Qué es |
| --- | --- | --- |
| `question_id` | → `questions.id` | |
| `player_hash` | 64 caracteres hexadecimales | SHA-256 del UUID del jugador. **El UUID no se guarda nunca.** |
| `guess` | mayor que 0 y hasta 1e30 | La estimación. |

- **Única por `(question_id, player_hash)`:** cada jugador responde una vez. Repetir la misma cifra es un éxito; mandar otra da `409`.
- La API de Supabase devuelve los números con 15 cifras significativas. Por eso la comparación tiene una tolerancia de 1e-12: sin ella, reenviar la misma respuesta con muchos decimales daría `409`.
- `created_at` decide si un reto empezado antes de medianoche cuenta como jugado ese día.
- No hay índice por `player_hash` solo. Con muchas respuestas, recuperar el progreso de un jugador lo pedirá.

## `daily_results`

La distancia media del reto de cada jugador y día. La usan las ligas, el Circuito de amigos y el cálculo de lo que cabe al crear una cuenta.

- Clave primaria `(player_hash, day)`: vale la primera. `score` es 1 si se acierta exacto, y nunca menos.
- Lo calcula el servidor a partir de `answers`. **Solo se apunta si las tres preguntas se completan el mismo día** en hora de Madrid, o empezadas antes de medianoche y acabadas en los 10 minutos siguientes. Lo jugado desde el archivo no se apunta.
- Se guarda para todos, estén o no en una liga: así, quien se une a mitad de semana no pierde los días que ya jugó.
- Si este apunte falla, la respuesta se guarda igual.

## Almacén `imagenes`

Las fotos de las preguntas, en Supabase Storage. Lectura pública por URL; para subir hace falta la clave secreta. Máximo 5 MB por archivo, en JPEG, PNG, WebP o SVG. `content.image.src` apunta a esa URL.

## Funciones

- `daily_scores(p_day)`: jugador y puntuación de quien respondió todas las preguntas del día. **La API no la usa**: hace la cuenta en el servidor.

## Permisos

RLS activado y sin permisos para `anon` ni `authenticated`. Solo entra el servidor.

## Cómo llega el contenido

**Manda Supabase.** `/api/calendar`, `/api/day` y `/daily-content.js` leen de `days` y `questions`. Si falta una fecha o Supabase no responde, se usa `content-engine.mjs` como respaldo. Solo el fallo de Supabase queda en el registro.

`lib/publicar.mjs` lo sube solo en cada despliegue de producción (`buildCommand` de `vercel.json`):

- Solo sube lo que ha cambiado: compara el MD5 de las fotos y los campos de cada fila. En `content` no mira el orden de las claves, porque `jsonb` no lo conserva.
- **Desplegar una vista previa no publica**, porque comparte base de datos con producción. Pero al jugar en ella se guardan las respuestas y, si falta la jornada o la pregunta, se crea.
- Si faltan las variables de Supabase, avisa y sigue. Si Supabase falla, **el despliegue falla**, para no dejar contenido a medias.
- Nunca borra jornadas ni respuestas. Tampoco toca las jornadas `ia`, y justo antes de escribir vuelve a mirar cuáles son. Desde el sábado no toca el lunes siguiente si está entero, ni la jornada de mañana si es del banco: el generador puede estar sustituyéndolas ([0172](../decisiones/0172-lunes-de-la-comunidad-de-verdad.md)).
- Si una posición la ocupa otra pregunta ya jugada, se queda la publicada. También si un `id` vuelve con otra cifra, unidad, revisión o posición ([0088](../decisiones/0088-conservar-referencias-publicadas.md)).
- Excepción: con la misma unidad y posición y una `revision` mayor, es una corrección a propósito y se escribe la cifra nueva aunque ya se haya jugado ([0151](../decisiones/0151-corregir-la-cifra-de-preguntas-jugadas.md)). La pregunta de hoy espera a la publicación siguiente.
- Los textos de las preguntas que se conservan se corrigen con `content/correcciones-web.json`.

A mano, solo con permiso del responsable, porque escribe en producción:

```bash
node --env-file=.env scripts/publicar-contenido.mjs --prueba   # dice qué cambiaría, sin escribir
node --env-file=.env scripts/publicar-contenido.mjs            # publica
```

`--corregir-hoy=AAAA-MM-DD` corrige también la pregunta de ese día sin esperar.

**Jornada a medias.** La primera respuesta que recibe una instancia publica la jornada si falta. Si le faltan preguntas, la completa: mueve a su sitio las que ya están, si el sitio está libre, e inserta las demás. Mientras tanto se sirve la jornada con los huecos rellenos desde el repositorio.

# Base de datos: Traza, Ascensión, continuaciones y Salón

Vuelve al [índice](../base-de-datos.md). Todas las tablas tienen RLS, sin permisos para `public`, `anon` ni `authenticated`, y permisos explícitos para `service_role`.

`scope` separa la web publicada de las Preview, que comparten base de datos. **Toda consulta tiene que filtrar por `scope`**: si no, las pruebas se mezclan con lo que ve la gente.

## Traza la tendencia

`lib/tendencias.mjs`. Las series, las simulaciones y la puntuación están en el servidor, no en la base de datos.

**`trend_answers`**: un trazo por ronda. Clave primaria `(scope, day, player_hash, round)`: el primer intento queda fijado.

| Columna | Qué es |
| --- | --- |
| `round` | 0 o más, sin máximo. Las rondas de cada partida van seguidas. |
| `chart` | Identificador de la gráfica. |
| `guess` | La lista de estimaciones, de 1 a 30 valores. |
| `trace_id` | Número creciente. Sirve para pedir los trazos por páginas sin enseñar de quién son. |

Permisos: `service_role` lee e inserta. No actualiza ni borra.

**`trend_replays`**: el desbloqueo de cada partida extra. Clave primaria `(scope, day, player_hash, game)`, con `game` desde 1, `requested_at` en milisegundos y `unlocked`.

- `trend_traces(p_scope, p_day, p_chart, p_player, p_after)`: los trazos de los demás, 200 por página, y el número de la página siguiente. **Solo responde si quien pregunta ya ha trazado esa gráfica**; si no, se verían las respuestas antes de jugar. Cuenta el primer trazo de cada jugador.
- `trend_community(...)`: la media de los trazos. El servidor ya no la llama.

## Ascensión

`lib/ascension.mjs` y `lib/ascension-store.mjs`.

**`ascension_runs`**: clave primaria `(scope, day, player_hash, game)`.

| Columna | Qué es |
| --- | --- |
| `day` | Fecha de la edición, en Madrid. |
| `game` | 0 es la diaria. Las demás son prácticas y no clasifican. |
| `version` | Sube con cada cambio. Se guarda exigiendo la leída, para dos pestañas o dos instancias a la vez. |
| `edition` | Huella de la versión del juego y de las siete categorías. |
| `score` | 0 a 700. Lo calcula el servidor. |
| `finished_at` | Se rellena al resolver la séptima respuesta. |
| `state` | Lo privado: las categorías por su identificador (`v:2`; las filas antiguas llevan la copia entera), fase, plazos y resultados. |

- **`state` no se manda nunca al navegador.** `/api/ascension` devuelve una vista recortada, sin las respuestas que faltan ni la identidad de los rivales.
- La clasificación compara solo diarias terminadas de la **misma edición**. La sirve el índice `ascension_daily_scores`.
- De lo que se escribe mal solo se guarda el último texto de una ronda perdida (`guess`), para enseñárselo a su autor. Se va al borrar la cuenta.

## Continuaciones

[0099](../decisiones/0099-anuncios-para-continuar.md), `lib/continuaciones.mjs` y `lib/archivo-vivo.mjs`.

**`continuation_states`**: clave primaria `(scope, day, player_hash, key)`, con `state` (un objeto) y `version`.

| `key` | Qué guarda |
| --- | --- |
| `ad:daily`, `ad:trends`, `ad:duel`, `ad:duel3`, `ad:ranked`, `ad:practice` | El anuncio pendiente y los recibos ya completados de esa modalidad ese día. |
| `daily:<uuid>` | Un reto extra de práctica: tres preguntas y las primeras estimaciones. |

- **Aquí no hay saldos ni premios**, y no debe haberlos.
- Los recibos cambian exigiendo la versión leída: es lo que impide que un anuncio desbloquee dos partidas.
- Una `key` nueva necesita una migración, porque la lista está en la restricción de la tabla. Una modalidad puede no necesitarla: Ascensión guarda lo suyo aparte y Archivo Vivo reutiliza `ad:practice`.

**Archivo Vivo** guarda aquí su partida, en una sola fila `ad:practice` por jugador:

- `scope` es `archivo-vivo-publico` o `archivo-vivo-preview`.
- `day` es siempre `1970-01-01`: es un valor técnico, para poder recuperar la partida otro día. Las fechas de verdad van dentro, en `state.initialDay` y `state.ad.date`.
- `state.seen` son las fotos ya salidas: vuelve a empezar cada día y cuando no quedan bastantes para otra partida. `state.known`, todas las que esa persona ha visto: sirve para sacar primero las nuevas. En las filas que no lo tienen se completa solo.

## Salón

`lib/casino.mjs` y `lib/casino-store.mjs`.

**`casino_rooms`**: una fila por `scope`, con `version` y `state`: quién está, las mesas con su mano en curso ([0117](../decisiones/0117-salon-mesas-a-pantalla-completa-y-holdem.md)), los saldos ficticios de cada cuenta y los 40 últimos mensajes del chat ([0122](../decisiones/0122-salon-gestos-correr-saltar-y-chat.md)).

- Repartir, cobrar y pagar una mano se guardan **en una sola escritura** con la versión leída. Es lo que evita cobrar dos veces.
- El saldo del Salón es de mentira y no tiene nada que ver con los faradios de `ledger`.
- A cada jugador se le devuelve solo su mano hasta el resultado.
- Al borrar una cuenta, su saldo solo se queda, con un alias, si aún hay una mano repartida que lo necesita.

# Base de datos: ligas, circuito, amigos, comunidad y lobby

Vuelve al [índice](../base-de-datos.md). Todas las tablas tienen RLS y ningún permiso para `anon` ni `authenticated`.

## Ligas de amigos

[0031](../decisiones/0031-ligas-de-amigos.md), `lib/ligas.mjs`. La clasificación sale de [`daily_results`](contenido.md#daily_results).

**`leagues`**: `id`, `code` (único, 6 caracteres `A-Z2-9`, para `?liga=CÓDIGO`), `name` (1 a 24) y `created_at`. Una liga creada esta semana no tiene resumen de la anterior.

**`league_members`**: clave primaria `(league_id, player_hash)`. Se borra en cascada con la liga.

| Columna | Qué es |
| --- | --- |
| `name` | Apodo, de 1 a 16 caracteres. |
| `avatar` | Solo los identificadores de las piezas y el de la medalla destacada (`badge`). |
| `joined_at` | Quien entra después de una semana no cuenta en ella. |

- **Máximo 15 miembros.** El servidor lo mira antes, pero quien lo garantiza es el disparador `league_members_limit`: bloquea la fila de la liga y falla con `liga_llena`. Hace falta cuando dos personas entran a la vez.
- Cuando sale el último miembro, el servidor borra la liga.

## Circuito de amigos

[0038](../decisiones/0038-circuito-de-amigos.md), `lib/referidos.mjs`.

**`referral_codes`**: una fila por jugador, con su `code` único (va en `?de=CÓDIGO`), su `name` y su `avatar`.

**`referrals`**: quién invitó a quién.

| Columna | Reglas | Qué es |
| --- | --- | --- |
| `invitee_hash` | clave primaria | Un invitado tiene un único padrino. |
| `inviter_hash` | distinto del invitado | Quien invita. |
| `linked_at` | | Cuándo abrió el enlace. |
| `connected_at` | vacío hasta conectarse | Cuándo se comprobó que ya tenía cuenta y 3 retos del día en sus primeros 14 días. Puede ser después de esos 14 días, si la cuenta llega más tarde. Los retos salen de `daily_results`. |
| `welcome_claimed`, `invitee_claimed`, `inviter_claimed` | por defecto `false` | Premios ya cobrados. |

**No se puede romper:** cobrar es cambiar `*_claimed` a `true` **con la condición de que siga en `false`**. Si no vuelve ninguna fila, ya estaba cobrado. Así un premio se da una sola vez aunque lleguen dos peticiones juntas.

## Amigos y mensajes

[0135](../decisiones/0135-amigos-buscar-online-chat-y-retos.md), `lib/social.mjs` y `lib/social-store.mjs`. `scope` (`publico` o `preview`) separa la web publicada de las Preview, que comparten base de datos.

**`social_profiles`**: clave primaria `(scope, player_hash)`.

| Columna | Qué es |
| --- | --- |
| `name` | Apodo, de 1 a 24 caracteres. |
| `invite` | Código del enlace de amistad. Único por `scope`. |
| `seen_at`, `played_at` | Última presencia y última señal de juego. |
| `show_activity` | Si deja ver su actividad. |
| `look` | Aspecto del avatar para la lista de amigos. Puede estar vacío. Se guarda solo cuando cambia. |

**`social_contacts`**: una fila por pareja.

| Columna | Qué es |
| --- | --- |
| `first_player`, `second_player` | La pareja, siempre en el mismo orden (`first_player` menor). Única por `scope`. Se borra en cascada con cualquiera de los dos perfiles. |
| `messages` | Hasta 60 mensajes. Un reto es un mensaje con `kind: 'reto'`, `game` y `code`. |
| `version` | Sube con cada escritura. Se guarda exigiendo la leída. |
| `blocked_by` | Quién bloqueó esta relación, si alguien lo hizo. |
| `requested_by` | Quién pidió la amistad buscando el apodo. |

**No se puede romper:** mientras `requested_by` no esté vacío, la fila es una **solicitud**: no cuenta como amistad ni permite chatear. Aceptarla lo vacía; rechazarla o cancelarla borra la fila. Toda consulta nueva de amigos tiene que filtrar por `requested_by` y `blocked_by`.

Permisos de `service_role`: leer, insertar y actualizar en las dos; borrar, solo en `social_contacts`.

El bloqueo general entre jugadores está en [`player_blocks`](cuentas-y-moderacion.md#player_blocks).

## Preguntas de la comunidad

[0052](../decisiones/0052-preguntas-de-la-comunidad.md), `lib/comunidad.mjs`.

**`community_proposals`**

| Columna | Reglas | Qué es |
| --- | --- | --- |
| `round` | fecha | El lunes en que se publican las ganadoras. Cambia si ese lunes falla: pasa a la ronda abierta. |
| `player_hash` | | Autor. **No se enseña nunca.** |
| `name`, `avatar` | apodo de 1 a 16 | Con lo que sale la pregunta. |
| `title`, `unit`, `note` | 10 a 160, 1 a 24 y hasta 280 | La pregunta, su unidad y una aclaración opcional. |
| `votes` | 0 o más | |
| `status` | `abierta`, `publicada` o `descartada` | Para quitar una a mano antes de que se resuelva la ronda: `descartada`. |
| `question_id` | | La pregunta publicada, si salió. |

**`community_votes`**: clave primaria `(proposal_id, player_hash)`, un voto por jugador y propuesta. Se borra en cascada con la propuesta.

- `community_propose(...)`: cobra e inserta. La misma pregunta y unidad del mismo jugador en la ronda no se cobra otra vez. Errores: `limite` (tres por jugador), `lleno` (300 en la ronda) o `saldo`.
- `community_vote(...)`: errores `no-existe`, `cerrada`, `propia`, `repetido` o `saldo`.

Las dos cobran y apuntan en [`ledger`](economia.md#ledger) en la misma operación. **Cobrar aparte dejaría gastar el mismo saldo dos veces.**

- `community_carry(p_today, p_round)`: pasa a la ronda abierta las `abierta` con votos de un lunes pasado que no publicó ninguna.
- Disparador `community_author_follows`: un cambio de `name` o `avatar` en una publicada llega al autor de su pregunta.

Que una pregunta gane no la publica sola: la resuelve la generación diaria con [`save_generated_day`](contenido.md#days), que hoy está sin encender (ver [Jornadas generadas](../base-de-datos.md#tareas-programadas)).

## Lobby

**Las tablas `lobby_presence` y `lobby_events` no existen, y su migración `20261126120000_lobby` no se va a aplicar.** El lobby en 3D se retiró de la portada porque en el móvil no se entendía ([0124](../decisiones/0124-lobby-publico-al-entrar.md)), y con él el chat público ([0128](../decisiones/0128-chat-del-lobby-en-todos-los-juegos.md)).

Hoy `dist/index.html` no carga `dist/lobby.js`, así que nadie llama a `/api/lobby`. La ruta sigue en el servidor y responde 503. `dist/chat-dock.js` sí se carga, pero sin el lobby no enseña nada.

`account_erase` y `report_resolve` miran si esas tablas existen antes de tocarlas: no hay que quitar nada.

Si algún día se recupera el lobby, lo que hay que saber del diseño está en el propio archivo SQL. Lo principal:

- Cada jugador escribe solo su fila. **No hay ninguna fila compartida**, al revés que en el Salón: con 20 jugadores, los latidos chocarían.
- Los límites de envío dependen de la columna `slot` y de su índice único. Leer los mensajes recientes y después insertar no sirve, porque dos peticiones a la vez leen lo mismo.
- Antes de aplicarla hay que decidir otra vez qué se hace con el chat entre desconocidos.

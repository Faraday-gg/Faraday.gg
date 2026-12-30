# Base de datos (Supabase)

- **Estado:** **todo el contenido está en Supabase** (36 jornadas, 108 preguntas y 21 imágenes) y la API lo lee de ahí, siempre en Vercel y en local si se configuran las variables de entorno (ver [Uso desde la app](#uso-desde-la-app))
- **Última actualización:** 2026-12-30: **aplicadas** `20261126120100_amigos_aspecto`, `20261230130000_avisos` y `20261231100000_compras_de_apple`, y creado el secreto `cron_secret` en Vault. Antes: 2026-11-27. La migración del Lobby público, todavía sin aplicar, gana la columna `slot` y el índice único `lobby_events_slot_idx` de `lobby_events`, que hacen cumplir los límites de envío del chat y de las invitaciones aunque las peticiones lleguen en paralelo (ver [Lobby público](#lobby-público-migración-20261126120000_lobby-pendiente-de-aplicar)). Antes: 2026-11-26. Se escriben las migraciones del Lobby público (`20261126120000_lobby`) y del avatar de los amigos (`20261126120100_amigos_aspecto`), **pendientes de aplicar**: el servidor funciona sin ellas (`/api/lobby` responde 503 y la lista de amigos sale sin aspecto). Antes: 2026-11-19. Álvaro autoriza expresamente aplicar las cinco migraciones de Traza y anuncios: **aplicadas** en el proyecto compartido. Catálogo, RLS, permisos y API de preprod comprobados. Archivos renombrados con las versiones registradas por Supabase; correspondencias en el historial.
- **Última actualización histórica:** 2026-11-19, migración de Ascensión **aplicada** con autorización expresa de Álvaro como `20261119055720_ascension`. Se verifican RLS y permisos exclusivos de servidor. Antes: 2026-11-17, se preparan las migraciones de Traza la tendencia, pendientes de aplicar. Ese mismo día Luis pidió aplicar la migración de las clasificatorias: **aplicada** como `20261116231953_rangos` (el archivo se llamaba `20261112200000_rangos`). Antes: 2026-11-15, Luis pidió aplicar la migración de las ediciones de colección: **aplicada** como `20261115171046_ediciones` (el archivo se llamaba `20261115171046_ediciones`). Antes: 2026-11-15, Luis pidió aplicar las cuatro migraciones de la economía en el servidor: **aplicadas** como `20261115162316_preguntas_comunidad`, `20261115162701_libro_contable`, `20261115162719_experiencia_y_misiones` y `20261115162737_inventario` (los archivos se llamaban `20261115162316`, `20261115162701`, `20261115162719` y `20261115162737`, y se renombraron con la versión que registró Supabase). Antes: 2026-11-12, Luis pidió aplicar la migración del Circuito de amigos: **aplicada** como `20261112140721_referidos` (el archivo se llamaba `20261112180000_referidos` y se renombró con la versión que registró Supabase). Antes: 2026-11-12, Luis pidió aplicar las migraciones de los duelos (`20261112005952_duelos`) y de las ligas de amigos (`20261112010003_ligas`, rama `feat/ligas-amigos`): **aplicadas**. Sus archivos se renombraron con la versión que registró Supabase (antes `20261111120000_duelos` y `20261112120000_ligas`). Antes: 2026-11-11, duelos 1 vs 1 (rama `feat/duelos-1vs1`). Antes: 2026-11-10, generación diaria con OpenAI (PR #27, rama `feat/jornada-diaria-ia`): migración `20261110120000_jornadas_generadas` escrita y **sin aplicar** (ver [pasos para activarla](mejoras/activar-jornada-diaria.md)). Supabase tiene además aplicada `20261111125432_nombres_de_usuario` (tabla `usernames`), cuyo archivo no está en esta rama: viene de otra rama aún sin fusionar
- **Proyecto:** `Faraday Game` (`umiqvlccxxafvafroxii`), un solo entorno `main` (ver [decisión 0001](decisiones/0001-supabase-un-solo-entorno.md))

Este documento describe **cómo está la base de datos ahora mismo**. Se actualiza en la misma PR que cada migración nueva (la skill `/sincronizar` lo comprueba). Si algo de aquí no coincide con Supabase, manda Supabase y hay que corregir este archivo.

## Resumen

```text
days (1) ──< questions (3 por día) ──< answers (1 por pregunta y jugador anónimo)
```

| Tabla | Sustituye a | Para qué |
| --- | --- | --- |
| `public.days` | `runtime/days/*.json`, las jornadas de `content/archivo/` y las de `dist/questions.json` | Jornadas publicadas, una por fecha. |
| `public.questions` | Las preguntas de `content/archivo/`, `dist/questions.json` y `content-engine.mjs` | Preguntas de cada jornada con su cifra de referencia. |
| `public.answers` | `runtime/answers.json` | Estimaciones anónimas de los jugadores. |
| `public.daily_scores(fecha)` | El cálculo de `POST /api/daily-scores` | Puntuación de cada jugador que completó la jornada. |
| Storage, almacén `imagenes` | `dist/assets/` | Fotografías de las preguntas, públicas por URL. |
| `public.duels` | La memoria del servidor local | Duelos 1 vs 1: una fila por duelo con su estado completo. |
| `public.leagues`, `public.league_members`, `public.daily_results` | `runtime/ligas.json` del servidor local | Ligas de amigos: las ligas, sus miembros (máximo 15) y la distancia media del reto diario jugado el mismo día. |
| `public.referral_codes`, `public.referrals` | `runtime/referidos.json` del servidor local | Circuito de amigos (referidos): el código de cada jugador y quién invitó a quién, con los premios ya cobrados. |
| `public.ranks` | `runtime/rangos.json` del servidor local | Clasificatorias de los duelos: valoración, partidas y colchón de cada jugador. |
| `public.reports`, `public.player_blocks`, `public.sanctions`, `public.sanction_marks` | `runtime/moderacion.json` del servidor local | Denuncias, bloqueos entre jugadores, quién no puede escribir y huellas de cuentas sancionadas que se borraron. |
| `public.avisos_preferencias`, `public.avisos_aparatos`, `public.avisos_enviados` | `runtime/avisos.json` del servidor local | Avisos push: qué ha encendido cada jugador, en qué aparatos y cuántos ha recibido. |

### Qué está en Supabase y qué no

| Dato | Dónde vive | Por qué |
| --- | --- | --- |
| Jornadas y preguntas (texto, cifra, fuentes, supuestos, razonamiento, créditos) | **Supabase** (`days`, `questions.content`) | La API las lee de ahí. |
| Fotografías | **Supabase Storage** (`imagenes`) | `content.image.src` apunta a su URL pública. |
| Respuestas anónimas | **Supabase** (`answers`) | |
| Origen editorial del contenido | Repositorio: `dist/questions.json`, `content-engine.mjs`, `research/` | Se revisa por PR y Vercel lo publica al desplegar producción. |
| Copia de respaldo de la web | Repositorio: `dist/questions.js` y `dist/assets/` | La web la usa solo si la API no responde. |
| Progreso, notas e historial de cada jugador | Navegador (`localStorage`) | El progreso se recupera desde `answers` (cookie del jugador o cuenta); las notas y el historial solo están en el navegador. |
| Ascensión | `ascension_runs` | Partida diaria y prácticas por jugador, fecha y entorno; copia privada del banco, reloj, versión y clasificación. |
| Lobby público | `lobby_presence`, `lobby_events` | Quién está en cada lobby y el chat y las señales (retos, amistad) de los últimos minutos. Datos efímeros; migración **pendiente de aplicar**. |
| Continuación con anuncios | `continuation_states` | Recibos por modo/día y retos extra; acceso privado de servidor. Migración aplicada. |
| Traza la tendencia | `trend_answers`, `trend_traces`, `trend_replays` | Trazos diarios por ronda y consulta paginada de trazos ajenos por entorno. Migraciones aplicadas el 19 de noviembre de 2026. |
| Cuentas (inicio de sesión opcional) | **Supabase Auth** (`auth.users`) | Correo y, con Google, nombre. `app_metadata.jugador` guarda el UUID del jugador enlazado a la cuenta ([decisión 0022](decisiones/0022-inicio-de-sesion-desde-el-servidor.md)). Sin tablas ni migraciones propias. |
| HTML, CSS y JavaScript de la web | Repositorio y Vercel | Es código, no datos. |

## Tablas

### `public.days`

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `id` | `date` | clave primaria | Fecha de la jornada en `Europe/Madrid`. Equivale a `day.id` de la app. |
| `name` | `text` | obligatorio | Día de la semana mostrado («Lunes»). |
| `theme` | `text` | por defecto `''` | Lema del día. |
| `source` | `text` | `piloto`, `banco-editorial` o `ia` (`ia`, desde la migración `20261110120000`, aún sin aplicar) | Origen: `piloto` para las jornadas escritas a mano (`content/archivo/` y `dist/questions.json`), `banco-editorial` para las de `content-engine.mjs` e `ia` para las generadas cada noche con OpenAI (`lib/generar.mjs`, [decisión 0017](decisiones/0017-jornada-diaria-generada-con-openai.md)). El archivo usa `piloto` para no cambiar la restricción de la tabla. |
| `created_at` | `timestamptz` | por defecto `now()` | |

### `public.questions`

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `id` | `text` | clave primaria | Mismo id que en la app (`piloto-v2-1`, `daily-v1-0-0-xxxxxxxx`). Una pregunta revisada lleva id nuevo, para no mezclar respuestas de versiones distintas. |
| `day_id` | `date` | → `days.id`, no se puede borrar un día con preguntas | |
| `position` | `smallint` | 1 a 3; única por día | Orden dentro de la jornada. |
| `revision` | `integer` | por defecto 1 | |
| `title` | `text` | obligatorio | |
| `unit` | `text` | obligatorio | |
| `answer` | `double precision` | > 0 | Cifra de referencia para puntuar. |
| `content` | `jsonb` | obligatorio | Objeto completo que usa la interfaz: fuentes, imagen y licencia, supuestos, razonamiento. |
| `created_at` | `timestamptz` | por defecto `now()` | |

### `public.answers`

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `id` | `bigint` | identidad | |
| `question_id` | `text` | → `questions.id` | |
| `player_hash` | `text` | 64 caracteres hexadecimales | SHA-256 del UUID anónimo del navegador, igual que hoy en el servidor. **Nunca se guarda el UUID.** |
| `guess` | `double precision` | > 0 y ≤ 1e30 | Misma validación que `POST /api/answers`. |
| `created_at` | `timestamptz` | por defecto `now()` | |

Única por `(question_id, player_hash)`: un jugador anónimo responde una sola vez a cada pregunta. Si vuelve a enviar la misma cifra, el servidor debe tratarlo como éxito; si envía otra distinta, como el actual `409 Ya has respondido esta pregunta`.

### `public.duels` (migración `20261112005952_duelos`, aplicada el 2026-11-12)

Una fila por duelo 1 vs 1 ([decisión 0023](decisiones/0023-duelos-1vs1.md)). No tiene relación con las demás tablas: las preguntas se guardan por su id dentro de `state`.

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `id` | `uuid` | clave primaria | Lo genera el servidor. |
| `code` | `text` | único, 6 caracteres `A-Z2-9` | Código para invitar a un amigo. |
| `status` | `text` | `waiting`, `playing` o `finished` | Copia de `state.status`, para buscar. |
| `public` | `boolean` | por defecto `false` | `true` = partida rápida: cualquiera puede emparejarse mientras espera. |
| `state` | `jsonb` | obligatorio | El duelo completo tal y como lo usa `lib/duelos.mjs`: jugadores (SHA-256 del UUID anónimo, apodo, avatar, nivel, vida y nivel de apuesta `bet`, [decisión 0044](decisiones/0044-apuestas-en-duelos.md), sin migración), ids de las preguntas y rondas con las respuestas, puntos y horas límite. Desde la [decisión 0040](decisiones/0040-chat-en-los-duelos.md), también `chat` (los 40 últimos mensajes: quién, tipo, clave o texto y hora) y `chatSeq`. |
| `version` | `integer` | por defecto 1 | Control de concurrencia: el servidor solo actualiza la fila si la versión es la que leyó (`PATCH ...?id=eq.X&version=eq.N`). |
| `created_at`, `updated_at` | `timestamptz` | por defecto `now()` | `updated_at` lo pone el servidor en cada escritura; en un duelo en espera indica que su creador sigue conectado. |

Índice parcial `duels_waiting_idx` sobre `created_at` para los duelos públicos en espera. RLS activado sin políticas y sin permisos para `anon` ni `authenticated`, como el resto. Las filas no se borran (ver [mejoras](mejoras/README.md)). Contiene apodos escritos por los jugadores, pero ningún dato que los identifique.

### Ligas de amigos (migración `20261112010003_ligas`, aplicada el 2026-11-12)

[Decisión 0031](decisiones/0031-ligas-de-amigos.md), `lib/ligas.mjs`.

```text
leagues (1) ──< league_members (máx. 15)        daily_results (1 por jugador y día)
```

**`public.leagues`**

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `id` | `uuid` | clave primaria | Lo genera el servidor. |
| `code` | `text` | único, 6 caracteres `A-Z2-9` | Código para invitar (`?liga=CÓDIGO`). |
| `name` | `text` | 1 a 24 caracteres | Lo escribe quien crea la liga; el servidor lo limpia de HTML. |
| `created_at` | `timestamptz` | por defecto `now()` | Una liga creada esta semana no tiene resumen de la anterior. |

**`public.league_members`**

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `league_id` | `uuid` | → `leagues.id`, se borra en cascada | |
| `player_hash` | `text` | 64 caracteres hexadecimales | SHA-256 del UUID anónimo (o del jugador enlazado a la cuenta). |
| `name` | `text` | 1 a 16 caracteres | Apodo, limpio de HTML. |
| `avatar` | `jsonb` | por defecto `{}` | Solo los identificadores de las piezas del avatar, como en los duelos, y el de la medalla destacada (`badge`, decisión 0035). |
| `joined_at` | `timestamptz` | por defecto `now()` | Quien entra después de una semana no cuenta en ella. |

Clave primaria `(league_id, player_hash)` e índice `league_members_player_idx` por `player_hash` («Tus ligas»). El disparador `league_members_limit` impide pasar de 15 miembros: bloquea la fila de la liga y, si ya hay 15, falla con `liga_llena`. El servidor lo comprueba antes, así que el disparador solo actúa si dos personas entran a la vez. Cuando sale el último miembro, el servidor borra la liga.

**`public.daily_results`**

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `player_hash` | `text` | 64 caracteres hexadecimales | |
| `day` | `date` | | Fecha de la jornada en `Europe/Madrid`. |
| `score` | `double precision` | ≥ 1 | Distancia media del día (1 = exacto), calculada por el servidor a partir de `answers`. |
| `created_at` | `timestamptz` | por defecto `now()` | |

Clave primaria `(player_hash, day)`: vale la primera. El servidor solo inserta cuando el jugador completa las tres preguntas **el mismo día de la jornada** en hora de Madrid (o empezó antes de medianoche y acaba en los 10 minutos siguientes: lo sabe por `answers.created_at`; en local, por `runtime/answers-horas.json`); lo jugado desde el archivo no se apunta. Se guarda para todos los jugadores, estén o no en una liga, para que quien se une a mitad de semana no pierda los días que ya jugó.

Las tres tablas tienen RLS activado sin políticas y sin permisos para `anon` ni `authenticated`, como el resto. Contienen apodos escritos por los jugadores, pero ningún dato que los identifique.

### Circuito de amigos (migración `20261112140721_referidos`)

[Decisión 0038](decisiones/0038-circuito-de-amigos.md), `lib/referidos.mjs`.

**`public.referral_codes`**

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `player_hash` | `text` | clave primaria, 64 caracteres hexadecimales | SHA-256 del UUID anónimo. |
| `code` | `text` | único, `^[A-Z2-9]{6}$` | Va en los enlaces como `?de=CÓDIGO`. |
| `name` | `text` | 1 a 16 caracteres | Apodo que ven sus amigos. |
| `avatar` | `jsonb` | por defecto `{}` | Piezas del avatar. |
| `created_at` | `timestamptz` | por defecto `now()` | |

**`public.referrals`**

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `invitee_hash` | `text` | clave primaria | Un invitado tiene un único padrino. |
| `inviter_hash` | `text` | distinto de `invitee_hash` | Índice `referrals_inviter_idx`. |
| `linked_at` | `timestamptz` | por defecto `now()` | Cuándo abrió el enlace. |
| `connected_at` | `timestamptz` | nulo hasta conectarse | Cuándo cumplió 3 retos del día en sus primeros 14 días (`daily_results`). |
| `welcome_claimed`, `invitee_claimed`, `inviter_claimed` | `boolean` | por defecto `false` | Premios ya cobrados: bienvenida del invitado, faradios del invitado al conectarse y premio de quien invita. |

Cobrar es un `PATCH` con `*_claimed = eq.false` que devuelve la fila: si no la devuelve, ya estaba cobrado. Así un premio solo se entrega una vez aunque lleguen dos peticiones a la vez.

RLS activado sin políticas y sin permisos para `anon` ni `authenticated`, como el resto.

### Clasificatorias (migración `20261116231953_rangos`, aplicada el 2026-11-17)

[Decisión 0043](decisiones/0043-clasificatorias-y-rangos.md), `lib/rangos.mjs`. Si la tabla no respondiera, la opción «Clasificatoria» respondería 503 («Las clasificatorias no están disponibles ahora mismo») y los duelos normales seguirían funcionando.

**`public.ranks`**

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `player_hash` | `text` | clave primaria, 64 caracteres hexadecimales | SHA-256 del UUID anónimo. |
| `rating` | `integer` | ≥ 0, por defecto 300 | 100 por división desde Bronce III (0). Desde 2100, Científico. |
| `games`, `wins`, `losses`, `draws` | `integer` | ≥ 0 | Las 5 primeras partidas son de posicionamiento. |
| `shield` | `integer` | 0 a 10 | Partidas de colchón que quedan tras subir de división. |
| `peak` | `integer` | ≥ 0 | La valoración más alta alcanzada. |
| `seen` | `jsonb` | por defecto `{}` | Últimos 30 duelos apuntados (id → resultado): un duelo no cuenta dos veces. |
| `name`, `avatar` | `text`, `jsonb` | apodo de hasta 16 | Para la clasificación de la cumbre (Científico). |
| `version` | `integer` | por defecto 1 | Concurrencia optimista, como en `duels`. |
| `updated_at` | `timestamptz` | por defecto `now()` | |

Índice parcial `ranks_rating_idx` (`rating desc`, solo `rating >= 2100`) para la cumbre. RLS activado sin políticas y sin permisos para `anon` ni `authenticated`, como el resto. Los duelos clasificatorios no necesitan columnas nuevas en `duels`: el modo, la valoración de cada jugador al empezar y el resultado van en `state` (`mode`, `players[].rank`, `rankResult`, `rankSettled`).

### Preguntas de la comunidad y progreso en la cuenta (migración `20261115162316_preguntas_comunidad`, aplicada el 2026-11-15)

[Decisión 0052](decisiones/0052-preguntas-de-la-comunidad.md), `lib/comunidad.mjs`. 

**`public.player_progress`**: el progreso de los jugadores con cuenta.

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `player_hash` | `text` | clave primaria, 64 caracteres hexadecimales | SHA-256 del jugador de la cuenta. |
| `state` | `jsonb` | por defecto `{}` | El progreso de `dist/progress.js` (nivel, avatar, misiones, cofres, medallas…) sin los faradios. Desde la [decisión 0154](decisiones/0154-que-se-guarda-al-crear-la-cuenta.md) lleva también `nick` (el apodo, ya filtrado) y `duelo` (victorias, empates, derrotas y rachas). Desde la [decisión 0155](decisiones/0155-varios-dispositivos-se-suman.md), `rev` es la versión del último guardado. |
| `coins` | `integer` | ≥ 0 | Saldo de faradios. Manda el servidor. |
| `gain_day`, `gained` | `date`, `integer` | | Faradios ganados en el navegador y aceptados ese día (tope diario). Desde la [decisión 0065](decisiones/0065-cierre-de-la-economia-en-el-servidor.md) el tope es 0: el navegador ya no suma ganancias. |
| `updated_at` | `timestamptz` | por defecto `now()` | |

**`public.community_proposals`**: preguntas propuestas.

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `id` | `uuid` | clave primaria | |
| `round` | `date` | | Lunes en que se publican las ganadoras de la ronda. |
| `player_hash` | `text` | 64 caracteres hexadecimales | Autor. No se enseña nunca. |
| `name`, `avatar` | `text`, `jsonb` | apodo de 1 a 16 | Con lo que sale la pregunta. |
| `title`, `unit`, `note` | `text` | 10–160, 1–24 y ≤ 280 caracteres | La pregunta, su unidad y una aclaración opcional. |
| `votes` | `integer` | ≥ 0 | |
| `status` | `text` | `abierta`, `publicada` o `descartada` | Para retirar una a mano antes del domingo: `descartada`. |
| `question_id` | `text` | | Id de la pregunta publicada (`comunidad-AAAA-MM-DD-n`). |
| `created_at` | `timestamptz` | por defecto `now()` | |

**`public.community_votes`**: un voto por jugador y propuesta (clave primaria `proposal_id, player_hash`; se borra en cascada con la propuesta).

Funciones (sin permisos para `anon` ni `authenticated`; se llaman por `/rest/v1/rpc/` con la clave secreta):

- `progress_save(p_player, p_state, p_delta, p_day, p_daily_cap, p_first_cap)`: guarda el progreso y suma `p_delta` al saldo, con tope diario para lo que se gana. Devuelve el saldo. Sigue en la base de datos sin uso: el servidor llama a la de siete parámetros (`p_moves`) de la migración del libro contable.
- `progress_credit(p_player, p_amount)`: suma faradios (premio al autor). Devuelve el saldo. Sigue en la base de datos sin uso: la sustituye `wallet_move`.
- `community_propose(...)` y `community_vote(...)`: comprueban las reglas, cobran del saldo e insertan, todo en la misma transacción. Devuelven `{coins}` o `{error}`.

RLS activado sin políticas y sin permisos para `anon` ni `authenticated`, como el resto.

### Libro contable de faradios (migración `20261115162701_libro_contable`, aplicada el 2026-11-15)

[Decisión 0057](decisiones/0057-libro-contable-de-faradios.md), `lib/comunidad.mjs`. Va después de `20261115162316_preguntas_comunidad`, porque usa `player_progress`. **Se aplicó sin borrar nada**: las funciones antiguas `progress_credit(text, integer)` y `progress_save` de seis parámetros siguen en la base de datos, sin uso y sin permisos; la `progress_save` nueva tiene siete parámetros, con `p_moves` obligatorio.

**`public.ledger`**: un apunte por cada cambio de saldo. No se modifica ni se borra; el saldo (`player_progress.coins`) es la suma de los apuntes del jugador.

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `id` | `bigint` | identidad | Orden de los apuntes. |
| `player_hash` | `text` | 64 caracteres hexadecimales | |
| `amount` | `integer` | distinto de 0 | Positivo: faradios emitidos. Negativo: gastados. |
| `reason` | `text` | `^[a-z0-9-]{1,32}$` | Motivo. Del navegador: `bienvenida`, `reto`, `archivo`, `duelos`, `nivel`, `misiones`, `cofres`, `cofres-compra`, `tienda`, `pistas`, `apuestas`, `referidos`, `otros`, `sin-desglose`, `tope` y `saldo-inicial`. Del servidor: `comunidad-proponer`, `comunidad-votar` y `comunidad-autor`. |
| `source` | `text` | `servidor` o `navegador` | Quién calculó el movimiento. Lo del navegador es una declaración, no una prueba. |
| `ref` | `text` | opcional | Lo que originó el apunte (id de la propuesta). Índice único `ledger_once` por `(player_hash, reason, ref)` cuando hay referencia: no se apunta dos veces. |
| `balance` | `integer` | | Saldo tras el apunte. |
| `day` | `date` | por defecto, hoy en `Europe/Madrid` | |
| `created_at` | `timestamptz` | por defecto `now()` | |

Índices `ledger_player` (`player_hash, id desc`) y `ledger_day` (`day, reason`).

**`public.ledger_daily`** (vista): por día, motivo y origen, los faradios emitidos (`emitted`), los gastados (`spent`), cuántos jugadores (`players`) y cuántos apuntes (`moves`). Para medir la economía: `select * from ledger_daily where day >= current_date - 7 order by day, emitted desc;`.

Funciones (sin permisos para `anon` ni `authenticated`):

- Desde la [decisión 0058](decisiones/0058-premios-del-reto-en-el-servidor.md), el servidor apunta también los motivos `reto` y `archivo` (con la fecha de la jornada en `ref`), que el navegador ya no puede declarar. No cambia el esquema. Desde la [decisión 0059](decisiones/0059-premios-de-los-duelos-en-el-servidor.md), también `duelos` y `duelos-bot` (con el id del duelo en `ref`); el tope diario de duelos se cuenta con esos apuntes. Desde la [decisión 0060](decisiones/0060-apuestas-en-bote.md), también `apuesta` (negativo, al empezar el duelo), `apuesta-premio` y `apuesta-devuelta`, con el id del duelo en `ref`.
- `wallet_move(p_player, p_amount, p_reason, p_ref)`: mueve faradios desde el servidor y lo apunta. Devuelve `{coins}`; `{coins, repeated}` si ese motivo y referencia ya estaban apuntados, sin volver a mover nada; o `{error: 'saldo', coins}` si no llega para cobrar. Sustituye a `progress_credit`, que no se ha borrado.
- `progress_save(..., p_moves)`: como antes, y además apunta el desglose `{"motivo": cantidad}`. La primera subida se apunta como `saldo-inicial`; lo que el tope o el saldo mínimo recortan, como `tope`. Con la migración `20261230120000_guardado_con_version`, si lo guardado tiene otra versión (`state.rev`) solo mueve el saldo y no pisa el progreso.
- `community_propose(...)` y `community_vote(...)`: como antes, y apuntan lo cobrado con la propuesta como referencia.

RLS activado sin políticas y sin permisos para `anon` ni `authenticated`, como el resto.

### Experiencia y misiones (migración `20261115162719_experiencia_y_misiones`, aplicada el 2026-11-15)

[Decisión 0061](decisiones/0061-experiencia-y-misiones-en-el-servidor.md), `lib/misiones.mjs`. Va después de `20261115162701_libro_contable`. Añade tres columnas a `public.player_progress`:

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `xp` | `integer` | ≥ 0, por defecto 0 | Experiencia que lleva el servidor. De ella salen el nivel y su premio (apunte `nivel`, referencia `nivel-N`). La de `state` es la que pinta el navegador. |
| `stats` | `jsonb` | por defecto `{}` | Desde la [decisión 0063](decisiones/0063-cofres-en-el-servidor.md), también los cofres sin abrir (`chests`), la batería (`charge`), la racha (`streak`), la cuenta de mala suerte (`pity`), los cofres abiertos (`opened`) y, desde la [decisión 0064](decisiones/0064-premios-del-circuito-en-el-servidor.md), si ya se dio el cofre Tormenta del Circuito (`storm`) y los días de corriente compartida ya cargados (`current`). Contadores de las misiones del día y de la semana (`day`, `week`: clave, contadores y misiones recogidas), racha y duelos del día (`duel`) las últimas preguntas contadas (`seen`) y lo que ya se cobró y no se repite (`done`: todas las jornadas en `days`, y en `duels` los duelos de los últimos 30 días, con su fecha; uno más antiguo ya no da experiencia). Vacío hasta la primera vez; entonces `xp` parte de la experiencia declarada en `state`, con tope. |
| `stats_version` | `integer` | por defecto 0 | Concurrencia optimista, como en `duels`: el servidor guarda con `PATCH …?stats_version=eq.<leída>`. |

Desde la [decisión 0095](decisiones/0095-plus-y-premios-de-traza.md), `stats.traza` conserva `{day, score, chest}` de la última diaria premiada y `stats.trazaChestWeek`, el lunes de la semana del último cofre de precisión. `ledger` registra el motivo `traza` con referencia igual a la fecha de Madrid. Los premios comparten el tope diario existente; no cambia el esquema.

Desde la [decisión 0133](decisiones/0133-pase-de-batalla-de-misiones.md), `stats.pass` guarda el pase de batalla de la temporada en curso: `{s, pp, free, plus, d, w, c, chains}` (temporada, puntos, niveles recogidos en cada pista, contadores del día y de la semana con sus misiones Plus recogidas, contadores de la temporada y pasos recogidos de cada hito) y `stats.passOld` la lista de los de temporadas acabadas con premios por recoger (sin `d` ni `w`, [decisión 0167](decisiones/0167-temporada-2-y-plus-sin-faradios.md)). El servidor apunta en `ledger` el motivo `pase` (referencia `<temporada>:<pista>:<nivel>`, `<temporada>:<hito>:<paso>` o `<día o lunes>:<misión>`). No cambia el esquema.

Desde la [decisión 0150](decisiones/0150-guia-con-recompensas.md), `stats.guia` guarda la guía de la web: `{paid, before, chest}` (capítulos cobrados, los que ya había cobrado sin cuenta antes de la primera subida y si ya tiene el cofre final). El servidor apunta en `ledger` el motivo `guia`, con el capítulo como referencia y fuera del tope diario. No cambia el esquema.

Desde la [decisión 0154](decisiones/0154-que-se-guarda-al-crear-la-cuenta.md), `stats` guarda qué hubo antes de la cuenta: `since` (el día en que empezó, de la 0065), `at` (el momento exacto) y `counted` (`{days, answers}`: jornadas completas y respuestas sueltas que ya entraron en lo que trajo). Nada de eso se paga otra vez. No cambia el esquema.

Desde la [decisión 0158](decisiones/0158-repetir-no-cobra-dos-veces.md), `stats.ops` guarda las 20 últimas operaciones repetibles (`[referencia del navegador, lo que se contestó]`) y `stats.welcome` que ya se dio el cofre de bienvenida a una cuenta nueva abierta donde otra cerró sesión; sus 100 ≈ van al `ledger` con motivo `bienvenida` y referencia `alta`. No cambia el esquema.

Desde la [decisión 0069](decisiones/0069-protector-de-racha-y-cambio-de-mision.md), `stats` guarda también los días de racha protegidos (`shields`, los diez últimos) y las misiones cambiadas de cada periodo (`day.swap` y `week.swap`: `{la que tocaba: la nueva}`). Desde el 2026-12-26, también cuántas veces se ha reciclado o fundido cada pieza (`gone`: `{hueco:id: veces}`, nota de la [decisión 0071](decisiones/0071-fundicion.md)). El servidor apunta en `ledger` los motivos `protector` (referencia = el día protegido), `cambio-mision` (referencia `<día o lunes>:<misión>`) y sus devoluciones `protector-devuelto` y `cambio-devuelto`. No cambia el esquema.

Desde esta decisión el servidor apunta también en `ledger` los motivos `misiones` (referencia `<día o lunes>:<misión>`) y `nivel`, que el navegador ya no puede declarar. `POST /api/answers` lee esta fila en cada respuesta para saber si el jugador tiene cuenta.

### Inventario (migración `20261115162737_inventario`, aplicada el 2026-11-15)

[Decisión 0062](decisiones/0062-tienda-y-pistas-en-el-servidor.md), `lib/catalogo.mjs`.

**`public.items`**: las piezas del catálogo que tiene cada jugador con cuenta. De momento solo las compradas en la tienda con cuenta.

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `player_hash` | `text` | 64 caracteres hexadecimales | |
| `item` | `text` | `hueco:id` | La clave de la pieza en `dist/avatar.js` (`top:cam-crema-logo`). |
| `source` | `text` | | Una pieza con acabado ([decisión 0072](decisiones/0072-acabados.md)) es una fila más, con el acabado detrás de dos guiones en `item` (`top:sud-gris--or`). De dónde salió: `tienda`, `cofre`, `fundicion` (la que da fundir cinco piezas, [decisión 0071](decisiones/0071-fundicion.md)), `devuelta` (una fundición que no se completó), `inicial` (las que el jugador ya tenía al empezar el servidor a llevar sus cofres, decisión 0063) o `invitado` (las que ganó sin cuenta y no cabían por precio: no se reciclan ni se funden, [decisión 0154](decisiones/0154-que-se-guarda-al-crear-la-cuenta.md)), `pase` (la pista gratis del pase) o `pase-plus` (la pista Plus: tampoco se reciclan ni se funden, [decisión 0167](decisiones/0167-temporada-2-y-plus-sin-faradios.md)). |
| `created_at` | `timestamptz` | por defecto `now()` | |

Clave primaria `(player_hash, item)`. Desde la [decisión 0071](decisiones/0071-fundicion.md) el servidor también **borra** filas: reciclar o fundir una pieza la quita de aquí; el reciclaje se paga con `wallet_move` (motivo `reciclaje`, con una referencia al azar). La compra cobra con `wallet_move` (motivo `tienda`, referencia = la pieza, o `pieza#N` si ya se ha destruido N veces) y después inserta aquí; las pistas se cobran con motivo `pistas` y la pregunta como referencia. RLS activado sin políticas y sin permisos para `anon` ni `authenticated`, como el resto.

### Ediciones de colección (migración `20261115171046_ediciones`, aplicada el 2026-11-15)

[Decisión 0067](decisiones/0067-ediciones-de-coleccion.md), `lib/catalogo.mjs` y `lib/comunidad.mjs`. Las ediciones (nombre, tirada, precio, nivel y día de salida) no están en la base de datos: se definen en `dist/avatar.js`.

**`public.collectibles`**: una fila por cada unidad numerada.

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `id` | `bigint` | identidad | |
| `edition` | `text` | `^[a-z0-9-]{1,32}$` | El id de la edición en `dist/avatar.js` (`voltio`). |
| `serial` | `integer` | > 0; único por edición | Número de serie: «n.º 17 de 500». |
| `owner` | `text` | 64 caracteres hexadecimales | Quien la tiene ahora. Índice `collectibles_owner`. |
| `minted_by` | `text` | 64 caracteres hexadecimales | Quien la compró al salir. |
| `created_at` | `timestamptz` | por defecto `now()` | |

**`public.edition_counters`**: `edition` (clave primaria) y `minted`, cuántas unidades se han emitido.

**`public.edition_next(p_edition, p_total)`**: suma una unidad y devuelve su número de serie, o `null` si la tirada está completa. Sin permisos para `anon` ni `authenticated` y con `search_path` fijo.

La compra cobra con `wallet_move` (motivo `edicion`, referencia = la edición: una por cuenta), pide el número con `edition_next` e inserta en `collectibles`. Si no quedan, devuelve lo cobrado con el motivo `edicion-devuelta`. RLS activado sin políticas y sin permisos para `anon` ni `authenticated`, como el resto.

### Mercado (migración `20261116003548_mercado`, aplicada el 2026-11-16)

Decisiones [0073](decisiones/0073-mercado-de-ediciones.md) y [0074](decisiones/0074-mercado-con-pujas-e-indicadores.md), `lib/mercado.mjs`.

**`public.listings`**: un anuncio de una unidad de `collectibles`, con compra ya, subasta o las dos.

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `id` | `bigint` | identidad | Es la referencia de los apuntes `mercado-compra` y `mercado-venta`. |
| `collectible_id` | `bigint` | referencia a `collectibles(id)` | Índice único `listings_active`: una unidad solo tiene un anuncio activo. |
| `edition`, `serial` | `text`, `integer` | como en `collectibles` | Copia, para leer el tablón sin cruzar tablas. |
| `seller` | `text` | 64 caracteres hexadecimales | Mientras el anuncio está activo la unidad sigue siendo suya (`collectibles.owner`), pero en depósito. |
| `buy_now` | `integer` | de 1 a 1.000.000, opcional | Precio de «compra ya». Tiene que haber `buy_now`, `start_bid` o los dos. |
| `start_bid` | `integer` | de 1 a 1.000.000, opcional; menor que `buy_now` | Puja de salida. Con ella, el anuncio es una subasta y lleva `ends_at`. |
| `top_bid`, `top_bidder`, `bids` | `integer`, `text`, `integer` | | La puja más alta, de quién es y cuántas pujas lleva. |
| `ends_at` | `timestamptz` | obligatorio si hay `start_bid` | Final de la subasta. Se alarga si se puja en el último minuto. |
| `status` | `text` | `activo`, `vendido`, `retirado` o `caducado` | `caducado` = subasta que acabó sin pujas. |
| `sold_price`, `sold_by` | `integer`, `text` | `sold_by`: `compra` o `puja` | Precio final y cómo se vendió. |
| `fee` | `integer` | ≥ 0, por defecto 0 | La comisión destruida al venderse. |
| `buyer` | `text` | opcional | Quien se la llevó. |
| `seller_seen`, `buyer_seen` | `boolean` | por defecto `false` | El vendedor ya ha visto el aviso (venta o caducidad); el ganador de la subasta, el suyo. |
| `created_at`, `closed_at` | `timestamptz` | | |

**`public.bids`**: una fila por puja.

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `id` | `bigint` | identidad | Es la referencia de los apuntes `mercado-puja` y `mercado-puja-devuelta`. |
| `listing_id` | `bigint` | referencia a `listings(id)` | |
| `bidder` | `text` | 64 caracteres hexadecimales | |
| `amount` | `integer` | > 0 | Los faradios retenidos. |
| `status` | `text` | `activa`, `superada`, `ganadora` o `devuelta` | `activa` = la más alta; `superada` o `devuelta` = ya se devolvieron; `ganadora` = se llevó la unidad. |
| `seen` | `boolean` | por defecto `true` | `false` mientras quien pujó no ha visto que se la devolvieron. |
| `created_at` | `timestamptz` | | |

Funciones, todas sin permisos para `anon` ni `authenticated` y con `search_path` fijo:

- `market_list(p_seller, p_edition, p_serial, p_buy_now, p_start_bid, p_hours, p_max)`: publica un anuncio. Devuelve `{id}` o `{error}`: `no-tuya`, `anunciada` o `tope`.
- `market_cancel(p_listing, p_seller)`: retira un anuncio activo sin pujas. `{ok}` o `{error}`: `cerrado` o `pujas`.
- `market_buy(p_listing, p_buyer, p_fee_percent)`: «compra ya», entera. Bloquea el anuncio, los saldos y la unidad; devuelve la puja que hubiera, cobra al comprador (`mercado-compra`), paga al vendedor el precio menos la comisión (`mercado-venta`), cambia `collectibles.owner` y cierra el anuncio. `{coins, edition, serial, price, fee}` o `{error}`: `cerrado`, `sin-compra`, `propio` o `saldo`.
- `market_bid(p_listing, p_bidder, p_amount, p_fee_percent, p_step_percent, p_snipe_seconds)`: puja. Retiene los faradios (`mercado-puja`), devuelve los suyos a quien iba ganando (`mercado-puja-devuelta`) y alarga la subasta si queda menos de `p_snipe_seconds`. Si llega a `buy_now`, compra. `{coins, topBid, bids, endsAt}` o `{error}`: `cerrado`, `sin-pujas`, `propio`, `ganando`, `baja` (con `min`) o `saldo`.
- `market_settle(p_fee_percent)`: cierra las subastas terminadas (hasta 100): con pujas, paga al vendedor y cambia el dueño; sin pujas, las deja en `caducado`. Devuelve cuántas. El servidor la llama cada vez que alguien abre el mercado.
- `market_owners()`: dueños distintos y unidades de cada edición.
- `market_pay(p_player, p_amount, p_reason, p_ref)`: mueve faradios y lo apunta en `ledger`. De uso interno de las anteriores.

La comisión no se apunta a nadie: es la diferencia entre lo que paga el comprador y lo que recibe el vendedor, y queda en `listings.fee`. Los faradios de una puja activa no están en ningún saldo. RLS activado sin políticas y sin permisos para `anon` ni `authenticated`, como el resto.

### Intercambios privados (migración `20261116005727_intercambios`, aplicada el 2026-11-16)

[Decisión 0075](decisiones/0075-intercambios-privados.md), `lib/intercambios.mjs`.

**`public.trades`**: un intercambio de artículos de colección entre dos cuentas. No mueve faradios.

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `id` | `bigint` | identidad | |
| `code` | `text` | 6 letras y números, único | Lo que se pasa a la otra persona para que entre. |
| `a`, `b` | `text` | 64 caracteres hexadecimales; `b` opcional y distinto de `a` | `a` crea el intercambio; `b` entra con el código. |
| `a_name`, `b_name` | `text` | hasta 40 caracteres | Nombre que enseña cada uno. |
| `a_avatar`, `b_avatar` | `jsonb` | | El avatar de cada uno, para pintarlo en la sala. |
| `offer_a`, `offer_b` | `jsonb` | lista de hasta 10 | Lo que ofrece cada uno: `[{"edition": …, "serial": …}]`. |
| `ok_a`, `ok_b` | `boolean` | por defecto `false` | Las confirmaciones. Se quitan si cambia una oferta. |
| `status` | `text` | `abierto`, `hecho`, `cancelado` o `caducado` | Caduca si nadie lo toca en 30 minutos (lo marca el servidor al leer, y antes de dejar entrar a quien llega con el código). |
| `version` | `integer` | por defecto 0 | Sube con cada cambio de oferta; confirmar exige la versión vista. |
| `created_at`, `updated_at` | `timestamptz` | | |

Funciones, todas sin permisos para `anon` ni `authenticated` y con `search_path` fijo. Devuelven la fila del intercambio o `{error}`:

- `trade_join(p_code, p_player, p_name, p_avatar)`: entra con el código. Errores: `cerrado` o `lleno`.
- `trade_offer(p_trade, p_player, p_units)`: cambia lo que ofrece un jugador y quita las dos confirmaciones. Errores: `cerrado` o `no-disponible` (alguna unidad no es suya o está anunciada en el mercado).
- `trade_confirm(p_trade, p_player, p_ok, p_version)`: confirma o quita la confirmación. Con las dos, bloquea y comprueba todas las unidades y cambia `collectibles.owner` de todas a la vez. Errores: `cerrado`, `solo`, `cambio`, `vacio` o `no-disponible`.
- `trade_cancel(p_trade, p_player)`: cancela un intercambio abierto.
- `trade_free(p_edition, p_serial, p_player)`: dice si una unidad es de ese jugador y no tiene un anuncio activo. De uso interno.

RLS activado sin políticas y sin permisos para `anon` ni `authenticated`, como el resto.

### Suscripciones (migración `20261116094407_suscripciones`, aplicada el 2026-11-16)

[Decisión 0076](decisiones/0076-suscripcion-sin-cobro.md), `lib/suscripcion.mjs`.

**`public.subscriptions`**: quién tiene la suscripción y hasta cuándo. Una fila por jugador.

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `player_hash` | `text` | clave primaria, 64 caracteres hexadecimales | El jugador de la cuenta. |
| `until` | `timestamptz` | obligatorio | Hasta cuándo vale. Está en vigor mientras sea posterior a ahora; al caducar no se borra. |
| `source` | `text` | por defecto `manual` | De dónde viene: `manual` (escrita a mano), `stripe` (la escribe el aviso de pago) o `apple` (la compra de la app de iPhone; `ref` es entonces su fila de `apple_purchases`). |
| `ref` | `text` | opcional | La suscripción en Stripe (`sub_…`). |
| `customer` | `text` | opcional | El cliente en Stripe (`cus_…`), para abrirle el portal ([decisión 0077](decisiones/0077-cobro-con-stripe.md)). |
| `created_at`, `updated_at` | `timestamptz` | | |

La fila la escribe el servidor cuando llega un aviso de pago de Stripe (`POST /api/stripe`, `lib/stripe.mjs`). También se puede insertar a mano para regalar la suscripción; si esa cuenta paga después, manda lo que diga Stripe. RLS activado sin políticas y sin permisos para `anon` ni `authenticated`, como el resto.

El tope de duelos del plan gratuito no usa esta tabla: cuenta los duelos del día en `duels` (los que no están en `waiting`, por `created_at` y por el jugador dentro de `state`).

### Órdenes de compra y lista de deseos (migración `20261116101427_ordenes_y_deseos`, aplicada el 2026-11-16)

[Decisión 0078](decisiones/0078-ordenes-de-compra-y-lista-de-deseos.md), `lib/mercado.mjs`.

**`public.buy_orders`**: una orden de compra de una edición («pago hasta tanto por cualquier unidad»).

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `id` | `bigint` | identidad | Es la referencia de los apuntes `mercado-orden` y `mercado-orden-devuelta`. |
| `edition` | `text` | como en `collectibles` | |
| `buyer` | `text` | 64 caracteres hexadecimales | Quien la pone. |
| `price` | `integer` | de 1 a 1.000.000 | Lo que paga. Queda retenido mientras está abierta. |
| `status` | `text` | `abierta`, `cumplida` o `cancelada` | |
| `listing_id` | `bigint` | referencia a `listings(id)`, opcional | La venta con la que se cumplió. |
| `created_at`, `closed_at` | `timestamptz` | | |

**`public.wishlist`**: las ediciones que cada jugador ha marcado como deseadas. Clave primaria `(player_hash, edition)`.

La migración cambia además la regla de `listings.sold_by`, que acepta `orden`: una venta por orden se apunta en `listings` como vendida.

Funciones, todas sin permisos para `anon` ni `authenticated` y con `search_path` fijo:

- `market_order(p_buyer, p_edition, p_price, p_max, p_fee_percent)`: pone una orden. Si hay un anuncio con «compra ya» a ese precio o menos, compra el más barato (lo de `market_buy` con `bought`). Si no, retiene los faradios (`mercado-orden`) y devuelve `{id, coins}`. Errores: `tope` o `saldo`.
- `market_order_cancel(p_order, p_buyer)`: cancela una orden abierta y devuelve los faradios (`mercado-orden-devuelta`). `{coins}` o `{error: 'cerrado'}`.
- `market_sell_now(p_seller, p_edition, p_serial, p_fee_percent)`: vende una unidad a la orden más alta de otro jugador (la más antigua si empatan). Paga al vendedor el precio menos la comisión (`mercado-venta`, referencia `orden-<n.º>`), cambia el dueño, cierra la orden y apunta la venta en `listings`. Errores: `no-tuya`, `anunciada` o `sin-ordenes`.
- `wishlist_counts()`: en cuántas listas de deseos está cada edición.

RLS activado sin políticas y sin permisos para `anon` ni `authenticated`, como el resto.

### Vitrinas de colecciones (migración `20261116102311_vitrinas`, aplicada el 2026-11-16)

[Decisión 0079](decisiones/0079-vitrina-de-colecciones.md), `lib/vitrina.mjs`.

**`public.showcases`**: la vitrina de un jugador. Lo que contiene no se guarda: se lee de `collectibles` y de `items` (las piezas con acabado).

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `player_hash` | `text` | clave primaria, 64 caracteres hexadecimales | |
| `code` | `text` | 8 letras y números, único | Lo que va en el enlace para enseñarla. No es la cuenta. |
| `public` | `boolean` | por defecto `false` | Si el jugador la enseña. |
| `name` | `text` | hasta 40 caracteres | Con qué nombre se presenta. |
| `avatar` | `jsonb` | | Con qué avatar. |
| `created_at`, `updated_at` | `timestamptz` | | |

**`public.showcase_ranking(p_limit)`**: los jugadores que enseñan su vitrina y tienen algún artículo de colección, de más a menos unidades: `code`, `name`, `avatar`, `units` y `editions`. Sin permisos para `anon` ni `authenticated` y con `search_path` fijo.

RLS activado sin políticas y sin permisos para `anon` ni `authenticated`, como el resto.

### Lobby público (migración `20261126120000_lobby`, pendiente de aplicar)

`lib/lobby.mjs` y `lib/lobby-store.mjs`, acción `POST /api/lobby`. Al entrar al juego cada jugador (con cuenta o sin ella) cae en un lobby de hasta 20; se llena el de número más bajo con hueco y solo entonces se abre el siguiente. A diferencia del Salón (`casino_rooms`, una fila JSON por entorno que todos los latidos se disputan), aquí **no hay ninguna fila compartida**: cada jugador escribe solo su fila de presencia y el chat y las señales son filas nuevas. No hay `pg_cron`: lo caducado lo borra el servidor cuando entra alguien. Mientras la migración no esté aplicada, `/api/lobby` responde 503 «El lobby no está disponible ahora mismo.» y el resto de la API no se entera.

**`public.lobby_presence`**: una fila por jugador y entorno. Es `UNLOGGED` (no escribe en el WAL: son datos que se reescriben cada pocos segundos y no importa perderlos si la base de datos se reinicia) y tiene `fillfactor = 60` para que las actualizaciones no toquen los índices.

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `scope` | `text` | `check in ('publico','preview')`, parte de la clave primaria | Separa producción de las Preview, que comparten base de datos. |
| `player_hash` | `text` | 64 caracteres hexadecimales, parte de la clave primaria | SHA-256 del jugador (el de la cuenta o el de la cookie `faraday_jugador`). Nunca sale del servidor. |
| `id` | `uuid` | único | Identificador público de esa presencia: es lo que ven los demás y lo que se manda en `to`. Se conserva mientras exista la fila. |
| `room` | `integer` | ≥ 1 | Número de lobby. |
| `name` | `text` | 1 a 24 caracteres | Nombre que manda el navegador, saneado y pasado por el filtro de palabras. |
| `look` | `jsonb` | objeto, por defecto `{}` | Aspecto del avatar, saneado como en el Salón (hasta 24 pares clave-valor cortos). |
| `level` | `integer` | 1 a 999 | Nivel que declara el navegador (solo se enseña). |
| `x`, `z`, `heading` | `double precision` | acotados | Posición y orientación. El servidor recorta `x` a ±15 y `z` a ±11 (la sala mide 30 × 22). |
| `act` | `jsonb` | nulo u objeto | Último gesto `{name, n}`, de la lista del Salón. |
| `place` | `text` | `lobby`, `daily`, `duel`, `trends`, `ascension`, `archivo`, `casino` u `otros` | Qué está haciendo (el campo `where` de la API; `where` es palabra reservada en SQL). |
| `account` | `boolean` | | Si entró con cuenta (solo entre cuentas se puede pedir amistad). |
| `joined_at` | `timestamptz` | | Cuándo entró a ese lobby: decide quién se muda si varias entradas simultáneas pasan del tope. |
| `seen_at` | `timestamptz` | | Última escritura. Con más de 19 s (15 de caducidad más los 4 que puede tardar una señal de vida) el jugador ya no cuenta. |

Clave primaria `(scope, player_hash)` e índice `lobby_presence_room_idx (scope, room)`. `seen_at` no se indexa a propósito (cambia en cada escritura).

**`public.lobby_events`**: el chat de cada lobby y las señales dirigidas a un jugador. Solo se insertan y se borran al caducar.

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `n` | `bigint` | identidad, clave primaria | Número creciente común a todos los eventos: es el cursor (`since`) de los navegadores. |
| `scope` | `text` | `check in ('publico','preview')` | |
| `room` | `integer` | ≥ 1 | Lobby en el que estaba quien lo envió. |
| `kind` | `text` | `chat`, `reto`, `reto-no`, `amistad` o `amistad-ok` | |
| `from_hash` | `text` | 64 caracteres hexadecimales | Quién lo envía. No sale del servidor. |
| `from_id`, `from_name`, `from_look` | `uuid`, `text`, `jsonb` | | Identificador público, nombre y aspecto de quien lo envía en ese momento (`from_look` es nulo en el chat). |
| `to_hash` | `text` | nulo solo en el chat | Destinatario de la señal. |
| `body` | `text` | 1 a 140 caracteres, solo en el chat | Texto ya saneado y filtrado. |
| `game`, `code` | `text` | solo en `reto` | Juego (`estimacion`, `ascension`, `traza` o `archivo`) y código de 6 caracteres del duelo privado. |
| `slot` | `text` | nulo, `c:<sala>:<n>` o `i:<hash del jugador>:<n>`; único por entorno | Turno. Solo lo llevan los mensajes de chat y las invitaciones (`reto`, `amistad`); `reto-no` y `amistad-ok` lo dejan nulo. Ver «Límites de envío» más abajo. |
| `created_at` | `timestamptz` | | |

Índices: `lobby_events_room_idx (scope, room, n)` para el chat, `lobby_events_to_idx (scope, to_hash, n)` para las señales, `lobby_events_from_idx (scope, from_hash, created_at)` para las invitaciones de cada jugador y `lobby_events_slot_idx (scope, slot)`, **único** y solo para filas con `slot`, que es el que hace cumplir los límites de envío.

Límites de envío (sin funciones SQL): leer los envíos recientes y después insertar no sirve cuando llegan varias peticiones a la vez, porque todas leen lo mismo. Por eso los mensajes de una sala y las invitaciones de un jugador van en cadena. Cada fila dice detrás de cuál va: un mensaje de chat lleva `c:<sala>:<n del último mensaje de esa sala>` y una invitación, `i:<hash del jugador>:<n de su última invitación>` (0 si no hay ninguna anterior). Como `(scope, slot)` es único, de dos peticiones simultáneas que han leído lo mismo solo entra una; a la otra PostgREST le responde 409 (código 23505 de Postgres), el servidor vuelve a leer —ahora ve la fila que se adelantó— y decide de nuevo, hasta tres veces. Así cada fila aceptada ha visto todas las anteriores de su cadena y los topes (6 mensajes cada 10 s por jugador y 0,4 s entre dos, 20 mensajes cada 10 s por sala, 8 invitaciones por minuto, un reto cada 15 s al mismo jugador) se cumplen también con peticiones en paralelo. La limpieza no rompe la cadena: borra siempre las filas más antiguas y el turno nuevo se calcula con la más reciente que quede.

Qué se conserva: las presencias sin señal desde hace 10 minutos y los eventos de más de 15 minutos se borran cuando alguien entra a un lobby, como mucho una vez por minuto en cada instancia del servidor. No se guarda historial del chat.

RLS: `enable row level security` en las dos tablas, sin políticas; `revoke all ... from public, anon, authenticated`; `grant select, insert, update, delete on lobby_presence to service_role` y `grant select, insert, delete on lobby_events to service_role` (son las primeras tablas en las que el servidor borra filas por REST). Solo accede el servidor con la clave secreta.

### Avatar de los amigos (migración `20261126120100_amigos_aspecto`)

Añade una columna a `public.social_profiles` (migración `20261119111924_amigos_y_chat`), sin tocar datos ni permisos.

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `look` | `jsonb` | nulo u objeto | Aspecto del avatar del jugador, para enseñarlo en la lista de amigos. Lo guardan el `pulso` de `/api/social` y la entrada al Lobby, solo cuando cambia. |

La tabla ya tiene RLS, `revoke all ... from public, anon, authenticated` y permisos de lectura, inserción y actualización para `service_role`: la columna nueva los hereda. Si la columna faltara (por ejemplo, en otro entorno sin la migración), `lib/social-store.mjs` detecta el rechazo de PostgREST (`42703` al leer, `PGRST204` al escribir), sigue sin aspecto (`look: null` en la lista de amigos) y vuelve a probar a los 5 minutos.

### Solicitudes de amistad por nombre (migración `20261201120000_amigos_solicitudes`, aplicada el 2026-12-01)

Añade una columna a `public.social_contacts` y el permiso de borrado para el servidor ([decisión 0135](decisiones/0135-amigos-buscar-online-chat-y-retos.md)).

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `requested_by` | `text` | nulo, `first_player` o `second_player` | Quien pidió la amistad buscando el apodo del otro. Mientras no sea nulo es una solicitud: no cuenta como amistad ni permite chatear. Al aceptarla se pone a nulo; al rechazarla o cancelarla se borra la fila. |

Permisos: `grant delete on social_contacts to service_role` (rechazar una solicitud borra su fila, con la versión como condición). Mientras la migración no esté aplicada, `lib/social-store.mjs` detecta el rechazo de PostgREST (`42703`), lee las amistades sin ese filtro, devuelve la lista de solicitudes vacía y `solicitar` responde 503; vuelve a probar a los 5 minutos.

Los retos entre amigos no necesitan columna: son mensajes de `social_contacts.messages` con `kind: 'reto'`, `game` y `code`.

### Denuncias, bloqueos y sanciones (migración `20261230100000_moderacion`)

Para denunciar y bloquear ([decisión 0153](decisiones/0153-denunciar-bloquear-y-borrar-la-cuenta.md)). Los jugadores van como en todo el esquema: SHA-256 de su UUID. Las cuatro tablas tienen RLS y solo entra el servidor. Desde el 30 de octubre de 2026 Supabase [no da permisos solo a las tablas nuevas](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically): toda migración que cree una tabla tiene que darlos a `service_role`, y `tests/moderacion.test.mjs` lo comprueba.

| Tabla | Clave | Qué guarda |
| --- | --- | --- |
| `reports` | `id`; única por `reporter_hash`, `kind` y `ref` | Quién denuncia a quién, qué (`kind`: `lobby`, `duelo`, `amigo`, `salon`, `apodo`, `liga` o `pregunta`; `ref` dice cuál), el motivo, una nota y una copia del apodo (`name`) y del texto (`body`) que hace el propio servidor. `account` marca las denuncias de jugadores con cuenta. `status` empieza en `abierta`. `resolved_by` (migración `20261231110000`) es la huella de la cuenta que la resolvió desde la página de denuncias: SHA-256 de `moderador:` y su identificador, distinta de la del jugador. Nula si se resolvió desde el editor SQL o antes de esa migración. |
| `player_blocks` | `blocker`, `blocked` | A quién ha bloqueado cada jugador. `id` es lo único que ve el navegador, para poder desbloquear. |
| `sanctions` | `player_hash` | Quién no puede escribir en ningún chat ni proponer preguntas, y hasta cuándo (`until`). |
| `sanction_marks` | `mark` | Huella del correo de una cuenta que se borró estando sancionada, hasta que acaba la sanción (`until`). Es un HMAC con una clave derivada de `SUPABASE_SECRET_KEY`: ni el correo ni el jugador. |

Al borrar la cuenta, `sanction_mark_keep` guarda la huella del correo y, si entraba con Apple, otra de su identificador (`apple:<sub>`); al crear otra con uno de los dos, `sanction_mark_apply` sanciona al jugador nuevo hasta la misma fecha. Las dos borran las caducadas. Como la huella no lleva al jugador, no hace falta en `account_erase`. Si se cambia `SUPABASE_SECRET_KEY`, las huellas guardadas dejan de valer.

**Revisar las denuncias:** en la página privada `/api/denuncias` o, si no se puede, desde el editor SQL de Supabase:

```sql
select id, created_at, kind, reason, name, body, note from public.reports where status = 'abierta' order by created_at;
select public.report_resolve(12, 'descartada');     -- no pasa nada
select public.report_resolve(12, 'retirada');       -- borra el mensaje o la pregunta, o cambia el apodo o el nombre de la liga
select public.report_resolve(12, 'sancionada', 7);  -- además, 7 días sin poder escribir (el nombre de una liga, no)
```

Para levantar una sanción antes de tiempo hay que borrar la fila de `sanctions` y, si el jugador venía de una cuenta borrada, la de `sanction_marks` con la misma fecha `until`.

Sin la migración, denunciar y bloquear responden 503, nadie aparece bloqueado y el servidor vuelve a probar a los 5 minutos.

### Avisos push (migración `20261230130000_avisos`)

Los tres avisos de amigos y duelos ([docs/avisos.md](avisos.md)). Con RLS y sin permisos públicos, como las demás.

| Tabla | Clave | Qué guarda |
| --- | --- | --- |
| `avisos_preferencias` | `scope`, `player_hash` | `duelo`, `amistad` y `superado`: la fecha en que se encendió cada uno, o nulo. `texto`: versión de lo que leyó. `amistad_espera`: tiene solicitudes por avisar. |
| `avisos_aparatos` | `id` (SHA-256 del destino) | A dónde se manda (`tipo`, `destino`, `p256dh`, `auth`), su `zona` horaria y cuándo se renovó (`visto`). `vinculo` es el SHA-256 de la cookie aleatoria de esta instalación. Un aparato activo es de un solo jugador. Se borra con sus preferencias (cascade) o a los 90 días sin renovar. |
| `avisos_enviados` | `id` | Tipo, día, fecha de creación, referencia del duelo o jornada para evitar duplicados y si el intento fue `fallido`. Sin texto ni nombres. Se conserva 30 días. |

- `aviso_reservar(...)` apunta un aviso si cabe en los topes y no se ha mandado ya, con un cerrojo por jugador. Devuelve su número o nulo.
- Cada 15 minutos, `enviar-avisos` de `pg_cron` borra los registros caducados. Solo llama a `/api/avisos-enviar` si hay algún aparato apuntado y existe `cron_secret` en Vault.
- La migración vuelve a crear `account_erase` con el borrado de estas tablas.

Sin la migración no hay avisos, el juego sigue igual y el servidor vuelve a mirar a los 5 minutos.

### Compras de Apple (migración `20261231100000_compras_de_apple`)

[docs/plus-iphone.md](plus-iphone.md), `lib/apple-compras.mjs`. Solo se usa con `APPLE_IAP=1`.

**`public.apple_purchases`**: una fila por suscripción comprada en la app de iPhone. Quién tiene Plus sigue estando en `subscriptions` (`source = 'apple'`, `ref` = `original_id`).

| Columna | Tipo | Reglas | Notas |
| --- | --- | --- | --- |
| `original_id` | `text` | clave primaria, solo cifras | La primera transacción de la suscripción en Apple: no cambia al renovar ni al cambiar de plan. Al ser la clave, una compra no da Plus a dos cuentas. |
| `player_hash` | `text` | opcional, 64 caracteres hexadecimales | La cuenta que la usa. Vacío si esa cuenta se borró: la compra queda libre para la cuenta nueva. |
| `product` | `text` | obligatorio | `gg.faraday.app.plus.mensual` o `gg.faraday.app.plus.anual`. |
| `environment` | `text` | `Production` o `Sandbox` | El entorno de Apple. |
| `until` | `timestamptz` | obligatorio | Hasta cuándo da Plus. |
| `signed_at` | `timestamptz` | obligatorio | Cuándo firmó Apple lo último que se aplicó: un aviso más viejo no se aplica. |
| `state` | `text` | `activa`, `gracia`, `caducada` o `devuelta` | |
| `renews` | `boolean` | por defecto `true` | Si se renueva sola. |
| `purchased_at`, `expires_at` | `timestamptz` | obligatorio | El periodo pagado, sin el margen que lleva `until`. |
| `notified` | `boolean` | por defecto `false` | Si lo último lo dijo un aviso de Apple y no el teléfono. |
| `version` | `integer` | por defecto 1 | Sube con cada cambio: dos escrituras a la vez no se pisan. |
| `released` | `boolean` | por defecto `false` | La cuenta que la usaba se borró y la puede usar otra. |
| `created_at`, `updated_at` | `timestamptz` | | |

El disparador `apple_purchases_apply` escribe `subscriptions` en la misma operación que la compra, sin tocar una fila de la web o un regalo en vigor. `subscriptions_release_apple` deja `player_hash` vacío cuando se borra la fila de `subscriptions` de esa cuenta (al borrar la cuenta). Al insertar o cambiar `subscriptions`, que es lo que hace Stripe, no se ejecuta ninguno. RLS activado sin políticas; solo `service_role` lee, inserta y actualiza. Sin la migración, apuntar una compra responde 503.

## Funciones

### `public.report_add(...)` y `public.report_resolve(p_report, p_action, p_days, p_by, p_seen)`

Migración `20261230100000_moderacion`. `report_add` apunta una denuncia en una sola transacción, con sus topes: 10 al día por jugador y 20 guardadas al día contra el mismo jugador (las de invitados y las de cuentas se cuentan aparte). Desde `20261231110000_denuncias_una_vez`, pasado ese tope se sigue guardando la primera de cada contenido (de cada pregunta, las tres primeras, que son las que la ocultan), para que nadie esconda una denuncia denunciándose a sí mismo. También se puede denunciar otra vez un apodo o un nombre de liga que se retiró y ha vuelto (un mensaje o una pregunta no vuelven): a la denuncia anterior se le añade `#` y su número en `ref` (por eso `service_role` puede cambiar esa columna, y ninguna otra). `report_resolve` es para el responsable: resuelve una denuncia y las demás del mismo contenido. Desde la migración `20261231110000_denuncias_una_vez`, si ya estaba resuelta no toca nada y devuelve `{error:'resuelta', status, at, by}`, aunque lleguen dos a la vez; `p_by` y `p_seen` son opcionales: con `p_seen` (la lista de denuncias leídas), las demás del mismo contenido siguen abiertas; sin él se cierran todas. El nombre de una liga no se sanciona (`{error:'accion'}`), porque no se sabe quién lo puso. Al retirar un apodo solo se cambia donde siga puesto; lo compara `report_same_name`, que solo usa esta función. Solo las ejecuta `service_role`, además del dueño de la base de datos en el editor SQL.

### `public.account_erase(p_player, p_guest, p_fee_percent, p_dry)`

Migración `20261230110000_borrar_cuenta`. Borra todo lo de un jugador en una transacción: lo que es solo suyo desaparece y lo que comparte con otros (respuestas, duelos, mercado, libro contable) pasa a un alias al azar que no se guarda en ningún sitio. Con `p_dry = true`, que es lo que hace por defecto, no toca nada y devuelve lo que se perdería. La llama `lib/borrado.mjs`; la cuenta de `auth.users` la borra después el servidor con la API de administración.

**Una tabla nueva con datos del jugador tiene que añadirse a esta función** en su propia migración. Sin ella, borrar la cuenta responde 503 y no toca nada.

### `public.player_taken(p_player, p_except)`

En la misma migración. Dice si el jugador (UUID) ya es de una cuenta que no sea `p_except`, mirando `auth.users`. La llama `lib/auth.mjs` antes de dar a una cuenta nueva el jugador del dispositivo, para que dos cuentas no compartan progreso ([decisión 0154](decisiones/0154-que-se-guarda-al-crear-la-cuenta.md)). Solo la ejecuta `service_role`. Sin ella, las cuentas se enlazan como antes.

### `public.daily_scores(p_day date)`

Devuelve `(player_hash, score)` para cada jugador que ha respondido **todas** las preguntas de la jornada. `score` es la media de las distancias multiplicativas `max(estimación / referencia, referencia / estimación)`; `1` es perfecto. La API todavía no la usa: calcula la puntuación en el servidor a partir de `answers` (ver [mejoras](mejoras/README.md)).

Comprobada el 9 de noviembre de 2026 con datos de prueba: un jugador con 200 frente a 100 y 10 frente a 10 obtiene 1,5, y quien no completó el día no aparece.

## Uso desde la app

`lib/stores.mjs` accede por la API REST de Supabase (PostgREST), sin SDK, con la clave secreta en la cabecera `apikey`.

- **Contenido (`/api/calendar`, `/api/day`, `/daily-content.js`)**: **manda Supabase.** La API lee las jornadas de `days` con sus preguntas (`questions.content`, en orden de `position`). Si una fecha no está publicada en Supabase, o Supabase no responde, usa `content-engine.mjs` como respaldo para no dejar la web sin preguntas, y lo anota en el registro. `/api/calendar` indica `"source": "supabase"` cuando ha leído de la base de datos.
- **Respuestas a preguntas publicadas**. La API busca su referencia en Supabase, incluso cuando aún no ha cargado la jornada. En una jornada parcial conserva las preguntas de Supabase y completa los huecos con el repositorio.

- **`POST /api/answers`**:
  - La primera vez que una instancia recibe una respuesta de una jornada, inserta la jornada en `days` (`source` = `piloto` o `banco-editorial`) y sus tres preguntas en `questions` (`position` 1 a 3, `revision`, y en `content` el objeto completo). Ignora las filas que ya existan.
  - Si la jornada ya estaba en `days` pero **a medias** (le faltan preguntas, o alguna está en otra posición porque el contenido cambió después de publicarse), la completa: mueve a su sitio las que ya están, mientras el sitio esté libre, e inserta las que faltan. Mientras tanto, `/api/day` y `/api/calendar` no sirven una jornada con menos preguntas que la del repositorio: usan la del repositorio.
  - Después inserta la respuesta en `answers`, ignorando duplicados por `(question_id, player_hash)`, y lee las respuestas de esa pregunta para devolver la distribución.
  - Si la cifra guardada no coincide con la enviada, responde `409`. La API de Supabase devuelve los `double precision` redondeados a 15 cifras significativas, así que la comparación usa una tolerancia relativa de 1e-12; si no, reenviar la misma respuesta con muchos decimales daba `409`.
- **`POST /api/jugador`**: si el UUID llega desde la cookie `faraday_jugador` (el navegador perdió su `localStorage`), lee de `answers` todas las filas con ese `player_hash` para devolver el progreso. No hay índice propio por `player_hash` ([decisión 0009](decisiones/0009-jugador-sin-registro-con-cookie.md)).
- **`POST /api/daily-scores`**: lee de `answers` las tres preguntas del día, paginando de 1000 en 1000, y calcula la puntuación igual que en local.
- **Probado contra el Supabase real** el 9 de noviembre de 2026 (Luis, con `.env` local): respuestas y distribución, respuesta repetida `200`, otra cifra `409`, puntuación diaria correcta y `409` para un día incompleto. Después de publicar el contenido, la web en local mostró el calendario con `source: supabase` y la foto cargada desde Storage, sin errores en la consola. El mismo día se jugó una jornada completa en la Preview de `preprod` en Vercel: respuestas y puntuación diaria `200`, una fila por pregunta sin duplicados al reenviar. Esas respuestas y las de pruebas anteriores se borraron después: la tabla `answers` quedó vacía.
- **Publicación del contenido** (`lib/publicar.mjs`). **Es automático**: Vercel la ejecuta en cada despliegue de producción (al fusionar en `main`): `vercel.json` tiene `"buildCommand": "node scripts/publicar-contenido.mjs --vercel"`. Funciona así:
  - Compara el repositorio con Supabase y **solo sube lo que ha cambiado**: imágenes cuyo MD5 no coincide con el de Storage, y jornadas o preguntas nuevas o con algún campo distinto (el `content` se compara sin tener en cuenta el orden de las claves, que jsonb no conserva). Si no hay cambios, solo lee.
  - En los despliegues **Preview** (`preprod` y demás ramas) no hace nada, porque comparten base de datos con producción.
  - Si en producción faltan las variables de Supabase, avisa y deja seguir el despliegue (la web usa el contenido del repositorio como respaldo). Si Supabase falla, **el despliegue falla**, para no publicar una web con contenido a medias.
  - Si la posición está ocupada por otro `id` con respuestas, se conserva la pregunta publicada y se sigue con las demás. También se conservan los ids reutilizados con distinta cifra, unidad, revisión o posición. El informe enumera esas referencias. [Decisión 0088](decisiones/0088-conservar-referencias-publicadas.md). Excepción: con la misma unidad y posición y una `revision` mayor que la publicada, es una corrección hecha a propósito y se escribe también la cifra nueva, aunque la pregunta tenga respuestas. [Decisión 0151](decisiones/0151-corregir-la-cifra-de-preguntas-jugadas.md).
  - A mano: `node --env-file=.env scripts/publicar-contenido.mjs --prueba` dice qué cambiaría sin escribir nada; sin `--prueba`, publica. `--corregir-hoy=AAAA-MM-DD` corrige también la pregunta de ese día, que si no espera a la publicación siguiente.

- **`POST /api/duelo`** (`lib/duelos.mjs`): lee el duelo por `id` o por `code`, lo pone al día con el reloj y, solo si ha cambiado, lo guarda exigiendo la versión leída; si otra petición se adelantó, repite (hasta 5 veces; `responder` y `salir`, hasta 12 con una espera corta y al azar entre intentos). Una operación que deja el duelo igual no escribe ni sube la versión. La consulta de cada segundo (`estado`) solo lee, salvo cuando el reloj cambia algo. Si la tabla no existe o Supabase falla, responde 503 sin afectar al resto de la API.
- **Clasificatorias** (`lib/rangos.mjs`, acción `buscar` con `mode: 'ranked'` y acción `rango` de `/api/duelo`): al buscar, lee la fila de `ranks` del jugador; al terminar el duelo, por cada jugador lee su fila, calcula los PR y la guarda con `PATCH … version=eq.<leída>` (o la inserta si no existía), apuntando el duelo en `seen`. Si la fila ya tiene ese duelo en `seen`, devuelve el mismo resultado sin tocarla. Si la tabla no existe, `buscar` en clasificatoria y `rango` responden 503 y los PR de un duelo se reintentan en la siguiente consulta.
- **`POST /api/lobby`** (`lib/lobby.mjs`): cada pulso lee la fila del jugador, las de su lobby, el chat nuevo de su sala y las señales nuevas dirigidas a él (cuatro lecturas; el chat y las señales van en consultas separadas, cada una con su ventana y su tope, para que una sala con mucho chat no deje fuera una señal) y solo escribe su fila si se ha movido, ha hecho un gesto, ha cambiado de sitio o lleva 4 segundos sin escribirse. Al entrar cuenta los jugadores presentes por lobby para elegir sala y, como mucho una vez por minuto e instancia, borra lo caducado. Enviar un mensaje lee los últimos 30 de la sala e inserta el suyo con su turno (`slot`); enviar un reto o una petición de amistad lee las últimas 30 invitaciones del jugador e inserta la suya con su turno; si el turno ya está ocupado (409 de PostgREST), repite la lectura. Aceptar una amistad escribe en `social_profiles` y `social_contacts`. Si las tablas no existen o Supabase falla, responde 503 sin afectar al resto de la API.
- **`POST /api/liga`** (`lib/ligas.mjs`): crea ligas e inserta miembros, y para la clasificación lee `daily_results` de los miembros entre el lunes y el domingo. `POST /api/answers` (al responder la última pregunta del reto de hoy) y `POST /api/daily-scores` insertan en `daily_results`, ignorando duplicados; si falla, la respuesta se guarda igual. Si las tablas no existen o Supabase falla, `/api/liga` responde 503 sin afectar al resto de la API.
- **`POST /api/referido`** (`lib/referidos.mjs`): `codigo` crea o actualiza tu fila de `referral_codes`. `abrir` inserta en `referrals` (ignorando duplicados) si el jugador no tiene respuestas en `answers`. `estado` y `reclamar` leen `daily_results` de los invitados para marcar `connected_at` y cobran los premios con el `PATCH` condicionado. Si las tablas no existen o Supabase falla, responde 503 sin afectar al resto de la API.
- **Generación diaria** (`lib/generar.mjs`, [decisión 0017](decisiones/0017-jornada-diaria-generada-con-openai.md)): `/api/generar-dia` crea la jornada de mañana con OpenAI. Consulta la fecha (`days` con sus preguntas y si alguna tiene respuestas); si es del banco y nadie la ha jugado, inserta o actualiza `days` con `source = 'ia'`, borra las preguntas antiguas de esa fecha y sube las nuevas (`ia-<fecha>-<posición>`). Si la fecha ya es `ia` o `piloto`, o tiene respuestas, no hace nada. La publicación de cada despliegue no toca las jornadas `ia`.
- **Tarea programada** (migración `20261110120000_jornadas_generadas`, **sin aplicar**): `pg_cron` ejecuta la tarea `generar-jornada` a las 22:01 y 23:01 UTC (las 00:01 de Madrid en verano y en invierno; la otra llamada no hace nada) y llama con `pg_net` a `https://faraday-gg-two.vercel.app/api/generar-dia` con el secreto `cron_secret` de Vault. El secreto se crea a mano en el editor SQL del panel, con el mismo valor que `CRON_SECRET` de Vercel, y nunca va al repositorio: `select vault.create_secret('<valor>', 'cron_secret');`. Para ver las ejecuciones: `select * from cron.job_run_details order by start_time desc limit 10;` y `select * from net._http_response order by created desc limit 10;`.

## Seguridad y acceso

- **Imágenes**: el almacén `imagenes` es público solo para lectura por URL, porque las fotos ya se muestran en la web. Para subir o cambiar archivos hace falta la clave secreta.
- **Solo el servidor accede a la base de datos**, con la clave secreta del proyecto (variable de entorno, nunca en Git ni en el navegador). Ver [decisión 0002](decisiones/0002-acceso-a-supabase-solo-desde-el-servidor.md).
- RLS está activado en todas las tablas **sin políticas**, y se han quitado todos los permisos a los roles `anon` y `authenticated`, también para ejecutar `daily_scores`. Con la clave pública no se puede leer ni escribir nada.
- El aviso de Supabase «RLS Enabled No Policy» (nivel INFO) es **intencionado** por lo anterior.
- El aviso «Public Can Execute SECURITY DEFINER Function» se refiere a `public.rls_auto_enable()`, una función que crea Supabase para activar RLS automáticamente en tablas nuevas (disparador de eventos `ensure_rls`). No la hemos creado nosotros y, al ser de tipo `event_trigger`, no se puede ejecutar como RPC. La dejamos como está.

## Variables de entorno

Las usa `lib/stores.mjs`. Se configuran en el proyecto `faraday-gg` de Vercel, en la cuenta de Álvaro, en Production y Preview: `SUPABASE_URL` y `SUPABASE_SECRET_KEY` (la clave rotada el 9 de noviembre, como *Secret*). Para probar en local contra esta base de datos, van en un `.env` no versionado a partir de `.env.example` (`node --env-file=.env preview-server.mjs`). Atención: hay un solo entorno, así que lo que se responda en local con estas variables queda en producción. Solo nombres, nunca valores:

| Variable | Uso |
| --- | --- |
| `SUPABASE_URL` | `https://umiqvlccxxafvafroxii.supabase.co` |
| `SUPABASE_SECRET_KEY` | Clave secreta del servidor (panel → Project Settings → API Keys). Solo en el servidor. |
| `OPENAI_API_KEY`, `OPENAI_MODEL`, `CRON_SECRET` | Generación diaria con OpenAI, solo en Production (ver arriba). |
| `PUSH_VAPID_*`, `APNS_*` | Avisos push, solo en Production. Sin ellas están apagados (ver [avisos.md](avisos.md)). |
| `REVIEW_EMAIL`, `REVIEW_CODE`, `REVIEW_PASSWORD`, `MODERATION_WEBHOOK_URL`, `MODERATION_EMAILS` | Opcionales, de la app de iPhone y las denuncias (ver [ARQUITECTURA.md](../ARQUITECTURA.md#aplicación-de-iphone)). |

## Cómo se cambia el esquema

1. Rama `feat/...` desde `origin/preprod`.
2. Nueva migración en `supabase/migrations/AAAAMMDDHHMMSS_nombre.sql`. Nunca se edita una migración ya aplicada: se añade otra.
3. Se actualiza este documento y se añade la entrada en la [bitácora](bitacora/).
4. Se aplica en Supabase **solo con confirmación explícita del responsable** (hay un único entorno, ver [decisión 0001](decisiones/0001-supabase-un-solo-entorno.md)). El nombre del archivo debe coincidir con la versión que registra Supabase (`list_migrations` o la tabla `supabase_migrations.schema_migrations`).
5. PR hacia `preprod`.

## Historial de migraciones

| Versión | Archivo | Qué hace | Aplicada |
| --- | --- | --- | --- |
| `20261109213854` | [esquema_inicial](../supabase/migrations/20261109213854_esquema_inicial.sql) | Crea `days`, `questions`, `answers`, `daily_scores`, RLS y permisos. | 2026-11-09, por Luis con Claude Code |
| `20261109222550` | [almacen_imagenes](../supabase/migrations/20261109222550_almacen_imagenes.sql) | Crea el almacén público `imagenes` de Storage (máx. 5 MB por archivo; JPEG, PNG, WebP y SVG). | 2026-11-09, por Luis con Claude Code |
| `20261110120000` | [jornadas_generadas](../supabase/migrations/20261110120000_jornadas_generadas.sql) | `days.source` admite `ia`; activa `pg_cron` y `pg_net` y programa la tarea `generar-jornada` (00:01 de Madrid). | **Pendiente**: no hace falta hasta marzo de 2027 y necesita una clave de OpenAI. El secreto `cron_secret` ya está en Vault |
| `20261111125432` | nombres_de_usuario (archivo en otra rama) | Crea `usernames`. | Aplicada en Supabase; el archivo no está en esta rama |
| `20261112005952` | [duelos](../supabase/migrations/20261112005952_duelos.sql) | Crea la tabla `duels` (duelos 1 vs 1) con RLS y sin permisos públicos. | 2026-11-12, por Luis con Claude Code |
| `20261112010003` | [ligas](../supabase/migrations/20261112010003_ligas.sql) | Crea `leagues`, `league_members` (con el disparador del límite de 15) y `daily_results`, con RLS y sin permisos públicos. | 2026-11-12, por Luis con Claude Code |
| `20261112140721` | [referidos](../supabase/migrations/20261112140721_referidos.sql) | Crea `referral_codes` y `referrals` (Circuito de amigos), con RLS y sin permisos públicos. | 2026-11-12, por Luis con Claude Code |
| `20261115162316` | [preguntas_comunidad](../supabase/migrations/20261115162316_preguntas_comunidad.sql) | Crea `player_progress`, `community_proposals`, `community_votes` y sus funciones, con RLS y sin permisos públicos. | 2026-11-15, por Luis con Claude Code |
| `20261115162701` | [libro_contable](../supabase/migrations/20261115162701_libro_contable.sql) | Crea `ledger`, la vista `ledger_daily`, `wallet_move` y una `progress_save` de siete parámetros, y vuelve a crear `community_propose` y `community_vote` para que apunten cada movimiento. No borra las funciones antiguas. | 2026-11-15, por Luis con Claude Code |
| `20261115162719` | [experiencia_y_misiones](../supabase/migrations/20261115162719_experiencia_y_misiones.sql) | Añade `xp`, `stats` y `stats_version` a `player_progress`. | 2026-11-15, por Luis con Claude Code |
| `20261115162737` | [inventario](../supabase/migrations/20261115162737_inventario.sql) | Crea `items` (piezas de cada jugador con cuenta), con RLS y sin permisos públicos. | 2026-11-15, por Luis con Claude Code |
| `20261115171046` | [ediciones](../supabase/migrations/20261115171046_ediciones.sql) | Crea `collectibles`, `edition_counters` y `edition_next` (ediciones de colección), con RLS y sin permisos públicos. | 2026-11-15, por Luis con Claude Code |
| `20261116003548` | [mercado](../supabase/migrations/20261116003548_mercado.sql) | Crea `listings`, `bids` y las funciones `market_list`, `market_cancel`, `market_buy`, `market_bid`, `market_settle`, `market_owners` y `market_pay` (mercado con subastas), con RLS y sin permisos públicos. | 2026-11-16, por Luis con Claude Code |
| `20261116005727` | [intercambios](../supabase/migrations/20261116005727_intercambios.sql) | Crea `trades` y las funciones `trade_join`, `trade_offer`, `trade_confirm`, `trade_cancel` y `trade_free` (intercambios privados), con RLS y sin permisos públicos. | 2026-11-16, por Luis con Claude Code |
| `20261116094407` | [suscripciones](../supabase/migrations/20261116094407_suscripciones.sql) | Crea `subscriptions` (quién tiene la suscripción y hasta cuándo), con RLS y sin permisos públicos. | 2026-11-16, por Luis con Claude Code |
| `20261116101427` | [ordenes_y_deseos](../supabase/migrations/20261116101427_ordenes_y_deseos.sql) | Crea `buy_orders`, `wishlist` y las funciones `market_order`, `market_order_cancel`, `market_sell_now` y `wishlist_counts`; `listings.sold_by` acepta `orden`. | 2026-11-16, por Luis con Claude Code |
| `20261116102311` | [vitrinas](../supabase/migrations/20261116102311_vitrinas.sql) | Crea `showcases` y la función `showcase_ranking` (vitrinas de colecciones), con RLS y sin permisos públicos. | 2026-11-16, por Luis con Claude Code |
| `20261116231953` | [rangos](../supabase/migrations/20261116231953_rangos.sql) | Crea `ranks` (clasificatorias de los duelos), con RLS y sin permisos públicos. | 2026-11-17, por Luis con Claude Code (el archivo se llamaba `20261112200000_rangos.sql`) |
| `20261119111347` | [tendencias](../supabase/migrations/20261119111347_tendencias.sql) | Crea `trend_answers` y `trend_community` para la partida diaria de gráficas. | 2026-11-19, por Álvaro con Codex y autorización expresa (antes `20261117120000`) |
| `20261119111359` | [repeticiones_tendencias](../supabase/migrations/20261119111359_repeticiones_tendencias.sql) | Amplía a seis rondas y registra el desbloqueo en `trend_replays`. | 2026-11-19, por Álvaro con Codex y autorización expresa (antes `20261117130000`) |
| `20261119111402` | [partidas_ilimitadas_tendencias](../supabase/migrations/20261119111402_partidas_ilimitadas_tendencias.sql) | Elimina el límite de rondas y registra el desbloqueo por partida. | 2026-11-19, por Álvaro con Codex y autorización expresa (antes `20261118030040`) |
| `20261119111406` | [trazos_individuales_tendencias](../supabase/migrations/20261119111406_trazos_individuales_tendencias.sql) | Añade el cursor de trazos y la función `trend_traces`. | 2026-11-19, por Álvaro con Codex y autorización expresa (antes `20261118035240`) |
| `20261119055720` | [ascension](../supabase/migrations/20261119055720_ascension.sql) | Crea `ascension_runs`, índice parcial de diarias completadas, RLS y permisos de servidor. | 2026-11-19, por Álvaro con Codex y autorización expresa (generada inicialmente como `20261119054236`) |

| `20261119111409` | [anuncios_continuacion](../supabase/migrations/20261119111409_anuncios_continuacion.sql) | Crea `continuation_states`, RLS y permisos privados de servidor para recibos y prácticas. | 2026-11-19, por Álvaro con Codex y autorización expresa (antes `20261119061307`) |
| `20261119111924` | [amigos_y_chat](../supabase/migrations/20261119111924_amigos_y_chat.sql) | Crea `social_profiles` y `social_contacts` (panel de amigos), con RLS y sin permisos públicos. | 2026-11-21, por Luis desde el editor SQL (ver [Panel de amigos](#panel-de-amigos)) |
| `20261121120000` | [salon_multijugador](../supabase/migrations/20261121120000_salon_multijugador.sql) | Crea `casino_rooms` (Salón multijugador), con RLS y sin permisos públicos. | 2026-11-21, por Luis desde el editor SQL (ver [Salón multijugador](#salón-multijugador)) |
| `20261126120000` | [lobby](../supabase/migrations/20261126120000_lobby.sql) | Crea `lobby_presence` (sin registro en el WAL) y `lobby_events` (Lobby público, con el índice único de turnos `lobby_events_slot_idx`), con RLS y sin permisos públicos. | **Pendiente**: aplicar con confirmación del responsable. Hasta entonces `/api/lobby` responde 503 |
| `20261126120100` | [amigos_aspecto](../supabase/migrations/20261126120100_amigos_aspecto.sql) | Añade `social_profiles.look` (avatar en la lista de amigos). | 2026-12-30, por Luis desde el editor SQL |
| `20261201120000` | [amigos_solicitudes](../supabase/migrations/20261201120000_amigos_solicitudes.sql) | Añade `social_contacts.requested_by` (solicitudes por nombre de usuario) y el permiso de borrado para `service_role`. | 2026-12-01, por Luis desde el editor SQL |
| `20261230100000` | [moderacion](../supabase/migrations/20261230100000_moderacion.sql) | Crea `reports`, `player_blocks`, `sanctions` y `sanction_marks` y las funciones `report_add`, `report_resolve`, `sanction_mark_keep` y `sanction_mark_apply`, con RLS y sin permisos públicos. | 2026-12-29, por Luis desde el editor SQL |
| `20261230110000` | [borrar_cuenta](../supabase/migrations/20261230110000_borrar_cuenta.sql) | Crea `account_erase`, que borra los datos de un jugador, y `player_taken`, que dice si un jugador ya tiene cuenta. No borra nada al aplicarla. | 2026-12-29, por Luis desde el editor SQL |
| `20261230120000` | [guardado_con_version](../supabase/migrations/20261230120000_guardado_con_version.sql) | Vuelve a crear `progress_save` (siete parámetros) para que no pise un progreso guardado con otra versión. No toca datos. | 2026-12-29, por Luis desde el editor SQL |
| `20261230130000` | [avisos](../supabase/migrations/20261230130000_avisos.sql) | Crea `avisos_preferencias`, `avisos_aparatos`, `avisos_enviados` y `aviso_reservar`, vuelve a crear `account_erase` para que los borre y programa la tarea `enviar-avisos`. No borra nada al aplicarla. | 2026-12-30, por Luis desde el editor SQL |
| `20261231100000` | [compras_de_apple](../supabase/migrations/20261231100000_compras_de_apple.sql) | Crea `apple_purchases` (las compras de la app de iPhone) y el disparador que las deja sin dueño al borrar la cuenta, con RLS y sin permisos públicos. No toca datos. | 2026-12-30, por Luis desde el editor SQL |
| `20261231110000` | [denuncias_una_vez](../supabase/migrations/20261231110000_denuncias_una_vez.sql) | Añade `reports.resolved_by` y vuelve a crear `report_resolve` (cinco parámetros, los tres últimos opcionales) para que una denuncia se resuelva una sola vez, y `report_add` (los mismos parámetros) para que ninguna se pierda por el tope. Se puede repetir y no toca datos. | **Pendiente**: la pega Luis en el editor SQL. Hasta entonces la página funciona sin decir quién resolvió |

## Pendiente

- **Más contenido**: las jornadas escritas a mano terminan el 28 de marzo de 2027 ([decisión 0145](decisiones/0145-jornadas-a-mano-hasta-marzo.md)). Con la generación diaria (decisión 0017) cada fecha posterior tendrá su jornada `ia` desde la noche anterior; falta configurarla (migración, Vault y variables de Vercel).
- No se migran las respuestas de `runtime/answers.json`: son pruebas locales.

## Traza la tendencia

La migración `20261119111347_tendencias` añade `trend_answers`. La clave primaria `(scope, day, player_hash, round)` protege el primer intento de cada ronda. La fila conserva el identificador de la gráfica y el array de estimaciones por mes o año. `scope` separa la muestra de Vercel Preview de la pública dentro del mismo proyecto de Supabase. La tabla tiene RLS y el acceso se concede a `service_role`.

El banco de series, las simulaciones y la lógica de puntuación se cargan en el servidor. Las versiones anteriores consultaban la función `trend_community` para mostrar la media.

La migración `20261119111359_repeticiones_tendencias` añade las primeras tres rondas adicionales y crea `trend_replays`. Tiene RLS y acceso de lectura y escritura solo desde `service_role`.

La migración `20261119111402_partidas_ilimitadas_tendencias` amplía `round` a entero y elimina el tope de seis rondas. `trend_replays` pasa a tener clave primaria `(scope, day, player_hash, game)` y conserva los desbloqueos anteriores como `game = 1`.

La migración `20261119111406_trazos_individuales_tendencias` añade un cursor numérico indexado a las respuestas. `trend_traces` requiere que el solicitante haya revelado la gráfica y devuelve únicamente los vectores de estimaciones de los demás y el cursor de la siguiente página. Recupera hasta 200 por llamada, cuenta solo el primer trazo de cada jugador por gráfica y separa fecha y entorno. Solo `service_role` tiene permiso de ejecución.

## Ascensión

La migración `20261119055720_ascension` está aplicada en el único proyecto compartido. Crea `public.ascension_runs` sin modificar tablas ni datos anteriores.

| Columna | Tipo | Uso |
| --- | --- | --- |
| `scope` | `text` | `publico` o `preview`; separa los resultados por entorno. |
| `day` | `date` | Fecha de la edición en Madrid. |
| `player_hash` | `text` | SHA-256 de la identidad del servidor, 64 caracteres hexadecimales. |
| `game` | `integer` | 0 para la diaria; positivos para prácticas. |
| `version` | `integer` | Versión creciente para actualización optimista. |
| `edition` | `text` | Huella de la versión y de las siete categorías de la partida. |
| `score` | `integer` | Puntuación acumulada entre 0 y 700, calculada por el servidor. |
| `finished_at` | `timestamptz` | Se completa al resolver la séptima respuesta. |
| `state` | `jsonb` | Estado privado: identificadores de las siete categorías (`v:2`; las filas antiguas llevan la copia entera), fase, plazos y resultados. |

La clave primaria es `(scope, day, player_hash, game)`. `ascension_daily_scores` indexa `(scope, day, edition, score DESC, player_hash)` solo para `game=0` y `finished_at IS NOT NULL`. Las inserciones ignoran conflictos sin sobreescribir y las actualizaciones filtran la versión anterior; el servidor reintenta tras un conflicto.

RLS está activado; `public`, `anon` y `authenticated` no tienen permisos. Solo `service_role` tiene SELECT, INSERT y UPDATE. No hay políticas públicas: el aviso informativo «RLS enabled, no policy» es deliberado para esta tabla privada, igual que las demás tablas de servidor. La revisión posterior confirmó `anon_select=false`, `authenticated_select=false` y permisos de escritura del servidor. No se permite consultar el JSON desde el navegador; `/api/ascension` devuelve una vista limitada sin respuestas futuras ni identidades de rivales.

De los textos rechazados solo se guarda el último de una ronda perdida por tiempo (`guess`), para enseñárselo a quien lo escribió; se borra con la cuenta. Los resultados admitidos conservan el nombre canónico, puntos y fuentes. La clasificación devuelve puntuaciones agregadas de diarias de la misma edición y excluye prácticas. El almacén local es `ascension.json`, al lado del archivo de respuestas configurado. Las pruebas usan datos temporales y Supabase simulado; no insertan jugadores de prueba en la base compartida.

## Continuación con anuncios

`20261119111409_anuncios_continuacion.sql` crea `continuation_states`. Clave primaria `(scope, day, player_hash, key)`, estado JSON de objeto, versión positiva y fecha de creación. El ámbito y el hash se validan con restricciones; `key` admite `ad:daily`, `ad:trends`, `ad:duel`, `ad:duel3`, `ad:ranked`, `ad:practice` o `daily:<uuid>`.

Archivo Vivo guarda su partida y el contador de anuncios en una sola fila privada `ad:practice` por jugador. Los ámbitos `archivo-vivo-publico` y `archivo-vivo-preview` separan los entornos y las modalidades. La fecha técnica fija `1970-01-01` permite recuperar la misma partida sin depender del día en que se abrió. `state.initialDay` y `state.ad.date` usan la fecha real de Madrid. `state.seen` son las fotos de hoy y `state.known`, desde el 29 de diciembre de 2026, todas las que esa persona ha visto: sirve para sacar primero las nuevas y avisar de las repetidas. No necesita migración; en las filas anteriores se completa sola. La actualización por versión vincula un recibo a una partida y permite recuperar la misma partida tras un reintento. El motor usa la tabla y permisos existentes.

Las filas `ad:` conservan un anuncio pendiente con plazo y los recibos completados. Las filas `daily:` guardan tres preguntas editoriales y las primeras estimaciones de la práctica. No contienen saldos ni premios. El contador y los recibos se actualizan con filtro de versión; las inserciones no sobrescriben conflictos. Las lecturas paginadas no introducen un máximo artificial de partidas.

RLS activado y todos los permisos revocados a `public`, `anon` y `authenticated`; `service_role` recibe SELECT, INSERT y UPDATE. Solo la API devuelve el estado necesario al jugador identificado. Las pruebas verifican esquema, permisos y conflictos de versión en Postgres local. Aplicada en el proyecto compartido con autorización expresa de Álvaro. La consulta posterior confirma RLS, ausencia de permisos públicos y acceso de servidor; las seis modalidades de `/api/continuacion` y `/api/tendencias` responden HTTP 200 desde preprod. No se migran datos de prueba locales.

## Panel de amigos

La [migración 20261119111924](../supabase/migrations/20261119111924_amigos_y_chat.sql) añade dos tablas para `POST /api/social`. Luis ejecutó el SQL en el proyecto compartido el 21 de noviembre de 2026 desde el editor SQL.

| Tabla | Datos y restricciones |
| --- | --- |
| `social_profiles` | Clave `(scope, player_hash)`, apodo explícito, token de invitación único por ámbito, última presencia, última señal de juego y visibilidad de actividad. |
| `social_contacts` | Una amistad por par ordenado y ámbito, con identificador UUID. Ambas referencias son al perfil del mismo ámbito. Guarda hasta 60 mensajes (los retos son mensajes con `kind: 'reto'`), la versión de escritura, quién bloqueó la relación si se bloqueó y, si aún es una solicitud por nombre, quién la pidió (`requested_by`). |

`scope` separa `publico` y `preview`. Las búsquedas de amistades usan la clave del par y un índice para el segundo integrante. Las tablas tienen RLS y permisos explícitos de lectura, inserción y actualización para `service_role`. La API verifica la sesión y la pertenencia a la conversación antes de enviar datos a los dos participantes.

## Salón multijugador

La [migración 20261121120000](../supabase/migrations/20261121120000_salon_multijugador.sql) crea `casino_rooms`. Luis ejecutó el SQL en el proyecto compartido el 21 de noviembre de 2026 desde el editor SQL. Cada ámbito (`preview`, `publico`) tiene una fila con presencia temporal, mesas y el saldo ficticio por cuenta. La versión permite guardar en una misma escritura el reparto, el cobro y la liquidación de cada mano. RLS está activado y solo `service_role` puede leer, insertar o actualizar. `POST /api/casino` valida la sesión, consulta las amistades y devuelve a cada jugador solo su mano hasta el resultado. En local se guarda en `runtime/casino.json`. Desde la [decisión 0117](decisiones/0117-salon-mesas-a-pantalla-completa-y-holdem.md) cada mesa guarda la mano de Texas Hold'em en curso (baraja, cartas, apuestas y turno); el esquema no cambia.

Desde la [decisión 0122](decisiones/0122-salon-gestos-correr-saltar-y-chat.md), el `state` de cada fila guarda también `chat` (los 40 últimos mensajes del chat del Salón, con quién los escribió) y, en la presencia de cada jugador, `act` (su último gesto o salto). No cambia el esquema.

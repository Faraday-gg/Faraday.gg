# Base de datos (Supabase)

Cómo está la base de datos hoy: qué guarda, quién entra y cómo se cambia. El detalle de cada tabla está en la carpeta [base-de-datos/](base-de-datos/), por grupos.

- **Proyecto:** `Faraday Game` (`umiqvlccxxafvafroxii`).
- **Un solo entorno**, producción ([0001](decisiones/0001-supabase-un-solo-entorno.md)). Las Preview de Vercel y tu ordenador, si le pones las variables, **escriben en la misma base de datos que ve la gente**.
- Las variables de entorno y las cuentas están en [servicios.md](servicios.md).
- Si algo de aquí no coincide con Supabase, manda Supabase y se corrige este documento.

## Qué está en Supabase y qué no

| Dato | Dónde vive |
| --- | --- |
| Jornadas, preguntas y sus fotos | **Supabase.** La API las lee de ahí |
| Original del contenido | Repositorio: `dist/questions.json`, `content/`, `content-engine.mjs`, `research/`. Se revisa por PR y Vercel lo publica al desplegar producción |
| Copia de respaldo del contenido | Repositorio: `dist/questions.js` y `dist/assets/`. La web la usa si la API no responde |
| Respuestas, duelos, ligas, amigos, partidas, faradios y piezas | **Supabase** |
| Cuentas | **Supabase Auth** (`auth.users`), sin tablas propias |
| Notas e historial de cada jugador | Solo en su navegador (`localStorage`) |
| Progreso sin cuenta | En su navegador. Las respuestas se recuperan de `answers` con la cookie del jugador ([0009](decisiones/0009-jugador-sin-registro-con-cookie.md)) |
| Nombre, precio y tirada de las piezas y ediciones | Repositorio: `dist/avatar.js` |
| Premios, topes y reglas | Repositorio: `lib/` |

En local, sin las variables de Supabase, todo se guarda en `runtime/` (los duelos, en memoria). Esos archivos no se suben ni se migran.

## Índice de tablas

Los jugadores van siempre como `player_hash`: el SHA-256 de su UUID. El UUID no se guarda en ninguna tabla nuestra.

| Tabla | Para qué | Detalle |
| --- | --- | --- |
| `days`, `questions` | Jornadas y sus tres preguntas | [contenido](base-de-datos/contenido.md) |
| `answers` | Una respuesta por pregunta y jugador | [contenido](base-de-datos/contenido.md#answers) |
| `daily_results` | Resultado del reto jugado en su día | [contenido](base-de-datos/contenido.md#daily_results) |
| Almacén `imagenes` | Fotos de las preguntas | [contenido](base-de-datos/contenido.md#almacén-imagenes) |
| `duels` | Una fila por duelo, con su estado completo | [duelos y rangos](base-de-datos/duelos-y-rangos.md#duels) |
| `ranks` | Rango de cada jugador en las clasificatorias | [duelos y rangos](base-de-datos/duelos-y-rangos.md#ranks) |
| `leagues`, `league_members` | Ligas de amigos y sus miembros | [social](base-de-datos/social.md#ligas-de-amigos) |
| `referral_codes`, `referrals` | Circuito de amigos: códigos y quién invitó a quién | [social](base-de-datos/social.md#circuito-de-amigos) |
| `social_profiles`, `social_contacts` | Amigos, solicitudes y mensajes | [social](base-de-datos/social.md#amigos-y-mensajes) |
| `community_proposals`, `community_votes` | Preguntas propuestas y sus votos | [social](base-de-datos/social.md#preguntas-de-la-comunidad) |
| `player_progress` | Progreso, saldo y experiencia de cada cuenta | [economía](base-de-datos/economia.md#player_progress) |
| `ledger`, vista `ledger_daily` | Un apunte por cada cambio de saldo | [economía](base-de-datos/economia.md#ledger) |
| `items` | Piezas del armario de cada cuenta | [economía](base-de-datos/economia.md#items) |
| `collectibles`, `edition_counters` | Unidades numeradas de las ediciones | [economía](base-de-datos/economia.md#ediciones-de-colección) |
| `listings`, `bids`, `buy_orders`, `wishlist` | Mercado: anuncios, pujas, órdenes y deseos | [economía](base-de-datos/economia.md#mercado) |
| `trades` | Intercambios privados | [economía](base-de-datos/economia.md#intercambios) |
| `showcases` | Vitrinas de colecciones | [economía](base-de-datos/economia.md#vitrinas) |
| `subscriptions` | Quién tiene Plus y hasta cuándo | [economía](base-de-datos/economia.md#subscriptions) |
| `apple_purchases` | Compras de Plus en la app de iPhone | [economía](base-de-datos/economia.md#apple_purchases) |
| <a id="traza-la-tendencia"></a>`trend_answers`, `trend_replays` | Traza: trazos y partidas extra | [juegos](base-de-datos/juegos.md#traza-la-tendencia) |
| <a id="ascension"></a>`ascension_runs` | Ascensión: diarias y prácticas | [juegos](base-de-datos/juegos.md#ascensión) |
| `continuation_states` | Recibos de anuncios, retos extra y Archivo Vivo | [juegos](base-de-datos/juegos.md#continuaciones) |
| `casino_rooms` | Salón | [juegos](base-de-datos/juegos.md#salón) |
| `reports`, `player_blocks`, `sanctions`, `sanction_marks` | Denuncias, bloqueos y sanciones | [cuentas y moderación](base-de-datos/cuentas-y-moderacion.md#denuncias-bloqueos-y-sanciones) |
| `avisos_preferencias`, `avisos_aparatos`, `avisos_enviados` | Avisos push | [cuentas y moderación](base-de-datos/cuentas-y-moderacion.md#avisos-push) |
| `usernames` | **Sin uso.** Está en Supabase, pero ni el código ni las migraciones del repositorio la nombran | |

`lobby_presence` y `lobby_events` **no existen** ([por qué](base-de-datos/social.md#lobby)).

## Uso desde la app

`lib/stores.mjs` y los `lib/*-store.mjs` hablan con la API REST de Supabase (PostgREST), sin SDK, con la clave secreta en la cabecera `apikey`. El navegador nunca llama a la base de datos: pasa siempre por nuestra API.

Tres reglas que se repiten en todo el código:

- **Dos peticiones a la vez no se pisan.** Las filas con `version` se guardan exigiendo la versión leída (`?version=eq.N`). Si no vuelve ninguna fila, otra petición se adelantó: se lee de nuevo y se repite.
- **Lo que mueve faradios va en una función de la base de datos**, no en varias llamadas.
- **PostgREST corta en 1000 filas** aunque se pidan más. Lo que pueda crecer y tenga que leerse entero se lee por páginas.

Si una tabla falta o Supabase falla, el resto del juego sigue, pero **cada parte reacciona a su manera: mira la ruta concreta.** Lo normal es un 503. Las preguntas salen del respaldo local (salvo un lunes desde el 4-1-2027, [0172](decisiones/0172-lunes-de-la-comunidad-de-verdad.md)), el cupo de duelos deja jugar y el plan pasa a gratuito. Avisos y moderación vuelven a probar a los 5 minutos, así que al aplicar su migración no hace falta volver a desplegar.

## Seguridad y acceso

- **Solo entra el servidor**, con la clave secreta ([0002](decisiones/0002-acceso-a-supabase-solo-desde-el-servidor.md)). Esa clave vive en variables de entorno: nunca en Git, en `dist/` ni en el navegador.
- Todas las tablas tienen **RLS activado y ninguna política**, y ni `anon` ni `authenticated` tienen permisos, tampoco para ejecutar funciones. Con la clave pública no se lee ni se escribe nada.
- Las fotos son la excepción: se leen por URL, porque ya se ven en la web.
- **Una tabla nueva necesita su `grant` a `service_role`.** Supabase [ya no da permisos solo](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically). Sin él, el servidor no entra. Lo comprueba `tests/moderacion.test.mjs`.
- **Una función nueva necesita `revoke execute … from public, anon, authenticated`.** Por defecto la puede ejecutar cualquiera. Si la llama el servidor, añade `grant execute … to service_role`; si solo la usa otra función, quítaselo también a `service_role`.

Avisos del panel de Supabase que son normales:

| Aviso | Por qué |
| --- | --- |
| «RLS Enabled No Policy» | Es lo que queremos: nadie entra salvo el servidor |
| «Public Can Execute SECURITY DEFINER Function», sobre `rls_auto_enable()` | La crea Supabase para activar RLS en las tablas nuevas. No se puede llamar desde fuera |
| «Function Search Path Mutable», sobre las funciones del saldo y de la comunidad | Riesgo bajo: no las ejecuta nadie de fuera y usan nombres completos |
| Protección de contraseñas filtradas desactivada | Los jugadores no usan contraseña. Solo la tendría la cuenta con la que Apple revisa la app |

## Tareas programadas

`pg_cron` y `pg_net` llaman a nuestra API con el secreto `cron_secret`, guardado en Vault. **Tiene que ser igual que `CRON_SECRET` de Vercel**: si se cambia uno, se cambia el otro. Se crea a mano en el editor SQL y nunca va al repositorio.

| Tarea | Cuándo | Qué hace | Estado |
| --- | --- | --- | --- |
| `enviar-avisos` | Cada 15 minutos | Borra los apuntes de más de 30 días y los aparatos sin renovar en 90. Si queda algún aparato de la web publicada y existe el secreto, llama a `/api/avisos-enviar` | Funcionando |
| `generar-jornada` | 22:01 y 23:01 UTC | Llama a `/api/generar-dia`, que crea la jornada siguiente con OpenAI. Vercel también la llama a diario como respaldo (`crons` de `vercel.json`) | Sin aplicar ([pasos](mejoras/activar-jornada-diaria.md)) |
| `reintentar-lunes` | Domingos, 6:11, 10:11, 15:11, 18:11 y 20:11 UTC | Llama a lo mismo, por si el lunes de la comunidad aún no ha salido. Si ya está, no hace nada | Sin aplicar, en la misma migración |

La dirección `https://faraday-gg-two.vercel.app` está escrita dentro de las tres tareas. **Si la web deja de responder ahí, hay que volver a programarlas**: cambiar el dominio en Vercel no las cambia.

Para ver qué ha pasado:

```sql
select * from cron.job_run_details order by start_time desc limit 10;
select * from net._http_response order by created desc limit 10;
```

## Cómo se cambia el esquema

1. **Crea un archivo nuevo** en `supabase/migrations/`, con el nombre `AAAAMMDDHHMMSS_nombre.sql`. **Nunca edites una migración ya aplicada**: añade otra.
2. Pon en él RLS, los `revoke` y los `grant` (ver [Seguridad y acceso](#seguridad-y-acceso)). En las funciones, `set search_path = ''` y nombres completos (`public.tabla`).
3. Si la tabla guarda algo de un jugador, **añádela a `account_erase`** en la misma migración ([cómo](base-de-datos/cuentas-y-moderacion.md#borrar-la-cuenta)).
4. Si vuelves a crear una función, parte de su versión más nueva. Búscala en todas las migraciones: varias se han escrito más de una vez.
5. Haz que el código funcione también **sin** la migración. Entre publicar y aplicarla pasa un rato, y no debe caerse nada más que lo nuevo.
6. En la misma PR, actualiza el archivo del grupo y añade la fila al [historial](#historial-de-migraciones), con el estado «sin aplicar».
7. **No la apliques sin permiso expreso del responsable, y solo con la PR ya aceptada.** No hay base de datos de pruebas: lo que se rompa, se rompe en producción. Las aplica Luis, pegándolas en el editor SQL del panel.
8. Al aplicarla, cambia el estado a «aplicada el AAAA-MM-DD» y apúntalo en [servicios](servicios.md#cambios).

Si se aplica con la herramienta de migraciones en vez de pegarla, Supabase le pone su propia versión. El archivo se renombra con ella.

Lo que se pega en el editor SQL no queda en el historial de Supabase. Para saber si una está aplicada, mira si existen sus tablas y funciones, no ese historial.

Para probar una función sin dejar rastro, escribe un bloque `do $$ … $$` que cree jugadores de prueba, la recorra y termine con `raise exception`. El error deshace todo. Después, comprueba que las tablas siguen como estaban.

## Historial de migraciones

| Versión | Archivo | Qué hace | Estado |
| --- | --- | --- | --- |
| `20261109213854` | [esquema_inicial](../supabase/migrations/20261109213854_esquema_inicial.sql) | Jornadas, preguntas, respuestas y `daily_scores` | aplicada el 2026-11-09 |
| `20261109222550` | [almacen_imagenes](../supabase/migrations/20261109222550_almacen_imagenes.sql) | Almacén público de fotos | aplicada el 2026-11-09 |
| `20261112005952` | [duelos](../supabase/migrations/20261112005952_duelos.sql) | `duels` | aplicada el 2026-11-12 |
| `20261112010003` | [ligas](../supabase/migrations/20261112010003_ligas.sql) | Ligas, miembros con su tope de 15 y `daily_results` | aplicada el 2026-11-12 |
| `20261112140721` | [referidos](../supabase/migrations/20261112140721_referidos.sql) | Circuito de amigos | aplicada el 2026-11-12 |
| `20261115162316` | [preguntas_comunidad](../supabase/migrations/20261115162316_preguntas_comunidad.sql) | `player_progress`, propuestas y votos | aplicada el 2026-11-15 |
| `20261115162701` | [libro_contable](../supabase/migrations/20261115162701_libro_contable.sql) | `ledger`, `wallet_move` y `progress_save` de siete parámetros | aplicada el 2026-11-15 |
| `20261115162719` | [experiencia_y_misiones](../supabase/migrations/20261115162719_experiencia_y_misiones.sql) | `xp`, `stats` y `stats_version` en `player_progress` | aplicada el 2026-11-15 |
| `20261115162737` | [inventario](../supabase/migrations/20261115162737_inventario.sql) | `items` | aplicada el 2026-11-15 |
| `20261115171046` | [ediciones](../supabase/migrations/20261115171046_ediciones.sql) | Unidades numeradas y `edition_next` | aplicada el 2026-11-15 |
| `20261116003548` | [mercado](../supabase/migrations/20261116003548_mercado.sql) | Anuncios, pujas y sus funciones | aplicada el 2026-11-16 |
| `20261116005727` | [intercambios](../supabase/migrations/20261116005727_intercambios.sql) | `trades` y sus funciones | aplicada el 2026-11-16 |
| `20261116094407` | [suscripciones](../supabase/migrations/20261116094407_suscripciones.sql) | `subscriptions` | aplicada el 2026-11-16 |
| `20261116101427` | [ordenes_y_deseos](../supabase/migrations/20261116101427_ordenes_y_deseos.sql) | Órdenes de compra y lista de deseos; `sold_by` admite `orden` | aplicada el 2026-11-16 |
| `20261116102311` | [vitrinas](../supabase/migrations/20261116102311_vitrinas.sql) | `showcases` y su clasificación | aplicada el 2026-11-16 |
| `20261116231953` | [rangos](../supabase/migrations/20261116231953_rangos.sql) | `ranks` | aplicada el 2026-11-17 |
| `20261119055720` | [ascension](../supabase/migrations/20261119055720_ascension.sql) | `ascension_runs` | aplicada el 2026-11-19 |
| `20261119111347` | [tendencias](../supabase/migrations/20261119111347_tendencias.sql) | `trend_answers` y `trend_community` | aplicada el 2026-11-19 |
| `20261119111359` | [repeticiones_tendencias](../supabase/migrations/20261119111359_repeticiones_tendencias.sql) | Rondas extra y `trend_replays` | aplicada el 2026-11-19 |
| `20261119111402` | [partidas_ilimitadas_tendencias](../supabase/migrations/20261119111402_partidas_ilimitadas_tendencias.sql) | Quita el máximo de rondas; un desbloqueo por partida | aplicada el 2026-11-19 |
| `20261119111406` | [trazos_individuales_tendencias](../supabase/migrations/20261119111406_trazos_individuales_tendencias.sql) | `trace_id` y `trend_traces` | aplicada el 2026-11-19 |
| `20261119111409` | [anuncios_continuacion](../supabase/migrations/20261119111409_anuncios_continuacion.sql) | `continuation_states` | aplicada el 2026-11-19 |
| `20261119111924` | [amigos_y_chat](../supabase/migrations/20261119111924_amigos_y_chat.sql) | `social_profiles` y `social_contacts` | aplicada el 2026-11-21 |
| `20261121120000` | [salon_multijugador](../supabase/migrations/20261121120000_salon_multijugador.sql) | `casino_rooms` | aplicada el 2026-11-21 |
| `20261126120000` | [lobby](../supabase/migrations/20261126120000_lobby.sql) | `lobby_presence` y `lobby_events`. El lobby se retiró de la portada ([por qué](base-de-datos/social.md#lobby)) | no hace falta |
| `20261126120100` | [amigos_aspecto](../supabase/migrations/20261126120100_amigos_aspecto.sql) | `social_profiles.look` | aplicada el 2026-12-30 |
| `20261201120000` | [amigos_solicitudes](../supabase/migrations/20261201120000_amigos_solicitudes.sql) | `social_contacts.requested_by` y permiso para borrar | aplicada el 2026-12-01 |
| `20261230100000` | [moderacion](../supabase/migrations/20261230100000_moderacion.sql) | Denuncias, bloqueos, sanciones y sus huellas | aplicada el 2026-12-29 |
| `20261230110000` | [borrar_cuenta](../supabase/migrations/20261230110000_borrar_cuenta.sql) | `account_erase` y `player_taken` | aplicada el 2026-12-29 |
| `20261230120000` | [guardado_con_version](../supabase/migrations/20261230120000_guardado_con_version.sql) | `progress_save` no pisa un progreso de otra versión | aplicada el 2026-12-29 |
| `20261230130000` | [avisos](../supabase/migrations/20261230130000_avisos.sql) | Tablas de los avisos, `aviso_reservar`, `enviar-avisos` y `account_erase` con el borrado de los avisos | aplicada el 2026-12-30 |
| `20261231100000` | [compras_de_apple](../supabase/migrations/20261231100000_compras_de_apple.sql) | `apple_purchases` y sus dos disparadores | aplicada el 2026-12-30 |
| `20261231110000` | [denuncias_una_vez](../supabase/migrations/20261231110000_denuncias_una_vez.sql) | `reports.resolved_by`; `report_resolve` y `report_add` nuevas | aplicada el 2026-12-30 |
| `20261231120000` | [jornadas_de_la_comunidad](../supabase/migrations/20261231120000_jornadas_de_la_comunidad.sql) | Admite `source = 'ia'`, crea `save_generated_day`, `community_carry` y el disparador de la autoría, cambia `community_propose` y programa `generar-jornada` y `reintentar-lunes` ([pasos](mejoras/activar-jornada-diaria.md)) | sin aplicar |

Supabase tiene además aplicada `20261111125432_nombres_de_usuario`, que creó `usernames`. Su archivo no está en el repositorio.

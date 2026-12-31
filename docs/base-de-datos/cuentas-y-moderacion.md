# Base de datos: cuentas, moderación y avisos

Vuelve al [índice](../base-de-datos.md). Todas las tablas tienen RLS y permisos solo para `service_role`.

## Cuentas

Las cuentas están en Supabase Auth (`auth.users`), sin tablas propias ([0022](../decisiones/0022-inicio-de-sesion-desde-el-servidor.md)). `app_metadata.jugador` guarda el UUID del jugador enlazado a la cuenta. En el resto de tablas ese jugador es su SHA-256.

`player_taken(p_player, p_except)` dice si un jugador ya es de otra cuenta. La llama `lib/auth.mjs` antes de dar a una cuenta nueva el jugador del dispositivo, para que **dos cuentas no compartan progreso** ([0154](../decisiones/0154-que-se-guarda-al-crear-la-cuenta.md)). Si la función falta (404), se entiende que no es de nadie y esa protección no actúa.

## Denuncias, bloqueos y sanciones

[0153](../decisiones/0153-denunciar-bloquear-y-borrar-la-cuenta.md), `lib/moderacion.mjs` y `lib/moderacion-store.mjs`.

### `reports`

Única por `(reporter_hash, kind, ref)`: nadie denuncia dos veces lo mismo.

| Columna | Qué es |
| --- | --- |
| `reporter_hash`, `target_hash` | Quién denuncia y a quién. Nunca la misma persona. |
| `kind` | `lobby`, `duelo`, `amigo`, `salon`, `apodo`, `liga` o `pregunta`. |
| `ref` | Qué se denuncia: el duelo y el mensaje, el código de la liga, el id de la propuesta… |
| `reason` | `insultos`, `acoso`, `sexual`, `spam`, `datos` u `otro`. |
| `name`, `body` | Copia del apodo y del texto. **La hace el servidor del original**; no se fía de lo que mande el navegador. |
| `note` | Lo que añade quien denuncia. |
| `account` | Si denuncia alguien con cuenta. Solo esas denuncias ocultan una pregunta sin revisarla. |
| `status` | `abierta`, `retirada`, `sancionada`, `descartada` o `cerrada` (se borró la cuenta denunciada). |
| `resolved_by` | Huella de la cuenta que la resolvió en la página de denuncias. **No es la del jugador**, para no señalarlo en otras tablas. Vacía si se resolvió desde el editor SQL. |

Permisos: leer e insertar. De actualizar, solo la columna `ref`.

### `player_blocks`

A quién ha bloqueado cada jugador. Clave primaria `(blocker, blocked)`. El navegador ve `id`, el apodo y la fecha; para desbloquear manda el `id`.

### `sanctions`

Quién no puede escribir en ningún chat ni proponer preguntas, y hasta cuándo (`until`). Una fila por jugador. El servidor no puede borrarla: una sanción se levanta desde el editor SQL.

### `sanction_marks`

La huella del correo de una cuenta que se borró estando sancionada, hasta que acaba la sanción. Así, borrar la cuenta y volver no la quita. Si entraba con Apple, hay otra huella de su identificador.

- Es un HMAC con una clave sacada de `SUPABASE_SECRET_KEY`: no se guarda ni el correo ni el jugador.
- **Si se cambia `SUPABASE_SECRET_KEY`, las huellas guardadas dejan de valer.**
- `sanction_mark_keep` la guarda al borrar la cuenta y `sanction_mark_apply` la aplica al crear otra. Ninguna acorta una fecha, y las dos limpian las caducadas.

### Funciones de las denuncias

**`report_add(…)`** apunta una denuncia con sus topes en 24 horas: 10 por quien denuncia y 20 contra el mismo jugador, contando aparte las de invitados y las de cuentas.

- Pasado el segundo tope se guarda igualmente la primera de cada contenido, y de cada pregunta las tres primeras, que son las que la ocultan. **Así nadie esconde una denuncia denunciándose a sí mismo.**
- Un apodo o el nombre de una liga que se retiró y ha vuelto se puede denunciar otra vez. A la denuncia anterior se le añade `#` y su número en `ref`.

**`report_resolve(p_report, p_action, p_days, p_by, p_seen)`** resuelve una denuncia y las demás abiertas del mismo contenido.

- Una denuncia se resuelve una sola vez, aunque lleguen dos a la vez. La segunda recibe `{error: 'resuelta', status, at, by}`.
- Con `p_seen` (la lista de las leídas), las demás del mismo contenido siguen abiertas. Sin él, se cierran todas.
- El nombre de una liga se puede retirar, pero no sancionar: no se sabe quién lo puso.
- Al retirar un apodo solo se cambia donde siga puesto. Lo compara `report_same_name`, igual que `sameName` en `lib/palabras.mjs`: **si cambias una, cambia la otra**.

### Revisar denuncias a mano

Lo normal es la página privada `/api/denuncias`. Si no se puede, desde el editor SQL. Primero, **solo** leer:

```sql
select id, created_at, kind, ref, reason, name, body, note from public.reports where status = 'abierta' order by created_at;
```

Después, **una sola** de estas, cambiando `ID` por su número. En `p_seen` van todas las que has leído de ese contenido: sin esa lista se cierran también las que no hayas visto.

```sql
-- select public.report_resolve(ID, 'descartada', p_seen => array[ID]);     cierra la denuncia y no toca el contenido
-- select public.report_resolve(ID, 'retirada', p_seen => array[ID]);       borra el mensaje, descarta la pregunta o cambia el apodo o la liga
-- select public.report_resolve(ID, 'sancionada', 7, p_seen => array[ID]);  además, 7 días sin poder escribir
```

Una denuncia resuelta no se puede volver a resolver.

Para levantar una sanción antes de tiempo se borra su fila de `sanctions`. Si venía de una cuenta borrada, su huella sigue en `sanction_marks` y la sanción volvería al crear otra cuenta. **No borres una huella solo porque coincida la fecha:** puede ser de otra persona, y una cuenta puede tener dos (la del correo y la de Apple). Si no sabes de quién es, déjala: caduca sola.

## Avisos push

[Guía de los avisos](../avisos.md), `lib/avisos.mjs` y `lib/avisos-store.mjs`.

**`avisos_preferencias`**: clave primaria `(scope, player_hash)`. `duelo`, `amistad` y `superado` guardan la fecha en que se encendió cada uno; vacío es apagado. `texto` es la versión de lo que leyó al encenderlos y `amistad_espera`, si tiene solicitudes por avisar.

**`avisos_aparatos`**: a dónde se manda.

| Columna | Qué es |
| --- | --- |
| `id` | SHA-256 de `tipo:destino`. **Un aparato es de un solo jugador.** |
| `vinculo` | SHA-256 de la cookie aleatoria de esa instalación. Único. |
| `tipo` | `web` o `ios`. |
| `destino`, `p256dh`, `auth` | La dirección y las claves de cifrado. En la web son obligatorias. |
| `zona` | Zona horaria, para no avisar de noche. |
| `visto` | Última renovación. A los 90 días sin renovar se borra. |

Se borra en cascada con las preferencias.

**`avisos_enviados`**: tipo, día, referencia y si falló. Sirve para los topes y para no repetir. **Nunca guarda el texto ni de quién hablaba.** Se conserva 30 días.

- `aviso_reservar(…)`: apunta un aviso si cabe en los topes y no se ha mandado ya, con un cerrojo por jugador. Devuelve su número, o vacío. Tras tres fallos del mismo tipo en un día, no lo intenta más ese día.
- El reloj de los avisos está en [Tareas programadas](../base-de-datos.md#tareas-programadas).

## Borrar la cuenta

`account_erase(p_player, p_guest, p_fee_percent, p_dry)`, que llama `lib/borrado.mjs`. Esta función va en una transacción: o entera o nada. Los pasos de alrededor (Stripe y cerrar la cuenta) son aparte: [el orden](../modulos/social.md#borrar-la-cuenta).

> **Una tabla nueva con datos de jugadores tiene que añadirse a esta función en su propia migración.** Si no, borrar la cuenta deja rastro. Parte siempre de la última versión, que hoy está en `20261230130000_avisos.sql`: si copias una anterior, dejas de borrar lo que se añadió después.

- **Con `p_dry = true`, que es lo que hace por defecto, no toca nada** y devuelve lo que se perdería.
- Lo que es solo suyo desaparece. Lo que comparte con otros (respuestas, duelos, mercado, libro contable) pasa a un **alias al azar**. No se guarda de quién era: nadie puede volver de él al jugador.
- Antes cierra las subastas vencidas, devuelve las pujas de sus anuncios, cancela sus órdenes e intercambios y borra sus preguntas sin publicar. Devuelve los votos de las que seguían abiertas.
- Los faradios que quedan se destruyen con un apunte `cuenta-borrada`, para que el libro siga cuadrando.
- La cuenta de `auth.users` la borra después el servidor, con la API de administración.

| Error | Cuándo |
| --- | --- |
| `jugador` | El hash no es válido. |
| `con-cuenta` | Lo pide un invitado y ese jugador es de una cuenta. |
| `compartido` | Dos cuentas comparten el jugador. Se borra solo la cuenta que lo pide y el progreso se queda en la otra. |

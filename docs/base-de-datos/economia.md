# Base de datos: economía

Saldo, libro contable, experiencia, piezas, ediciones, mercado, intercambios, vitrinas y Plus. Vuelve al [índice](../base-de-datos.md). El código está sobre todo en `lib/comunidad.mjs`; los almacenes, en `lib/stores.mjs`.

Todas las tablas tienen RLS y ningún permiso para `anon` ni `authenticated`. Sus funciones, tampoco.

## Lo que no se puede romper

1. **El saldo solo cambia por una función de la base de datos** (`wallet_move`, `market_*`, `community_*`, `progress_save`), que mueve los faradios y los apunta en `ledger` a la vez. Escribir `coins` a mano descuadra el libro.
2. **El libro no se modifica ni se borra.** El saldo es la suma de los apuntes. La única excepción es borrar una cuenta, que cambia el jugador por un alias.
3. **Con referencia, un motivo se cobra o se paga una sola vez por jugador** (índice `ledger_once`). Un premio nuevo necesita una referencia que no se repita: la fecha, el id del duelo, la pieza.
4. **Lo que se recibe por pagar no puede acabar en faradios**: las piezas `pase-plus` no se reciclan ni se funden ([0167](../decisiones/0167-temporada-2-y-plus-sin-faradios.md)). La única excepción es la compensación por una pieza repetida.
5. El tope diario de ganancias se mira antes de llamar a `wallet_move`, no dentro. Dos cobros a la vez de motivos distintos pueden pasarlo.

## `player_progress`

Una fila por jugador con cuenta.

| Columna | Reglas | Qué es |
| --- | --- | --- |
| `player_hash` | clave primaria | SHA-256 del jugador de la cuenta. |
| `state` | `jsonb` | El progreso que pinta el navegador (`dist/progress.js`), sin los faradios. Incluye el apodo (`nick`) y las cifras de duelos (`duelo`). |
| `state.rev` | | Versión del último guardado ([0155](../decisiones/0155-varios-dispositivos-se-suman.md)). |
| `coins` | 0 o más | Saldo. Manda el servidor. |
| `gain_day`, `gained` | | Lo aceptado del navegador ese día. El tope es 0: el navegador ya no suma ganancias ([0065](../decisiones/0065-cierre-de-la-economia-en-el-servidor.md)). |
| `xp` | 0 o más | Experiencia que lleva el servidor. De ella salen el nivel y su premio. La que hay en `state` es solo la que se pinta. |
| `stats` | `jsonb` | Misiones, cofres, pase y lo que ya se cobró. Ver abajo. |
| `stats_version` | por defecto 0 | `xp` y `stats` se guardan exigiendo la versión leída. |

### Qué hay en `stats`

| Clave | Qué guarda |
| --- | --- |
| `day`, `week` | Contadores de las misiones, las recogidas (`claimed`) y las cambiadas (`swap`). |
| `duel` | Racha y duelos del día. |
| `seen`, `done` | Lo que ya dio experiencia. `done.days`: todas las jornadas, para siempre. `done.duels`: los de los últimos 30 días; uno más antiguo ya no da nada. **No recortar `done.days`:** repitiendo retos viejos se volvería a cobrar. |
| `chests`, `charge`, `streak`, `pity`, `opened` | Cofres sin abrir, batería, racha, cuenta de mala suerte y cofres abiertos ([0063](../decisiones/0063-cofres-en-el-servidor.md)). |
| `shields` | Los diez últimos días de racha protegidos ([0069](../decisiones/0069-protector-de-racha-y-cambio-de-mision.md)). |
| `storm`, `current` | Cofre del Circuito ya dado y días de corriente compartida ya cargados ([0064](../decisiones/0064-premios-del-circuito-en-el-servidor.md)). |
| `gone` | Cuántas veces se ha destruido cada pieza. Va en la referencia de la compra: sin ello, volver a comprarla saldría gratis ([0071](../decisiones/0071-fundicion.md)). |
| `traza`, `trazaChestWeek` | Última diaria de Traza premiada y semana del último cofre ([0095](../decisiones/0095-plus-y-premios-de-traza.md)). |
| `pass`, `passOld` | Pase de la temporada: puntos, niveles y misiones recogidos. Y los de temporadas acabadas con premios por recoger ([0133](../decisiones/0133-pase-de-batalla-de-misiones.md), [0167](../decisiones/0167-temporada-2-y-plus-sin-faradios.md)). |
| `guia` | Capítulos de la guía cobrados, los de antes de la cuenta y el cofre final ([0150](../decisiones/0150-guia-con-recompensas.md)). |
| `since`, `at`, `counted` | Cuándo empezó la cuenta y qué se contó de lo jugado antes. Nada de eso se paga otra vez ([0154](../decisiones/0154-que-se-guarda-al-crear-la-cuenta.md)). |
| `ops` | Las 20 últimas operaciones repetibles y su respuesta, para que un reintento no cobre dos veces ([0158](../decisiones/0158-repetir-no-cobra-dos-veces.md)). |
| `welcome` | Ya se dio el cofre de bienvenida. |
| `idioma` | Último idioma en que ha jugado (`es` o `en`), para sus avisos y correos. Sin apuntar, español ([idiomas](../modulos/idiomas.md)). |

## `ledger`

Un apunte por cada cambio de saldo ([0057](../decisiones/0057-libro-contable-de-faradios.md)).

| Columna | Reglas | Qué es |
| --- | --- | --- |
| `amount` | distinto de 0 | Positivo: faradios que nacen. Negativo: gastados. |
| `reason` | minúsculas, cifras y guiones, hasta 32 | El motivo. |
| `source` | `servidor` o `navegador` | Quién lo calculó. Lo del navegador es una declaración, no una prueba. |
| `ref` | opcional | De qué viene. Única por jugador y motivo. |
| `balance` | | Saldo después del apunte. |
| `day` | por defecto, hoy en Madrid | |

| Motivos | `ref` |
| --- | --- |
| `reto`, `archivo`, `traza` | La fecha de la jornada |
| `duelos`, `duelos-bot`, `apuesta`, `apuesta-premio`, `apuesta-devuelta` | El duelo |
| `misiones`, `cambio-mision`, `cambio-devuelto` | `<día o lunes>:<misión>` |
| `nivel` | `nivel-N` |
| `protector` | El día protegido |
| `tienda` | La pieza, o `pieza#N` si ya se ha destruido N veces |
| `pistas` | La pregunta |
| `cofres`, `cofres-compra`, `cofres-devuelto`, `reciclaje`, `referidos` | Ver `lib/comunidad.mjs` |
| `edicion` | La edición: cada cuenta compra una |
| `edicion-devuelta` | Un UUID nuevo |
| `pase` | `<temporada>:<pista>:<nivel>` o `<temporada>:<hito>:<paso>`. Las misiones Plus dan puntos de pase, no faradios |
| `guia` | El capítulo |
| `bienvenida` | `alta`, cuando la da el servidor |
| `mercado-compra`, `mercado-venta` | El anuncio. En una venta a una orden, `orden-<n>` para quien vende; quien compra ya pagó con `mercado-orden` |
| `mercado-puja`, `mercado-puja-devuelta` | La puja |
| `mercado-orden`, `mercado-orden-devuelta` | La orden |
| `comunidad-proponer`, `comunidad-votar`, `comunidad-autor`, `comunidad-voto-devuelto` | La propuesta |
| `cuenta-borrada` | Sin referencia |

El navegador solo puede declarar `bienvenida` y `otros` (`REASONS` en `lib/comunidad.mjs`). `progress_save` añade por su cuenta `saldo-inicial`, `tope` y, si algo no cuadra, el servidor manda `sin-desglose`.

**`ledger_daily`** (vista): por día, motivo y origen, lo emitido (`emitted`), lo gastado (`spent`), los jugadores y los apuntes.

```sql
select * from ledger_daily where day >= current_date - 7 order by day, emitted desc;
```

### Funciones del saldo

- `wallet_move(p_player, p_amount, p_reason, p_ref)`: devuelve `{coins}`; `{coins, repeated}` si esa referencia ya estaba, sin mover nada; o `{error: 'saldo', coins}`.
- `progress_save(…, p_moves)`, de siete parámetros: guarda el progreso y apunta el desglose. Si lo guardado tiene otra `rev`, solo mueve el saldo y **no pisa el progreso**.
- Sin uso y sin borrar: `progress_credit` y la `progress_save` de seis parámetros. **No las llames:** no apuntan en el libro.
- Las dos `progress_save` se distinguen por el número de parámetros. `p_moves` es obligatorio en la buena: con un valor por defecto, Supabase no sabría a cuál llamar.

## `items`

Las piezas de cada jugador con cuenta ([0062](../decisiones/0062-tienda-y-pistas-en-el-servidor.md), `lib/catalogo.mjs`). Clave primaria `(player_hash, item)`.

`item` es `hueco:id`, la clave de `dist/avatar.js`. Una pieza con acabado es otra fila, con el acabado detrás de dos guiones: `top:sud-gris--or` ([0072](../decisiones/0072-acabados.md)).

| `source` | De dónde salió |
| --- | --- |
| `tienda`, `cofre`, `fundicion`, `pase` | Comprada, de un cofre, de fundir cinco piezas o de la pista gratis del pase |
| `inicial` | Ya la tenía al crear la cuenta, o al empezar el servidor a llevar sus cofres, y cabía por precio |
| `devuelta` | Una fundición que no se completó |
| `invitado` | Ganada sin cuenta y no cabía por precio. **No se recicla ni se funde** |
| `pase-plus` | De la pista Plus. **No se recicla ni se funde** |

Reciclar o fundir borra la fila. La compra cobra primero y guarda la pieza después.

## Ediciones de colección

[0067](../decisiones/0067-ediciones-de-coleccion.md). El nombre, la tirada, el precio y el día de salida **no están en la base de datos**: se definen en `dist/avatar.js`.

- **`collectibles`**: una fila por unidad. `edition` y `serial` («n.º 17 de 500») son únicos juntos; `owner` es quien la tiene y `minted_by`, quien la compró al salir.
- **`edition_counters`**: cuántas se han emitido de cada edición (`minted`).
- `edition_next(p_edition, p_total)`: da el siguiente número, o vacío si no quedan. Es una sola operación: dos compras a la vez no reciben el mismo número ni pasan de la tirada.

La compra cobra, pide el número e inserta. Si no quedan, devuelve lo cobrado (`edicion-devuelta`). Son pasos separados: si la base de datos cae entre medias, puede quedar cobrada y sin entregar.

## Mercado

[0073](../decisiones/0073-mercado-de-ediciones.md) y [0074](../decisiones/0074-mercado-con-pujas-e-indicadores.md), `lib/mercado.mjs`.

**`listings`**: un anuncio de una unidad.

| Columna | Reglas | Qué es |
| --- | --- | --- |
| `collectible_id` | índice único entre los activos | Una unidad solo tiene un anuncio activo. |
| `edition`, `serial` | | Copia, para leer el tablón sin cruzar tablas. |
| `seller` | | Sigue siendo el dueño, pero la unidad está en depósito. |
| `buy_now`, `start_bid` | de 1 a 1.000.000 | «Compra ya» y puja de salida. Hace falta al menos uno, y `buy_now` tiene que ser mayor. |
| `top_bid`, `top_bidder`, `bids` | | La puja más alta, de quién es y cuántas van. |
| `ends_at` | obligatorio si hay subasta | Se alarga si se puja en el último minuto. |
| `status` | `activo`, `vendido`, `retirado` o `caducado` | `caducado`: subasta sin pujas. |
| `sold_price`, `sold_by` | `compra`, `puja` u `orden` | |
| `fee` | 0 o más | Comisión destruida. No la cobra nadie: es la diferencia entre lo que paga uno y recibe el otro. |
| `seller_seen`, `buyer_seen` | | Si cada uno ha visto ya su aviso. |

**`bids`**: `listing_id`, `bidder`, `amount`, `seen` y `status` (`activa`, `superada`, `ganadora` o `devuelta`). Los faradios de una puja `activa` están retenidos: **no están en ningún saldo**.

**`buy_orders`** ([0078](../decisiones/0078-ordenes-de-compra-y-lista-de-deseos.md)): «pago hasta tanto por cualquier unidad». `edition`, `buyer`, `price` (retenido mientras está abierta), `status` (`abierta`, `cumplida` o `cancelada`) y `listing_id`, la venta que la cumplió.

**`wishlist`**: ediciones deseadas. Clave primaria `(player_hash, edition)`.

| Función | Qué hace | Errores |
| --- | --- | --- |
| `market_list` | Publica | `no-tuya`, `anunciada`, `tope` |
| `market_cancel` | Retira un anuncio sin pujas | `cerrado`, `pujas` |
| `market_buy` | «Compra ya»: devuelve la puja que hubiera, cobra, paga y cambia el dueño | `cerrado`, `sin-compra`, `propio`, `saldo` |
| `market_bid` | Retiene la puja, devuelve la anterior y alarga la subasta. Si llega a `buy_now`, compra | `cerrado`, `sin-pujas`, `propio`, `ganando`, `baja`, `saldo` |
| `market_settle` | Cierra hasta 100 subastas terminadas. **No hay reloj**: se llama cuando alguien abre el mercado | |
| `market_order` | Pone una orden, o compra el anuncio más barato que la cumpla | `tope`, `saldo` |
| `market_order_cancel` | Cancela y devuelve los faradios | `cerrado` |
| `market_sell_now` | Vende a la orden más alta de otro jugador | `no-tuya`, `anunciada`, `sin-ordenes` |
| `market_owners`, `wishlist_counts` | Dueños y unidades por edición; en cuántas listas está cada una | |
| `market_pay` | Mueve y apunta faradios. Solo la usan las demás: **no comprueba si llega el saldo** | |

Los saldos se bloquean siempre en el mismo orden (`order by player_hash`). Una función nueva que toque dos saldos tiene que hacer lo mismo, para que dos operaciones cruzadas no se esperen una a otra.

## Intercambios

[0075](../decisiones/0075-intercambios-privados.md), `lib/intercambios.mjs`. **No mueven faradios.**

**`trades`**: `code` (único, 6 caracteres), `a` (quien lo crea) y `b` (quien entra), con su nombre y su avatar.

| Columna | Qué es |
| --- | --- |
| `offer_a`, `offer_b` | Hasta 10 unidades cada una: `[{"edition": …, "serial": …}]`. |
| `ok_a`, `ok_b` | Las confirmaciones. Se quitan si cambia una oferta. |
| `status` | `abierto`, `hecho`, `cancelado` o `caducado` (30 minutos sin tocarlo; lo marca el servidor al leer). |
| `version` | Sube con cada cambio de oferta. |

- `trade_join`: `cerrado` o `lleno`.
- `trade_offer`: `cerrado` o `no-disponible` (la unidad no es suya o está anunciada).
- `trade_confirm`: `cerrado`, `solo`, `cambio`, `vacio` o `no-disponible`. **Exige la versión que se ha visto**: nadie confirma una oferta que acaba de cambiar. Con las dos confirmaciones comprueba y bloquea todas las unidades antes de mover ninguna.
- `trade_cancel`: `cerrado`.
- `trade_free`: si una unidad se puede dar. De uso interno.

## Vitrinas

[0079](../decisiones/0079-vitrina-de-colecciones.md), `lib/vitrina.mjs`.

**`showcases`**: una por jugador. `code` (8 caracteres, único) va en el enlace y **no es la cuenta**; `public` dice si se enseña; `name` y `avatar`, cómo se presenta. Lo que contiene se lee de `collectibles` y de `items`.

`showcase_ranking(p_limit)`: vitrinas públicas con alguna unidad, de más a menos.

## `subscriptions`

Quién tiene Plus y hasta cuándo ([0076](../decisiones/0076-suscripcion-sin-cobro.md), `lib/suscripcion.mjs`). Una fila por jugador. **No la leas suelta para saber si alguien tiene Plus:** usa `planOf`, que mira además las compras de Apple en vigor cuando la fila de la web o de un regalo ha caducado.

| Columna | Qué es |
| --- | --- |
| `until` | Vale mientras sea posterior a ahora. Al caducar no se borra. |
| `source` | `manual`, `stripe` o `apple`. |
| `ref` | La suscripción en Stripe (`sub_…`) o la fila de `apple_purchases`. |
| `customer` | El cliente en Stripe, para abrir su portal ([0077](../decisiones/0077-cobro-con-stripe.md)). |

La escriben el aviso de Stripe (`lib/stripe.mjs`) y el disparador de Apple. Para regalar Plus se inserta a mano; si esa cuenta paga después, manda lo que diga Stripe.

## `apple_purchases`

Una fila por suscripción comprada en la app de iPhone ([guía](../plus-iphone.md), `lib/apple-compras.mjs`). Solo se usa con `APPLE_IAP=1`.

| Columna | Qué es |
| --- | --- |
| `original_id` | Clave primaria: la primera transacción en Apple. No cambia al renovar ni al cambiar de plan. **Por ser la clave, una compra no da Plus a dos cuentas.** |
| `player_hash` | La cuenta que la usa. Vacío si el aviso de Apple llegó antes que el teléfono o si esa cuenta se borró. |
| `product`, `environment` | El plan, y `Production` o `Sandbox`. |
| `until` | Hasta cuándo da Plus. |
| `purchased_at`, `expires_at` | El periodo pagado, sin el margen que lleva `until`. |
| `signed_at` | Cuándo firmó Apple lo último aplicado. Manda el periodo comprado; dentro del mismo, un aviso más viejo que otro ya aplicado no cuenta. |
| `state` | `activa`, `gracia`, `caducada` o `devuelta`. |
| `renews`, `notified` | Si se renueva sola, y si lo último lo dijo un aviso de Apple y no el teléfono. |
| `released` | La cuenta que la usaba se borró y puede usarla otra. **Solo esto lo indica**, no que `player_hash` esté vacío. |
| `version` | Se guarda exigiendo la leída. |

- El disparador `apple_purchases_apply` escribe `subscriptions` en la misma operación. No toca una fila de la web o un regalo que sigan en vigor.
- El disparador `subscriptions_release_apple` (función `apple_purchases_release`) deja la compra sin dueño cuando se borra la fila de `subscriptions`, que es lo que pasa al borrar la cuenta. Apple sigue cobrando hasta que la persona cancele en su iPhone, así que tiene que poder usarla con una cuenta nueva. **Por eso no borres filas de `subscriptions` a mano.**
- Cuando escribe Stripe no se ejecuta ninguno de los dos.
- `service_role` puede leer, insertar y actualizar. No puede borrar.

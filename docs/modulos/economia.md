# Economía

Los faradios (≈) son la moneda del juego. Se ganan jugando y se gastan en ropa, cofres, pistas, apuestas y votos. **No se compran con dinero.**

## Archivos

| Parte | Navegador | Servidor |
| --- | --- | --- |
| Progreso y saldo | `dist/progress.js` | `lib/comunidad.mjs` (`/api/progreso`) |
| Premios | `dist/progress.js`, `dist/duel.js` | `lib/premios.mjs` |
| Nivel y misiones | `dist/progress.js` | `lib/misiones.mjs` |
| Cofres | `dist/chests.js`, `dist/chest-open.js` | `lib/cofres.mjs` |
| Tienda y fundición | `dist/avatar.js` | `lib/catalogo.mjs` |
| Pase | `dist/pase.js` | `lib/pase.mjs` |
| Mercado | `dist/market.js` | `lib/mercado.mjs`, `lib/intercambios.mjs`, `lib/vitrina.mjs` |
| Guía | `dist/guia.js` | `lib/guia.mjs` |
| Medallas y estadísticas | `dist/medals.js`, `dist/stats.js` | Viajan con el progreso |

`dist/coin-fly.js` solo anima las monedas.

## Con cuenta y sin cuenta

- **Sin cuenta** todo vive en el navegador (`casi-casi:progreso`) y las cuentas las hace él.
- **Con cuenta** manda el servidor: saldo, premios, inventario, cofres y misiones. Cada movimiento queda en un libro contable con su motivo y su referencia, y eso impide pagar o cobrar dos veces.
- **Al crear la cuenta** se conserva lo que el servidor puede comprobar o lo que cabe por los días jugados, lo que sea mayor. De las piezas que no caben, se quedan hasta tres por cada cofre que pudo abrir, pero fijas: no se reciclan ni se funden. Las demás se pierden, y se le dice cuántas.
- **Varios aparatos se suman.** Cada guardado lleva versión (`state.rev`). Si se hizo sobre una anterior, el servidor responde 409 y el navegador junta los dos. Dos pestañas cuentan como dos aparatos.
- **Repetir no cobra dos veces.** El libro no admite dos apuntes del mismo jugador con igual motivo y referencia. Además, las acciones de `WITH_OP` y `MARKET_OPS` (`dist/progress.js`) llevan un `op` que se repite hasta tener respuesta, y el servidor contesta lo que ya hizo (recuerda las 20 últimas). **Una acción nueva que mueva faradios necesita su referencia.**
- **Una sesión caducada no vacía nada:** se conserva la copia y se invita a entrar otra vez.

## Cuánto se gana

Las cifras están en `PRIZES`, `DUEL` y `TREND_PRIZES` (`lib/premios.mjs`), en `MISSIONS` (`lib/misiones.mjs`) y en `REWARD` (`dist/progress.js`).

- **Tope: 400 ≈ al día** por reto, archivo, duelos, misiones y Traza. No cuentan los cofres, el premio por nivel, el Circuito, las apuestas ni la guía. Con el tope lleno, la experiencia y las misiones siguen.
- **Racha:** sale de los días que el servidor tiene apuntados. Si se falla un día con una racha de tres o más, se puede proteger por 150 ≈ mientras no se haya completado el reto de hoy. Empezarlo no lo impide.
- **Nivel:** cada uno pide 100 XP más que el anterior.
- **Misiones:** tres al día y tres a la semana, iguales para todos porque salen de la fecha. Cambiar una cuesta 30 ≈.
- **Batería:** jugar la carga; al llegar a 100 da un cofre Chispa.

## Cofres, tienda y fundición

- Seis cofres: Chispa, Imán, Rayo, Dinamo, Tormenta y Faraday. Se ganan o se compran; comprados, tres al día como mucho. Las probabilidades de `dist/chests.js` son las que se enseñan.
- Tras diez cofres seguidos sin nada épico o legendario, el siguiente lo trae seguro. Si ya no quedan piezas de esa rareza, son faradios, y la cuenta también vuelve a cero.
- **Reciclar** devuelve el 20 % del precio. **Fundir** cambia cinco piezas de una rareza por una al azar de la siguiente. No valen las puestas, las que se ganan, las ediciones, las fijas ni las de la pista Plus.
- **Ediciones de colección:** tirada cerrada y numerada. Al juego se le compra una por cuenta, desde el nivel 10 y con correo; a otros jugadores, las que se quiera. Son lo único que se vende entre jugadores.

## Pase de misiones

Temporadas de 30 niveles que suben al **recoger misiones**, no con la experiencia. Hay una pista gratis y otra de Plus, y cadenas de hitos de cinco pasos. Fechas, puntos por nivel, hitos y premios de cada temporada están en `SEASONS` (`lib/pase.mjs`). Desde la segunda, las fechas se repiten en `PASES` (`dist/avatar.js`), que es lo que mira el armario.

- **Fuera de temporada el pase no suma.** Hay que preparar la siguiente antes de que acabe la última de `SEASONS`.
- Lo ganado se puede recoger después de que acabe; lo de Plus, teniendo Plus.
- **La pista Plus no lleva faradios en ninguna temporada,** y lo ganado en ella no se recicla ni se funde ([0167](../decisiones/0167-temporada-2-y-plus-sin-faradios.md)). Lo que se recibe por pagar no puede acabar en faradios, porque se apuestan. **Única excepción:** si al recogerla ya se tiene la pieza en todas sus versiones, se da una vez el 20 % de su precio.
- **La pista Plus no lleva cofres al azar:** quien paga ve antes qué recibe ([0163](../decisiones/0163-premios-de-plus-a-la-vista.md)).
- **Un premio publicado no se cambia por otra pieza.** Un premio no puede ser algo gratis ni que ya lo haya sido.

## Mercado

Solo con cuenta y solo para ediciones numeradas. Las acciones van por `/api/progreso`.

- **Comprar ya, subasta u ofertas.** Una oferta (en el código, «orden») dice cuánto se pagaría por cualquier unidad.
- **Para comerciar hacen falta nivel 10 y siete días** desde que el servidor lleva el progreso (`stats.since`), y para vender, además, correo. Retirar un anuncio no pide nada.
- Comisión del 10 %, que se destruye. Tres anuncios y cinco ofertas por cuenta; con Plus, anuncios sin tope.
- Lo pujado u ofrecido queda apartado y vuelve entero si no se gana. Una puja sube al menos un 5 %, y pujar en el último minuto alarga la subasta.
- **Intercambios:** dos cuentas, un código, solo ediciones y nunca faradios. Si alguien cambia su oferta, se quitan las dos confirmaciones. Caducan a los 30 minutos sin tocarse.
- **Vitrinas:** ocultas hasta que su dueño las enseña. No enseñan el saldo ni el resto del armario.

### Ver el mercado en local

```sh
node scripts/mercado-demo.mjs
```

Abre <http://localhost:4600> y, en el menú, «Mercado». Cada puerto, del 4600 al 4607, es una cuenta inventada distinta:

| Cuenta | Situación |
| --- | --- |
| Demo | Lo tiene todo |
| Nico | Nivel 6: aún no puede vender |
| Sergio | Le han superado una puja |
| Carmen | Nivel 4 y sin artículos |
| Dani | Mucho saldo y tres unidades |
| Lucía | Dos unidades y casi sin saldo |
| Marta | Una unidad |
| Hugo | Una de cada artículo |

Los demás son de guion: superan tu puja al medio minuto, compran lo que anuncias a buen precio y aceptan tu oferta si es la más alta. En Intercambios, «Vega» espera con el código `FARA22`. Todo vive en una carpeta temporal.

## Guía con premios

Ocho capítulos cortos que señalan cada parte de la pantalla. Cada uno da faradios una vez y, al acabarlos todos, un cofre Rayo.

- `Guia.decide` es una función sin efectos que dice cuándo sale. **Nunca con una ronda o un reloj en marcha.** Los que salen solos: tres por visita como mucho y 30 segundos entre dos. Al tocar un juego, el suyo sale aunque se pase de ahí.
- Saltar no pierde nada: queda en el panel «Guía».
- Las cifras están en `lib/guia.mjs` y en `dist/guia.js`.

Para verla como jugador nuevo, abre la portada en una ventana privada y espera un segundo. Para repetir, otra ventana privada.

## Qué no se puede romper

- **El navegador no puede declarar ganancias.** El servidor acepta 0 ≈ al día de lo que diga haber ganado.
- **Una cifra repetida se cambia en `dist/` y en `lib/` a la vez.**
- **Los topes, el nivel 10 y los siete días frenan a las cuentas en serie** ([0157](../decisiones/0157-freno-a-las-cuentas-en-serie.md)). Bajarlos vuelve a abrir la puerta.
- **Juegan menores:** sin cuentas atrás para comprar, sin castigos y con las probabilidades a la vista.
- La ayuda del mercado dice que no se usa dinero de verdad. Tiene que seguir siendo cierto.
- Antes de cambiar una cifra, pásala por `node scripts/simular-economia.mjs`.

## Cómo se prueba

- Saldo y premios: `economia`, `premios`, `premios-traza`, `tope-diario`, `cierre`, `ganadas`, `trampas`.
- Cuenta: `cuenta-nueva`, `aparatos`, `sesion`, `repetir`, `nivel-servidor`, `auth`.
- Misiones y pase: `misiones`, `pase`, `sumideros`, `guia`, `medallas`, `estadisticas`.
- Cofres y tienda: `cofres`, `cofres-servidor`, `tienda`, `fundicion`, `acabados`, `ediciones`.
- Mercado: `mercado`, `ordenes`, `intercambios`, `vitrina`, `confirmar`.

Cada una con `node tests/<nombre>.test.mjs`.

Por qué es así: [decisiones](../decisiones/README.md), temas `economia` y `cuentas`.

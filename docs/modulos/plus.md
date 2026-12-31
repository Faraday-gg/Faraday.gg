# Plus, anuncios y continuaciones

Tres cosas distintas que se cruzan: **Faraday Plus** (la suscripción), los **anuncios con recompensa** para seguir jugando y los **anuncios laterales** en escritorio. Qué está encendido hoy: [estado](../estado.md).

## Qué leer

| Quiero… | Documento |
| --- | --- |
| Añadir Plus o anuncios a un juego | [Modalidades y Plus](../modalidades-y-plus.md) |
| Vender Plus en la web | [Plus en la web](../plus-web.md) |
| Vender Plus en el iPhone | [Plus en el iPhone](../plus-iphone.md) |
| Encender los anuncios laterales | [Activar los anuncios](../anuncios-activacion.md) |

## Archivos

| Archivo | Qué hace |
| --- | --- |
| `lib/suscripcion.mjs` | Quién tiene Plus. **El juego usa siempre el plan que calcula el servidor**, venga la compra de donde venga |
| `lib/stripe.mjs`, `lib/correo.mjs` | Cobro en la web, desistimiento y correos |
| `lib/apple-compras.mjs`, `dist/app-ios-plus.js` | Compra en el iPhone |
| `lib/titular.mjs`, `dist/legal/` | Quién vende y textos legales |
| `dist/plus-page.js`, `dist/plus-offers.js` | Página de Plus y ofertas en cada juego |
| `dist/momentos.js` | Turno de lo que sale solo al acabar una partida |
| `lib/continuaciones.mjs`, `dist/continuations.js`, `dist/ads.js` | Continuar tras un anuncio |
| `lib/publicidad.mjs`, `dist/side-ads.js` | Anuncios laterales |

## Cómo funciona

- **Qué da Plus:** duelos sin tope diario, seguir jugando sin anuncios, sin columnas laterales, anuncios de venta sin tope en el mercado, las piezas de suscriptor del armario y la pista Plus del pase. Sus premios no llevan faradios; solo se da una vez una compensación pequeña si ya se tiene la pieza.
- **Continuar.** El primer anuncio completado de cada modalidad y día (Madrid) dura 15 s; los siguientes, 60 s, sin máximo. El servidor da un recibo, mide el tiempo y lo cobra una vez. En la app no hay anuncio: se espera una recarga con los mismos tiempos.
- **Los duelos comparten el cupo** entre variantes, pero cada una cuenta la duración aparte. Ascensión y Archivo Vivo guardan sus recibos en su propio sitio.
- **El reto extra** son tres preguntas antiguas como práctica: ni ranking, ni premios, ni racha, ni misiones. El archivo sigue libre.
- **Los anuncios con recompensa son simulados.** Un proveedor real tendrá que confirmar él la recompensa y poner la duración. Para integrarlo se cambia `dist/ads.js`.
- **Ventanas automáticas.** Una por final de partida y 24 horas entre dos, sean avisos, valoración o Plus. Excepción: entre dos hojas del límite bastan ocho horas, una al día como mucho.

## Qué no se puede romper

- **La oferta nunca sale durante una ronda,** y la opción gratis se ve siempre al lado.
- **No prometas una ventaja que el servidor no dé.**
- **No copies tarjetas, relojes ni contadores en cada juego.** Se usan los componentes comunes.
- **Un recibo no vale para dos partidas,** y una espera cumplida no se pierde aunque se corte la red. Vale hasta medianoche de Madrid.
- **Mientras no se sabe si alguien tiene Plus, no se enseñan columnas.** Hoy tiene un hueco: si el servidor falla o tarda más de ocho segundos, cuenta como plan gratuito y pueden salir.
- **Los anuncios laterales son siempre no personalizados:** juegan menores.
- **Los límites económicos y los desbloqueos por nivel no se venden** como ventaja.

## Cómo se prueba

`plus-offers`, `anuncios`, `continuaciones`, `ascension-anuncios`, `archivo-vivo-anuncios`, `publicidad`, `side-ads`, `momentos`, `suscripcion`, `stripe`, `stripe-preparar`, `probar-cobro`, `desistimiento`, `correo`, `titular` y `apple-compras` (`node tests/<nombre>.test.mjs`).

- **Continuar:** agota los duelos o acaba la partida diaria. Cierra un anuncio a medias: no desbloquea nada ni sube el contador. Complétalo, y recarga con la práctica pendiente: se retoma sin otro anuncio.
- **Oferta:** el portal y el final de los duelos enseñan el cupo real. En el resumen de los demás juegos, la opción gratis sigue a la vista.
- **Cobro:** `node scripts/probar-cobro.mjs` abre el juego con un Stripe de mentira, sin cuenta ni internet. Hazlo sin `STRIPE_SECRET_KEY` en la terminal: si hay una clave de pruebas, se conecta a Stripe; con una real, se para.

Por qué es así: [decisiones](../decisiones/README.md), tema `plus`.

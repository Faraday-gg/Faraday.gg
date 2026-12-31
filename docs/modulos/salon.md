# Salón

Una sala en 3D por la que se pasea con el avatar para jugar a la ruleta, las tragaperras, el crash y el póker. **Solo en la web y con faradios de prueba, que no son los de la cuenta.**

## Archivos

| Archivo | Qué hace |
| --- | --- |
| `dist/casino.js` | Movimiento, cámara, mesas y monedero |
| `dist/casino-world.js` | La sala, los muebles y las crupieres |
| `dist/casino-tables.js` | Tapete, rueda, cartas y mesa de póker |
| `dist/casino-rules.js` | Reglas y cuentas, sin pantalla. **Las usa también el servidor** para el póker |
| `dist/casino-slots.js` | Tragaperras «Tormenta» |
| `dist/casino-friends.js` | Presencia y póker con amigos |
| `dist/casino-chat.js` | Chat, gestos y salto |
| `dist/casino-sound.js` | Sonidos de mesa |
| `lib/casino.mjs`, `lib/casino-store.mjs` | `POST /api/casino`: presencia, chat, mesa y monedero compartido |

## Cómo funciona

- **Monedero de prueba.** Empieza en 1.000. Se apuesta de 5 a 100 y se pueden perder 500 al día. Un día nuevo empieza con 100 como poco. Se guarda en el navegador.
- **Ruleta** europea, con todas las apuestas del tapete. **Crash**, con rondas que corren solas. **Tragaperras** de rejilla de 6 × 5, con caídas y tiradas gratis.
- **Póker Texas Hold'em.** Contra la casa lo lleva el navegador. Entre amigos, el servidor: hasta cuatro personas, ciegas de 5 y 10, 200 por mano como mucho, 30 segundos por jugada y un monedero de prueba aparte.
- **Con amigos** se ven los amigos que también han entrado. El chat solo llega a amigos presentes. Mismos límites que el de los duelos.
- **Sin 3D** se juega igual: la mesa ocupa la pantalla.

## Qué no se puede romper

- **Los faradios de prueba no se mezclan con el saldo real,** ni se compran, canjean o pasan a otra persona. Plus no cambia apuestas, límites ni premios.
- **No va en la app de iPhone:** sus archivos no viajan y en el HTML está marcado con `data-solo-web`.
- **En el póker con amigos, el servidor solo manda a cada uno sus cartas** y, al final, las de quien las enseña.
- **La mano y el monedero se guardan juntos y con versión.** Sin eso se puede cobrar dos veces.
- El retorno de la tragaperras se mide con una simulación en su prueba, que falla si se sale de su margen. Al tocar los pesos de `STORM`, pásala.

## Cómo se prueba

`node tests/casino.test.mjs` y `node tests/casino-multiplayer.test.mjs`.

En pantalla: menú → Salón. Muévete con el teclado o la palanca, entra con la E y prueba cada mesa. La mesa con amigos necesita cuentas.

Por qué es así: [decisiones](../decisiones/README.md), tema `salon`.

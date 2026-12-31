# Duelos

Dos o tres personas responden a la vez a lo mismo. Quien queda peor pierde vida. Se juega a estimación, Ascensión, Traza o Archivo Vivo, contra gente o contra Faraday-bot.

## Archivos

| Archivo | Qué hace |
| --- | --- |
| `lib/duelos.mjs` | Estado, reloj, vida y final. `POST /api/duelo` |
| `lib/duelos-juegos.mjs` | Tiempos (`GAME_RULES`) y adaptadores de cada juego |
| `lib/rangos.mjs`, `dist/ranked.js` | Clasificatorias |
| `lib/apuestas.mjs`, `dist/bets-rules.js`, `dist/bets.js` | Apuestas |
| `lib/voz.mjs`, `dist/voice.js` | Voz entre preguntas |
| `dist/duel.js` | Portal, marcador y final. `window.Duel` sirve para retar desde otras pantallas |
| `dist/unidades.js`, `dist/medidas.js` | La unidad en la que se responde en estimación, igual que en el [reto](reto.md) |
| `dist/duel-games.js` | Los otros tres juegos, con las piezas de su partida individual |
| `dist/duel-chat.js`, `dist/reconectar.js` | Chat y vuelta a un duelo en marcha |

## Cómo funciona

- **El servidor manda.** Guarda el duelo y lo pone al día con el reloj en cada petición. El navegador pregunta cada segundo durante el juego (cada 1,5 s buscando rival, cada 3 al terminar) y pinta. La única conexión abierta es la de la voz. La cifra real y la respuesta del rival llegan al acabar la ronda.
- **Unidad.** En estimación se elige al lado de la casilla, con las reglas del [reto](reto.md). El navegador la convierte antes de enviar, también al acabarse el tiempo: el servidor recibe la de la pregunta. «Tu respuesta», el resultado y el repaso enseñan todas las cifras en la unidad en la que respondiste (sin respuesta, en la que te habría salido marcada), con la original al lado. El rival ve la ronda en la suya.
- **Vida y puntos.** 6000 de vida. Una respuesta vale de 0 a 5000 en todos los juegos. Quien queda por debajo del primero pierde la diferencia por el multiplicador del que gana.
- **Multiplicador.** Cada uno empieza en ×1 y suma 0,5 al ganar una ronda en solitario, desde la siguiente. Con empate arriba se usa el mayor de los empatados. Contra el bot hay uno común que sube con las rondas.
- **Tiempos.**

| Juego | Por ronda | Al responder el primero, a los demás les quedan | Rondas como mucho |
| --- | --- | --- | --- |
| Estimación | 2 min | 45 s | 10 |
| Ascensión | 45 s | 10 s | 7 |
| Traza | 45 s | 15 s | 5 |
| Archivo Vivo | 45 s | 15 s | 5 |

Quien responde primero da a los demás ese tiempo completo aunque quedara menos, salvo que lo haga en el último segundo. El servidor acepta 1,5 s de retraso de red (los dos márgenes, en `RULES`).

- **Emparejar.** Partida rápida, reto con código o contra el bot. En los de tres no hay bot. Si sales sin rendirte, el duelo sigue y se puede volver.
- **Cupo.** Cinco duelos al día en el plan gratuito, comunes a todas las variantes; con Plus, sin tope. Cada anuncio suma uno ([plus](plus.md)). El cupo real lo da la acción `limite`.
- **Clasificatorias.** Solo 1 contra 1 de estimación, desde el nivel 10. Puntos al estilo Elo, con cinco partidas de posicionamiento. Los rangos van de Bronce a Científico.
- **Apuestas.** Tres niveles: 25, 60 y 150 ≈, desde los niveles 10, 12 y 15. Como mucho cinco duelos al día. Con cuenta es un bote: tienen que apostar todos, se juega la apuesta más baja y quien gana se lo lleva menos un 10 %, que se destruye. Si empatan todos, cada uno recupera lo suyo; si en uno de tres empatan dos arriba, se lo reparten. Solo se entra durante la primera pregunta. Sin cuenta se apuesta contra la banca, en el navegador.
- **Nivel.** Con cuenta, el del servidor. Sin ella, el que se declare hasta el máximo que justifican sus partidas guardadas. Si no se puede comprobar, cuenta como nivel 1.
- **Chat.** Reacciones, frases hechas y mensajes cortos, guardados dentro del duelo.
- **Voz.** Solo entre dos personas y si las dos la activan en ese duelo. Se habla al acabar cada ronda y en la pantalla final. El audio va directo entre navegadores; el servidor solo pasa la oferta y la respuesta de la conexión.
- **Dónde se guarda.** En memoria en local; en la tabla `duels` en Supabase. Si falla, la ruta da 503 y lo demás sigue.

## Qué no se puede romper

- **Los tiempos de cada juego están solo en `GAME_RULES`.** Llegan al navegador en `rules`: no pongas una copia allí.
- **Ni el bot ni Archivo Vivo mueven apuestas.** Los duelos de Archivo Vivo no dan faradios.
- **Las cantidades de las apuestas están en dos sitios** (`lib/apuestas.mjs` y `dist/bets-rules.js`) y tienen que coincidir. `DAILY_CAP = 0` las apaga en el navegador.
- **El servidor no comprueba que el rival tenga la ropa o el gesto que enseña:** es solo apariencia. No le des ningún efecto en la partida.
- **La voz enseña la dirección IP de cada uno al otro**, y se avisa antes de activarla. No hay servidor intermedio (TURN), así que en algunas redes no conecta y el duelo sigue sin ella.
- **La unidad elegida solo está en el navegador de quien responde,** y se apunta antes de enviar. Si no se sabe, o la cifra guardada no es la misma, la ronda se enseña en la original. Lo escrito sin confirmar se guarda en la pestaña con su unidad, así que repintar la casilla no lo pierde.
- **La acción `marcar` guarda el año o el trazo a medias** por si el teléfono para la página. El rival no lo ve.
- La oferta de Plus nunca sale durante una ronda.
- Un cambio en el tablero de Traza, el vuelo de Ascensión o el visor de Archivo Vivo cambia también el duelo.

## Cómo se prueba

`duelos`, `unidades`, `duelos-tres`, `duelos-juegos`, `voz`, `rangos`, `apuestas`, `ganadas`, `nivel-servidor`, `trampas` y `tiempos` (`node tests/<nombre>.test.mjs`).

En pantalla: abre dos navegadores, crea un reto con código en uno y entra desde el otro. Cierra uno a mitad y vuelve. Contra el bot basta con uno. Responde una ronda en otra unidad y deja que se acabe el tiempo en otra con una cifra escrita.

Por qué es así: [decisiones](../decisiones/README.md), tema `duelos`.

# 0141. Salón: panel de saldo, sonidos de mesa y reloj por jugada

- **Estado:** vigente en parte
- **Fecha:** 2026-12-02
- **Quién:** Luis, con Claude
- **Tema:** salon
- **Cambiada por:** [0148](0148-pulido-general-y-tema-electrico.md)

## Contexto

En las mesas del Salón ([decisión 0116](0116-salon-casino-de-prueba.md) y siguientes) no quedaba claro cuántos faradios de prueba tenías, cuántos habías apostado ni qué significaba «500 de margen hoy». Además las mesas no sonaban (solo las tragaperras) y en el póker contra la casa no había límite de tiempo para jugar. Luis pidió que se pareciera a las salas de póker en línea: saldo claro, sonidos de fichas y cartas, y tiempo limitado por jugada.

## Decisión

- **Panel de saldo arriba a la derecha** (`showWallet` en `dist/casino.js`):
  - «Tu saldo de prueba» con el monedero.
  - Debajo, lo que está en juego en la mesa abierta: en el póker, «En la mesa» (las fichas con que te sentaste) y «En esta mano» (lo metido en el bote); en la ruleta, «En el tapete»; en las tragaperras, «Por tirada»; en crash, «Próxima ronda» o «En vuelo».
  - Al pie, una barra y el texto «Puedes perder N más hoy», que sustituye a «N de margen hoy». Es el mismo tope diario de siempre (`DAILY_LOSS`).
  - Lo ganado o perdido sale un momento bajo el saldo (`+24 ≈`, `−10 ≈`).
  - La ruleta y las tragaperras siguen cobrando y pagando al pulsar, pero el saldo no enseña el premio hasta que la bola o los rodillos se paran.
- **Póker:** el bote va encima de las cartas comunes con un montón de fichas, cada jugador lleva delante lo apostado en la ronda y, en tu turno, la barra de abajo dice tus fichas y cuánto cuesta seguir. Hay cantidades rápidas para subir: mínimo, medio bote, bote y todo. Antes de sentarte se explica que te llevas 100 de tu saldo y que lo que quede vuelve al levantarte.
- **Reloj por jugada:**
  - Contra la casa, **20 segundos** por jugada. La barra se vacía bajo el nombre de quien habla (verde, amarilla, roja) y, en tu turno, también en la barra de acciones con los segundos. Los últimos cinco segundos suenan. Si se acaba, pasas si puedes y, si no, te retiras. Los de la casa juegan en uno o dos segundos, pero su barra corre igual para que se vea de quién es el turno.
  - Entre amigos ya había 30 segundos en el servidor (`TURN_TIME` en `lib/casino.mjs`); ahora se ven con la misma barra y aviso sonoro. El servidor manda también `turnTime` en la mano para que el navegador sepa cuánto dura el turno.
- **Sonidos** (`dist/casino-sound.js`): fichas al apostar, igualar y subir; reparto y cartas comunes; dos golpes en el tapete al pasar; cartas que se deslizan al retirarse; golpe grave y cascada de fichas al ir con todo; aviso de tu turno; fichas que vienen hacia ti al ganar; la bola de la ruleta que corre, golpea y bota; despegue, reventón y retirada en crash. Se sintetizan con `dist/sound.js` (Web Audio, sin archivos) y siguen el mismo silencio y volumen que el resto del juego. Junto al saldo hay un altavoz con la barra de volumen de siempre.
- No cambia la economía, ni hay migración, ni servicios nuevos.

## Alternativas descartadas

- **Sonidos grabados (archivos de audio).** Suenan más reales, pero hay que buscar o grabar muestras con licencia, pesan y el juego ya hace todos sus sonidos con Web Audio.
- **Banco de tiempo extra** como en PokerStars. Para una mesa de prueba contra la casa basta un tiempo fijo; se puede añadir si se juega mucho entre amigos.
- **15 segundos por jugada.** Es lo habitual en las salas en línea, pero aquí hay jugadores nuevos que aún aprenden las reglas.

## Consecuencias

- Si se cambia `TURN_TIME` en el servidor, el navegador lo toma de la respuesta; el de la mesa contra la casa es `TURN_MS` en `dist/casino.js`.
- Revisar con el uso si 20 segundos se quedan cortos o largos.

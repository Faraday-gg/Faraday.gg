# 0134. Personajes junto a la tarjeta del duelo, con boca que habla

- **Estado:** vigente
- **Fecha:** 2026-12-01
- **Quién:** Luis, con Claude Code
- **Tema:** duelos

## Decisión

- En los duelos 1 vs 1, cada jugador aparece **de cuerpo entero a su lado de la tarjeta** de la pregunta: tú a la izquierda, el rival a la derecha, los dos mirando hacia la tarjeta. Así el personaje gana presencia durante toda la partida, no solo en la pantalla «VS».
- Mientras un jugador **habla por la voz del duelo**, su personaje mueve la boca como si hablara.
- Solo se ven si caben: a partir de **1040 px** de ancho. En el móvil, en los duelos de tres y cuando no hay marcador se ocultan, y queda el marcador de siempre.

## Cómo funciona

- `dist/duel.js` pinta los dos personajes animados dentro de `.duel-card` (`.duel-fighters`) y solo los rehace si cambia el duelo o el aspecto.
- `dist/voice.js` reutiliza el medidor de audio que ya encendía el indicador de quién habla y marca `data-talking="1"` en el personaje de quien habla. Si alguien tiene el micro silenciado, o tú has silenciado al rival, su boca no se mueve.
- `dist/avatar3d.js` abre y cierra la boca a ritmo de sílabas con el canal `open` que ya existía (el de gritar o reír). Con «reducir movimiento» no se anima.

## Alternativas descartadas

- **Agrandar el avatar del marcador:** no cabe un cuerpo entero sin empujar la tarjeta hacia abajo.
- **Mover la boca siempre que la ventana de voz esté abierta:** daría a entender que alguien habla cuando no lo hace. Por eso se usa el nivel de audio real.

## Consecuencias

- Si el navegador no permite medir el audio, la boca no se mueve, igual que el indicador de quién habla.
- Los personajes con skin completa ([decisión 0112](0112-skins-de-personajes.md)) conservan su propia boca y no la animan.
- Falta probarlo con dos personas hablando de verdad.

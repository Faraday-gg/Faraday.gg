# 0137. Los duelos de Traza, Ascensión y Archivo Vivo se juegan igual que la partida individual

- **Estado:** implementada, pendiente de revisión
- **Fecha:** 2026-12-01
- **Quién:** Luis, con Claude Code

## Contexto

Los duelos de Ascensión, Traza la tendencia y Archivo Vivo ([0125](0125-duelos-en-todos-los-juegos.md)) tenían una versión propia y más simple de cada juego, pintada en `dist/duel-games.js`: una gráfica distinta, un cuadro de texto sin el vuelo del avatar y una foto plana con un deslizador de año. Luis quiere que cada juego sea siempre el mismo, solo o en duelo, y la versión buena es la individual.

## Decisión

El duelo usa las mismas piezas que la partida individual. Lo propio del duelo (marcador, vida, reloj, daño, chat, revancha y final) no cambia.

- **Traza:** la gráfica, el trazo (arrastrar, retocar un tramo, cruz con la coordenada), el editor por periodo, «Borrar trazo» y «Revelar» salen de un módulo nuevo, `dist/tendencias-tablero.js` (`window.TrendsBoard`), que usan a la vez `tendencias.js` y `duel-games.js`. El resultado es la gráfica de la partida individual (con su barrido, sus etiquetas y «Qué pasó» con la tabla de datos), con el trazo del rival en lugar de los de otros jugadores. En la tarjeta del duelo va la gráfica estrecha, la del móvil.
- **Ascensión:** la tarjeta oscura (título, descripción, respuesta, «Pasar pregunta», número de respuestas válidas) y el vuelo del avatar de `dist/ascension-flight.js`, con su altímetro, sus zonas y sus sonidos. La altura se acumula ronda a ronda como en la partida individual (10 m por punto y 500 m con «1 de un millón») y la manda el servidor con las rondas ya cerradas (`round.climb`), para no perderla si un resultado pasa con la app en segundo plano o cerrada; contra un servidor sin ese dato vale lo apuntado en `sessionStorage`. El resultado es el de la partida individual (rareza, metros, puntos, otras respuestas y fuentes).
- **Archivo Vivo:** la foto con «Entrar en el año 360°», el visor a pantalla completa con las manos del avatar y el selector de año (−, año, +). `archivo-vivo.js` expone `window.ArchivoVivo` (`openViewer`, `photo`, `viewerAction`…) para que el duelo abra el mismo visor. Dentro del visor, «Volver a responder» y el reloj del duelo quedan arriba. Las fotos sin recreación 360° se ven planas, igual que en la partida individual.
- **Al acabarse el tiempo**, como en cada partida individual: Traza envía el trazo que haya, completado en horizontal; Archivo Vivo, el año marcado; Ascensión se queda sin respuesta. Es un gancho nuevo, `DuelGames.expire`, que `duel.js` llama una vez por ronda. Como iOS para la página al salir de la app, el año marcado y el trazo se apuntan además en el servidor con la acción `marcar` (al dejar de escribir o levantar el dedo, y al pasar a segundo plano); si vence el plazo cuenta lo apuntado, el rival no lo ve y el trazo vuelve a dibujarse al abrir de nuevo. Sin conexión no llega.
- **«Pasar pregunta» en Ascensión:** el servidor (`lib/duelos-juegos.mjs`) acepta el texto vacío como pase: se guarda, da 0 puntos y, como cualquier respuesta, recorta el tiempo del rival.
- **Puntos:** el recuadro de cada juego enseña sus puntos de siempre (0–1000 en Traza y Archivo Vivo, 10–100 en Ascensión). Las columnas de los jugadores siguen con los puntos del duelo (0–5000), que son los que quitan vida, y ahora dicen «puntos de duelo».

## Alternativas descartadas

- **Copiar el código de cada partida individual en `duel-games.js`:** volvería a separarse con la primera mejora de uno de los dos lados. Por eso las piezas se comparten (el tablero de Traza, el vuelo de Ascensión y el visor de Archivo Vivo).
- **Abrir la ventana de la partida individual dentro del duelo:** cada una habla con su propio servidor y guarda su partida diaria; habría que reescribir sus tres máquinas de estados.

## Consecuencias

- Una mejora en `tendencias-tablero.js`, `ascension-flight.js` o el visor de `archivo-vivo.js` llega sola a los duelos. Se ha comprobado con el vuelo nuevo en pixel art (`feat/ascension-vuelo-parallax`, aún sin subir): funciona en el duelo sin tocar nada.
  - *Actualización del 2026-12-01:* ese vuelo ya está en `preprod` ([decisión 0136](0136-ascension-pixel-art-y-variedad.md), PR #198) y se ha vuelto a comprobar en un duelo de práctica: el paisaje en pixel art, el piloto y el vuelo hasta la nueva altura se ven igual que en la partida individual.
- Se mantienen las rondas de cada duelo (7 en Ascensión y 5 en Traza y en Archivo Vivo; la partida individual tiene 3 gráficas y 3 fotos) y sus tiempos ([0127](0127-tiempo-limite-en-todos-los-modos.md)).
- Desaparecen el deslizador de año y la línea recta «sin arrastrar» de Traza, que solo existían en el duelo. Para escribir valores sin arrastrar queda el editor por periodo de la partida individual.

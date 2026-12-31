# Traza la tendencia

Se ve el principio de una gráfica y hay que dibujar el tramo que falta. Tres gráficas al día y partidas extra.

## Archivos

| Archivo | Qué hace |
| --- | --- |
| `dist/tendencias.js` | La partida, el resumen y las partidas extra |
| `dist/tendencias-tablero.js` | Gráfica, trazo, editor por periodo y resultado (`window.TrendsBoard`). Lo usa también el duelo |
| `lib/tendencias.mjs` | `POST /api/tendencias`: edición, puntos y trazos de los demás |
| `content/tendencias-estables.json` | Banco en uso. Los otros `content/tendencias*.json` son anteriores |
| `research/preparar-tendencias*.py` | Preparan los bancos |

## Cómo funciona

- **Edición.** Cambia a medianoche de Madrid y recorre el banco en grupos de tres.
- **Dibujar.** Con ratón, dedo o teclado. El trazo amortigua el temblor. Junto al punto se lee el periodo y la estimación. Se puede retocar o ajustar por fecha hasta revelar.
- **Tiempo.** 45 segundos por gráfica. Al acabarse, el trazo a medias se completa en horizontal; sin trazo, 0 puntos. El trazo sin revelar se guarda en el aparato.
- **Puntos.** De 0 a 1000 por gráfica: `1000 × (1 − 2 × error medio / escala)`. El servidor guarda el primer trazo de cada ronda.
- **Al revelar** salen la serie real con su fuente y los trazos de los demás. Si no hay ninguno, 200 ejemplos marcados como simulados.
- **Premio.** Con cuenta, de 10 a 35 ≈ por la partida diaria (menos, o nada, si no queda sitio en el [tope diario](economia.md#cuánto-se-gana)) y, desde 2.700 puntos, un cofre Chispa como mucho por semana. El servidor recalcula los puntos con las respuestas guardadas. Las partidas extra no dan premio.
- **Extra.** Cada anuncio completado abre otras tres gráficas; con Plus, sin anuncio ([plus](plus.md)).
- **En inglés.** El servidor pone encima los textos de `content/en/tendencias*.json` (`lib/juegos-idioma.mjs`) en la partida, el resultado y el duelo. Si falta la gráfica, su título en español ha cambiado o las etiquetas no son las mismas, sale en español.
- **Dónde se guarda.** `runtime/tendencias.json` en local; en Supabase, [sus tablas](../base-de-datos.md).

## Qué no se puede romper

- **No borres los bancos antiguos.** Hacen falta para las partidas que empezaron con ellos.
- **Preview y producción comparten base de datos** y se separan por ámbito (`scope`). Toda consulta lo lleva.
- **Nunca se aceptan puntos del navegador** ni se paga una partida extra.
- **El premio es el mismo con Plus y sin él.**
- **El tablero es uno solo.** Un cambio en `tendencias-tablero.js` cambia también el duelo.
- El plazo de la partida individual solo lo mide el navegador: el servidor no sabe cuándo se sirvió cada gráfica. En el duelo sí manda el servidor.

## Cómo se prueba

`tendencias`, `premios-traza`, `tiempos`, `duelos-juegos` y `juegos-idioma` (`node tests/<nombre>.test.mjs`). `node scripts/simular-traza.mjs` compara el efecto de los premios con casos inventados.

En pantalla: abre Traza desde la portada, arrastra el punto amarillo, retoca la línea, revela y acaba las tres. Después, una extra. Para ver el premio hace falta cuenta.

Por qué es así: [decisiones](../decisiones/README.md), tema `traza`.

# Ascensión

Siete categorías por partida. Hay que dar una respuesta válida que casi nadie diría: cuanto más rara, más sube el avatar con su propulsor.

## Archivos

| Archivo | Qué hace |
| --- | --- |
| `dist/ascension.js` | La partida, el reloj y las prácticas |
| `dist/ascension-flight.js` | Paisaje en pixel art, vuelo y propulsor. Lo usa también el duelo |
| `dist/ascension-audio.js` | Motor y motivos de cada rareza |
| `dist/ascension-chart.js` | Barras y curva de las puntuaciones |
| `dist/ascension-final.js` | Rango, respuestas, racha, acompañantes y tarjeta |
| `lib/ascension.mjs` | `POST /api/ascension`: edición, validación, reloj, puntos y clasificación |
| `lib/ascension-ingles.mjs` | Artículos, plurales y palabras corrientes del inglés |
| `lib/juegos-idioma.mjs` | Pone encima el inglés de `content/en/ascension/`. También el de Traza |
| `lib/ascension-store.mjs` | Lo guardado, en archivo o en Supabase |
| `content/ascension.json` | Banco de categorías y respuestas, con su rareza. Privado: no está en `dist/` |
| [research/ascension-fuentes.md](../../research/ascension-fuentes.md) | Fuentes, licencias y cómo se rehace el banco |

## Cómo funciona

- **Edición diaria.** Cinco categorías abiertas (de la vida diaria) y dos cerradas, de siete temas distintos. Salen las que más tiempo llevan sin salir. La cola se calcula desde una fecha fija, así que es igual en todas las instancias. Cambia a medianoche de Madrid.
- **Ritmo.** Tres segundos para leer sin reloj, 45 para responder y 1,5 de margen para el envío automático. Al llegar a cero se envía lo escrito. El premio no se enseña hasta que el avatar llega.
- **Puntos.** 10, 15, 30, 60, 85 o 100 según la rareza, que es editorial. Diez metros por punto. «1 de un millón» vale 100 puntos y suma 500 m. La partida va de 0 a 700 puntos.
- **Erratas.** Una clara se corrige sola. Si solo se parece, el servidor responde `code: 'suggest'` y se pregunta «¿Querías decir…?» sin perder la ronda.
- **En inglés.** Se enseñan en inglés el título, la descripción y cada respuesta; una categoría sin archivo sale en español. Para saber qué respuesta es, se mira por este orden: nombres y alias ingleses, sus singulares y plurales (con o sin `the`, `a`, `an`), lo que vale en español y, al final, las erratas, también primero las inglesas. Así `pants` es el pantalón aunque en español sea un alias del chándal. Se guarda siempre el nombre en español: puntos, rareza y clasificación son los mismos.
- **Categorías que dependen del español.** Son las de `DEPENDEN_DEL_ESPAÑOL` (`lib/juegos-idioma.mjs`); hoy, `territorios-misma-letra`. No se quitan, porque la edición es la misma para todos: su título en inglés dice que cuenta el nombre en español y las respuestas salen como «Germany (Alemania)».
- **Reanudar.** Cerrar o recargar conserva la partida, pero el tiempo sigue. Los plazos vencidos se resuelven en la siguiente petición. Una partida del día anterior da paso a la edición nueva.
- **Clasificación.** Solo partidas diarias terminadas de la misma fecha, edición y entorno. La curva sale desde dos resultados ajenos distintos entre sí. Cuántas personas dieron tu misma respuesta, solo desde 20 partidas.
- **Prácticas.** Al terminar la diaria: una por anuncio, sin límite, o sin anuncios con Plus. Gastan el resto del banco antes de repetir y no cuentan en la clasificación. Una abierta se retoma sin otro anuncio.
- **Racha propia.** Regala acompañantes de vuelo, que no se venden ni se pierden.
- **Dónde se guarda.** `ascension.json`, junto a `ANSWERS_FILE`, en local; `ascension_runs` en Supabase. La clave es ámbito, día, jugador y número de partida (0 es la diaria).

## Qué no se puede romper

- **El banco no puede salir de `content/`** ni servirse al navegador: lleva las respuestas. La API enseña solo la categoría en juego, y la lista completa solo con las siete terminadas.
- **El servidor decide quién juega, las categorías, los plazos y los puntos.** Se ignora lo que mande el navegador.
- **Cada escritura comprueba la versión.** Sin eso, dos pestañas puntúan dos veces.
- **Publicar un banco con otra versión cambia la diaria** de quien no la haya abierto. Mejor cerca de medianoche.
- **No se inventan jugadores.** Sin otros resultados, se dice. La curva es un ajuste orientativo, no una prueba de normalidad.
- **Los recibos de los anuncios van dentro de la partida** (`state.continuationAds`), no en el almacén de los demás juegos.
- `scope` separa las pruebas de Preview de lo real, porque comparten base de datos.
- Con «reducir movimiento» se ve directamente la altura final.
- La ropa y los gestos no cambian los puntos.

## Cómo se prueba

`ascension`, `ascension-api`, `ascension-banco`, `ascension-anuncios`, `ascension-servidor`, `ascension-final`, `ascension-chart`, `ascension-flight` y `juegos-idioma` (`node tests/<nombre>.test.mjs`).

En pantalla: juega las siete, deja que una llegue a cero, escribe una errata, salta y repite un vuelo, recarga a mitad y acaba con una práctica.

Por qué es así: [decisiones](../decisiones/README.md), tema `ascension`.

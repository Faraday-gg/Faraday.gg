# 0136. Ascensión en pixel art, propulsor nuevo, sonidos de paso y más variedad de preguntas

- **Estado** · Implementada.
- **Fecha** · 2026-12-01.
- **Quién** · Luis, con Claude Code.
- **Antecedentes** · [Vuelo y sonido de Ascensión](0123-vuelo-y-sonido-de-ascension.md). Se mantienen el ritmo del vuelo, las cinco zonas, la tarjeta y los sonidos por rareza. Cambia la forma de pintar el paisaje, el avatar y el propulsor.

## Problema

El cielo era un degradado con unas pocas curvas: al subir apenas pasaba nada y el vuelo se sentía vacío. El paisaje se pintaba a la resolución de la pantalla y el avatar 3D, a resolución completa, no encajaba con un fondo más sencillo. El propulsor era un rectángulo con degradado casi tapado por la espalda.

## Qué hacen los juegos de referencia

Revisión del 1 de diciembre de 2026, en Chrome de escritorio ([detalle](../../research/ascension-vuelo.md#pixel-art-y-capas-diciembre-de-2026)):

- **Spaceillion** pinta todo el cielo en un lienzo de 256 × 192 px que el navegador amplía ×4 sin suavizado. No descarga imágenes: ciudad, torre, nubes y sol son código. Junto al cohete pasan hitos de texto (pájaros, aviones, globos sonda, Kármán, la Luna).
- **Krillion** usa cuatro capas en WebP de 40 a 110 KB, sprites PNG pequeños, fuente de píxeles y un segundo lienzo delante del personaje.

## Decisión

1. **Paisaje a baja resolución.** El lienzo mide unos 180 px de alto y se amplía con un factor entero e `image-rendering: pixelated`. Se pinta con rectángulos y sprites generados en código: no hay imágenes nuevas.
2. **El mundo se llena por alturas.** Cada tramo genera de forma determinista sus elementos en dos capas de profundidad: pájaros, cometas, helicópteros, globos, nubes, aviones con estela, cirros, cazas, globos sonda, cohetes, satélites, astronautas, asteroides y algún ovni. Montañas, ciudad, carretera y campos se quedan abajo al despegar. En el borde azul hay auroras y estrellas fugaces. En el espacio aparecen la Tierra curva, la estación espacial, la Luna, Marte y Saturno. Una capa delantera añade estelas de velocidad y nubes que cruzan durante el impulso.
3. **Hitos de texto** al estilo de Spaceillion, sin cifras reales porque los metros son del juego.
4. **Avatar pixelado.** `avatar3d.js` acepta `data-pixel`: pinta el mismo modelo, con toda la ropa del jugador, a baja resolución (mínimo 64 px de ancho), umbraliza el alfa, reduce la paleta y añade un contorno de un píxel. Solo se usa en Ascensión y pinta muchos menos píxeles que antes.
5. **Propulsor nuevo.** Sprite de dos depósitos con franja y toberas, a la misma escala de píxel que el avatar. La llama crece con el empuje, parpadea pequeña en suspensión y se apaga en tierra. El humo vive en coordenadas del mundo y queda atrás como estela. Al despegar se levanta polvo de la plataforma y en suspensión el piloto flota un píxel arriba y abajo.
6. **Sonidos.** El encendido dura casi todo el impulso, con un zumbido que sube. Cada elemento que se cruza tiene un sonido corto y bajo (pájaros, hélices, quemador del globo, avión, caza, cohete, pitido del satélite…), como máximo cinco por vuelo. Cada hito suena con una campanilla. Todo usa el volumen y el silencio comunes.
7. **Logotipo.** La tarjeta de la portada y el icono del menú dejan la montaña con bandera de la versión de escalada y muestran un piloto con propulsor en pixel art.
8. Con movimiento reducido, el paisaje no se anima: se muestra la posición final sin estelas.

## Preguntas

Auditoría para un jugador medio ([fuentes y criterios](../../research/ascension-fuentes.md)):

- Se aclaran títulos con jerga («lengua con código ISO 639-1» → «Nombra un idioma del mundo», «moneda de curso legal…» → «Nombra la moneda oficial de algún país», «grupo de herramientas de emoji»). Se corrigen descripciones copiadas: África, Asia y América hablaban del Vaticano o Kosovo, y las seis del Nobel explicaban el premio de Economía.
- Se añaden nueve categorías con listas cerradas y fuentes primarias: comunidades autónomas, capitales de Sudamérica, países con el español como lengua oficial, dioses del Olimpo (tema nuevo, mitología), campeones del Mundial o la Eurocopa, LaLiga 2026-27, parques nacionales de España, *Novelas ejemplares* y álbumes de los Beatles. Cada una tiene trampas habituales rechazadas (Hades, Río de Janeiro, Croacia, Cazorla…).
- El banco pasa de 57 a 66 categorías y de 3.570 a 3.711 respuestas (versión `2026-12-01-1`). El hueco de reto ya no depende tanto del Nobel: pasa de 6 de 11 categorías a 6 de 13.

## Pendiente

- Las categorías del Nobel siguen con casi todas las respuestas en 85 puntos. Conviene repartirlas por familiaridad en otra revisión.
- LaLiga se debe actualizar cada verano.
- Al cambiar la versión del banco cambia la selección diaria. Conviene publicarlo cerca de la medianoche (Madrid).

# Ascensión a pantalla completa

Revisión del 23 de noviembre de 2026. Se observaron las portadas y el arranque de las prácticas públicas en Chrome de escritorio (1.440 × 900), junto con las pantallas de entrada a 390 × 844. Las reglas y las capturas publicadas completan la comparación. La observación terminó en la primera pregunta.

| Referencia | Qué se observa | Aplicación en Faraday |
| --- | --- | --- |
| Krillion | El cielo y el mar ocupan toda la ventana. Al empezar, la superficie se desplaza y el marcador de profundidad permanece arriba mientras aparece la primera pregunta. Las zonas se entienden por cambios de luz y por referencias de profundidad. [Práctica de Krillion](https://krillion.io/unlimited/classic) | Usar el paisaje como fondo continuo. Reservar la transición para el momento de avanzar y mantener la lectura de la altitud en un punto previsible. |
| Spaceillion | Un cohete pixelado domina el encuadre desde la rampa. En escritorio la pregunta aparece arriba y la acción permanece abajo; en móvil el cohete conserva su espacio sobre la acción principal. La ruta incluye hitos astronómicos y el cohete llega más lejos con hallazgos raros. [Práctica de Spaceillion](https://spaceillion.com/unlimited) · [Reglas de Spaceillion](https://spaceillion.com/faq) | Darle el protagonismo al avatar propio con un propulsor. Emplear el cambio de cielo y una sola estela para que el impulso sea legible. |
| Think Rarer y Uncommon Trivia | Think Rarer concentra pregunta, entrada y acción en una tarjeta contrastada. Una geoda revela la categoría de la respuesta. Uncommon Trivia usa la revelación para explicar el valor de la respuesta y mostrar tres alternativas. [Think Rarer](https://thinkrarer.com/) · [Uncommon Trivia](https://uncommontrivia.com/) | Usar una tarjeta estable para responder y revelar el resultado. Mantener las respuestas de ejemplo y las fuentes a mano al terminar el turno. |
| Immaculate Grid | El tablero ocupa el foco. Los criterios detallados se consultan desde la casilla correspondiente. [Reglas y capturas de Sports Reference](https://faq.sports-reference.com/portal/en/kb/articles/rules-for-immaculate-grid) | Mantener la información secundaria fuera del formulario activo. |

## Ritmo del vuelo

El avatar preparado establece la escala en la superficie. Desde la primera pregunta, la escena ocupa la ventana y la tarjeta conserva su contraste sobre el fondo. Queda espacio visible para el avatar a un lado en escritorio y encima de la tarjeta en móvil. Las capas que pasan durante el impulso transmiten avance con una sola dirección de movimiento. Entre respuestas, el fondo se asienta para que se pueda leer y escribir. El resultado enlaza la rareza con la distancia y la velocidad del siguiente impulso.

La trayectoria cuenta un vuelo ficticio con cinco tramos, Plataforma, Mar de nubes, Cielo abierto, Borde azul y Espacio. La luz y la silueta del horizonte indican el tramo. La cifra de progreso pertenece al juego. Como referencia, la línea de Kármán se sitúa convencionalmente a 100 km. [Capas de la atmósfera según NASA](https://science.nasa.gov/earth/earth-atmosphere/earths-atmosphere-a-multi-layered-cake/).

«1 de un millón» identifica un hallazgo editorial de rareza extrema. La respuesta debe cumplir el enunciado y su valor se verifica con fuentes. El premio se expresa en puntos y en un impulso adicional. Krillion también usa la satisfacción del hallazgo al seleccionar su nivel más alto. [Criterio de rareza de Krillion](https://krillion.io/faq).

## Pixel art y capas (diciembre de 2026)

Revisión del 1 de diciembre de 2026 en Chrome de escritorio, inspeccionando los lienzos y los recursos que descarga cada portada.

| Referencia | Cómo lo pinta | Aplicación en Faraday |
| --- | --- | --- |
| Spaceillion | Dos lienzos de 256 × 192 px ampliados ×4 con `image-rendering: crisp-edges` y uno de 15 × 10 px para la llama. No descarga imágenes: ciudad, torre de lanzamiento, nubes, sol y adornos de temporada se dibujan en código. Junto al cohete pasan hitos de texto, de los pájaros a la Luna. [Práctica](https://spaceillion.com/unlimited) | Paisaje de unos 180 px de alto ampliado con un factor entero, sprites generados en código e hitos de texto sin cifras reales. |
| Krillion | Cuatro fondos WebP de 40 a 110 KB (cielo, superficie, media agua, fosa), sprites PNG de 15 a 25 KB, fuente de píxeles VT323 y un lienzo delantero sobre el personaje. [Práctica](https://krillion.io/unlimited/classic) | Capa delantera con estelas y nubes que cruzan durante el impulso. Se descarta descargar fondos: el código pesa menos y cambia con la altura. |

Los dos usan pocos píxeles y muchos elementos reconocibles que entran y salen del encuadre. La sensación de velocidad viene de lo que pasa cerca, no de la resolución. Por eso el avatar 3D se pinta también a baja resolución, con contorno de un píxel, para que comparta lenguaje con el fondo.

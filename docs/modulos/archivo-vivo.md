# Archivo Vivo

Se ve una foto histórica y hay que decir de qué año es. En las que tienen recreación se puede entrar y mirar alrededor en 360°, con las manos del avatar a la vista. Tres fotos por partida.

## Archivos

| Archivo | Qué hace |
| --- | --- |
| `dist/archivo-vivo.js` | La partida. Presta el visor al duelo con `window.ArchivoVivo` |
| `dist/archivo-vivo-rondas.js` | Fotos, años, colecciones y puntos. Lo importa también el servidor |
| `dist/archivo-vivo-visor.js` | Visor de 360° |
| `lib/archivo-vivo.mjs` | Partida, reloj, rotación y recibos, dentro de `POST /api/continuacion` |
| `dist/assets/archivo-vivo/` | Fotos y panoramas |

## Cómo funciona

- **Partida del día.** Una de tres fotos, según una rotación por día de Madrid. Se puede retomar aunque cambie el día.
- **Tiempo.** 45 segundos desde que la foto está a la vista (`archivo-ver`), con tres de margen. Lo comprueba el servidor. Al acabarse vale el año marcado (`archivo-marcar`); sin él, 0 puntos.
- **Puntos.** Hasta 1000 por foto, y bajan rápido al alejarse: `1000 × e^(−años de diferencia / 12)`.
- **Prácticas.** Otras tres fotos por anuncio, o sin él con Plus. Salen antes las no vistas. Si van a repetirse, el botón lo dice antes de hacer esperar (`fresh`).
- **Visor.** El avatar se pinta en una capa transparente encima del panorama y con su propia cámara: el zoom agranda la foto, no las manos. Si Three.js falla, la foto sigue disponible.
- **En inglés.** En la partida, el servidor solo manda qué fotos tocan y sus textos los traduce la pantalla. En el duelo sí los manda, ya traducidos con el diccionario `archivo-vivo-rondas`.
- **Dónde se guarda.** En el almacén de las continuaciones, con un ámbito propio por entorno. El día de esa fila es técnico: la fecha de verdad va dentro.

## Qué no se puede romper

- **Los duelos de Archivo Vivo no mueven faradios** (`NO_STAKES` en `lib/apuestas.mjs`). Los años están en un archivo público y las fotos son pocas: quien lo lea gana siempre.
- **No borres las fotos retiradas.** Ya no salen en partidas nuevas, pero hay partidas guardadas que las usan. Las activas son `activeSceneIds`.
- **Una escena nueva necesita un punto de vista a la altura de una persona**, sobre suelo despejado y transitable. Por eso se retiraron las tomas elevadas.
- **Una recreación se identifica como tal** en el visor, y las pistas salen de la foto original.
- Cada foto conserva su autoría, su licencia y el enlace al archivo del que sale.
- La versión de la fila protege a la vez el recibo y la partida: no los separes.

## Cómo se prueba

`archivo-vivo`, `archivo-vivo-anuncios`, `tiempos`, `duelos-juegos` y `juegos-idioma` (`node tests/<nombre>.test.mjs`).

En pantalla: entra en una foto, gira, mira a los pies, amplía y vuelve sin perder el año escrito. Pruébalo también en ancho de móvil.

Por qué es así: [decisiones](../decisiones/README.md), tema `archivo-vivo`.

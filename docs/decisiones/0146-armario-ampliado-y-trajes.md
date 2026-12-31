# 0146. Armario ampliado: 380 piezas nuevas, trajes completos y dibujos que se cargan aparte

- **Estado:** vigente en parte
- **Fecha:** 2026-12-26
- **Quién:** Luis, con Claude Code y Codex
- **Tema:** avatar
- **Cambiada por:** [0149](0149-armario-casi-todo-de-pago.md), [0165](0165-armario-sin-marcas.md)
- **Relación:** amplía el armario de la [0047](0047-probador-y-cartas-de-la-tienda.md), los dos cuerpos de la [0028](0028-avatar-de-mujer-y-animaciones.md) y las skins de la [0112](0112-skins-de-personajes.md). Alarga la colección que calculó la [0056](0056-cifras-de-la-economia-con-simulador.md). No necesita migración.

## Contexto

Luis vio el armario corto para los dos cuerpos: no había trajes completos (esmoquin, enfermero, magnate…) y faltaban skins, zapatillas, peinados, colores de pelo, gafas, cuello, extras, gestos, pieles, celebraciones y emotes. Pidió veinte más de cada uno, con acabado profesional y revisados.

## Decisión

### Qué se añade

| Categoría | Piezas nuevas | Para quién |
| --- | --- | --- |
| Trajes (categoría nueva) | 40 | 20 de hombre y 20 de mujer |
| Zapatillas | 40 | 20 y 20 |
| Peinados | 40 | 20 y 20 |
| Gafas | 40 | 20 y 20 |
| Cuello | 40 | 20 y 20 |
| Extras | 40 | 20 y 20 |
| Caras | 40 | 20 y 20 |
| Skins | 20 | los dos |
| Colores de pelo | 20 | los dos |
| Pieles | 20 | los dos |
| Celebraciones y emotes | 40 | los dos ([0147](0147-gestos-de-pago-y-celebraciones-en-dos-pasos.md)) |

### Trajes

- Un traje es una sola pieza (`outfit`) que va en lugar de la ropa, el pantalón y las zapatillas. La cara, el pelo, la piel, las gafas, el cuello y los extras siguen siendo los del jugador. Algunos traen su propio gorro o casco.
- Lo que tapa se recuerda y vuelve al quitarlo. En el armario solo dice «Puesto» lo que se ve.
- `outfit` viaja en los duelos con el resto del aspecto (`AVATAR_SLOTS`, `lib/duelos.mjs`).

### Diseños propios

- Ningún personaje, marca ni coreografía con dueño nuevos. El traje «tipo Monopoly» que pidió Luis es un magnate propio: «Don Caudales» y «Doña Dividendos».
- Nada sexualizado: juegan menores.
- Las cuatro skins de la 0112 y las marcas de la [0026](0026-marcas-reales-en-la-tienda.md) siguen como estaban, con su riesgo legal por decidir.

### Precios y niveles

- Cada categoría mezcla piezas gratis, por faradios y por nivel, con la misma rejilla para los dos cuerpos: en la misma casilla, mismo precio y misma rareza. Los trajes van de 0 a 2.000 ≈ y las skins, de 700 a 3.000.
- 53 piezas se consiguen solo por nivel, del 4 al 60. No se compran ni salen en cofres.
- Las demás de pago se compran, salen en cofres y se pueden reciclar y fundir.

### Dibujos aparte

- El catálogo está en `dist/avatar.js` (bloque `MORE`) y los dibujos, en `dist/armario/`, un archivo por apartado. `dist/avatar3d.js` los pide cuando un avatar los lleva y, todos, al abrir el armario o el Salón. La portada con un avatar de siempre no descarga ninguno.
- Si un archivo no llega en 8 segundos se vuelve a pedir. Tras tres intentos, el avatar sale con la forma básica de la pieza y se sigue pidiendo cada vez más tarde; al llegar, se redibuja solo.
- `dist/avatar-skins.js` exporta `skinTools`, las ayudas para montar un personaje que comparten las skins y los trajes.
- `tests/tienda.test.mjs` avisa de una pieza mal añadida: precio fuera de la rejilla, identificador o nombre repetidos, sin dibujo, nombre de más de 26 letras o gesto sin foto fija.

### Velocidad en el móvil

Medido a 375 px con el procesador frenado cuatro veces, contra la copia de justo antes de la ampliación, en dos vueltas alternadas. Las diferencias de menos del 25 % pueden ser ruido.

| | Antes | Ahora |
| --- | --- | --- |
| Portada con un avatar de siempre | 2.540 KB | 2.595 KB |
| Parón al abrir el armario | 409 ms | 253 ms |
| Parón al tocar «Todo» (517 cartas) | 276 ms | 50 ms |
| Parón al probar una skin | 257 ms | 86 ms |
| Parón cuando entran ocho amigos en el Salón | 373 ms | 180 ms |

Para conseguirlo, las cartas lejanas no se colocan ni se pintan (`content-visibility`), las pieles con dibujo se pintan a ratos, las formas repetidas se calculan una vez y los materiales no se vuelven a compilar en cada carta.

## Lo que tarda la colección

`node scripts/simular-economia.mjs`, por cuerpo: de 205 piezas y 82.920 ≈ a 376 piezas y 162.330 ≈, contando los siete gestos que pasan a ser de pago (0147).

| Jugador | La completaba | Ahora la completa | Tiene al año |
| --- | --- | --- | --- |
| Ocasional | día 1.342 (el 85 % lo lograba) | nadie en cinco años; 97 % de media | 44 % |
| Diario | día 329 | día 791 | 94 % |
| Intenso | día 225 | día 588 | 97 % |

Se gana lo mismo que antes. `tests/economia.test.mjs` mide ahora tres años en vez de uno y exige que el jugador diario pueda completarla en menos de dos años y medio.

## Alternativas descartadas

- **Dibujos dentro de `dist/avatar3d.js`.** Unos 540 KB más para todo el que abre la portada, lleve o no piezas nuevas.
- **Personajes y marcas conocidos.** Es lo que se pedía de forma más literal, pero suma riesgo legal al que ya tienen la 0026 y la 0112.
- **Trajes hechos con las prendas que ya había.** Un casco de buzo o una bata necesitan su propia forma.
- **Bajar los precios para que la colección dure lo mismo que antes.** Las piezas nuevas valdrían menos que las antiguas de su misma rareza.

## Consecuencias

- La [PR #210](https://github.com/Faraday-gg/Faraday.gg/pull/210), en borrador, prepara categorías nuevas (pendientes, muñeca, anillos, tatuajes) con otra carpeta y otra forma de cargarlas. Habrá que pasarla a `dist/armario/` o cerrarla.
- La portada de quien lleva un avatar lleno de piezas nuevas descarga hasta 314 KB más y se para entre 0,3 y 1 segundo la primera vez en un móvil lento. Es lo más lento que queda.
- Quien tenga la web abierta mientras se publica puede ver la forma básica de una pieza nueva hasta que recargue.
- No se ha probado en un teléfono de verdad ni con dos personas a la vez en el Salón. El Lobby conoce las piezas, pero sigue retirado de la portada ([0124](0124-lobby-publico-al-entrar.md)).

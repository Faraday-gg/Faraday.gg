# 0163. Los premios de la pista Plus, a la vista y sin cofres al azar

- **Estado:** implementada
- **Fecha:** 2026-12-30
- **Quién:** decide Luis; lo hace Claude Code
- **Cambia:** la tabla de premios de la [0133](0133-pase-de-batalla-de-misiones.md)

## Contexto

La pista Plus daba diez cofres al azar por temporada y un Dinamo al final de cada uno de sus tres hitos. Quien paga debe ver exactamente qué recibe antes de pagar.

## Decisión

Cada cofre pasa a ser una pieza fija de la tienda, la de hombre y la de mujer. La pista gratis y los demás cofres no cambian.

| Nivel | Antes (precio) | Ahora: hombre / mujer (precio) |
| --- | --- | --- |
| 3 | Imán (320) | Profesor Probeta / Doctora Matraz (350) |
| 7 | Rayo (450) | Gorra Jordan negra / blanca (420) |
| 10 | Imán (320) | Chándal / mallas Adidas negros (320) |
| 13 | Rayo (450) | Ray-Ban Aviator / Round (450) |
| 15 | Dinamo (750) | Paseo espacial / Comandante Luna (700) |
| 18 | Rayo (450) | Patines en línea / de hielo (450) |
| 22 | Dinamo (750) | Pectoral del desierto / Cascada de zafiros (800) |
| 24 | Tormenta (1.100) | Capa de tormenta / de estrellas (900) |
| 26 | Rayo (450) | Sudadera The North Face oliva / burdeos (520) |
| 29 | Tormenta (1.100) | Plumas The North Face negro (1.100) |
| Hito Campeón | Dinamo (750) | Universitaria roja (750) |
| Hito Archivista | Dinamo (750) | Gafas Glaciar / Alas de aurora (800) |
| Hito Afinado | Dinamo (750) | Botas lunares / Botines de imán (700) |

- **Hitos con pieza y no con 750 faradios:** cabía en la misma tarjeta y no mete 2.250 faradios de golpe en la economía.
- **Pieza repetida:** si ya se tienen las dos, se reciben faradios por el 20 % del precio, lo que daría reciclar una ([0071](0071-fundicion.md)). La cifra se ve antes. No se usa el lote de los cofres (`FALLBACK`) porque va por rareza y daría lo mismo por una pieza de 1.400 que por una de 2.000. Si solo se tiene una, llega la que falta. Vale para todas las piezas del pase, también las dos de la pista gratis, que antes no daban nada.
- **Una sola vez ([0158](0158-repetir-no-cobra-dos-veces.md)):** qué se da se apunta en `stats.pass.gave` antes de entregarlo. Repetir la petición da lo mismo. Sin migración.
- **Lo ya recogido** no se vuelve a abrir: quien abrió un cofre se lo queda.

## Alternativas descartadas

- **Enseñar las probabilidades:** se seguiría pagando por algo al azar.
- **Elegir entre tres piezas:** pide una ventana nueva y no deja claro de antemano qué se recibe.

## Consecuencias

- Por temporada, los niveles Plus dan 1.510 faradios y 14 piezas: 12.020 ≈ de valor, frente a 12.150. Los hitos Plus se quedan en 2.865. Lo saca `scripts/simular-economia.mjs`. **Ya no es así:** la [0167](0167-temporada-2-y-plus-sin-faradios.md) quita los faradios de Plus.
- Quien ya compró la pieza de su cuerpo recibe la del otro, que puede reciclar por ese mismo 20 %.
- Cada temporada nueva necesita sus piezas elegidas a mano.

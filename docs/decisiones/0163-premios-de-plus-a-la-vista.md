# 0163. Los premios de la pista Plus, a la vista y sin cofres al azar

- **Estado:** implementada
- **Fecha:** 2026-12-30
- **Quién:** decide Luis; lo hace Claude Code
- **Cambia:** la tabla de premios de la [0133](0133-pase-de-batalla-de-misiones.md)

## Contexto

La pista Plus daba diez cofres al azar por temporada y un Dinamo al final de cada uno de sus tres hitos. Quien paga debe ver exactamente qué recibe antes de pagar.

## Decisión

Cada cofre pasa a ser una pieza fija de la tienda, la de hombre y la de mujer. Los cofres de la pista gratis no cambian.

**Sin marcas.** Antes de cobrar por Plus, los nueve premios del pase que llevaban marcas reales ([0026](0026-marcas-reales-en-la-tienda.md)) pasan a ser piezas de diseño propio. `tests/pase.test.mjs` impide que vuelva a entrar una.

| Nivel | Antes (precio) | Ahora: hombre / mujer (precio) |
| --- | --- | --- |
| 3 | Imán (320) | Profesor Probeta / Doctora Matraz (350) |
| 7 | Rayo (450) | Anteojos de inventor / Antifaz de plumas (400) |
| 10 | Imán (320) | Cola de dinosaurio / de zorro (320) |
| 13 | Rayo (450) | Señor de las colmenas / Abeja reina (450) |
| 14 | Zapatillas de marca (700) | Nube gruñona / con arcoíris (650) |
| 15 | Dinamo (750) | Paseo espacial / Comandante Luna (700) |
| 18 | Rayo (450) | Patines en línea / de hielo (450) |
| 20 | Zapatillas de marca (1.200) | Alas de relojería / de cristal (1.400) |
| 22 | Dinamo (750) | Pectoral del desierto / Cascada de zafiros (800) |
| 24 | Tormenta (1.100) | Capa de tormenta / de estrellas (900) |
| 26 | Rayo (450) | Imán con limaduras / Anillo de inducción (550) |
| 29 | Tormenta (1.100) | Estrella de estadio / Diva de neón (1.200) |
| Hito Campeón | Dinamo (750) | Universitaria roja (750) |
| Hito Archivista | Dinamo (750) | Gafas Glaciar / Alas de aurora (800) |
| Hito Afinado | Dinamo (750) | Botas lunares / Botines de imán (700) |

En la pista gratis cambian dos: nivel 10, Botas de muelle / Botines saltarines (550, antes zapatillas de marca de 600), y nivel 22, Universitaria crema (800, antes botas de marca de 800).

- **Las Alas del nivel 20 valen un 17 % más que lo que sustituyen:** entre 1.080 y 1.320 ≈ la única pareja sin marca es la del nivel 29.
- **Hitos con pieza y no con 750 faradios:** cabía en la misma tarjeta y no mete 2.250 faradios de golpe en la economía.
- **Pieza repetida:** si ya se tienen las dos, se reciben faradios por el 20 % del precio, lo que daría reciclar una ([0071](0071-fundicion.md)). La cifra se ve antes. No se usa el lote de los cofres (`FALLBACK`) porque va por rareza y daría lo mismo por una pieza de 1.400 que por una de 2.000. Si solo se tiene una, llega la que falta. Vale para todas las piezas del pase, también las dos de la pista gratis, que antes no daban nada.
- **Una sola vez ([0158](0158-repetir-no-cobra-dos-veces.md)):** qué se da se apunta en `stats.pass.gave` antes de entregarlo. Repetir la petición da lo mismo. Sin migración.
- **Lo ya recogido** no se vuelve a abrir: quien abrió un cofre se lo queda.

## Alternativas descartadas

- **Enseñar las probabilidades:** se seguiría pagando por algo al azar.
- **Elegir entre tres piezas:** pide una ventana nueva y no deja claro de antemano qué se recibe.

## Consecuencias

- Por temporada, los niveles Plus dan 1.510 faradios y 14 piezas: 12.280 ≈ de valor, frente a 12.150 con cofres y 12.020 con marcas. Los niveles gratis pasan de 5.840 a 5.790. Los hitos Plus se quedan en 2.865. Lo saca `scripts/simular-economia.mjs`. **Ya no es así:** la [0167](0167-temporada-2-y-plus-sin-faradios.md) quita los faradios de Plus.
- Quien ya compró la pieza de su cuerpo recibe la del otro, que puede reciclar por ese mismo 20 %.
- Cada temporada nueva necesita sus piezas elegidas a mano.

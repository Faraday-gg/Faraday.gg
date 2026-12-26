# 0149. El armario deja de regalar piezas: casi todo se paga

- **Estado:** aceptada; en producción desde el 2026-12-26 (PR #217 y #218)
- **Fecha:** 2026-12-26
- **Quién:** Luis, con Claude Code
- **Cambia a:** la [0146](0146-armario-ampliado-y-trajes.md) en lo que mezclaba piezas gratis en cada categoría, y la [0147](0147-gestos-de-pago-y-celebraciones-en-dos-pasos.md) en lo que dejaba gratis los 16 gestos de serie. Sigue la misma idea de conservar lo que ya se usaba. No necesita migración.

## Contexto

Luis vio demasiadas piezas gratis en el armario: 125, sin contar «Nada» y «Ninguno». Quiere que casi nada sea gratis, solo el aspecto con el que empieza el avatar y unas pocas variaciones.

## Decisión

### Qué queda gratis (32 piezas)

| Apartado | Hombre | Mujer |
| --- | --- | --- |
| Ropa | Camiseta blanca y negra | Top blanco y negro |
| Pantalón | Ancho lavado | Vaquero ancho lavado |
| Zapatillas | Skate blancas | Skate blancas |
| Peinado | Flequillo de puntas, Rizos, Sin pelo | Melena lisa, Rizos largos, Sin pelo |
| Cara | Chulo, Feliz | Chula, Feliz |

| Para los dos | |
| --- | --- |
| Color de pelo | Negro, Castaño, Rubio, Pelirrojo, Gris |
| Piel | Clara, Miel, Tostada, Canela, Cacao, Ébano |
| Gestos | Saludo, Salto, Encoger los hombros |

Los seis tonos de piel básicos son gratis a propósito: nadie debe pagar por tener su color de piel. Las opciones vacías («Nada», «Ninguno») siguen gratis. Lo que se gana (nivel, «Casi casi», Circuito, rango y medalla), las ediciones y la pieza de Plus no cambian. El aspecto de salida de cada cuerpo es el mismo y está entero entre lo gratis.

### Precios de las 93 que pasan a pagarse

Ninguna cuesta más que lo más barato que ya se pagaba en su apartado. Son de rareza común salvo los trajes y dos pieles. En las filas con pareja, hombre y mujer cuestan lo mismo.

| Apartado | Precio y piezas (hombre / mujer) |
| --- | --- |
| Trajes | **150 ≈:** Cuenta ovejas / Pijama de lunas, Peto de huerta / Peto girasol |
| Pantalón | **50 ≈:** Ancho vaquero / Falda vaquera, Corto negro / Mallas negras |
| Zapatillas | **50 ≈:** Chanclas de piscina / Chanclas de flor. **60 ≈:** Alpargatas de pueblo / Alpargatas de lazo. **80 ≈:** Skate negras (las dos) |
| Peinado | **50 ≈:** Rapado / Pixie, Recién levantado / Tres horquillas, Coronilla al aire / Pixie alborotado. **60 ≈:** Cortina / Bob con flequillo, Raya de domingo / Ensaimadas bajas, Corte a tazón / Coleta de lado. **80 ≈:** Patillas de gala / Ondas al hombro, Ola de lado / Flequillo abierto |
| Cara | **50 ≈:** Serio / Seria, Mosqueado / Enfurruñada, Colorado / Qué corte, Puchero / Lagrimón. **60 ≈:** Sonrisón / Risa contagiosa, Boquiabierto / Ojiplática, Modo siesta / Sueño profundo, Guiño pillo / Guiño con pestañas |
| Gafas | **60 ≈:** Cine en 3D / Butaca y palomitas, Cuadradotas / Panal, Ocho bits / Reina de los recreativos |
| Cuello | **50 ≈:** Pañuelo de vaquero / Pañuelo de nudo al lado. **60 ≈:** Pajarita de lunares / Lazo de bibliotecaria, Cuentas gordas / Conchas de la orilla |
| Extras | **50 ≈:** Tirita con chispa / Tirita de mimos, Lápiz en la oreja / Margarita en la oreja. **60 ≈:** Muñequeras de felpa / Pulseras de verano |
| Color de pelo (los dos) | **50 ≈:** Castaño claro, Rubio ceniza, Caoba, Cobrizo. **60 ≈:** Negro azulado, Sal y pimienta |
| Piel (los dos) | **80 ≈:** Melocotón, Aceituna dorada, Jengibre, Arcilla roja, Pecas de sol, Vitíligo, Avellana con lunares, Marca de nacimiento. **100 ≈:** Nata con frambuesa, Café solo |
| Gestos (los dos) | **50 ≈:** Por poco, Mano a la cara, Manos a la cabeza, Suspiro, Negar, Saludo corto, Pensar, Ni idea. **60 ≈:** ¡Clavada!, Puño al cielo, Giro, Baile, Desmayo |

Se compran, salen en cofres, se reciclan y se funden como cualquier pieza de pago. El pantalón y las zapatillas que ahora se pagan pueden salir además con acabado.

### Los gestos de serie siguen funcionando

El avatar reacciona igual para todo el mundo: el gesto original de cada momento sale se tenga o no. Para elegirlo en otro momento o ponerlo en la rueda hay que tenerlo. «El de siempre» y «Sin gesto» no son piezas y ahora dicen «Incluido» en lugar de «Gratis».

- La rueda de quien no ha elegido son los tres gratis y, detrás, los que haya conseguido.
- La fundición deja de contar como «en uso» los gestos originales que nadie ha puesto: si no, un gesto de pago que además es original no se podría reciclar nunca.
- El botón «Bailar» del perfil hace el baile de siempre a quien aún no tiene ninguno.

### Quien ya jugaba conserva lo que usaba

- Conserva sin pagar las piezas que llevaba puestas (en los dos cuerpos, también las tapadas por un traje) y los gestos que tenía elegidos en Celebraciones o en su rueda.
- Se guarda en `state.keptBasics`, aparte de `state.kept` (0147). Que la lista exista, aunque vacía, es la señal de que ya se calculó. Un jugador nuevo nace con ella vacía.
- Lo conservado no se recicla, no se funde y no sale en cofres.
- El catálogo marca con `freeUntil` la decisión que puso precio a cada pieza. El navegador y el servidor filtran con la misma función (`Avatar.conserved`): solo vale lo que fue gratis y, de lo que se lleva puesto, hasta tres piezas por hueco y cuerpo (en el color de pelo y la piel, que comparten los dos cuerpos, tres en total). Los gestos no tienen tope.
- Al juntar el progreso del navegador con el de la misma cuenta se suman las dos listas. Si pasan del tope, se quedan primero las que este dispositivo lleva puestas y después las de la cuenta, así que la mezcla nunca quita una pieza que se lleve puesta.
- El tope es de tres, y no de una, porque cada dispositivo pudo llevar algo distinto: móvil, ordenador y tableta. Con una sola, el segundo dispositivo perdía la suya y el avatar volvía a la de serie sin avisar.
- Si ya estaba abierta una pestaña con la versión anterior, al guardar borra la lista y la siguiente carga la calcula otra vez con lo que se lleve puesto entonces. Se acepta: solo pasa con las pestañas abiertas al publicar.

## Lo que cambia en la colección

`node scripts/simular-economia.mjs` y `average()`, con 60 jugadores por perfil y cinco años. Por cuerpo, de 376 piezas y 162.330 ≈ a 437 piezas y 166.220 ≈.

| Jugador | La completaba | Ahora la completa | Tenía al año | Tiene al año |
| --- | --- | --- | --- | --- |
| Ocasional | nadie en cinco años (97 % de media) | nadie (97 %) | 44 % | 43 % |
| Diario | día 807 | día 810 | 94 % | 95 % |
| Intenso | día 601 | día 644 | 97 % | 98 % |

No cambian los premios ni el regalo de bienvenida (100 ≈), que da para una o dos piezas básicas. La comparación «Antes» del simulador sigue usando el catálogo de entonces.

## Alternativas descartadas

- **Quitar las piezas a quien las llevaba.** Perdería algo que ya tenía, igual que se descartó en la 0147.
- **Regalarle a quien ya jugaba todo lo que antes era gratis.** Solo quien empezara ahora vería el armario de pago.
- **Cobrar también los seis tonos de piel básicos.** Nadie debe pagar por su color de piel.
- **Cambiar el `state.kept` de la 0147 por una lista con todo.** La versión anterior filtra esa lista y quita de ella lo que no conoce; una lista aparte queda fuera de ese filtro.
- **Conservar una sola pieza por hueco y cuerpo, con preferencia para la de la cuenta.** Quien juega en dos dispositivos perdería lo que lleva puesto en uno.

## Consecuencias

- Quien ya jugaba y nunca tocó su rueda pasa de ocho gestos a tres (más los comprados): los de la rueda automática no cuentan como elegidos.
- Quien se había quitado una pieza antes gratis y no la llevaba en el momento del cambio tiene que comprarla.
- Vitíligo, pecas, lunares y marca de nacimiento son rasgos reales y ahora se pagan (80 ≈). Si molesta, basta con devolverles el precio 0.
- El servidor no puede comprobar qué llevaba nadie: acepta lo que declare el navegador dentro del tope. Solo afecta a qué sortean los cofres y la fundición.
- Quien pasó por más de tres piezas distintas de un hueco entre sus dispositivos conserva tres.
- No se ha probado con una cuenta real contra Supabase ni en un teléfono de verdad.

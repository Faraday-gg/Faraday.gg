# 0139. Plus con dos planes, mensual y anual, y página de compra rehecha

- **Estado:** implementada en la rama `feat/rediseno-pagina-plus`. El plan anual se contrata cuando exista su precio en Stripe (ver «Lo que tiene que hacer Luis»).
- **Fecha:** 2026-12-02
- **Quién:** Luis, con Claude Code
- **Sustituye:** la página y la prueba gratis de la [0138](0138-pagina-de-plus.md). **Continúa:** [0077](0077-cobro-con-stripe.md) (cobro con Stripe) y [0133](0133-pase-de-batalla-de-misiones.md) (pase con pista Plus).

## Contexto

La página de la 0138 no vendía. Arriba ocupaba media pantalla un titular con el avatar. Debajo venía una lista larga de nombres del pase («1.510 ≈, 10 cofres, Plumas menta, …») y una tabla de ocho filas. Los planes y el botón quedaban debajo, fuera de la vista. Sin Stripe configurado ni siquiera se veía un precio. Luis pidió rehacerla con criterio de mercado y con una oferta sencilla: **un solo plan, mensual, y el mismo plan anual mucho más barato**.

## Decisión

### La oferta

| Plan | Precio (IVA incluido) | Al mes | Frente al mensual |
|---|---|---|---|
| Mensual | 1,99 € al mes | 1,99 € | — |
| Anual | 9,99 € al año, un solo pago | 0,83 € | Ahorra 58 % (mes a mes serían 23,88 €) |

- Es el mismo producto: Plus da lo mismo con un plan que con otro.
- **No hay prueba gratis.** Se quita `STRIPE_TRIAL_DAYS` y todo su código; `suscribirse` ya no pide días gratis a Stripe aunque alguien los pase.
- **Los precios de referencia** están en `lib/stripe.mjs` (`PLUS_PRICES`). Mientras Stripe no está configurado, `plan-precios` y `estado.billing` devuelven esos precios con `enabled: false`, para que la página enseñe los dos planes con el botón «Disponible muy pronto». Con Stripe, mandan los precios de Stripe, que deben coincidir con estos.

### La página

Las reglas que se aplican son las de los paywalls que mejor convierten (Duolingo, Headspace, Calm, Strava, Chess.com y NYT Games, además de los estudios de RevenueCat y Adapty):

1. **Planes y botón visibles sin bajar**, en el móvil y en el escritorio. En el escritorio van en un panel fijo a la derecha; en el móvil, después del titular, con el botón fijo abajo en todo momento.
2. **Dos tarjetas, no un interruptor, con el anual elegido de entrada.** El anual va primero, en amarillo, con «Ahorra 58 %». Enseña el total al año en grande y el precio al mes como apoyo («Solo 0,83 € al mes · Mes a mes serían 23,88 €»). El total siempre se ve en grande: la ley obliga a dar el precio final y no solo el mensual equivalente.
3. **Titular corto y personal.** Usa el titular de la modalidad de la que se viene (`PlusOffers.copy`) o «Juega sin pausas.», con una línea de valor y el avatar del jugador con la pieza de suscriptor.
4. **Cuatro ventajas con icono, una línea cada una**, en vez de la tabla: duelos sin tope, sin anuncios, pista Plus del pase, y piezas y misiones Plus. Solo ventajas que ya existen.
5. **El pase, en cifras:** «Ya te esperan en la pista Plus: 10 cofres · 4 piezas · 1.510 faradios», no una lista de nombres. Lo ya ganado que se perdería sin Plus pesa más que lo que se promete.
6. **Botón con el plan y el precio:** «Activar Plus anual · 9,99 € al año». Sin cuenta: «Entrar y activar Plus». Debajo, «Pago seguro con Stripe · Cancela cuando quieras».
7. **Letra pequeña clara:** el importe con IVA, la renovación automática al mismo precio, cómo cancelar y que se mantiene Plus hasta el final del periodo pagado.
8. **«Seguir gratis» a la vista**, la nota de juego limpio y cuatro preguntas cerradas.

Quien ya es Plus ve «Ya eres Plus.», hasta cuándo, «Gestionar mi suscripción» y sus ventajas.

## Alternativas descartadas

- **Interruptor mensual/anual.** Esconde una de las dos opciones y quita el contraste entre los dos precios, que es lo que empuja al anual.
- **Tachar 23,88 €.** Puede leerse como una rebaja de precio, y las rebajas tienen reglas propias. Se dice en texto: «Mes a mes serían 23,88 €».
- **Anual a 14,99 € (−37 %).** No se percibe como «mucho más barato». 9,99 € está por debajo de 10 € y deja el anual en menos de lo que cuestan cinco meses.
- **Prueba gratis.** Luis pidió solo dos planes. Además añade un cobro diferido que hay que avisar y complica la página.
- **Tabla Gratis frente a Plus.** Ocho filas de texto que nadie lee en el móvil. Las cuatro ventajas dicen lo mismo en menos espacio.
- **Cuentas atrás, «solo hoy», reseñas o cifras de jugadores inventadas.** Prohibidas desde la 0095; además juegan menores.

## Lo que tiene que hacer Luis en Stripe (además de la 0077)

1. En el producto Faraday Plus, dejar el precio mensual en **1,99 €** (`STRIPE_PRICE_ID`) y crear el anual recurrente de **9,99 €** al año. Poner su identificador en `STRIPE_PRICE_ID_YEAR` (Vercel, solo Production).
2. Borrar `STRIPE_TRIAL_DAYS` de Vercel si se llegó a poner; ya no se lee.
3. Activar en Stripe el correo de recibo y el de aviso de renovación anual, para avisar antes de cada cobro del anual.

## Consecuencias

- Sin claves de Stripe, la página enseña los dos planes con sus precios y el botón desactivado («Disponible muy pronto»).
- Si se cambia un precio en Stripe, hay que cambiar `PLUS_PRICES` en `lib/stripe.mjs`; la prueba de `tests/stripe.test.mjs` exige que el anual cueste como mucho medio año del mensual.
- Sigue sin medirse el embudo (impresiones, visitas a la página, inicios de pago, altas, bajas). Está apuntado desde la 0095.
- Sigue abierto lo de la 0138: la pista Plus del pase da faradios a quien paga, lo que choca con la 0055.

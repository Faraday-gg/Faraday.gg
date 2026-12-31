# 0139. Plus con dos planes, mensual y anual, y página de compra rehecha

- **Estado:** sin encender
- **Fecha:** 2026-12-02
- **Quién:** Luis, con Claude Code
- **Tema:** plus
- **Cambiada por:** [0164](0164-desistimiento-y-titular.md), [0167](0167-temporada-2-y-plus-sin-faradios.md)
- **Nota:** La página se ve, con el botón de compra apagado. Faltan la cuenta de Stripe y las variables del cobro.
- **Sustituye:** la página y la prueba gratis de la [0138](0138-pagina-de-plus.md). **Corregida por:** [0164](0164-desistimiento-y-titular.md) (botón de Stripe, aviso de renovación y desistimiento). **Continúa:** [0077](0077-cobro-con-stripe.md) (cobro con Stripe) y [0133](0133-pase-de-batalla-de-misiones.md) (pase con pista Plus).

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

Se aplica lo que tiene datos detrás en los estudios de paywalls (Adapty, RevenueCat, Superwall) y en las páginas de Babbel, Blinkist, Chess.com, Spotify, Duolingo, Strava, Brilliant y Discord, revisadas el 2 de diciembre de 2026. Las fuentes están abajo.

1. **Planes y botón visibles sin bajar**, también en un móvil de 375 × 667. En el escritorio van en un panel fijo a la derecha. En el móvil van después del titular, con el botón fijo abajo, que no duplica otro botón visible.
2. **Dos tarjetas con el anual elegido de entrada, no un interruptor.** El 73 % de los paywalls usa tarjetas y solo el 13 % deja cambiar entre mensual y anual. El 67 % preselecciona el anual, y con el anual por defecto el 46 % de los compradores se queda con él [1]. El anual retiene el 44,1 % al año, frente al 17,0 % del mensual [4].
3. **El total, en grande.** La ley obliga a dar el precio final con IVA del periodo de facturación (TRLGDCU, arts. 20.1.c, 97.1.e y 98.2) [9], así que «9,99 € al año» es lo más grande de la tarjeta. El precio al mes va como equivalencia: «Equivale a 0,83 € al mes · Ahorras 13,89 €». Que el anual se lea en precio mensual sube los ingresos [3], pero no puede tapar el total.
4. **El mensual hace de ancla:** «1,99 € al mes · 23,88 € al año».
5. **«Ahorra 58 %»** en vez de «X meses gratis»: por debajo de 100 €, un porcentaje parece mayor que la misma cifra en euros [11]. Siempre se redondea hacia abajo.
6. **Titular corto con tres ventajas con check**, y el avatar del jugador con la pieza de suscriptor. Se usa el titular de la modalidad de la que se viene (`PlusOffers.copy`) o «Juega sin pausas.». La media de los titulares de paywall es de cinco palabras [2].
7. **Debajo, cuatro ventajas con icono, sin tabla**, porque las tablas solo convienen en productos complejos [8]. Después, el pase en cifras: lo ya ganado que espera en la pista Plus.
8. **El botón dice «Continuar al pago»**, con el precio del plan. Solo lleva a Stripe; el botón que obliga a pagar es el de Stripe (Directiva 2011/83, art. 8.2; TJUE C-249/21) [14]. Debajo: «Pago seguro con Stripe · Cancela cuando quieras». El 61 % de los paywalls lleva una nota de cancelación [2].
9. **Letra pequeña:** «Hoy pagas 9,99 €, IVA incluido. Se renueva automáticamente cada año por el mismo importe hasta que canceles en tu perfil. Sin permanencia».
10. **En Stripe, encima de su botón de pago**, `custom_text[submit][message]` repite la renovación y cómo cancelar. Stripe no deja cambiar el texto de su botón en el modo de suscripción.
11. **«Seguir gratis» y la ✕ visibles desde el principio**, la nota de juego limpio y cuatro preguntas cerradas.

Quien ya es Plus ve «Ya eres Plus.», hasta cuándo, «Gestionar mi suscripción» y sus ventajas.

## Alternativas descartadas

- **Interruptor mensual/anual.** Esconde una opción y quita el contraste de precios que empuja al anual [1][10].
- **Precio al mes en grande y el total en pequeño** (como Duolingo o Blinkist). Sube ingresos [3], pero la ley pide el total claro y destacado [9], y la propuesta europea de Ley de Equidad Digital lo pide desde el principio.
- **Tachar 23,88 €.** Puede leerse como una rebaja, que tiene reglas propias. Se dice en texto.
- **Anual a 11,88 €** (0,99 € al mes, −50 %). Es lo que recomienda el análisis de ingresos: deja unos 7 meses de ingreso neto por anual, frente a unos 5,8 con 9,99 €. Se descarta porque Luis pidió un anual **mucho** más barato. 9,99 € es la proporción mediana de los juegos en RevenueCat 2026 (4,99 $ al mes frente a 24,99 $ al año, unos 5 meses) [4]. Conviene probar 9,99 € frente a 11,88 € cuando haya tráfico, midiendo los ingresos por visitante a 12 meses.
- **Anual a 14,99 € (−37 %).** No se percibe como mucho más barato.
- **Prueba gratis.** Luis pidió solo dos planes. Además, añade un cobro diferido que hay que avisar.
- **Cuentas atrás, «solo hoy», reseñas o cifras de jugadores inventadas.** Son prácticas desleales (Directiva 2005/29, anexo I, punto 7) [15], están prohibidas desde la 0095 y además juegan menores.

## Lo que tiene que hacer Luis en Stripe (además de la 0077)

1. En el producto Faraday Plus, dejar el precio mensual en **1,99 €** (`STRIPE_PRICE_ID`) y crear el anual recurrente de **9,99 €** al año. Poner su identificador en `STRIPE_PRICE_ID_YEAR` (Vercel, solo Production). Si se cambia algún importe, cambiar también `PLUS_PRICES`.
2. Borrar `STRIPE_TRIAL_DAYS` de Vercel si se llegó a poner; ya no se lee.
3. **Obligatorio antes de cobrar el anual:** activar en Stripe el correo de aviso de renovación con **al menos 15 días** de antelación (Ley 10/2025, de servicios de atención a la clientela) [12]. Sin ese aviso, el cliente puede rechazar la renovación sin pagar.
4. Activar el portal de cliente de Stripe con la cancelación, para que darse de baja sea tan fácil como darse de alta (TRLGDCU, art. 62.3).

## Pendiente legal

- **Desistimiento de 14 días.** Según el TJUE (C-234/25, julio de 2026), una suscripción con contenido vivo es un servicio digital con derecho de desistimiento, y no basta una casilla de renuncia [13]. Hay que decidir si se devuelve todo o la parte proporcional, añadir el botón de desistimiento en la cuenta y decirlo en la página. Hasta entonces, la página no promete nada sobre el desistimiento.
- No es asesoramiento legal: conviene que lo revise alguien con formación jurídica antes de abrir el cobro.

## Consecuencias

- Sin claves de Stripe, la página enseña los dos planes con sus precios y el botón desactivado («Disponible muy pronto»).
- Si se cambia un precio en Stripe, hay que cambiar `PLUS_PRICES` en `lib/stripe.mjs`; la prueba de `tests/stripe.test.mjs` exige que el anual cueste como mucho medio año del mensual.
- `custom_text[submit][message]` solo se ha probado con el Stripe simulado, no contra Stripe real.
- Sigue sin medirse el embudo (impresiones, visitas a la página, inicios de pago, altas, bajas). Está apuntado desde la 0095.
- Sigue abierto lo de la 0138: la pista Plus del pase da faradios a quien paga, lo que choca con la 0055.

## Fuentes

1. Adapty, *State of Paywalls*: https://adapty.io/state-of-paywalls/report/
2. Adapty, pruebas de paywalls: https://adapty.io/blog/paywall-optimization-tests/
3. RevenueCat, caso Mojo: https://www.revenuecat.com/blog/growth/mojo-60-percent-arpu-growth-five-months
4. RevenueCat, *State of Subscription Apps* 2025 y 2026: https://www.revenuecat.com/state-of-subscription-apps-2025/, https://www.revenuecat.com/state-of-subscription-apps-2026/
8. RevenueCat, cómo enfocan los paywalls las mejores apps: https://www.revenuecat.com/blog/growth/how-top-apps-approach-paywalls
9. TRLGDCU (Real Decreto Legislativo 1/2007): https://www.boe.es/buscar/act.php?id=BOE-A-2007-20555
10. Lazyweb, interruptor mensual/anual: https://design.lazyweb.com/blog/monthly-vs-annual-billing-toggle-pricing
11. Jonah Berger, la «regla del 100»: https://jonahberger.com/fuzzy-math-what-makes-something-seem-like-a-good-deal/
12. Ley 10/2025 (BOE-A-2025-26698): https://boe.es/boe/dias/2025/12/27/pdfs/BOE-A-2025-26698.pdf
13. TJUE C-234/25, resumen: https://www.insideprivacy.com/consumer-protection/cjeu-decides-when-streaming-subscriptions-are-subject-to-the-right-of-withdrawal/
14. TJUE C-249/21: https://curia.europa.eu/jcms/jcms/p1_3703864/fr
15. Directiva 2005/29, anexo I: https://eur-lex.europa.eu/eli/dir/2005/29/oj

# 0138. Página de Faraday Plus, plan anual y prueba gratis

- **Estado:** sustituida por la [0139](0139-plus-mensual-y-anual.md), que rehace la página y quita la prueba gratis. Se conservan la acción `plan-precios`, el plan anual y la apertura desde `Progress.openPlan`.
- **Fecha:** 2026-12-01
- **Quién:** Luis, con Claude Code
- **Continúa:** [0077](0077-cobro-con-stripe.md) (cobro con Stripe), [0095](0095-plus-y-premios-de-traza.md) y [0097](0097-modulo-plus-por-modalidad.md) (ofertas por modalidad) y [0133](0133-pase-de-batalla-de-misiones.md) (pase con pista Plus).

## Contexto

Todas las ofertas de Plus («Descubrir Plus», «Ver opciones de Plus») abrían el perfil y bajaban hasta un recuadro de cuatro líneas. Luis pidió revisar cómo convierten los servicios de suscripción y los juegos que mejor lo hacen (Duolingo, NYT Games, Chess.com, GeoGuessr, Trivia Crack, Clash Royale, Fortnite Crew) y aplicarlo a Plus. El análisis completo se compartió aparte; lo que se ve en el código:

- No había una página de compra ni una comparación Gratis frente a Plus.
- La pista Plus del pase (0133), lo más valioso de Plus, no salía en el recuadro.
- Sin cuenta no se veía el precio: el botón pedía entrar antes de enseñar nada.
- Solo había plan mensual, sin prueba gratis.

## Decisión

### La página

`Progress.openPlan` abre una página a pantalla completa (`dist/plus-page.js`, `dist/plus-page.css`) en vez de llevar al perfil. Se cierra con ✕, «Seguir gratis» o Escape y devuelve el foco a donde estaba. Contiene, por orden:

1. **Titular de la modalidad de la que se viene**, con los mismos textos de `PlusOffers` (`PlusOffers.copy(mode)`).
2. **El avatar del jugador con la pieza de suscriptor**.
3. **La pista Plus del pase**: con cuenta, lo ya alcanzado que espera a Plus («Ya te esperan en la pista Plus: …»); si no hay nada esperando o no hay cuenta, lo que da la temporada entera. Lo calcula el servidor (`Pase.plusTrack()`, a partir de `passView`).
4. **Tabla Gratis frente a Plus**, solo con ventajas que ya existen (0076, 0099, 0133). Incluye la fila «Faradios y premios por jugar: los mismos».
5. **Planes**: anual preseleccionado si existe, con su precio al mes y el ahorro frente a doce mensualidades; si no, solo el mensual.
6. **Botón**: sin cuenta, «Entrar para activar Plus»; con prueba, «Probar N días gratis» y la fecha en que empieza el cobro; si no, «Activar Plus · precio». Debajo, renovación automática, cancelación y que el pago lo hace Stripe.
7. **Preguntas**: cancelar, si da ventaja, qué se conserva al cancelar y qué hacer si se es menor.

Para quien ya tiene Plus, la página dice hasta cuándo y ofrece gestionar la suscripción. El recuadro del perfil sigue, menciona el Pase Plus y enlaza a la página («Comparar Gratis y Plus»).

### Precios sin cuenta

Acción nueva `plan-precios` en `POST /api/progreso`, que responde también sin sesión: `{enabled, prices: {month, year}, trialDays}`. El estado de la cuenta (`estado`) añade a `billing` los campos `prices`, `trialDays` y `trial` (si a esa cuenta le toca la prueba) y mantiene `price` (el mensual) como antes.

### Plan anual y prueba gratis

Dos variables opcionales, además de las de la 0077:

| Variable | Qué hace |
|---|---|
| `STRIPE_PRICE_ID_YEAR` | El precio anual en Stripe. Sin ella solo se ofrece el mensual. |
| `STRIPE_TRIAL_DAYS` | Días de prueba gratis (de 1 a 31). Sin ella, o fuera de rango, no hay prueba. |

- `suscribirse` acepta `plan: "year"`. Un plan desconocido o sin precio es el mensual.
- **La prueba solo es para cuentas que nunca han tenido la suscripción** (ninguna fila en `subscriptions`, ni de Stripe ni puesta a mano). Se pide a Stripe con `subscription_data[trial_period_days]`. El aviso de pago ya trataba el estado `trialing` como activo (0077).

## Alternativas descartadas

- **Seguir con el recuadro del perfil.** Saca al jugador de su contexto y no deja comparar.
- **Prometer en la página ventajas aún no hechas** (laboratorio de estadísticas, pieza del mes, marco Plus, Plus Amigos, regalar Plus). Siguen siendo propuestas; AGENTS.md prohíbe prometer lo que no está implementado.
- **Cuenta atrás, «solo hoy» o descuentos inventados.** Prohibidos desde la 0095 y juegan menores.
- **Aviso antes del cobro escrito por el juego.** El juego no manda correos; lo hace Stripe si se activa (ver abajo). La página no promete un aviso.
- **Prueba para todo el que pulse.** Con varias cuentas por persona permitidas (0055), basta con limitarla a cuentas sin suscripción previa; no se intenta más.

## Lo que tiene que hacer Luis en Stripe (además de la 0077)

1. Crear un segundo precio recurrente **anual** en el mismo producto y poner su identificador en `STRIPE_PRICE_ID_YEAR` (Vercel, solo Production).
2. Si se quiere prueba, poner `STRIPE_TRIAL_DAYS` (por ejemplo `7`).
3. Activar en Stripe el correo de aviso de fin de prueba (Configuración → Facturación → Correos al cliente) para avisar antes del primer cobro.

## Consecuencias

- Sin claves de Stripe la página funciona y dice que todavía no se puede contratar. El plan anual y la prueba se han probado con el Stripe simulado de `tests/stripe.test.mjs` y en el navegador con precios simulados; no contra Stripe real.
- Sigue sin haber medición del embudo (impresiones, visitas a la página, inicios de pago, altas, bajas). Está apuntado desde la 0095.
- La pista Plus del pase da faradios a quien paga, lo que choca con la 0055 («la suscripción no da faradios»). Esta decisión no lo cambia; hay que resolverlo antes de cobrar.

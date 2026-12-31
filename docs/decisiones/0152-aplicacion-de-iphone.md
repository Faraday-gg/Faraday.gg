# 0152. Aplicación de iPhone con el mismo proyecto que la web

- **Estado:** sin encender
- **Fecha:** 2026-12-29
- **Quién:** Luis, con Claude Code
- **Tema:** app-iphone
- **Cambiada por:** [0161](0161-avisos.md), [0162](0162-plus-en-el-iphone.md), [0165](0165-armario-sin-marcas.md), [0169](0169-acceso-con-apple-en-la-app.md)
- **Nota:** La app compila con Xcode en GitHub Actions. Faltan la cuenta de Apple y probarla en un iPhone de verdad.
- **Relación:** cumple la [0153](0153-denunciar-bloquear-y-borrar-la-cuenta.md), que Apple exige. Sin migración propia

## Contexto

Luis quiere publicar Faraday en el App Store. La web ya funciona a 375 px y nadie quiere mantener dos juegos. Apple rechaza las webs metidas en un marco sin nada propio (norma 4.2), los pagos digitales que no pasan por ella (3.1.1), los contenidos «de prueba» (2.1) y las apuestas simuladas sin su calificación.

## Decisión

- **Un solo proyecto.** La web sigue en `dist/`, sin dependencias. La app es un proyecto Capacitor 9.2.1 en `ios-app/`, con sus dependencias aparte, que lleva dentro una copia preparada de `dist/` y llama a la API publicada por HTTP nativo. Pesa 13,6 MB y arranca sin red.
- **Regla de oro:** sin `window.FaradayApp` la web se comporta igual que antes. La app se mira siempre con ese objeto (lo crea `dist/app-ios.js`), nunca con el navegador.
- **Versión 1.0:** solo iPhone, en vertical, iOS 16.4 o posterior, identificador `gg.faraday.app`. Se entra solo con correo y código.
- **Lo que no lleva:** Salón, apuestas, Plus, anuncios, voz ni texto libre en los duelos. Lo que no lleva no se empaqueta: en el HTML se marca con `data-solo-web`, y `scripts/ios/textos.mjs` para la preparación si queda una palabra prohibida.
- **Recarga en lugar de anuncio.** Donde la web enseña el anuncio simulado, la app enseña una cuenta atrás eléctrica con los mismos recibos y tiempos del servidor: 15 s la primera del día en cada modalidad y 60 s las siguientes.
- **Propio de la app:** vibración, hoja de compartir con la imagen, recordatorio diario opcional que programa el teléfono, juego sin conexión (el reto de hoy se juega y se envía al volver; con cuenta, el premio entero y la racha cuentan si la conexión vuelve antes de que cambie el día en Madrid, porque el servidor no se fía de la hora del teléfono, y si no se paga como archivo y la app lo explica; si el teléfono pasa de día sin red, la jornada guardada ya es de archivo y el reto de hoy espera a la conexión), icono, pantalla de arranque y barra de estado.
- **Sin marcas ni personajes ajenos en la app** (norma 5.2.1). Las piezas con logotipos o nombres de marcas y los cuatro trajes de personajes conocidos salen con otro nombre y otro dibujo; conservan el identificador y el precio, así que la cuenta vale igual en la web y en la app. En la web se ven como siempre, pero esos cuatro trajes ya no salen en cofres ni en la fundición (`NOT_DRAWN` en `lib/catalogo.mjs`). Desde la [0165](0165-armario-sin-marcas.md), el armario es el mismo en la web y en la app, y los personajes, ya propios, se sortean.

## Alternativas consideradas

- **Rehacerla en Swift o React Native.** Dos juegos que mantener y meses de trabajo.
- **Una app que abre la web publicada.** No funciona sin conexión y es justo lo que rechaza la norma 4.2.
- **Llevar Plus con compras de Apple.** Se deja para más adelante: Plus aún no se cobra en la web.

## Consecuencias

- **Los enlaces compartidos aún no abren la app,** se abren en Safari. Hacen falta los dominios asociados en la app y `apple-app-site-association` en la web, y los dos necesitan el equipo de la cuenta de Apple Developer ([mejoras](../mejoras/README.md)).
- **Todo cambio en `dist/` llega a la app.** Antes de una PR que toque la interfaz: `node tests/app-ios.test.mjs` y `node tests/app-pantallas.test.mjs`. Si un texto habla de anuncios, Plus o del Salón, necesita su versión para la app.
- Lo que cambia en la web se ve al desplegar; en la app, solo al publicar otra versión. La API tiene que seguir entendiendo a las apps ya instaladas.
- Se compila en GitHub Actions (`.github/workflows/ios.yml`) o en un Mac con Xcode. En Windows se ve en un simulador propio: `cd ios-app && npm ci && npm run simulador`.
- El icono y el arranque se editan en `ios-app/arte/*.svg` y se regeneran con `node ios-app/arte/generar.mjs`. Si cambia el alto o el color de la cabecera de la portada, hay que cambiar también `LaunchScreen.storyboard`.

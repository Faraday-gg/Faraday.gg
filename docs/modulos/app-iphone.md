# App de iPhone

La misma web dentro de una app hecha con Capacitor. Lleva una copia preparada de `dist/` y llama a la API publicada. Solo iPhone, en vertical, desde iOS 16.4.

Subirla a la tienda: [publicar la app](../publicar-app-iphone.md). Texto y capturas: [ficha de la App Store](../ficha-app-store.md). Compra de Plus: [Plus en el iPhone](../plus-iphone.md). Avisos: [avisos](../avisos.md). Cómo está hoy: [estado](../estado.md).

## Archivos

| Archivo | Qué hace |
| --- | --- |
| `scripts/ios/preparar-web.mjs` | Copia `dist/` a `ios-app/www` y quita lo que no va |
| `scripts/ios/textos.mjs` | Busca textos que no pueden salir en la app |
| `scripts/ios/simulador.mjs` | iPhone simulado en el navegador |
| `scripts/ios/capturas.mjs`, `scripts/ios/legales.mjs` | Capturas de la tienda y titular en los textos legales |
| `dist/app-ios.js` | Crea `window.FaradayApp`, manda la API por HTTP nativo y abre enlaces |
| `dist/app-ios-pantallas.js` | Recarga, avisos de red y vibración |
| `dist/app-ios-valorar.js`, `dist/app-ios-plus.js` | Valoración y Plus con Apple |
| `dist/app-ios.css` | La isla y los bordes de la pantalla |
| `dist/avisos.js` | Avisos que programa el teléfono. La web lo usa para los push |
| `ios-app/ios/App/App.xcodeproj` | Proyecto de Xcode |
| `ios-app/ios/App/App/` | Complementos propios en Swift (compras, valorar, acceso con Apple) |
| `ios-app/arte/` | Icono y pantalla de arranque |
| `ios-app/herramientas/` | Comprobar el proyecto, registrar Swift y sincronizar en Windows |
| `.github/workflows/ios.yml` | Pruebas, compilación y recorrido en un iPhone simulado |
| `.github/workflows/testflight.yml` | Firma y sube a TestFlight. Se lanza a mano |

## Cómo funciona

- **Preparar.** Se quita lo marcado con `data-solo-web`, los archivos de `FUERA` y las fotos de las preguntas, que se piden a la web. Se guarda el calendario del día. Si algo no está como se espera, el guion se para.
- **Qué no lleva:** Salón, apuestas, anuncios, voz ni el chat de la plaza. En el chat de los duelos solo hay frases y reacciones. Donde la web enseña un anuncio, la app enseña una recarga con los mismos tiempos.
- **Plus** solo viaja si se prepara con `FARADAY_PLUS=1`, y aun así está apagado hasta que el servidor lo enciende.
- **API.** Llama a la web publicada con la cabecera `X-Faraday-App: ios`. `FARADAY_API` cambia el servidor al prepararla.
- **Idioma.** Español por defecto, con el mismo selector que la web. Se guarda en el teléfono y la página se recarga. `app-ios.js` lo manda en cada petición con `X-Faraday-Idioma`, guarda un calendario por idioma y se lo dice al Swift para los botones de `alert()` y `confirm()` (`DialogosEnEspanol.swift`). El diccionario viaja sin las pantallas que no van ([idiomas](idiomas.md)). El texto del permiso de fotos solo está en español.
- **Sin red** se juega el reto de hoy y se envía al volver. Si la primera respuesta llega ya pasada la medianoche de Madrid, cuenta como archivo: el servidor no se fía de la hora del teléfono. Si alguna llegó antes, quedan 10 minutos para acabarlo como reto del día.
- **Enlaces.** El que llega con una partida en marcha espera a que se cierre esa pantalla. Vale el último.

## Qué no se puede romper

- **Todo cambio en `dist/` llega a la app.** Lo que solo es de la web se marca con `data-solo-web`; lo que solo es de la app se mira con `window.FaradayApp`, nunca por el navegador.
- **Nada dormido ni oculto dentro de la app:** Apple no lo admite. Por eso lo que no se usa no se empaqueta.
- **Un texto que hable de anuncios, Plus o el Salón para la preparación** y hace fallar `tests/app-ios.test.mjs`, también si solo está mal la traducción. Las palabras de cada idioma y las pocas excepciones, cada una con su motivo, están en `scripts/ios/textos.mjs`.
- **Una pantalla que no cargue sin red lleva un botón «Reintentar» con `data-reintentar`:** al volver la conexión, la app lo pulsa sola.
- **No se pregunta si le gusta antes de pedir la valoración** ni se premia: Apple lo prohíbe.
- Tras crear un `.swift`: `node ios-app/herramientas/registrar-swift.mjs`. Tras cambiar un complemento: `npm run sincronizar`, dentro de `ios-app/`. La raíz del repositorio sigue sin dependencias: van en `ios-app/package.json`.

## Cómo se prueba

- `app-ios`, `app-pantallas`, `avisos`, `valorar`, `momentos`, `apple-compras`, `apple-acceso` y `clave-apple` (`node tests/<nombre>.test.mjs`).
- En Windows, `npm run simulador` dentro de `ios-app/` ([cómo se usa](../../README.md#ver-la-app-de-iphone-en-windows)). Tiene botones para cortar la red y abrir un enlace.
- Si tocas `ios-app/`, además `npm run comprobar`, también allí dentro.
- El teclado, la vibración y los gestos solo se comprueban en un iPhone.

Por qué es así: [decisiones](../decisiones/README.md), tema `app-iphone`.

# Plus en el iPhone, con la compra de Apple

Está hecho y **no va en la primera versión de la app** (lo decidió Luis el 30-12-2026): Apple no admite funciones dormidas que se enciendan desde el servidor ([norma 2.5.19](https://developer.apple.com/app-store/review/guidelines/#software-requirements)). Para incluirlo hay que subir otra versión con la casilla «Incluir Plus» del flujo TestFlight (o `FARADAY_PLUS=1` al preparar la web).

Con Plus dentro, lo enciende una variable del servidor, `APPLE_IAP=1`. Tiene que estar puesta cuando Apple revise esa versión. Mientras falte, la app no enseña nada de Plus y queda como hoy ([decisión 0152](decisiones/0152-aplicacion-de-iphone.md)). No hace falta ninguna clave secreta: el servidor comprueba las compras con el certificado raíz público de Apple, que va en el código.

## Qué hay

| Pieza | Dónde | Qué hace |
| --- | --- | --- |
| Complemento | `ios-app/ios/App/App/ComprasPlugin.swift` | StoreKit 2, sin dependencias: precios, comprar (con el identificador de la cuenta), restaurar, escuchar cambios desde el arranque y abrir las suscripciones de Apple. |
| Pantalla | `dist/app-ios-plus.js` (solo viaja en la app) | Entrada «Faraday Plus» en el menú, página de Plus y media pantalla del límite, con el precio que da Apple, «Restaurar compras» y la letra de la renovación. |
| Servidor | `lib/apple-compras.mjs` | Comprueba la transacción firmada, la apunta y atiende los avisos de Apple. |
| Base de datos | `apple_purchases` ([base-de-datos.md](base-de-datos.md)) | Una fila por compra: una compra no puede dar Plus a dos cuentas. |
| Pruebas | `tests/apple-compras.test.mjs`, `scripts/ios/simulador/tienda.mjs` | Una tienda de mentira con su propia cadena de certificados. |

La app pregunta `plan-precios` (en `/api/progreso`). Si el servidor está encendido, la respuesta trae `apple` con los dos productos y, con sesión, el identificador de la cuenta para la compra. Al comprar, la app manda la transacción firmada con `apple-compra`; el servidor comprueba la firma y la cadena de certificados hasta la raíz de Apple, que sea de esta app, de uno de los dos productos, del entorno aceptado y de esa cuenta, y entonces escribe `subscriptions` con origen `apple`. Las renovaciones, cancelaciones, devoluciones y el periodo de gracia llegan por `POST /api/apple`.

Quien paga en la web tiene Plus también en la app, y allí lee que se gestiona desde la web. Una suscripción de la web en vigor no se pisa: la de Apple entra cuando esa caduca. Quien ya tiene Plus de Apple no puede suscribirse otra vez en la web (responde 409). Antes de abrir la compra de Apple, el servidor cierra las páginas de pago de Stripe que esa cuenta tenga abiertas.

## Pasos, en este orden

1. **Cuenta de Apple Developer** con el identificador `gg.faraday.app`. La compra dentro de la app viene activada en todo identificador: no hay que añadir permisos ni tocar el proyecto de Xcode.
2. **App Store Connect › Empresa (Acuerdos, impuestos y banca):** firmar el acuerdo de apps de pago y rellenar banco e impuestos. Sin eso Apple no devuelve los productos y la página dice «No se han podido cargar los precios».
3. **Programa para pequeñas empresas** (comisión del 15 %): <https://developer.apple.com/app-store/small-business-program/>.
4. **La app › Suscripciones:** crear el grupo `Faraday Plus` y, dentro, dos suscripciones del mismo nivel (así se cambia de plan sin pagar dos veces). Los identificadores no se pueden cambiar ni reutilizar después:

   | Nombre de referencia | Identificador de producto | Duración | Precio en España |
   | --- | --- | --- | --- |
   | Plus anual | `gg.faraday.app.plus.anual` | 1 año | 9,99 € |
   | Plus mensual | `gg.faraday.app.plus.mensual` | 1 mes | 1,99 € |

   Son los precios de la [decisión 0139](decisiones/0139-plus-mensual-y-anual.md). En cada una: texto en español de España («Faraday Plus anual» o «Faraday Plus mensual»; descripción «Juega sin esperas y con duelos sin tope.»), **«En familia» desactivado** (el servidor rechaza las compras heredadas), sin prueba gratis ni oferta de entrada (la app no las anuncia), y la captura de la página de Plus para la revisión.
5. **La app › Información de la app › Notificaciones del servidor de App Store:** versión 2, y la misma dirección en producción y en pruebas: `https://faraday-gg-two.vercel.app/api/apple` (la dirección a la que llama la app; si cambia, cambia también aquí).
6. **Supabase (hecho el 30-12-2026):** aplicar la migración `supabase/migrations/20261231100000_compras_de_apple.sql`. **Antes** de encender: sin la tabla, Apple cobra y el servidor no puede apuntar la compra (la app la vuelve a traer en cada arranque hasta que se pueda).
7. **Textos legales:** cambiar las líneas de [Textos legales antes de encender](#textos-legales-antes-de-encender) y publicarlas a la vez que el interruptor. Antes no: mientras está apagado, lo que dicen es verdad. Si se pide incluir Plus y todavía dicen que la app no incluye compras, la preparación se para (el simulador, con `--plus`, sí deja probarlo).
8. **Vercel, en Production:** las variables de abajo, y volver a desplegar.
9. **Probar** con una cuenta de pruebas de Apple (Usuarios y acceso › Sandbox): comprar, cerrar y abrir, restaurar tras reinstalar, cancelar desde «Gestionar la suscripción», entrar con otra cuenta de Faraday en el mismo iPhone (debe decir que la compra es de otra cuenta) y pedir una devolución.
10. **Enviar a revisión:** la primera vez las dos suscripciones se envían junto con una versión de la app (en la página de la versión, «Compras dentro de la app y suscripciones»). El interruptor tiene que estar **encendido** antes de enviarla: Apple no admite funciones escondidas (norma 2.3.1) y quien revisa compra en el entorno de pruebas contra el servidor de producción. En las notas, decir que está en el menú, «Faraday Plus», y dar la cuenta de revisión (`REVIEW_*`). En la ficha hacen falta el enlace a las condiciones de uso y a la política de privacidad, y declarar «Compras» en la privacidad de la app.

## Textos legales antes de encender

Las páginas son `dist/legal/terminos.html` y `dist/legal/privacidad.html`. Lo marcado con `data-solo-app` se lee solo en la app y lo marcado con `data-solo-web`, solo en la web. Hay que cambiar también la fecha de «Última actualización» de las dos. Son propuestas: conviene que las lea quien revise lo legal. **Lo mismo, en inglés, en `dist/legal/en/`:** si una de las cuatro páginas sigue diciendo que no hay compras, la preparación se para.

En la app no se nombra Stripe ni se dice cómo pagar en la web. `scripts/ios/textos.mjs` avisará de las palabras «Plus» y «suscripción» en estas páginas: hay que añadir allí las dos como excepción, igual que ya está `app-ios-plus.js`.

**`terminos.html`**

| Línea | Hoy | Texto nuevo |
| --- | --- | --- |
| 33 (web) | «No incluye el Salón, las apuestas, la voz, los anuncios ni la suscripción Plus.» | «No incluye el Salón, las apuestas, la voz ni los anuncios. La suscripción Plus se puede contratar también en ella, con la compra de Apple.» |
| 34 (app) | «La aplicación para iPhone es gratuita y, si entras con tu cuenta, sigues la misma partida que en la web.» | «La aplicación para iPhone se descarga y se juega gratis. Incluye una suscripción opcional, Faraday Plus. Si entras con tu cuenta, sigues la misma partida que en la web.» |
| 69 (app) | «7. Precio» | «7. Suscripción Plus» |
| 70 (app) | «La aplicación es gratuita y no incluye compras.» | «Jugar es gratis. Faraday Plus es una suscripción opcional, mensual o anual, que quita las esperas y el tope diario de duelos. Antes de pagar verás el precio y cada cuánto se cobra. El pago lo cobra Apple en tu cuenta de Apple al confirmar la compra. Se renueva sola por el mismo periodo, salvo que la canceles al menos 24 horas antes de que acabe, en los ajustes de tu iPhone (tu nombre › Suscripciones). Si la cancelas, conservas Plus hasta el final del periodo pagado. Las devoluciones las tramita Apple en reportaproblem.apple.com. Borrar tu cuenta de Faraday no cancela la suscripción: cancélala antes en tu iPhone.» |
| 74 (web) | «Si borras tu cuenta, se cancela en ese momento. Plus no se vende en la aplicación para iPhone.» | «Si borras tu cuenta, se cancela en ese momento. Si contrataste Plus en la aplicación para iPhone, lo cobra Apple: se cancela en los ajustes del iPhone, y borrar tu cuenta no la cancela.» |

La línea 65 («No se compran con dinero», sobre faradios y objetos) sigue valiendo: la pista Plus da piezas y puntos del pase, no faradios, y son premios fijos que se ven antes de pagar ([decisión 0163](decisiones/0163-premios-de-plus-a-la-vista.md)).

**`privacidad.html`**

| Línea | Hoy | Texto nuevo |
| --- | --- | --- |
| 56 a 59 (web) | «Si te suscribes a Plus», solo Stripe y solo en la web | Dejarlo y añadir debajo, para las dos: «Si te suscribes a Plus en la aplicación para iPhone, el pago lo gestiona Apple. No vemos tu tarjeta ni tu cuenta de Apple. Guardamos el identificador de la compra, el plan, sus fechas, si se renueva y si se ha devuelto, junto a tu identificador de jugador.» |
| 63 (web) | «No tiene anuncios, compras, suscripción, voz ni Salón» | «No tiene anuncios, voz ni Salón» |
| 64 (app) | «Es gratuita y no incluye compras.» | «Se juega gratis e incluye una suscripción opcional, Faraday Plus, que cobra Apple.» |
| 94 | «y, si la contratas, tu suscripción» y «obligaciones legales de facturación» solo se leen en la web | Quitar `data-solo-web` del primero. El segundo se queda en la web: en la app factura Apple |
| 114 | La fila de Stripe, solo en la web | Dejarla y añadir otra para las dos: «Apple · Cobro de la suscripción Plus contratada en la aplicación para iPhone. Con la compra le enviamos un código que no dice quién eres, para saber a qué cuenta de Faraday corresponde.» |
| 127 a 137 | No dice cuánto se guarda la compra | Añadir: «El identificador de una compra de Apple se conserva para que no se use en dos cuentas. Si borras la tuya, se queda sin nada que lo una a ti.» |
| 145 (web) | «Si tienes Plus, la suscripción se cancela en ese momento.» | «Si contrataste Plus en la web, la suscripción se cancela en ese momento.» Y añadir, para las dos: «Si la contrataste en la aplicación para iPhone, tienes que cancelarla tú en los ajustes del iPhone: borrar la cuenta no la cancela.» |
| 154 | «, y para suscribirse,» solo se lee en la web | Quitar `data-solo-web` de ese trozo |

## Variables

| Variable | Valor | Para qué |
| --- | --- | --- |
| `APPLE_IAP` | `1` | El interruptor. Con cualquier otro valor, o sin ella, apagado. |
| `APPLE_IAP_ENTORNOS` | `Production,Sandbox` mientras Apple revisa y se prueba con TestFlight; después, quitarla | Qué entornos de Apple se aceptan. Sin ella, solo `Production`. Las compras de pruebas no cuestan dinero: no dejarla puesta más de lo necesario. |
| `APPLE_APP_ID` | El número de la app en App Store Connect (Información de la app › ID de Apple) | Opcional. Si está, los avisos de otra app se rechazan también por ese número. |

Para apagarlo, quitar `APPLE_IAP` y volver a desplegar: la app deja de enseñar Plus al abrirse y quien ya pagó lo conserva hasta su fecha. Mientras esté apagado, los avisos de Apple reciben un 503 y Apple los reintenta durante tres días; lo que se pierda se corrige cuando la persona abre la app.

## Probar sin cuenta de Apple

- **En el ordenador:** `node scripts/ios/simulador.mjs --marco --cuentas --plus`. La tienda es de mentira: la hoja de compra, la de suscripciones y el botón «Devolver la compra» están en el marco. Sin `--plus` la app sale como hoy.
- **En Xcode:** `ios-app/ios/App/Faraday.storekit` trae los dos productos. Se elige en Product › Scheme › Edit Scheme › Run › Options › StoreKit Configuration. Sirve para ver los precios y la hoja de compra de Apple; Plus no llega a activarse, porque esas compras las firma Xcode y el servidor solo se fía de Apple. La app tiene que hablar con un servidor encendido (`FARADAY_API` al prepararla).

## Decisiones y límites

- El identificador de la cuenta que viaja a Apple es un UUID calculado a partir del jugador, no el de la sesión: no sirve para nada fuera de Faraday.
- Una compra es de la primera cuenta que la trae. Si esa cuenta se borra, la compra queda libre para la cuenta nueva de la misma persona (Apple la sigue cobrando hasta que la cancele en su iPhone).
- Un aviso de una compra que ninguna cuenta ha traído se apunta sin dar Plus a nadie: la app la trae al comprar y en cada arranque.
- Queda un caso en el que alguien puede pagar dos veces: abrir la hoja de Apple en el iPhone y, a la vez, pagar en la web desde otro aparato. No se pierde nada (al acabar la de la web sigue la de Apple), pero una de las dos hay que devolverla. Antes había una reserva de cinco minutos para impedirlo y se quitó: impedía reintentar una compra fallida y volver a elegir plan en la web.
- Al borrar la cuenta se avisa de que Apple sigue cobrando, aunque la suscripción en vigor sea la de la web.
- Los avisos se ordenan por la fecha en que Apple los firma: uno viejo que llega tarde no deshace uno nuevo.
- A la fecha de fin se le suman 24 horas mientras la suscripción se renueva sola, para que no se corte mientras llega el aviso de la renovación.
- No se consulta a Apple si un certificado ha sido revocado, ni se le pregunta por el estado de una compra: basta con lo que firma.
- La página de la app anuncia solo «Sin esperas» y «Duelos sin tope». La pista Plus del pase no se menciona. Ya no reparte cofres al azar, sino premios fijos ([decisión 0163](decisiones/0163-premios-de-plus-a-la-vista.md)), así que la norma 3.1.1 de Apple sobre probabilidades no le afecta.
- En la web, quien tiene Plus de Apple lee que se gestiona en el iPhone y que las devoluciones se piden a Apple ([decisión 0164](decisiones/0164-desistimiento-y-titular.md)).

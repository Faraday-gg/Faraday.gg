# 0140. Anuncios laterales tipo periódico con Google AdSense, no personalizados y solo en escritorio ancho

- **Estado:** implementada en la rama `feat/anuncios-laterales` en modo simulado. Los anuncios reales se activan sin tocar código cuando haya dominio propio, cuenta de AdSense y variables en Vercel (Production). Hoy no hay cuenta de AdSense ni variables puestas.
- **Fecha:** 2026-12-02
- **Quién:** Luis, con Claude Code
- **Relación:** cumple lo que pedía la [0039](0039-pistas.md) para los anuncios reales (proveedor, consentimiento y riesgo con menores, en una decisión nueva). Convive con la [0099](0099-anuncios-para-continuar.md) (anuncios con recompensa para continuar, que siguen simulados y no cambian). Aplica la ventaja «sin publicidad» de Plus de la [0076](0076-suscripcion-sin-cobro.md). Revisa lo que la [0009](0009-jugador-sin-registro-con-cookie.md) y la [0022](0022-inicio-de-sesion-desde-el-servidor.md) dejaron dicho: con publicidad hay que revisar el aviso de cookies. Mantiene la prudencia con menores de la [0027](0027-cofres.md).

## Contexto

Casi Casi no tiene todavía ningún ingreso real. Los anuncios de las pistas y de las continuaciones son simulados (0039 y 0099) y el cobro de Plus espera a Stripe (0077 y 0139). Luis pidió anuncios laterales como los de un periódico: una columna a cada lado del juego, en escritorio, que no molesten mientras se juega.

Limitaciones:

- **Juegan menores.** Las condiciones piden 14 años para crear cuenta, pero el juego se puede usar sin ella y no sabemos la edad de nadie.
- **Hay pantallas en las que un anuncio estorba o es peligroso**: duelos a contrarreloj, el vuelo de Ascensión, el visor 360° de Archivo Vivo, el tablero de Traza y el casino.
- **No hay dominio propio.** AdSense aprueba sitios por dominio, y `faraday-gg.vercel.app` no es nuestro. El dominio se compra esta semana.
- **No hay cuenta de AdSense.** La tiene que crear una persona mayor de edad: AdSense solo acepta solicitudes de mayores de 18 años ([requisitos](https://support.google.com/adsense/answer/9724?hl=es)).
- **Preview comparte base de datos con producción** (0001) y tiene otra URL, que no será la aprobada en AdSense.
- Hasta hoy, las políticas de [cookies](../../dist/legal/cookies.html) y [privacidad](../../dist/legal/privacidad.html) decían que no había publicidad ni cookies de terceros.

## Decisión

### Qué se ve

- **Dos columnas fijas, a izquierda y derecha** del contenido, de 160 × 600 o de 300 × 600 según el hueco libre. Son los dos tamaños verticales que Google destaca para barras laterales ([guía de tamaños](https://support.google.com/adsense/answer/6002621?hl=es)).
- **Solo si hay sitio libre a los lados**, sin encoger ni tapar el juego. Si no caben, no se pintan.
- **Nunca en móvil ni en tableta.**
- **Nunca en las vistas inmersivas** (casino, Ascensión, Archivo Vivo, Traza) **ni durante un duelo en curso.**
- **Ocultas para los suscriptores Plus.**
- Cada columna lleva el enlace **«Quitar anuncios con Plus»**, que abre la página de Plus (0139).
- **Sin refresco automático:** cada anuncio se pide una vez al pintar la columna.
- En el pie de la portada aparece **«Configuración de privacidad y cookies»**, solo cuando hay anuncios reales, para volver a abrir el aviso de consentimiento y cambiar la elección.

### Por qué cada regla

| Regla | Motivo |
| --- | --- |
| Solo anuncios **no personalizados**, con el tratamiento por edad para niños | Juegan menores. El Reglamento de Servicios Digitales prohíbe a las plataformas en línea mostrar publicidad basada en perfiles cuando saben con seguridad razonable que el usuario es menor ([Reglamento (UE) 2022/2065, art. 28.2](https://www.boe.es/doue/2022/277/L00001-00102.pdf)). En España, solo los mayores de 14 años pueden consentir por sí mismos el tratamiento de sus datos ([LOPDGDD, art. 7](https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673)). Como no sabemos la edad, se trata a todos como si pudieran ser menores. |
| Solo en **escritorio ancho**, con sitio libre | En pantallas estrechas el anuncio acabaría encima o pegado al juego. |
| **Nada en rondas activas ni junto a controles** | Las [políticas de emplazamiento de AdSense](https://support.google.com/adsense/answer/1346295?hl=es) señalan como arriesgado poner anuncios cerca de botones de navegación, ventanas de juego o menús desplegables, porque provocan clics accidentales. Para páginas de juego, Google recomienda dejar al menos 150 píxeles entre el anuncio y el juego o quitar los anuncios de esas páginas ([anuncios en páginas para jugar](https://support.google.com/adsense/answer/2768340?hl=es)). Los clics accidentales cuentan como actividad no válida y ponen en riesgo la cuenta. |
| **Plus sin anuncios** | Es la ventaja «sin publicidad» de la 0076. |
| **Interruptor `ADS_DISABLED`** | Permite quitar las columnas de golpe (una queja, un anuncio inadecuado, un aviso de Google) cambiando una variable y redesplegando, sin esperar una PR. |
| **Sin refresco automático** | Las políticas de AdSense no permiten actualizar la página o un elemento sin que el usuario lo pida ([políticas de emplazamiento](https://support.google.com/adsense/answer/1346295?hl=es)). |

### Cómo funciona

- **Servidor** ([`lib/publicidad.mjs`](../../lib/publicidad.mjs)): `GET /api/publicidad` devuelve `{provider, client, slots: {left, right}, personalized: false}`.
  - `provider` es `adsense` solo en Production (`VERCEL_ENV === 'production'`) y con las tres variables válidas: `ADSENSE_CLIENT` (`ca-pub-` y 16 cifras), `ADSENSE_SLOT_LEFT` y `ADSENSE_SLOT_RIGHT`.
  - En cualquier otro caso (local, Preview o variables ausentes o mal escritas) es `simulado`.
  - Con `ADS_DISABLED` a `1` o `true` es `ninguno` y no se pinta ninguna columna.
  - `personalized` es siempre `false`.
- **`/ads.txt`** lo sirve la API con la línea de Google (`google.com, pub-…, DIRECT, f08c47fec0942fa0`, el formato de la [guía de ads.txt](https://support.google.com/adsense/answer/12171612?hl=es)) en Production en cuanto `ADSENSE_CLIENT` es válida, aunque aún no existan los bloques, para poder verificar el sitio. Sin ella, fuera de Production o con `ADS_DISABLED`, responde 404.
- **Cliente** ([`dist/side-ads.js`](../../dist/side-ads.js) y `dist/side-ads.css`):
  - Pide la configuración, decide si hay sitio y si la vista lo permite, y pinta las columnas.
  - **Modo simulado:** un hueco rayado con el texto «Anuncio simulado», sin cookies ni peticiones a terceros.
  - **Modo adsense:** carga `adsbygoogle.js` solo cuando va a pintar una columna, y fija `requestNonPersonalizedAds = 1` antes de pedir ningún anuncio, como indica Google ([personalización en las etiquetas](https://support.google.com/adsense/answer/7670312?hl=es)). Así, en el móvil, para Plus y en las vistas sin columnas no se carga nada de Google.
  - Cada bloque lleva además `data-tag-for-age-treatment="1"`, el tratamiento por edad para niños: desactiva la personalización y el remarketing, bloquea las peticiones a terceros de servicios publicitarios (como píxeles de medición) y aplica las protecciones de Google para niños ([etiquetar solicitudes por edad](https://support.google.com/adsense/answer/9009582?hl=es)). Es el más prudente, porque el juego es para todos los públicos.
- **Activar de verdad** es poner las variables en Vercel (Production) y redesplegar. Los pasos están en [docs/anuncios-activacion.md](../anuncios-activacion.md).

## Proveedor y consentimiento

- **Proveedor: Google AdSense.** No pide un mínimo de tráfico, encaja con un sitio pequeño y su script trae su propio gestor de consentimiento.
- **Consentimiento: la CMP certificada de Google («Privacidad y mensajes»)**, con el mensaje para los reglamentos europeos según el marco TCF v2.2 de IAB. Se configura en el panel de AdSense ([crear el mensaje](https://support.google.com/adsense/answer/10960768?hl=es)) y se carga con el mismo `adsbygoogle.js`. **No hay banner propio.**
- **Por qué hace falta consentimiento aunque los anuncios no sean personalizados.** Google usa cookies o identificadores también en los anuncios no personalizados, para limitar la frecuencia y para informes agregados, y pide el consentimiento allí donde la ley lo exige, como en el EEE ([anuncios personalizados y no personalizados](https://support.google.com/adsense/answer/9007336?hl=es)). Además, la información de los sitios socios se sigue usando para medir los anuncios y prevenir el fraude aunque la personalización esté desactivada ([cómo usa Google la información de los sitios que usan sus servicios](https://policies.google.com/technologies/partner-sites?hl=es)). En España, las cookies que no son necesarias exigen consentimiento informado ([LSSI, art. 22.2](https://www.boe.es/buscar/act.php?id=BOE-A-2002-13758)). La [política de consentimiento de usuarios de la UE de Google](https://www.google.com/about/company/user-consent-policy/) obliga además a identificar a los terceros y a explicar cómo retirar el consentimiento.
- **Base legal** para las cookies y los datos de Google: consentimiento (art. 6.1.a RGPD y art. 22.2 LSSI).
- **Lo que cambia en las páginas legales:** [cookies](../../dist/legal/cookies.html) y [privacidad](../../dist/legal/privacidad.html) explican los dos estados: hoy (simulado, sin cookies de terceros) y con AdSense activo. [Términos](../../dist/legal/terminos.html) no prometía que no hubiera publicidad y no cambia.
- **Revisa la 0009 y la 0022:** la cookie `faraday_jugador` y las de sesión siguen siendo técnicas y propias. No se usan para la publicidad ni se comparten con Google.

## Alternativas descartadas

- **CMP propia (un banner hecho por nosotros).** Desde el 16 de enero de 2024, Google exige una CMP certificada por Google que se integre con el TCF de IAB para servir anuncios personalizados en el EEE y el Reino Unido, y en Suiza desde el 31 de julio de 2024. Sin ella, solo llegan anuncios no personalizados o limitados, cuando los hay ([requisitos de gestión del consentimiento](https://support.google.com/adsense/answer/13554116?hl=es)). Un banner propio no estaría certificado, habría que mantenerlo y Google ofrece el suyo gratis en el mismo script.
- **Anuncios personalizados.** Rinden más, pero juegan menores y no sabemos quién lo es (art. 28.2 del Reglamento de Servicios Digitales y art. 7 de la LOPDGDD, arriba).
- **Laterales en móvil o tableta.** No hay sitio a los lados. Acabarían encima o pegados a los controles, con clics accidentales.
- **Redes de juegos (Venatus, Playwire y similares).** Pagan mejor por impresión en juegos, pero piden un mínimo de tráfico que hoy no tenemos. Quedan para más adelante.
- **Banner o franja en móvil.** Queda como idea. Habría que encontrar un hueco que no esté junto a controles ni dentro de una ronda.
- **Refrescar los anuncios cada cierto tiempo.** Lo prohíben las políticas de AdSense (arriba).

## Comprobaciones y pendientes

En esta rama:

- Pruebas automáticas del servidor en `tests/publicidad.test.mjs` (proveedor según entorno y variables, interruptor y `ads.txt`) y del cliente en `tests/side-ads.test.mjs`. Los resultados van en la PR y en la [bitácora](../bitacora/2026-12.md).
- No se ha tocado ningún servicio externo: no hay cuenta de AdSense ni variables en Vercel.

Pendiente:

1. **Comprar el dominio y conectarlo en Vercel**, y dar de alta el sitio en AdSense con ese dominio. Pasos en [docs/anuncios-activacion.md](../anuncios-activacion.md).
2. **Crear y publicar el mensaje de «Privacidad y mensajes»** para el EEE, el Reino Unido y Suiza, con la URL de la política de privacidad.
3. **Dejar desactivados los anuncios automáticos** del sitio en AdSense ([configurar anuncios automáticos](https://support.google.com/adsense/answer/9261307?hl=es)). Si se activan, Google pondría anuncios donde quisiera, también dentro de las rondas, y se saltaría todas las reglas de arriba.
4. **Medir el efecto del tratamiento para niños.** Es probable que reduzca los anuncios disponibles y los ingresos. Si se quiere probar el de adolescentes (`2`), es un cambio de una línea en `dist/side-ads.js`, pero hay que decidirlo en una decisión nueva.
5. **Comprobar en producción** que en móvil, para Plus y en las vistas inmersivas no se carga `adsbygoogle.js` ni aparece el aviso de consentimiento, y que con anuncios reales «Configuración de privacidad y cookies» abre el aviso.
6. **Revisión legal antes de activar:** el consentimiento de los menores de 14 años a las cookies (la [guía de cookies de la AEPD](https://www.aepd.es/guias/guia-cookies.pdf) lo trata aparte), si Casi Casi cuenta como «plataforma en línea» a efectos del art. 28 del Reglamento de Servicios Digitales, y el papel de Google (tercero con su propia política) en la política de privacidad. Además, faltan los datos del titular en las páginas legales. No es asesoramiento legal.
7. **Medir:** impresiones e ingresos por día en el panel de AdSense, y si los laterales cambian la conversión a Plus.

# Servicios de fuera

Qué cuentas usa el proyecto, qué hay en cada una y qué variables lee el código. Aquí solo hay nombres públicos: **nunca** claves ni contraseñas. Qué está encendido y qué no, en [estado.md](estado.md).

## Cuentas

| Servicio | Qué hay | Enlace |
| --- | --- | --- |
| GitHub | [`Faraday-gg/Faraday.gg`](https://github.com/Faraday-gg/Faraday.gg), público, en la organización gratuita `Faraday-gg`. Dueños: Luis (`borgesinmas`) y Álvaro (`sistemavivacegroup`). Rama por defecto, `preprod`. Las ramas se borran solas al fusionar ([0004](decisiones/0004-repositorio-publico-en-organizacion.md)) | |
| Vercel | Proyecto `faraday-gg` en la cuenta gratuita de Luis (equipo `Avora`, usuario `avorarpp`). El plan gratuito no permite cobrar | |
| Supabase | Proyecto `Faraday Game`, organización `Faraday.gg`, plan gratuito, referencia `umiqvlccxxafvafroxii`. Un solo entorno ([0001](decisiones/0001-supabase-un-solo-entorno.md)) | [Panel](https://supabase.com/dashboard/project/umiqvlccxxafvafroxii) |
| Google, Discord y Twitch | Una aplicación «Faraday.gg» en cada uno, de Luis, para entrar con esa cuenta. Se configuran en Supabase (Authentication › Sign In / Providers). La de Google se creó «en pruebas» y no consta que se haya publicado | |
| Stripe, Brevo, AdSense, Apple Developer y dominio | Sin cuenta todavía | |

## Vercel

| Qué | Dónde |
| --- | --- |
| Producción, desde `main` | <https://faraday-gg-two.vercel.app> |
| Vista previa de `preprod` | <https://faraday-gg-git-preprod-avorarpp.vercel.app>, sin contraseña ([0007](decisiones/0007-preview-de-vercel-sin-login.md)) |

- `vercel.json` sirve `dist/` como web y toda la API con una sola función, `api/index.mjs`, en Fráncfort (`fra1`), al lado de la base de datos. Solo se publica `dist/`.
- `includeFiles` lista los archivos que la función lee en marcha. **Si el servidor pasa a leer uno nuevo, hay que añadirlo**: en local funciona y en Vercel no.
- Al desplegar `main` se ejecutan `scripts/escribir-titular.mjs` y `scripts/publicar-contenido.mjs`. Las vistas previas no publican nada.
- **La vista previa usa la base de datos de producción.** Lo que se juega ahí se guarda de verdad, y por eso las claves de cobro y de anuncios no se ponen en Preview.
- Una variable nueva solo vale en los despliegues posteriores: tras ponerla hay que volver a desplegar.
- Hay dos relojes: `/api/generar-dia` a las 23:30 UTC y `/api/repasar-devoluciones` a las 7:15 UTC. Los dos piden `CRON_SECRET`.
- Las tipografías de `/fonts/` se guardan un año en el navegador: si cambia una, tiene que cambiar de nombre.
- El rojo «Account is blocked» de las PR es de la cuenta antigua, la de Álvaro. No cuenta. La dirección `faraday-gg.vercel.app` era suya y ya no responde.

## Supabase

- Solo entra el servidor, con la clave secreta y por la API REST, sin SDK ([0002](decisiones/0002-acceso-a-supabase-solo-desde-el-servidor.md)). La clave pública no da acceso a nada.
- No hay entorno de pruebas: las ramas de base de datos son del plan Pro. Las pruebas automáticas usan archivos o un Supabase de mentira, y `tests/todas.mjs` les quita las claves que haya en el entorno.
- Las migraciones las aplica Luis, pegándolas en el editor SQL. Cómo se escriben y cuáles hay: [base-de-datos.md](base-de-datos.md).
- `pg_cron` limpia los avisos viejos cada 15 minutos y, si hay algún aparato al que avisar, llama a `/api/avisos-enviar` con el secreto `cron_secret`, guardado en Vault, que es el mismo `CRON_SECRET` de Vercel ([tareas programadas](base-de-datos.md#tareas-programadas)).
- **Direcciones del acceso** (Authentication › URL Configuration): el 21-12-2026 seguía puesta la web antigua, y no consta que se haya cambiado. `Site URL` tiene que ser `https://faraday-gg-two.vercel.app`, y en `Redirect URLs` van `https://faraday-gg-two.vercel.app/api/auth/callback` y `https://*-avorarpp.vercel.app/api/auth/callback`. Al poner el dominio, las del dominio.
- **Entrar con Google, Discord o Twitch:** los tres usan la misma dirección de vuelta, `https://umiqvlccxxafvafroxii.supabase.co/auth/v1/callback`, que se escribe en el panel de cada uno. El identificador y el secreto van directos de ese panel al de Supabase, nunca a un chat ni al repositorio. El botón sale al minuto, al recargar la web. En Google, para que entre cualquiera hay que pulsar «Publicar app»; pidiendo solo `email`, `profile` y `openid` no hace falta que la verifiquen.
- El correo de Supabase solo llega a las direcciones del equipo y pocos por hora. Para jugadores hace falta un SMTP propio (Authentication › Emails).

## Variables de entorno

Sin las dos de Supabase, la web publicada no puede guardar nada. Si falta otra, esa parte se queda apagada, simulada o con su valor normal, y el resto funciona. **Dónde:** P, solo Production; PV, Production y Preview; L, solo en un ordenador. **Puesta** es lo que se sabe a la fecha de [estado.md](estado.md); los valores se miran en Vercel.

| Variable | Para qué | Dónde | Puesta |
| --- | --- | --- | --- |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | Base de datos | PV | Sí |
| `CRON_SECRET` | Relojes de Vercel y de Supabase | P | Sí |
| `OPENAI_API_KEY` | Escribir retos ([0017](decisiones/0017-jornada-diaria-generada-con-openai.md)) y resolver y filtrar las preguntas de la comunidad ([0172](decisiones/0172-lunes-de-la-comunidad-de-verdad.md)). Sin ella, proponer y votar están en pausa | P | Sí |
| `OPENAI_MODEL`, `OPENAI_MODERATION_MODEL` | Cambiar el modelo de cada cosa (por defecto, `gpt-6.2-sol` y `gpt-6.1-terra`). Opcionales | P | No |
| `PUSH_VAPID_PUBLIC_KEY`, `PUSH_VAPID_SUBJECT` | Avisos en la web ([guía](avisos.md)) | PV | Sí |
| `PUSH_VAPID_PRIVATE_KEY` | Firmar los avisos de la web | P | Sí |
| `APNS_KEY`, `APNS_KEY_ID`, `APNS_TEAM_ID` | Avisos de amigos y duelos en el iPhone | P | No |
| `APNS_TOPIC`, `APNS_SANDBOX` | Otra app o el entorno de pruebas de Apple. Opcionales | P | No |
| `APPLE_SIGNIN_KEY`, `APPLE_SIGNIN_KEY_ID`, `APPLE_SIGNIN_TEAM_ID` | Entrar con Apple y retirar el permiso al borrar la cuenta ([0169](decisiones/0169-acceso-con-apple-en-la-app.md)) | P | No |
| `APPLE_SIGNIN_APP`, `APPLE_SIGNIN_WEB` | Identificadores de Apple si no son `gg.faraday.app` y `gg.faraday.web`. Opcionales | P | No |
| `APPLE_IAP`, `APPLE_APP_ID`, `APPLE_IAP_ENTORNOS` | Plus comprado en el iPhone ([guía](plus-iphone.md)) | P | No |
| `REVIEW_EMAIL`, `REVIEW_CODE`, `REVIEW_PASSWORD` | Cuenta con la que Apple revisa la app. Se quitan al acabar la revisión | P | No |
| `PLUS_VENTA` | El interruptor del cobro: solo vale `abierta` ([guía](plus-web.md)) | P | No |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_ID`, `STRIPE_PRICE_ID_YEAR` | Cobro de Plus. Nunca las de pruebas en Vercel | P | No |
| `LEGAL_NOMBRE`, `LEGAL_NIF`, `LEGAL_DOMICILIO`, `LEGAL_CORREO`, `LEGAL_TELEFONO` | Titular en los textos legales; el teléfono solo hace falta para vender | P | No |
| `BREVO_API_KEY`, `CORREO_REMITENTE` | Correos de Plus y avisos de denuncias | P | No |
| `MODERATION_EMAILS` | **Quién puede resolver denuncias**, no solo a quién se avisa: cada dirección de la lista entra en la página. Solo responsables. La enciende sin necesidad de Brevo ([0153](decisiones/0153-denunciar-bloquear-y-borrar-la-cuenta.md)) | P | No |
| `MODERATION_WEBHOOK_URL` | Aviso de cada denuncia en Discord o Slack. Opcional | P | No |
| `ADSENSE_CLIENT`, `ADSENSE_SLOT_LEFT`, `ADSENSE_SLOT_RIGHT` | Anuncios laterales de verdad ([guía](anuncios-activacion.md)) | P | No |
| `ADS_DISABLED` | Con `1` quita las columnas de anuncios | P | No |
| `VERCEL_ENV`, `VERCEL_PROJECT_PRODUCTION_URL` | Las pone Vercel | | |
| `HOST`, `PORT`, `ANSWERS_FILE`, `DAYS_DIRECTORY` | Dónde escucha y dónde guarda el servidor local | L | |
| `ADS_FORCE_PRODUCTION` | Con `1`, probar en local los anuncios de AdSense | L | |
| `FARADAY_PLUS` | Con `1`, mete las compras de Apple en la copia de la app, también en la que sube a TestFlight. Para ver a un jugador con Plus: `npm run simulador -- --cuentas --plus` | L y GitHub | |
| `FARADAY_API` | Servidor al que llama la copia de la app que se prepara para probar | L y GitHub | |
| `PLAYWRIGHT`, `ANALIZADOR_SWIFT` | Carpeta de Playwright para las capturas y, opcional, del analizador de Swift | L | |

## Cambios

Lo que se ha hecho fuera del código, lo más nuevo arriba. Una fila por cambio.

| Fecha | Dónde | Qué | Quién |
| --- | --- | --- | --- |
| 2027-01-01 | Supabase | Aplicada `20261231120000_jornadas_de_la_comunidad` | Luis |
| 2027-01-01 | OpenAI y Vercel | Clave nueva con saldo, puesta como `OPENAI_API_KEY` solo en Production, y `main` desplegada otra vez para que la use | Luis, con Claude Code |
| 2026-12-30 | Supabase | Aplicadas `20261231110000_denuncias_una_vez`, `20261231100000_compras_de_apple`, `20261230130000_avisos` y `20261126120100_amigos_aspecto`; guardado `cron_secret` en Vault | Luis |
| 2026-12-30 | Vercel | Añadidas las cuatro variables de los avisos | Luis |
| 2026-12-29 | Supabase | Aplicadas `20261230100000_moderacion`, `20261230110000_borrar_cuenta` y `20261230120000_guardado_con_version` | Luis |
| 2026-12-23 | GitHub | Activado el borrado de ramas al fusionar | Luis |
| 2026-12-21 | Vercel | Proyecto nuevo en la cuenta de Luis, con la dirección actual, las dos variables de Supabase y las vistas previas sin contraseña. La cuenta de Álvaro quedó bloqueada | Luis |
| 2026-12-01 | Supabase | Aplicada `20261201120000_amigos_solicitudes` | Luis |
| 2026-11-21 | Supabase | Aplicadas en el editor SQL las migraciones de amigos y del Salón. Se probó una mano de póker con dos cuentas temporales, que se borraron con sus datos | Luis, con Codex |
| 2026-11-19 | Supabase | Aplicadas las cinco migraciones de Traza y de anuncios para continuar, sin borrar ni insertar datos | Álvaro |
| 2026-11-19 | Supabase | Aplicada la migración de Ascensión | Álvaro |
| 2026-11-17 | Supabase | Aplicada la migración de las clasificatorias | Luis, con Claude Code |
| 2026-11-16 | Supabase | Creadas a mano diez unidades de colección de prueba en la cuenta de Luis: los números 1 a 5 de `voltio` y de `amperio`. No se cobraron ni están en `ledger` | Luis, con Claude Code |
| 2026-11-16 | Supabase | Aplicadas las cinco migraciones del mercado, los intercambios, las suscripciones, las órdenes de compra y las vitrinas | Luis, con Claude Code |
| 2026-11-15 | Supabase | Aplicadas las cinco migraciones de la economía: preguntas de la comunidad, libro contable, experiencia y misiones, inventario y ediciones | Luis, con Claude Code |
| 2026-11-14 | Discord | Creada la aplicación «Faraday.gg» para entrar con Discord, con la dirección de vuelta de Supabase | Luis |
| 2026-11-14 | Twitch | Registrada la aplicación para entrar con Twitch, con la misma dirección de vuelta | Luis |
| 2026-11-14 | Supabase | Activados Google, Discord y Twitch. `Site URL` y `Redirect URLs` puestas con las direcciones de Vercel de entonces, que ya no valen | Luis |
| 2026-11-14 | Google | Creados el proyecto «Faraday.gg» de Google Cloud, su pantalla de consentimiento, en pruebas, y el cliente OAuth de tipo web | Luis |
| 2026-11-12 | Supabase | Aplicada la migración del Circuito de amigos | Luis |
| 2026-11-12 | Supabase | Aplicadas las migraciones de duelos y de ligas | Luis |
| 2026-11-09 | Supabase | Borradas las respuestas y la jornada de prueba | Álvaro |
| 2026-11-09 | Supabase | Clave secreta cambiada por otra, porque la primera se había escrito en el chat de un agente | Luis |
| 2026-11-09 | Vercel | `SUPABASE_SECRET_KEY` añadida en Production y Preview, producción y `preprod` desplegados de nuevo y vistas previas sin contraseña. Es el proyecto de la cuenta antigua | Álvaro |
| 2026-11-09 | Vercel | Creado el proyecto `faraday-gg` en la cuenta de Álvaro, con `SUPABASE_URL`. Ya no se usa | Álvaro |
| 2026-11-09 | GitHub | App de Vercel instalada en la organización, con acceso solo a `Faraday.gg` | Álvaro |
| 2026-11-09 | GitHub | Creada la organización `Faraday-gg`, con Álvaro como dueño; repositorio trasladado y hecho público | Luis |
| 2026-11-09 | Supabase | Aplicadas las migraciones del esquema inicial y del almacén de fotos, y publicado el primer contenido | Luis |

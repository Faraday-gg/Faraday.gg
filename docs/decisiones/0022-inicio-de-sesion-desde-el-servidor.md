# 0022. Inicio de sesión opcional con correo o Google, hecho desde el servidor

- **Estado:** vigente en parte
- **Fecha:** 2026-11-11
- **Quién:** Luis, con Claude Code
- **Tema:** cuentas
- **Cambiada por:** [0154](0154-que-se-guarda-al-crear-la-cuenta.md), [0155](0155-varios-dispositivos-se-suman.md)
- **Nota:** Google funciona para cualquiera. El código por correo solo llega a las direcciones del equipo del proyecto hasta que haya un SMTP propio con dominio.

## Contexto
No había forma de entrar en la app. El jugador se reconocía solo por un UUID anónimo en `localStorage` y en la cookie `faraday_jugador` ([decisión 0009](0009-jugador-sin-registro-con-cookie.md)), que no sirve para pasar de un dispositivo a otro. Luis pidió inicio de sesión por correo o con Google. Estaba apuntado como idea.

## Decisión
- **Opcional.** Se sigue pudiendo jugar sin cuenta. En la portada hay un botón «Entrar» arriba a la derecha y en el menú, una sección «Tu cuenta».
- **Correo con código de 6 cifras**, sin contraseña. Supabase envía el código y el jugador lo escribe en la app. Se eligió frente al enlace mágico porque funciona aunque el correo se abra en otro dispositivo o en otro navegador.
- **Google** con OAuth y PKCE. El botón solo aparece cuando Google está activado en Supabase (la API lo consulta en `/auth/v1/settings`).
- **Todo pasa por nuestro servidor** (`lib/auth.mjs` y las rutas `/api/auth/*` de `lib/api.mjs`), que llama a la API REST de Supabase Auth con la clave secreta. Así se mantiene la [decisión 0002](0002-acceso-a-supabase-solo-desde-el-servidor.md): el navegador no habla con Supabase, no hay clave publicable en `dist/`, no hacen falta políticas RLS y no se añade ninguna dependencia.
- **La sesión vive en cookies `HttpOnly`** puestas por el servidor: `faraday_sesion` (token de acceso, 1 hora) y `faraday_refresco` (token de refresco, 60 días). Cuando el de acceso caduca, el servidor lo renueva solo. El JavaScript de la página nunca ve los tokens. Para Google, el verificador PKCE va 10 minutos en `faraday_pkce`.
- **Si Supabase Auth no contesta** (sin red, 429 o 5xx), la sesión no se cierra (29-12-2026): las rutas que la necesitan responden 503 sin tocar las cookies, el reto se sigue jugando y el navegador reintenta solo. Solo la cierra un refresco rechazado (400, 401 o 403); entonces la cookie `faraday_fin` lo recuerda hasta el siguiente `POST /api/jugador`.
- **La cuenta se enlaza con el jugador**, sin tocar el esquema: la primera vez que se entra, el servidor guarda el UUID del jugador de ese dispositivo en `app_metadata.jugador` del usuario de Supabase (solo lo puede escribir la clave secreta). Las respuestas siguen en `answers` con el mismo `player_hash`.
- **En otro dispositivo**, al entrar, `POST /api/jugador` devuelve el jugador de la cuenta y su progreso. El progreso de la cuenta sustituye al local y los días de los últimos 30 que se jugaron allí sin cuenta se suben a ella.
- **Al cerrar sesión** el dispositivo recibe un jugador anónimo nuevo y se borra el progreso local, que queda guardado en la cuenta. Así otra persona que use el mismo dispositivo no sigue con la partida de la cuenta. Con él se van sus ligas, los mensajes leídos, el reloj, la cifra a medias y el bloc (notas e historial) de cada pregunta, las pistas desbloqueadas, y el apodo, que vuelve a ser «Jugador NNN». Una sesión que caduca sola no borra nada ([0155](0155-varios-dispositivos-se-suman.md)).
- **El código a medias** (29-12-2026): el navegador recuerda 15 minutos a qué correo se ha mandado el código y cuántas cifras tiene, nunca el código. Así «Entrar» vuelve a esa pantalla aunque iOS cierre la app mientras se mira el correo. Se borra al entrar, al salir y con «Usar otro correo».

## Alternativas descartadas
- **Enlace mágico:** falla si el enlace se abre en un navegador distinto del que lo pidió (por ejemplo, la app de correo del móvil).
- **Correo y contraseña:** más fricción y obliga a hacer la recuperación de contraseña.
- **`supabase-js` en el navegador con la clave publicable:** más rápido de montar, pero rompe la decisión 0002, obliga a escribir políticas RLS y añade una dependencia.
- **Tabla de perfiles con migración:** no hace falta mientras la cuenta solo guarde el jugador. `app_metadata` evita aplicar una migración en la única base de datos (producción).
- **Apple:** estaba en la idea, pero necesita una cuenta de Apple Developer de pago. Se deja para más adelante.

## Consecuencias
- Hasta que se configure Supabase (plantilla del correo con `{{ .Token }}`, URL de redirección, SMTP propio) y Google Cloud, el botón «Entrar» abre el diálogo, pero el correo no llega con código o Google no aparece. Los pasos están en [la guía para publicar la app](../publicar-app-iphone.md#1-dominio-y-correo).
- Por primera vez guardamos datos personales (el correo, y el nombre con Google) en `auth.users`. Antes de anunciarlo hace falta una política de privacidad y una forma de borrar la cuenta.
- Supabase tiene un solo entorno: probar el inicio de sesión en una Preview de Vercel crea usuarios reales en producción.
- Las Preview de Vercel tienen otra URL: hay que añadir `https://*-faraday-gg.vercel.app/**` (o la que corresponda) a las URL de redirección de Supabase para que Google funcione en ellas.
- Si la cookie de jugador o la cuenta se usaran para algo más que guardar la partida (analítica, publicidad), habría que revisar la decisión 0009 y el aviso de cookies.

# Avisos push

Tres avisos que provoca otra persona: **te retan a un duelo**, **te piden amistad** y **un amigo te ha superado**. Los del propio jugador (reto del día, racha, liga…) no pasan por aquí: los programa el iPhone (`dist/avisos.js`).

**En la web están encendidos desde el 30-12-2026.** En la app de iPhone faltan la cuenta de Apple y sus claves: mientras tanto, el juego funciona igual y allí nadie ve la opción de amigos y duelos.

## Cómo funcionan

| Aviso | Cuándo sale | Topes | Al tocarlo |
| --- | --- | --- | --- |
| Te retan a un duelo | Al momento, si te reta un amigo desde el chat y el duelo sigue esperando. Caduca a los 5 minutos | 1 al día, 3 a la semana | Su duelo |
| Solicitud de amistad | Al momento. Las que llegan de noche o con el tope gastado se juntan en un solo aviso | 1 al día, 3 a la semana | «Amigos y ligas» |
| Un amigo te ha superado | A las 19:00 de tu hora, si hoy ya has jugado el reto | 1 al día, 2 a la semana | «Amigos y ligas» |

- Entre los tres, dos al día y siete a la semana por jugador, en los últimos siete días. Este tope no conoce los avisos que programa el propio iPhone.
- Silencio de 21:00 a 9:00 en la hora de cada aparato, también si estaba apagado: el aviso caduca antes.
- Todo viene apagado y hace falta cuenta. Los tipos se guardan por cuenta y los aparatos (cinco como mucho), uno a uno.
- No hay avisos entre jugadores bloqueados ni para o por quien está sancionado. Quien esconde su actividad no sale en el resumen.
- En el aviso solo va el nombre público de un amigo. En las solicitudes, ni eso. Nunca mensajes, edad ni pagos.
- Un aparato se borra al apagarlo todo, salir, cambiar de cuenta, borrar la cuenta, si su servicio dice que ya no existe (404 o 410) o tras 90 días sin renovar el registro. Al volver al juego se renueva si han pasado siete días o ha cambiado la zona o la suscripción.
- La cookie aleatoria identifica la instalación. Para cambiar de titular se da de baja antes el aparato. Los apuntes de los intentos duran 30 días. Tras tres fallos del proveedor para un tipo y jugador en el mismo día, se deja de intentar ese día.
- Los retos del lobby no mandan aviso: el rival está delante.

| Archivo | Qué hace |
| --- | --- |
| `lib/push.mjs` | Firma, cifra y manda (Web Push y Apple), sin dependencias |
| `lib/avisos.mjs` | Las reglas, las frases y las rutas `/api/avisos` y `/api/avisos-enviar` |
| `lib/avisos-store.mjs` | Lo guardado, en archivo o en Supabase |
| `dist/sw.js` | Enseña el aviso en la web y abre su sitio. No guarda páginas ni toca peticiones |
| `dist/avisos.js` | La pantalla «Avisos», en la web y en la app |

El servidor responde antes de que acabe el envío. En Vercel lo mantiene vivo `waitUntil`; si no lo hay, espera 2,5 segundos como mucho.

## Encender los de la web

**Hecho el 30-12-2026.** Estos pasos quedan por si hay que repetirlos.

1. **Aplicar la migración** `20261230130000_avisos` en el editor SQL de Supabase. No borra nada al aplicarla. La migración funciona sin secreto. Para que el reloj llame a Vercel, guardar en Vault el mismo `CRON_SECRET` de Vercel con `select vault.create_secret('<valor>', 'cron_secret');` si aún no existe.
2. **Crear las claves** en tu ordenador, una sola vez. Salen por pantalla y van directas a Vercel, nunca al repositorio ni a un chat:

   ```bash
   node -e "const k=require('crypto').generateKeyPairSync('ec',{namedCurve:'P-256'}).privateKey.export({format:'jwk'}),b=x=>Buffer.from(x,'base64url');console.log('PUSH_VAPID_PUBLIC_KEY='+Buffer.concat([Buffer.from([4]),b(k.x),b(k.y)]).toString('base64url')+'\nPUSH_VAPID_PRIVATE_KEY='+k.d)"
   ```

3. **Ponerlas en Vercel** (Settings → Environment Variables). La pública y el contacto, en Production y Preview; la privada y `CRON_SECRET`, solo en Production. La privada, como *Sensitive*:

   | Variable | Valor |
   | --- | --- |
   | `PUSH_VAPID_PUBLIC_KEY` | La pública |
   | `PUSH_VAPID_PRIVATE_KEY` | La privada |
   | `PUSH_VAPID_SUBJECT` | `mailto:` con un correo de contacto del proyecto. Lo ven Google, Mozilla, Microsoft y Apple si hay un problema |
   | `CRON_SECRET` | El que ya usa la generación diaria |

4. **Volver a desplegar** y comprobar que `GET /api/avisos` devuelve la clave pública en `web`.

Si se cambian las claves, cada navegador se vuelve a apuntar solo la próxima vez que abra el juego. Hasta entonces no recibe nada.

**En el iPhone**, Safari solo admite avisos si la web está en la pantalla de inicio, y para eso hace falta un manifiesto web con `display: standalone` que aún no existe. Sin él, en Safari la opción no aparece.

## Encender los de la app de iPhone

Hace falta la cuenta de Apple Developer.

1. En developer.apple.com → Identifiers → `gg.faraday.app`, activar **Push Notifications**. Regenerar el perfil de firma si no es automático.
2. En Keys, crear una clave con **Apple Push Notifications service (APNs)**. El archivo `.p8` se descarga una sola vez: guárdalo en el gestor de contraseñas.
3. En Vercel, solo en Production:

   | Variable | Valor |
   | --- | --- |
   | `APNS_KEY` | El contenido del `.p8`, con sus saltos de línea o en una línea con `\n`. *Sensitive* |
   | `APNS_KEY_ID` | El identificador de la clave, 10 caracteres |
   | `APNS_TEAM_ID` | El identificador del equipo, 10 caracteres |
   | `APNS_TOPIC` | Solo si la app deja de llamarse `gg.faraday.app` |
   | `APNS_SANDBOX` | `1` solo para probar una app instalada desde Xcode. TestFlight y App Store usan el de verdad, sin esta variable |

4. En `ios-app/`: `npm install @capacitor/push-notifications@<la misma versión mayor que @capacitor/core>` y `npm run sincronizar`.
5. En Xcode, en el objetivo App → Signing & Capabilities, añadir **Push Notifications**. Añade `aps-environment` a `App.entitlements`, que ya existe: **no quites la línea de «Continuar con Apple»**. No hace falta Background Modes.
6. En `ios-app/ios/App/App/AppDelegate.swift`, dentro de la clase:

   ```swift
   func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
     NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
   }
   func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
     NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
   }
   ```

7. En `ios-app/capacitor.config.json`, dentro de `plugins`: `"PushNotifications": {"presentationOptions": []}`. Con el juego abierto el aviso no sale encima: el reto ya se ve en la portada.
8. En `PrivacyInfo.xcprivacy` y en la ficha de privacidad de App Store Connect, declarar **Device ID**: ligado a la cuenta, para el funcionamiento de la app, sin seguimiento.
9. `npm run comprobar` y probar en un iPhone de verdad: permiso, un reto con la app abierta, en segundo plano y cerrada, y salir de la cuenta.

`dist/avisos.js` y `dist/app-ios.js` ya usan el complemento si está. Sin él no se ve nada de esto.

## Comprobar que salen

- `node tests/avisos-push.test.mjs`: todo el recorrido con receptores de mentira.
- El reloj: `select * from cron.job_run_details order by start_time desc limit 10;` y `select * from net._http_response order by created desc limit 10;`.
- Los fallos salen en los registros de Vercel con el servicio y su código, nunca con la dirección del aparato. `400 BadDeviceToken` de Apple casi siempre es `APNS_SANDBOX` mal puesta, y un `403`, la clave o sus identificadores.

Para apagarlos, quitar las variables de push y volver a desplegar. Mantener la tarea del reloj para que se sigan borrando los datos caducados aunque falten las claves.

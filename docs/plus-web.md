# Faraday Plus en la web

**Estado (30-12-2026): apagado.** El código está hecho, pero no hay cuenta de Stripe y nada se ha probado contra Stripe de verdad. **No se abre el cobro** hasta tener jugadores (decisión de Luis), el dominio y lo que falta abajo. Lo abre `PLUS_VENTA=abierta`; sin ella no se vende aunque esté todo lo demás. La página de Plus enseña los dos planes con los precios de referencia y el botón apagado, «Disponible muy pronto»; no hay casilla ni formulario de desistimiento. Decisiones: [0077](decisiones/0077-cobro-con-stripe.md) y [0139](decisiones/0139-plus-mensual-y-anual.md). La app de iPhone cobra por Apple: [plus-iphone.md](plus-iphone.md).

## Probar en el ordenador

Producción y las Preview comparten base de datos: con claves de prueba en Vercel, un pago de mentira daría Plus de verdad. **Las claves de prueba no se ponen nunca en Vercel.** Se prueba aquí:

```bash
node scripts/probar-cobro.mjs            # Stripe de mentira: sin cuenta ni internet
node scripts/probar-cobro.mjs --stripe   # tu Stripe en modo de pruebas; pide la clave sin enseñarla
node scripts/probar-cobro.mjs --cerrada  # con la venta cerrada
```

La ventana dice la dirección, el correo, el código, las tarjetas y qué debe verse. Usa una ventana de incógnito. Ctrl+C lo cierra y borra los datos. El titular es de mentira y los correos no se mandan: se ven en `/prueba`.

| | Stripe de mentira | Tu Stripe en pruebas |
| --- | --- | --- |
| Alta, rechazo, confirmación del banco, portal y baja | Sí | Sí, en las páginas de Stripe |
| Baja inmediata y devolución, en `/prueba` | Sí | Sí |
| Renovar, cobro fallido y adelantar el tiempo, en `/prueba` | Sí | No |

- Rechaza las claves reales y no usa ninguna variable de Supabase.
- Con Stripe hace falta una clave `sk_test_…`. Los avisos no llegan al ordenador: el guion los lee cada tres segundos y los entrega firmados. Así se prueba lo que hace el juego con ellos, no el destino de avisos.
- Al adelantar el tiempo solo cambia el reloj del servidor: mira Plus, no el reto del día.
- Devolver el último cobro quita Plus y cancela la suscripción, igual que en Stripe de verdad.
- Para desistir: «Desistir del contrato aquí», en la página de Plus o en el perfil, o el enlace del correo de alta que se ve en `/prueba`.

## Activar

En este orden:

1. Crear la cuenta de Stripe, en pruebas, y hacer el recorrido de arriba.
2. Comprar el dominio y conectarlo: ver «Cambiar de dominio».
3. Resolver lo que falta (abajo), el alta en Hacienda y Vercel Pro, porque el plan gratuito no deja cobrar.
   - **Titular**, en Vercel y solo en Production: `LEGAL_NOMBRE`, `LEGAL_NIF`, `LEGAL_DOMICILIO`, `LEGAL_CORREO` y `LEGAL_TELEFONO`. No esperes al cobro: cada dato sale en las páginas legales en cuanto está, y sin él la frase se escribe sin hueco. Se puede empezar solo con `LEGAL_CORREO`. El teléfono solo sale al vender. El registro del despliegue dice cuáles faltan.
   - **Correo**, con Brevo y el dominio verificado: `BREVO_API_KEY` (la de la API, no la de SMTP) y `CORREO_REMITENTE`.
4. Activar la cuenta real en Stripe. La revisión puede tardar varios días.
5. Preparar Stripe con la clave real. Pide confirmarlo antes de cambiar nada:

   ```bash
   node scripts/stripe-preparar.mjs --web https://<dominio>
   ```

6. En Vercel, **solo en Production**, poner `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_ID` y `STRIPE_PRICE_ID_YEAR`, y volver a desplegar. Todavía no se vende. Una clave de pruebas no enciende nada.
   Comprueba también que **`CRON_SECRET`** está puesto en Production: es el mismo de las jornadas. Sin él no hay repaso diario de devoluciones (la ruta responde 503). El 30-12-2026 se comprobó que está: la ruta de avisos contesta 401 y no 503.
7. **Aviso de renovación del plan anual**, en Stripe › Settings › Billing › Automatic: poner «Upcoming renewal events» en **30 días** antes de la primera venta (un cambio posterior vale desde el siguiente periodo) y dejar apagado «Send emails about upcoming renewals». El correo lo mandamos nosotros, porque la documentación de Stripe no dice que el suyo explique qué pasa si no se cancela.
8. En Stripe › Settings › Billing › Subscriptions and emails, si fallan todos los reintentos de un cobro: **«Cancel the subscription»**. Con otra opción, quien no paga se queda con una suscripción a medias.
9. Comprobar que está aplicada la migración `20261230110000_borrar_cuenta`: sin ella, nadie puede borrar su cuenta ni se reconoce lo que paga una cuenta borrada. Según [base-de-datos.md](base-de-datos.md), se aplicó el 29-12-2026.
10. **Abrir la venta:** `PLUS_VENTA` con el valor `abierta`, solo en Production, y volver a desplegar. Si falta algo, no se abre y el registro de Vercel dice qué variable.
11. Comprobar y hacer una compra de verdad: ver Plus en el juego, recibir el correo de confirmación, darse de baja y devolverla desde Stripe.

**Antes de cobrar:** tiene que estar publicado el cambio que quita los faradios de la pista Plus (decidido el 30-12-2026; va con la temporada 2), porque los términos ya lo dicen. **El código no lo comprueba: no abras la venta hasta entonces.**

## Correo de las denuncias

**Funciona sin haber abierto el cobro:** no necesita Stripe ni los datos del titular. Hace falta, en Vercel y solo en Production:

1. `BREVO_API_KEY` y `CORREO_REMITENTE`: una cuenta de Brevo y un remitente verificado. Lo mejor es el dominio propio; sin él, Brevo puede cambiar el remitente o el correo acabar en spam. Las dos solas no abren el cobro.
2. `MODERATION_EMAILS`: quién lo recibe, separado por comas. Por ejemplo, `persona@example.com, otra@example.com`. Van en el mismo correo y se ven entre sí.
3. `CRON_SECRET`, que ya se usa para las jornadas: sin él no hay repaso diario.
4. Que cada persona de la lista **entre en Faraday con esa misma dirección y el código que llega al correo**. Con Google, Apple, Discord o Twitch la página de denuncias no se abre, aunque el correo sea el mismo. En Supabase conviene tener encendido «Confirm email», para que nadie pueda ponerse un correo ajeno.
5. Volver a desplegar.

La primera denuncia de cada hora de reloj avisa enseguida. Si llegan más en esa hora, sale otro correo unos minutos después de que acabe: «hay más denuncias en esta hora», sin decir cuántas. Pueden ser dos si llegan en las dos medias horas: como mucho, tres por hora y persona. Además, el repaso diario (7:15 UTC) manda uno si queda alguna sin revisar, y así recoge lo que haya fallado. Nunca dicen el texto ni quién es. Se resuelven en la página privada `/api/denuncias`, que el correo enlaza. A quien no está en la lista, o no ha entrado, le sale «Ruta no disponible», como en cualquier dirección que no existe. Para la página basta con `MODERATION_EMAILS`: funciona aunque falte Brevo.

**Antes de fiarte, pruébalo con Brevo de verdad:**

- Pon una denuncia: llega enseguida. Pon otras dos en la misma hora: llega un solo correo más, al acabar.
- Mira en Brevo que la petición repetida la rechaza (`duplicate_parameter`) y no manda otro.
- Mira el cupo antes y después: si cada destinatario gasta uno y si las repetidas no gastan.

Si Brevo falla después de apuntar la clave de un correo, da por mandado uno que no salió. No lo podemos distinguir: esas denuncias salen en el repaso diario, hasta 24 horas después.

El plan gratuito de Brevo da 300 correos al día, y contamos uno por destinatario: son los mismos que usa el cobro. Para apagarlo, quita `MODERATION_EMAILS` (apaga también la página). Si no llega nada, el registro de Vercel dice «Moderación, aviso» y el motivo.

## Desistir y devolver

En los primeros 14 días el cliente lo hace solo ([decisión 0164](decisiones/0164-desistimiento-y-titular.md)): se le devuelve todo, Plus acaba y recibe el acuse. **No puede volver a contratar hasta pasado un año**, y se le dice antes de confirmar; no cuenta una devolución a mano, la de una compra duplicada ni darse de baja. Con otra cuenta sí podría. Si algo falla a medias, los avisos de Stripe lo repiten unos tres días y, después, un repaso diario (`/api/repasar-devoluciones`, a las 7:15 UTC) lo intenta hasta que sale. Ese repaso también devuelve y cancela lo contratado en los últimos 60 días por cuentas que ya no existen. Mientras quede alguna, el registro de Vercel dice «devolución sin terminar» y cuántos días lleva: hay 14 para devolver. Si el dinero ya está devuelto y solo falta el correo, dice «no sale el acuse».

- **Si lo pide por correo o con el formulario:** devuelve el cobro entero en Stripe y contéstale con la fecha y la hora en que lo recibiste. La suscripción se cancela sola y Plus acaba. El plazo cuenta desde que lo envía.
- **Devolver a mano el último cobro, entero,** cancela la suscripción y quita Plus. Una devolución parcial o de un cobro anterior no cambia nada: si toca, cancela tú en Stripe.
- **Si falla una devolución:** el registro dice «LA DEVOLUCIÓN … HA FALLADO», a veces días después. El dinero vuelve a tu saldo de Stripe y Stripe no lo reintenta: el cliente se ha quedado sin él. Búscala en Stripe por su número, mira el motivo y págale de otra forma, por ejemplo por transferencia, dentro de los 14 días. Apúntalo en la nota del cliente en Stripe. No hay que tocar nada más: Plus ya está quitado y el servidor no la repite.
- **Si el repaso no consigue terminar una:** haz la devolución y la cancelación en Stripe. El repaso siguiente ve que ya están hechas, manda el acuse y la da por cerrada.
- **Disputa** del último cobro: igual, en cuanto el banco retira el dinero. Ganarla no devuelve Plus. La de un cobro anterior solo deja una nota en el registro.
- **Si cambias la clave secreta de Stripe,** los enlaces para desistir de los correos ya enviados dejan de valer. Desde la cuenta y por correo sigue funcionando.
- **Si el destino de avisos se creó antes del 31-12-2026,** repite `stripe-preparar.mjs`: le añade los avisos de devolución, de devolución fallida y de disputa. Una clave restringida necesita además los permisos que dice `--ayuda`.

## Una sola suscripción por jugador

- **Al contratar** se cierran las páginas de pago abiertas y se mira en Stripe lo que ya tiene. Si no se puede mirar, no se vende.
- **Si aun así paga dos** (dos pestañas a la vez), se queda la primera; la segunda se devuelve entera y se cancela sola. No recibe un correo nuestro: lo dice el registro.
- **Si la anterior tenía el cobro fallido** y paga otra, se queda la nueva y la vieja se cancela sin devolver nada. En el camino normal no llega a pasar: se le pide que arregle la tarjeta.
- **Si paga alguien que ya ha borrado su cuenta,** se devuelve y se cancela. Si no es seguro que la cuenta no exista, no se toca.
- **Borrar la cuenta** cancela antes en Stripe. Si Stripe no contesta y tiene una suscripción de la web en vigor, no se borra y se pide probar más tarde. Si no la tiene, se borra igual y queda en el registro; si dice «Comprueba en Stripe el cliente …», míralo.
- **Con el cobro fallido, Plus puede durar más de tres días:** cada reintento de Stripe da otros tres, sin pasar del periodo. Se acepta.
- **Red extra, opcional:** Stripe puede limitar a una suscripción por cliente (Settings › Checkout). Exige activar el enlace de acceso al portal y no cuenta los pagos sin confirmar. El juego no depende de ello.

## Comprobar

```bash
node scripts/stripe-preparar.mjs --web https://<dominio> --comprobar
```

Solo mira. Dice lo que está bien, lo que impide cobrar y lo que hay que mirar a mano en Stripe. Si alguien paga y no recibe Plus, mira en Stripe los avisos fallidos del destino y reenvíalos. Si el registro dice «firma no válida», `STRIPE_WEBHOOK_SECRET` no es el de ese destino. Un espacio o un salto de línea al pegar las variables no importa. Si no recibe el correo, el registro de Vercel dice por qué: Stripe repite el aviso unos tres días y no se manda dos veces. Si faltaba una variable no se repite solo: ponla y reenvía el `invoice.paid` desde Stripe. Si se perdió el secreto de los avisos, repite el guion con `--rehacer-avisos` y cambia `STRIPE_WEBHOOK_SECRET`.

## Apagar

- **Dejar de vender:** quitar `PLUS_VENTA` en Vercel y volver a desplegar. Solo cierra las altas: quien ya paga conserva Plus, se le renueva y puede gestionar, desistir, cancelar o borrar su cuenta. Los términos siguen enseñando cómo desistir y reclamar. Una página de pago ya abierta se puede pagar hasta que caduca (un día).
- **Mientras haya clientes no quites** ninguna de las de Stripe, sobre todo `STRIPE_SECRET_KEY` y `STRIPE_WEBHOOK_SECRET`: seguirían pagando sin poder darse de baja desde el juego. Tampoco las del titular ni las del correo, que necesita el aviso de renovación.
- **Cerrar del todo:** antes, cancelar en Stripe las suscripciones, avisar y devolver lo que toque. El Plus ya apuntado dura hasta su fecha.
- No se borran la cuenta, los precios ni el destino de avisos.

## Cambiar de dominio

1. **Vercel:** añadir el dominio y esperar el certificado. No redirigir todavía la dirección vieja.
2. **Supabase**, *URL Configuration*: el dominio en *Site URL* y `https://<dominio>/api/auth/callback` en *Redirect URLs*.
3. **Google:** el dominio en los orígenes y en la marca. La dirección de vuelta es la de Supabase y no cambia.
4. **Código y app:** la dirección está escrita en `dist/app-ios.js`, `scripts/ios/preparar-web.mjs` y algún sitio más: búscala. La tarea de avisos de la base de datos necesita una migración nueva.
5. **Stripe:** repetir `stripe-preparar.mjs` con la dirección nueva. Cambia el destino que ya existe y conserva su secreto. No crees otro a mano: el servidor solo admite uno.
6. **Al final, redirigir la vieja, salvo `/api/*`:** Stripe da por fallido un aviso redirigido, y ahí siguen llamando la app instalada, Apple y las tareas de Supabase.

Suscripciones, clientes y precios no cambian. Lo guardado en el navegador va por dirección: quien juega sin cuenta empieza de cero.

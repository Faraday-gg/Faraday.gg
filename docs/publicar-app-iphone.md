# Publicar la app de iPhone, paso a paso

Para Luis, desde Windows y sin Mac. La cuenta va **a su nombre, como particular**; la primera versión sale **sin Plus**, con **«Continuar con Apple»** y **solo en España**. Los textos de la tienda están en [ficha-app-store.md](ficha-app-store.md). Consultado en las páginas de Apple y GitHub el 30-12-2026; nada se ha probado todavía con una cuenta real, así que algún nombre de pantalla puede variar.

Ninguna clave, correo ni dato personal va en el repositorio ni en el chat de un agente. Las claves `.p8` se guardan en un gestor de contraseñas.

| Fase | Quién | Cuánto |
| --- | --- | --- |
| 1. Dominio y correo | Luis | 1 a 3 días, casi todo espera |
| 2. Lista «ya puedes pagar» | Luis y un agente | una tarde |
| 3. Pagar a Apple y esperar | Luis | de 2 días a 2 semanas (Apple no promete plazo) |
| 4. El día de Apple | Luis, con un agente al lado | unas 2 o 3 horas |
| 5. Probar en un iPhone | Luis y Álvaro | varios días |
| 6. Enviar a revisión | Luis | 1 hora; cuenta con una semana y un rechazo |

## 1. Dominio y correo

1. Compra el dominio y elige **una** dirección principal. La app la lleva dentro: cambiarla después obliga a sacar otra versión.
2. **Vercel › Settings › Domains › Add** y copia los valores que te dé en la tienda del dominio.
3. **Supabase › Authentication › URL Configuration:** pon la dirección nueva en *Site URL* y `https://<dominio>/api/auth/callback` en *Redirect URLs*. Deja también la actual.
4. **Brevo:** crea la cuenta, verifica el dominio y saca una clave SMTP. En **Supabase › Authentication › Emails › SMTP Settings**: `smtp-relay.brevo.com`, puerto `587`, el usuario y la clave de Brevo, y el remitente del dominio.
5. **Plantillas del correo** *Magic Link* y *Confirm signup*, con `{{ .Token }}`. Asunto: «Tu código de Faraday.gg». En las dos, este texto:

   ```html
   <h2>Tu código para entrar en Faraday.gg</h2>
   <p>Escribe este código en la app:</p>
   <p style="font-size:28px;font-weight:bold;letter-spacing:6px">{{ .Token }}</p>
   <p>Caduca en una hora. Si no lo has pedido tú, ignora este correo.</p>
   ```

   En los ajustes de correo de Supabase, el código tiene que ser de 6 cifras (*OTP Length*). Sube también el límite por hora en *Rate Limits*.
6. **Prueba que decide:** pide un código desde un correo que no sea del equipo. Tiene que llegar un código, no un enlace.
7. Pide a un agente que cambie la dirección en el código, incluida `WEB_PUBLICADA` en `.github/workflows/testflight.yml`.

## 2. Lista «ya puedes pagar»

Paga cuando todo esté marcado.

- [ ] La web abre en el dominio nuevo y el código por correo llega a cualquiera.
- [ ] En Vercel, solo en Production: `LEGAL_NOMBRE`, `LEGAL_NIF`, `LEGAL_DOMICILIO` y `LEGAL_CORREO`. Al volver a desplegar, se leen los cuatro en Privacidad, y el correo también en Ayuda. Si falta uno, la página sale sin él y sin avisar.
- [ ] En Vercel, solo en Production: `MODERATION_EMAILS`, `BREVO_API_KEY` y `CORREO_REMITENTE` ([pasos](plus-web.md#correo-de-las-denuncias)). Una denuncia de prueba llega por correo a los dos responsables.
- [ ] La página privada para resolver denuncias abre (sale sola al poner `MODERATION_EMAILS`), y esa denuncia de prueba se ha resuelto desde el móvil.
- [ ] Tu asesor ha confirmado que puedes declararte **«No comerciante»** (4.3).
- [ ] La versión que se va a publicar está en `main` y Vercel la enseña.
- [ ] El ensayo sale en verde: **GitHub › Actions › TestFlight › Run workflow**, con las dos casillas apagadas. No usa la cuenta de Apple.
- [ ] Alguien ha mirado que el plan de Vercel aguanta: si la web se cae durante la revisión, Apple rechaza la app.
- [ ] Las capturas se han repetido con la ropa y el aspecto que se publican (`scripts/ios/capturas.mjs`).
- [ ] Hay un iPhone para probarla, propio o prestado.

## 3. Pagar a Apple

1. Entra en [developer.apple.com/programs/enroll](https://developer.apple.com/programs/enroll/) con tu cuenta de Apple, que debe tener la [verificación en dos pasos](https://developer.apple.com/programs/enroll/).
2. Elige **Individual** y pon tu nombre legal, tu teléfono y tu dirección (no vale un apartado postal). **Ese nombre se verá como vendedor en la tienda.** Si antes de pagar decides montar una empresa, para y avisa: pasar después de particular a empresa es lento y no tiene vuelta atrás.
3. Paga con **una tarjeta tuya**: con la de otra persona [se retrasa](https://developer.apple.com/help/account/membership/program-enrollment/). Son 99 dólares al año; en España, unos 99 €.
4. Si pide comprobar tu identidad desde su app, hará falta un iPhone, un iPad o un Mac prestado. Si pasan 24 horas sin confirmación, escribe a Apple.

## 4. El día de Apple

### 4.1. Los identificadores
En [Identifiers](https://developer.apple.com/account/resources/identifiers/list):

1. **+ › App IDs › App.** Descripción `Faraday`, *Bundle ID* explícito `gg.faraday.app`. Marca **Sign in with Apple**, como principal (*primary App ID*). **Register**.
2. **+ › Services IDs.** Descripción `Faraday.gg`, identificador `gg.faraday.web`. **Register**, ábrelo, marca **Sign in with Apple** y pulsa **Configure**:
   - *Primary App ID:* el anterior.
   - *Domains:* `umiqvlccxxafvafroxii.supabase.co`
   - *Return URLs:* `https://umiqvlccxxafvafroxii.supabase.co/auth/v1/callback`

### 4.2. La clave de «Continuar con Apple»
1. **Keys › +**, nombre `Faraday acceso`, marca **Sign in with Apple**, **Configure** y elige `gg.faraday.app`. Descarga el archivo `.p8`: **solo se puede una vez**. Apunta el *Key ID* y tu *Team ID*.
2. **Vercel › Settings › Environment Variables**, solo en Production:

   | Variable | Valor |
   | --- | --- |
   | `APPLE_SIGNIN_KEY` | todo el texto del `.p8`, con sus líneas BEGIN y END |
   | `APPLE_SIGNIN_KEY_ID` | el *Key ID* |
   | `APPLE_SIGNIN_TEAM_ID` | el *Team ID* |

3. En el ordenador, con el `.p8` **fuera** de la carpeta del proyecto: `node scripts/apple/clave-web.mjs "C:\ruta\AuthKey_XXXXXXXXXX.p8"`. Deja en el portapapeles la clave para Supabase y guarda un recordatorio para el calendario.
4. **Supabase › Authentication › Sign In / Providers › Apple:** actívalo. En *Client IDs*, `gg.faraday.web,gg.faraday.app`, **en ese orden y sin espacios**. En *Secret Key*, pega. **Save**.
5. Vuelve a desplegar en Vercel. Prueba «Continuar con Apple» en la web: entrar, salir, volver a entrar y borrar esa cuenta.

**La clave de Supabase caduca a los seis meses.** Si no se repite el paso 3, deja de funcionar el botón de la web. El de la app no la usa.

### 4.3. La ficha
En [App Store Connect](https://appstoreconnect.apple.com/) › **Apps › + › New App**: iOS, nombre `Faraday.gg`, subtítulo «Ponle cifra a tu intuición» (se pone después, en *App Information*), idioma español (España), *Bundle ID* `gg.faraday.app`, SKU `faraday-gg-ios`. Rellena lo demás con [ficha-app-store.md](ficha-app-store.md) y añade el inglés, **English (U.K.)**, con su [apartado 9](ficha-app-store.md#9-la-ficha-en-inglés).

**No contestes el cuestionario de bienes digitales de la UE sin leer antes la ficha:** la respuesta queda [fijada 12 meses](https://developer.apple.com/help/app-store-connect/manage-app-information/complete-the-digital-goods-and-services-questionnaire/).

**Comerciante en la UE:** marca «No soy comerciante» mientras la app sea gratis y sin anuncios ni ventas. Es una declaración legal: confírmala con tu asesor antes de hacerla. **Al empezar a cobrar hay que cambiarla**, y entonces tu dirección, teléfono y correo se ven en la tienda.

Álvaro: **Users and Access › +**, papel *App Manager*.

### 4.4. GitHub, antes de la primera subida
Si se sube sin crear antes el entorno, GitHub lo crea solo y **sin aprobación**.

1. **App Store Connect › Users and Access › Integrations › App Store Connect API › Team Keys › +**, acceso **Admin**. Descarga el `.p8` (una sola vez) y apunta el *Key ID* y el *Issuer ID*. Es otra clave distinta de la anterior y muy potente: puede gestionar toda la cuenta.
2. **GitHub › Faraday-gg/Faraday.gg › Settings › Environments › New environment**, nombre `testflight`:
   - **Required reviewers:** `borgesinmas` (Luis) y `sistemavivacegroup` (Álvaro), **y nadie más**. Basta con que apruebe uno. Compruébalo a mano: el flujo solo mira que haya algún revisor, no quién es.
   - **Prevent self-review:** sin marcar.
   - **Allow administrators to bypass…:** desmarcado. **Save protection rules**.
   - **Deployment branches and tags › Selected branches and tags:** solo `main`.
   - **Environment secrets:** `ASC_KEY_P8` (todo el texto del `.p8`), `ASC_KEY_ID` y `ASC_ISSUER_ID`. Nunca en *Repository secrets*: allí no los protege la aprobación.
   - **Environment variables:** `APPLE_TEAM_ID`.

### 4.5. La primera subida
1. **Actions › TestFlight › Run workflow**, rama `main`, marca **Subir a TestFlight** y deja apagado «Incluir Plus».
2. Cuando lo pida: **Review deployments › testflight › Approve and deploy**. **El mismo día**: el archivo caduca en 24 horas.
3. Si falla, el mensaje rojo dice qué falta. Pásaselo a un agente.

## 5. Probar en un iPhone

En **App Store Connect › TestFlight**, crea un grupo interno con Luis y Álvaro e instalad la app TestFlight. Cada versión dura [90 días](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview). Esto solo se puede comprobar aquí:

- [ ] «Continuar con Apple» con el correo compartido, con el correo oculto y cancelando a medias.
- [ ] Borrar una cuenta de Apple: Faraday desaparece de **Ajustes › tu nombre › Iniciar sesión con Apple**.
- [ ] Entrar con el código por correo y con una cuenta ya creada en la web.
- [ ] Pasar la app a inglés: textos, avisos, los botones «OK» y «Cancel» al borrar el historial de la calculadora, y que siga en inglés al cerrarla y abrirla.
- [ ] Un reto, un duelo y una Ascensión; avatar fluido; vibración, compartir, avisos y teclado.
- [ ] Modo avión: sigue abriendo y se puede jugar el reto del día.
- [ ] Denunciar y bloquear. Privacidad, términos y ayuda se abren y enseñan tus datos.

## 6. Enviar a revisión

1. Pon en Vercel, solo en Production, `REVIEW_EMAIL` (una dirección que nadie use), `REVIEW_CODE` (de 8 a 10 cifras al azar) y `REVIEW_PASSWORD` (12 caracteres o más al azar). Vuelve a desplegar y **entra tú con ese correo y ese código**. En las notas para Apple van el correo y el código, nunca la contraseña.
2. En la ficha, elige la versión probada, marca **solo España** y publicación **manual**. **Add for Review › Submit**.
3. No cambies nada de la web mientras la revisan. Suele tardar [menos de 48 horas](https://developer.apple.com/distribute/app-review/). Si la rechazan, copia el mensaje a un agente: se contesta y se vuelve a enviar.
4. Aprobada: publícala, instálala desde la tienda y quita las tres variables `REVIEW_*`. Vuelven a hacer falta en cada actualización.

## Lo que caduca

| Cuándo | Qué |
| --- | --- |
| Cada 6 meses | Clave de Apple para la web (4.2, paso 3) |
| Cada año | La cuota de Apple: sin ella la app desaparece de la tienda. También el dominio |
| 90 días | Cada versión de TestFlight |
| Desde abril de 2027 | Apple pedirá capturas del iPhone Duo al enviar una versión |
| Antes de vender Plus en la app | [plus-iphone.md](plus-iphone.md), los textos legales que dicen que no hay compras y la declaración de comerciante, que pasa a «Sí» (4.3) |

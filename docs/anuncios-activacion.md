# Activar los anuncios laterales reales (Google AdSense)

- **Estado:** pendiente. No hay dominio propio, ni cuenta de AdSense, ni variables en Vercel. Hoy las columnas muestran «Anuncio simulado».
- **Fecha:** 2026-12-02
- **Para:** Álvaro, que es quien tiene el panel de Vercel. Las cuentas de Google y AdSense las abre quien sea titular del sitio.
- **Decisión:** [0140](decisiones/0140-anuncios-laterales.md). Código: [`lib/publicidad.mjs`](../lib/publicidad.mjs) (servidor) y [`dist/side-ads.js`](../dist/side-ads.js) (columnas).

El código ya está hecho. Activar los anuncios reales es configurar tres paneles externos (dominio, AdSense y Vercel) y redesplegar producción. No hace falta tocar código.

> **Ningún agente de IA crea cuentas, acepta condiciones ni contratos, ni introduce datos de pago o fiscales en nombre de nadie.** Los pasos marcados con **[panel externo]** los hace una persona con su propia sesión. Un agente puede ayudar a leer esta guía, a comprobar las URL públicas (`/ads.txt` y `/api/publicidad`) y a escribir la bitácora.

## Resumen

| Paso | Dónde | Quién |
| --- | --- | --- |
| 1. Dominio en Vercel | **[panel externo]** registrador del dominio y Vercel | Álvaro |
| 2. Alta en AdSense y del sitio | **[panel externo]** AdSense | Titular del sitio, mayor de 18 años |
| 3. Verificar el sitio | **[panel externo]** Vercel y AdSense | Álvaro y titular |
| 4. Esperar la aprobación y desactivar los anuncios automáticos | **[panel externo]** AdSense | Titular |
| 5. Crear los dos bloques de anuncios | **[panel externo]** AdSense | Titular |
| 6. Mensaje de consentimiento («Privacidad y mensajes») | **[panel externo]** AdSense | Titular |
| 7. Variables en Vercel, solo en Production | **[panel externo]** Vercel | Álvaro |
| 8. Redesplegar producción | **[panel externo]** Vercel | Álvaro |
| 9. Comprobar `/ads.txt` y `/api/publicidad` | Navegador | Cualquiera |
| 10. Anotar en la bitácora | Repositorio, por PR | Quien lo haya hecho, o su agente |

## 1. Dominio en Vercel **[panel externo]**

1. En Vercel, proyecto `faraday-gg` → **Settings** → **Domains** → **Add**. Escribe el dominio y sigue las instrucciones de DNS que da Vercel en el registrador.
2. Decide cuál es el dominio principal (con `www` o sin él) y redirige el otro a ese. AdSense revisa el dominio que des de alta en el paso 2, así que tiene que ser el mismo.
3. Espera a que Vercel marque el dominio como válido y con certificado.
4. Anota el dominio en la tabla «Entornos y servicios» de [ARQUITECTURA.md](../ARQUITECTURA.md) (por PR).

El dominio nuevo afecta también a otros servicios (las URL de redirección del inicio de sesión en Supabase y la URL de avisos de Stripe). Eso queda fuera de esta guía.

## 2. Alta en AdSense y del sitio **[panel externo]**

1. La persona titular entra en <https://adsense.google.com> con su cuenta de Google y se da de alta. AdSense solo acepta a mayores de 18 años ([requisitos para participar](https://support.google.com/adsense/answer/9724?hl=es)). Las condiciones, los datos fiscales y los de pago los acepta y rellena esa persona.
2. Da de alta el sitio con el dominio del paso 1, sin ruta: `tudominio.ejemplo`, no `faraday-gg.vercel.app`.
3. Copia el **ID de editor**, con la forma `ca-pub-` seguida de 16 cifras. No es secreto (aparece en el código de cualquier página con AdSense), pero tampoco hace falta escribirlo en el repositorio.

## 3. Verificar el sitio **[panel externo]**

AdSense ofrece tres formas de demostrar que el sitio es tuyo: el fragmento de código, el fragmento de `ads.txt` o la metaetiqueta ([conectar un sitio a AdSense](https://support.google.com/adsense/answer/7584263?hl=es)). **Usa `ads.txt`**, que ya lo sirve la API:

1. En Vercel, **Settings** → **Environment Variables**, añade `ADSENSE_CLIENT` con el ID de editor, marcando **solo Production** (ver el paso 7).
2. Redespliega producción (paso 8).
3. Abre `https://tudominio.ejemplo/ads.txt`. Debe salir una sola línea así, con tu número:

   ```text
   google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0
   ```

   Es el formato de la [guía de ads.txt de AdSense](https://support.google.com/adsense/answer/12171612?hl=es). Fíjate en que empieza por `pub-`, sin `ca-`.
4. En AdSense, en la tarjeta de conexión del sitio, elige **Fragmento de ads.txt**, marca la casilla, pulsa **Verificar** y después **Solicitar revisión**.

Si `/ads.txt` da 404 con `ADSENSE_CLIENT` puesta, revisa que esté en Production, que no tenga espacios y que hayas redesplegado. Ver también la [nota de abajo](#nota-sobre-adstxt-y-las-variables).

**Alternativa, la metaetiqueta.** AdSense da una etiqueta `<meta>` para pegar en el `<head>` de la portada. Hoy no está en el código: haría falta una PR pequeña en `dist/index.html`. Solo merece la pena si `ads.txt` falla.

## 4. Esperar la aprobación y desactivar los anuncios automáticos **[panel externo]**

1. AdSense revisa el sitio entero. Suele tardar unos días y a veces de 2 a 4 semanas. **No se pueden mostrar anuncios hasta que el sitio esté aprobado** ([conectar un sitio](https://support.google.com/adsense/answer/7584263?hl=es)). El estado se ve en la tarjeta **Sitios**.
2. Durante la revisión, la web tiene que abrirse sin contraseña y sin bloquear el rastreador de AdSense en `robots.txt`.
3. **Deja desactivados los «Anuncios automáticos» del sitio** (Anuncios → icono de editar junto al sitio → Configuración de anuncios; ver [configurar anuncios automáticos](https://support.google.com/adsense/answer/9261307?hl=es)). Si se activan, Google pone anuncios donde decide, también dentro de las rondas y en el móvil, y se salta todas las reglas de la [0140](decisiones/0140-anuncios-laterales.md).

## 5. Crear los dos bloques de anuncios **[panel externo]**

En AdSense: **Anuncios** → **Por bloque de anuncios** → **Anuncios de display** ([crear un bloque de anuncios de display](https://support.google.com/adsense/answer/9274025?hl=es)).

1. Crea un bloque llamado `Lateral izquierda`.
2. En **Tamaño del anuncio**, elige **Adaptable**, que es lo que recomienda Google: los bloques de tamaño fijo tienen menos anuncios disponibles y suelen rendir menos. La columna ya fija el tamaño exacto en el propio bloque (160 × 600 o 300 × 600, según el hueco); Google admite fijar tamaños exactos en un bloque adaptable ([modificar el código de anuncio adaptable](https://support.google.com/adsense/answer/9183363?hl=es)). Si al comprobar (paso 9) los huecos salen vacíos o con otro tamaño, crea bloques de tamaño **Fijo** de 300 × 600, cambia los identificadores en Vercel y anótalo en la bitácora.
3. Pulsa **Guardar y obtener el código**. **No pegues ese código en la web**: el código ya existe. Solo hace falta el número que aparece en `data-ad-slot="…"`. Ese es el **identificador del bloque**.
4. Repite con un bloque llamado `Lateral derecha`.
5. Anota los dos identificadores para el paso 7 (solo cifras).

## 6. Mensaje de consentimiento: «Privacidad y mensajes» **[panel externo]**

Google exige, en el EEE, el Reino Unido y Suiza, una CMP certificada que use el marco TCF de IAB ([requisitos de gestión del consentimiento](https://support.google.com/adsense/answer/13554116?hl=es)). Usamos la de Google, que se carga con el mismo script de AdSense. No hay que tocar código.

En AdSense: **Privacidad y mensajes** → tarjeta del mensaje para los reglamentos europeos → **Crear** ([crear el mensaje](https://support.google.com/adsense/answer/10960768?hl=es)).

1. **Sitios:** el dominio del paso 2.
2. **Idioma:** español como predeterminado. Añade inglés si se quiere, aunque el juego está en español.
3. **Opción «No consentir»:** **activada**, para que rechazar sea tan fácil como aceptar.
4. **URL de la política de privacidad:** `https://tudominio.ejemplo/legal/privacidad.html`.
5. Revisa el texto y pulsa **Publicar**. El mensaje tiene que salir en el EEE, el Reino Unido y Suiza.

En el pie de la portada aparecerá «Configuración de privacidad y cookies» en cuanto los anuncios sean reales. Sirve para volver a abrir este mensaje y cambiar la elección.

## 7. Variables en Vercel, solo en Production **[panel externo]**

Vercel → proyecto `faraday-gg` → **Settings** → **Environment Variables**. Marca **solo Production** en cada una:

| Variable | Valor | Notas |
| --- | --- | --- |
| `ADSENSE_CLIENT` | El ID de editor: `ca-pub-` y 16 cifras | Ya puesta en el paso 3. |
| `ADSENSE_SLOT_LEFT` | Identificador del bloque `Lateral izquierda` | Solo cifras. |
| `ADSENSE_SLOT_RIGHT` | Identificador del bloque `Lateral derecha` | Solo cifras. |
| `ADS_DISABLED` | No la pongas, o ponla a `0` | Interruptor de emergencia (abajo). |

**No las pongas en Preview ni en Development.** Preview comparte la base de datos con producción ([0001](decisiones/0001-supabase-un-solo-entorno.md)) y tiene otra URL, que no es el dominio aprobado en AdSense. Aunque se pusieran ahí, el servidor solo usa AdSense cuando `VERCEL_ENV` es `production`.

Si falta alguna de las tres o está mal escrita, el servidor no falla: las columnas siguen en modo simulado.

## 8. Redesplegar producción **[panel externo]**

Las variables solo se leen al desplegar. En Vercel → **Deployments** → el último despliegue de producción → **Redeploy**. También vale fusionar cualquier PR en `main`.

## 9. Comprobar

Con el navegador o con `curl`:

1. `https://tudominio.ejemplo/ads.txt` devuelve la línea de Google con tu `pub-…`.
2. `https://tudominio.ejemplo/api/publicidad` devuelve `"provider":"adsense"`, tu `client`, los dos `slots` y `"personalized":false`.
3. La URL de Preview (`https://faraday-gg-git-preprod-faraday-game.vercel.app/api/publicidad`) sigue devolviendo `"provider":"simulado"`.
4. En un ordenador con la ventana ancha y sin sesión Plus:
   - sale el aviso de consentimiento de Google;
   - se ven las dos columnas en la portada (a partir de unos 1780 px de ventana; a 1440 px salen en ligas, comunidad, circuito o la sala de duelos, pero no en la portada, que ocupa casi todo el ancho);
   - no aparecen en un duelo en curso ni en el casino, Ascensión, Archivo Vivo o Traza;
   - «Configuración de privacidad y cookies» vuelve a abrir el aviso;
   - no hay dos enlaces de privacidad: AdSense puede añadir por su cuenta un enlace o botón flotante para revocar el consentimiento ([API de mensajes](https://developers.google.com/funding-choices/fc-api-docs)). Si sale duplicado, se quita el nuestro del pie de `dist/index.html` en una PR y se anota en la bitácora.
5. En el móvil no aparecen columnas. Con una cuenta Plus, tampoco.
6. En las herramientas de desarrollo del navegador, las peticiones de anuncios llevan `npa=1` (anuncios no personalizados; ver [personalización en las etiquetas](https://support.google.com/adsense/answer/7670312?hl=es)).

Los anuncios pueden tardar hasta una hora en salir después de crear los bloques. Mientras tanto, el hueco puede verse vacío.

## Apagarlo

- **De golpe:** pon `ADS_DISABLED` a `1` (o `true`) en Production y redespliega. `/api/publicidad` devuelve `"provider":"ninguno"` y no se pinta ninguna columna. Para volver, borra la variable o ponla a `0` y redespliega.
- **Volver al simulado:** borra `ADSENSE_SLOT_LEFT` o `ADSENSE_SLOT_RIGHT` y redespliega.
- **Pausar en Google sin tocar Vercel:** desde el panel de AdSense se pueden pausar o bloquear anuncios. Las columnas quedarían vacías, así que es mejor usar `ADS_DISABLED`.

## Qué anotar en la bitácora

En `docs/bitacora/AAAA-MM.md`, por PR, una entrada por cada sesión en la que se toque un panel, aunque no salga bien. **Sin ID de editor, identificadores de bloque, datos fiscales ni de pago.**

- **Quién** y **fecha**.
- **Dominio:** cuál se conectó en Vercel y cuál es el principal.
- **AdSense:** que se creó la cuenta (no el titular ni sus datos), que el sitio se dio de alta, el método de verificación y el estado (en revisión, aprobado o rechazado, con el motivo).
- **Bloques:** que se crearon `Lateral izquierda` y `Lateral derecha`, adaptables.
- **Privacidad y mensajes:** que se publicó el mensaje, para qué regiones y con «No consentir» activado.
- **Anuncios automáticos:** que siguen desactivados.
- **Vercel:** qué variables se pusieron (solo los nombres) y en qué entorno (solo Production), y cuándo se redesplegó.
- **Comprobaciones:** el resultado del paso 9.
- **Si se usa `ADS_DISABLED`:** cuándo y por qué.

Después, actualiza la fila de Google AdSense en «Entornos y servicios» de [ARQUITECTURA.md](../ARQUITECTURA.md) y el estado de la [0140](decisiones/0140-anuncios-laterales.md).

## Nota sobre `ads.txt` y las variables

`/ads.txt` sale en Production en cuanto `ADSENSE_CLIENT` es válida, aunque todavía no existan los bloques del paso 5 (`adsTxt` en [`lib/publicidad.mjs`](../lib/publicidad.mjs), cubierto por `tests/publicidad.test.mjs`). Así se puede verificar el sitio antes de crearlos. Mientras falten los bloques, las columnas siguen en modo simulado. `ADS_DISABLED` quita también `/ads.txt`. No inventes identificadores de bloque para adelantar pasos.

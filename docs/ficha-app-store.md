# Ficha de la App Store: qué poner en cada pantalla

Para rellenar App Store Connect de arriba abajo, copiando cada bloque entero. La versión en inglés está en el [apartado 9](#9-la-ficha-en-inglés). Versión 1.0: **solo España, gratis, sin compras y con «Continuar con Apple» encendido**.

**[S]** = supuesto o interpretación nuestra. Los nombres de los menús también lo son: sin cuenta no se ven en español, así que va al lado el nombre en inglés.

**Datos que solo tiene Luis.** Cámbialos antes de pegar:

- `[titular]`: tu nombre legal, igual que en la cuenta de Apple.
- `[dominio]` y `[correo de contacto]`: los que se compran en enero.
- `[teléfono]`: solo para que te llame quien revisa. No se publica.
- `[correo de revisión]` y `[código]`: los inventas tú (apartado 6). No los escribas en este repositorio.

> ## ⚠️ No contestes el cuestionario de bienes y servicios digitales
> Si sale «Bienes y servicios digitales» (*Digital Goods and Services*), **déjalo sin contestar y avisa**. La respuesta para la Unión Europea [queda fijada 12 meses](https://developer.apple.com/help/app-store-connect/manage-app-information/complete-the-digital-goods-and-services-questionnaire/) y condiciona cómo se cobrará Plus. Primero hay que decidir Plus.

## 1. Apps › + › Nueva app (*New App*)

| Campo | Qué poner |
|---|---|
| Plataformas | iOS |
| Nombre | El del apartado 2 |
| Idioma principal | Español (España) |
| ID del paquete (*Bundle ID*) | `gg.faraday.app` |
| SKU (código interno, no se ve ni se puede cambiar) | `faraday-gg-ios` |
| Acceso de usuarios | Acceso completo |

## 2. Información de la app (*App Information*)

**Nombre** (10/30 caracteres). Ya hay otras apps llamadas «Faraday». Si Apple dice que este nombre está cogido, para y avisa. Debajo del icono pondrá «Faraday».

```text
Faraday.gg
```

**Subtítulo** (26/30 caracteres). Es el lema del juego; lo eligió Luis el 30-12-2026.

```text
Ponle cifra a tu intuición
```

**Categoría principal:** Juegos (*Games*). Subcategorías: **Trivial** y **Puzles**. Nunca Casino. **Categoría secundaria:** Entretenimiento. [S]

**Derechos de contenido** (*Content Rights*): **Sí**, contiene contenido de terceros y **sí**, tienes los derechos. Son las fotos con licencia, con su autor y su fuente a la vista. La ropa y los personajes del avatar no cuentan: son creaciones propias ([decisión 0165](decisiones/0165-armario-sin-marcas.md)).

**Contrato de licencia** (*License Agreement*): deja el estándar de Apple. Es el que citan nuestros términos.

**Cifrado:** no debería preguntarlo, porque la app ya declara que solo usa el cifrado normal del sistema. Si pregunta, elige que no usa cifrado propio ni añadido. [S]

### Calificación por edad (*Age Rating*)

Resultado esperado: **13+**. Si sale otro, no sigas y avisa. No la subas a mano.

| Pregunta | Respuesta | Por qué |
|---|---|---|
| Controles parentales | No | No hay |
| Verificación de edad (*Age Assurance*) | No | Solo se informa de los 14 años; no se comprueba |
| Acceso web sin restricciones | No | No es un navegador |
| Contenido generado por usuarios | Sí | Preguntas de la comunidad, apodos y ligas |
| Red social | Sí [S] | Las preguntas de la comunidad se votan y las ven todos. Da 13+ |
| Red social desactivada para menores de 13 | No | La app no pide la edad a Apple |
| Mensajes y chat | Sí | Chat entre amigos y frases en los duelos |
| Ubicación compartida | No | No se usa |
| Publicidad | No | La app no lleva |
| Palabrotas o humor vulgar | Ninguno | No hay en el banco de preguntas |
| Terror | Ninguno | No hay |
| Alcohol, tabaco o drogas | **Infrecuente** | Algunas preguntas citan cerveza, vino o tabaco. Da 13+ |
| Citas y relaciones | No | No hay |
| Información médica o tratamientos | Ninguno | No da consejos |
| Salud o bienestar | No [S] | Hay datos curiosos, no recomendaciones |
| Temas maduros, sexo o desnudos (tres preguntas) | Ninguno | No hay |
| Violencia (tres preguntas) | Ninguno [S] | Solo se citan guerras históricas, sin escenas |
| Armas | **Infrecuente** [S] | Alguna pregunta histórica las cita |
| Juego con dinero | No | No hay |
| Azar simulado | Ninguno | La app no lleva apuestas |
| Concursos (*Contests*) | **Frecuente** | Apple incluye trivial y clasificaciones. Da 13+ |
| Cajas sorpresa (*Loot Boxes*) | No [S] | Apple las define como objetos al azar «para comprar». Los cofres solo se ganan o cuestan faradios, que no se venden. Se explica en las notas |
| Creada para niños (*Made for Kids*) | No | No es de la categoría Niños |

La revisión del banco fue por palabras, no pregunta a pregunta. Definiciones: [ayuda de Apple](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/).

## 3. Privacidad de la app (*App Privacy*)

**URL de la política de privacidad:**

```text
https://[dominio]/legal/privacidad.html
```

A «¿Recopiláis datos?», responde **Sí**. Marca solo estos cinco. En todos: finalidad **Funcionalidad de la app**, vinculado a la identidad **Sí**, rastreo **No**.

| Grupo | Tipo de dato | Qué es en Faraday |
|---|---|---|
| Datos de contacto | Dirección de correo electrónico | El correo de la cuenta |
| Contenido del usuario | Correos electrónicos o mensajes de texto | El chat entre amigos |
| Contenido del usuario | Actividad en juegos | Partidas, objetos y avatar |
| Contenido del usuario | Otro contenido del usuario | Preguntas propuestas, nombres de liga y denuncias |
| Identificadores | ID de usuario | El identificador de jugador y el apodo |

No marques «Nombre»: no se pide el real. Entrar con Apple no añade nada. Si una versión futura trae avisos de amigos, se añade «ID del dispositivo».

## 4. Precio y disponibilidad (*Pricing and Availability*)

- **Precio:** 0,00 € (gratis).
- **Países:** solo **España**. Evita por ahora la verificación de edad de Brasil y de varios estados de EE. UU., y las licencias de juego de China y Vietnam.
- **Mac con Apple Silicon y Apple Vision Pro:** desmarca los dos. No se ha probado ahí. [S]
- **Comerciante en la UE** (Ley de Servicios Digitales, *DSA*): marca **«No soy comerciante»** mientras la app sea gratis y sin anuncios ni ventas (decisión de Luis, 30-12-2026). Es una declaración legal tuya: **confírmala con tu asesor antes de declararlo**, y más si la web ya cobra o lleva anuncios reales. **Cámbiala al empezar a cobrar.** Ser comerciante publica tu dirección, teléfono y correo. [Criterios de Apple](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/).

## 5. La página de la versión, «1.0.0 Preparar para el envío»

**Capturas de pantalla:** las ocho, en orden, en el hueco del iPhone más grande (1320 × 2868).

**Texto promocional** (147/170 caracteres). Es lo único de aquí que se cambia sin subir otra versión.

```text
Tres preguntas nuevas cada día y una sola regla: gana quien más se acerca. Reta a tus amigos, dibuja gráficas reales y viaja a fotos de otra época.
```

**Descripción** (1.805/4.000 caracteres). No dice que las preguntas más votadas salgan en el reto porque hoy no salen ([mejoras](mejoras/README.md#antes-de-publicar-la-app)).

```text
¿Cuántas hormigas pesan lo mismo que tú? ¿Cuánto mide una torre que has visto mil veces? No hace falta saberlo. Hace falta acercarse.

Faraday.gg es un juego de calcular a ojo. Te hacemos una pregunta, tú escribes una cifra y ves cuánto te has acercado. Aquí nadie se sabe la respuesta exacta, y ahí está la gracia: piensas, comparas, dudas entre miles y millones, y te lanzas.

EL RETO DIARIO
Tres preguntas nuevas cada día, las mismas para todos. Tienes 90 segundos para cada una, una calculadora y una pista si te atascas. Al final ves la respuesta, de dónde sale y cómo te ha ido. Comparte tu resultado y a ver quién lo mejora.

DUELOS
Juega contra uno o dos rivales. Quien más se acerca le quita vida al otro. Manda un enlace a un amigo, busca rival o practica con Faraday-bot.

TRAZA LA TENDENCIA
Ves la mitad de una gráfica real. Dibuja con el dedo cómo siguió y descubre lo que pasó después.

ASCENSIÓN
Te damos una categoría y tú, una respuesta. Cuanto más rara sea, más alto subes. Lo primero que se te ocurre sube poco.

ARCHIVO VIVO
Entra en una foto antigua, mira a tu alrededor y adivina el año antes de que acabe el tiempo.

CON TUS AMIGOS
Monta una liga con tu grupo: cada semana gana quien más se acerca. Chatea con tus amigos y rétalos cuando quieras.

TUS PREGUNTAS
Propón una pregunta y vota las de los demás.

TU PERSONAJE
Juega para subir de nivel, cumplir misiones y conseguir medallas, y viste a tu personaje a tu manera.

Puedes jugar sin crear una cuenta. Si la creas, tu progreso se guarda y te espera en cualquier dispositivo. Y si te quedas sin conexión, el reto de hoy se puede jugar igual.

Faraday lleva el nombre de Michael Faraday, que sabía pocas matemáticas y aun así cambió la electricidad. Lo suyo era imaginarse la respuesta y luego comprobarla. Aquí se juega a eso.
```

**Palabras clave** (100/100 bytes). Sin tildes, porque gastan el doble, y sin repetir las del nombre ni el subtítulo. «Adivina» y «amigos» van aquí porque el subtítulo no las dice; «cifra» ya está en él.

```text
adivina,preguntas,quiz,trivia,duelo,amigos,calcular,numeros,curiosidades,cultura,general,reto,diario
```

**URL de asistencia** (*Support URL*):

```text
https://[dominio]/legal/ayuda.html
```

**URL de marketing** (opcional): la portada del juego.

```text
https://[dominio]
```

**Condiciones de uso:** no tienen casilla. Están en `https://[dominio]/legal/terminos.html` y dentro de la app.

Abre las cuatro direcciones en una ventana privada antes de enviar. Tienen que enseñar tu nombre, tu NIF, tu dirección y el correo. Si falta un dato en Vercel, la página sale sin él y no avisa.

**Versión:** `1.0.0`. **Copyright** (pon el año en que se publique):

```text
2027 [titular]
```

**Compilación** (*Build*): elige la última subida a TestFlight.

**Novedades** no sale en la primera versión.

## 6. Información para la revisión (*App Review Information*)

### La cuenta de revisión

Quien revisa no puede leer nuestro correo, así que entra con un código fijo. En Vercel › Settings › Environment Variables, solo en **Production**, crea estas tres:

| Variable | Qué vale |
|---|---|
| `REVIEW_EMAIL` | Una dirección del dominio nuevo que no use nadie. No se le envía nada |
| `REVIEW_CODE` | De 8 a 10 cifras, solo números y difícil de adivinar |
| `REVIEW_PASSWORD` | 12 caracteres o más. Es interna: **no se le da a Apple** |

1. Vuelve a desplegar producción. Si falta una o no cumple, la cuenta queda apagada.
2. Entra con ella desde la app. La cuenta se crea sola la primera vez.
3. Juega algo y hazla amiga de otra cuenta tuya, para que se vea el chat con un mensaje. [S]
4. Compruébala el día del envío. Con diez códigos mal puestos se bloquea 15 minutos.
5. **Quítala cuando la app esté aprobada**: borra las tres variables y vuelve a desplegar. Ponla otra vez antes de enviar cada versión.

### Los campos

- **Es necesario iniciar sesión** (*Sign-in required*): marcado. **Usuario:** `[correo de revisión]`. **Contraseña:** `[código]`, no `REVIEW_PASSWORD`.
- **Contacto:** `[titular]`, `[teléfono]` con +34 y `[correo de contacto]`.

**Notas** (2.670/4.000 bytes, con los corchetes sin rellenar). Pega el bloque en inglés. Es uno solo para todos los idiomas, y nombra los botones como salen en inglés.

```text
Faraday.gg is a number-estimation game in Spanish and English. Players get a question, type a number and score by how close they are. There are three new questions a day, plus duels, chart drawing, word categories and historical photos.

LANGUAGE
The app opens in Spanish. To use it in English: home screen > scroll to the bottom > "English". The buttons below are named as in English.

NO ACCOUNT NEEDED
You can play right away without signing in. An account is needed for friends, chat, and proposing or voting on community questions.

HOW TO SIGN IN
Tap the menu (top left) > "Sign in or sign up". Then either:
- Tap "Continue with Apple", or
- Type [correo de revisión], tap "Send me a code" and enter the fixed code [código]. No email is sent for this review account.

DUELS WITHOUT ANOTHER PLAYER
"Duels" > "Practice" starts a match against our bot.

DELETE ACCOUNT
Menu > tap your email > "Delete my account" > "Delete forever". If you signed in with Apple, we also revoke the Apple token. Without an account: menu > "Sign in or sign up" > "Delete my data".

USER-GENERATED CONTENT
A filter hides common insults and players accept the rules before writing. Free-text chat exists only between accepted friends. In duels the app only sends preset phrases and reactions.
- Friend chat: tap a message > "Report". "Block friend" is below the chat.
- Duels: open the chat > "Report" or "Block".
- Leagues: "Report a name", below the ranking.
- Community questions: "Report" on each question (signed in).
We review every report within 24 hours. Contact details are in "Help", at the bottom of the home screen.

VIRTUAL ITEMS
The app has no purchases and no ads. The in-game currency ("farads") is earned by playing. It cannot be bought with money, cashed out or used outside the game. Chests are earned by playing or cost farads, never money, so we answered "No" to loot boxes. Their odds are shown anyway: menu > "Avatar, missions, and medals" > "Chests" > "Odds".
Some extra games and hints show a 15 or 60 second countdown. It is a waiting time, not an ad.
The market and trades open at level 10.
All clothing brands and characters in the avatar wardrobe are fictional and made by us. Real brands appear only as facts in questions.

AI
Proposed community questions are reviewed by OpenAI. We ask for consent with a checkbox first and send only the question, its unit and its note.

BUILT FOR IPHONE
Haptic feedback; an optional daily reminder scheduled on the device (menu > "Notifications"); the native share sheet with an image of your result; Sign in with Apple; and offline play: today's challenge can be played without a connection and is sent when it returns.
```

**Traducción, para que sepas qué dice (no se pega):**

> Juego de estimar cifras, en español y en inglés: tres preguntas nuevas al día, duelos, gráficas, categorías y fotos históricas.
>
> **Idioma:** arranca en español; el inglés se elige al final de la portada, y los botones de estas notas van con su nombre en inglés.
>
> **Sin cuenta** se juega; hace falta para los amigos, el chat y proponer o votar preguntas. **Entrar:** menú (arriba a la izquierda) › «Entrar o crear cuenta», con Apple o con el correo de revisión y su código fijo; no se envía ningún correo. **Duelos sin rival:** «Duelos» › «Práctica», contra el bot.
>
> **Borrar la cuenta:** menú › tu correo › «Borrar mi cuenta» › «Borrar para siempre»; también se retira el permiso de Apple. Sin cuenta: «Entrar o crear cuenta» › «Borrar mis datos».
>
> **Contenido de usuarios:** hay filtro de insultos y normas que se aceptan antes de escribir. Texto libre, solo entre amigos aceptados; en los duelos, frases hechas y reacciones. Se explica dónde denunciar y bloquear en cada sitio, que miramos cada denuncia en 24 horas y que el contacto está en «Ayuda», al final de la portada.
>
> **Objetos virtuales:** sin compras ni anuncios. Los faradios se ganan jugando y no se compran ni se cobran. Los cofres se ganan o cuestan faradios, nunca dinero; por eso el «No» a las cajas sorpresa. Sus probabilidades se ven en menú › «Avatar, misiones y medallas» › «Cofres» › «Probabilidades». La cuenta atrás de 15 o 60 segundos es una espera, no un anuncio. El mercado se abre en el nivel 10. Las marcas de ropa y los personajes del avatar son inventados; las marcas reales solo se citan como dato en las preguntas.
>
> **IA:** OpenAI revisa las preguntas propuestas, con permiso previo, y solo recibe la pregunta, la unidad y la aclaración.
>
> **Propio del iPhone:** vibración, recordatorio diario opcional, compartir con la hoja del sistema, entrar con Apple y el reto de hoy sin conexión.

**Publicación de la versión** (*App Store Version Release*): **manual**, para elegir tú el momento.

## 7. Antes de pulsar «Enviar a revisión»

- «Continuar con Apple» sale en la app y funciona. Si no, no la envíes: las notas lo mencionan.
- Un correo ajeno al equipo recibe su código al crear una cuenta.
- `OPENAI_API_KEY` está puesta en Vercel. Las notas dicen que OpenAI revisa las preguntas propuestas: sin la clave no es verdad, y hay que quitar esa frase.
- Las denuncias llegan por correo a los responsables: prometemos mirarlas en 24 horas.
- No queda ningún `[corchete]` en lo que has pegado.

## 8. Si una versión futura lleva Plus

Cambian la descripción, las notas, la privacidad (se añade «Historial de compras»), los textos legales, la declaración de comerciante y el cuestionario de bienes digitales. No adelantes nada de esto en la 1.0. Los pasos están en [plus-iphone.md](plus-iphone.md).

## 9. La ficha en inglés

La app lleva los dos idiomas y arranca en español. La ficha en inglés la ven quienes tienen el iPhone en inglés.

**Dónde se añade:** en la página de la versión, el menú de idioma de arriba a la derecha (pone «Español (España)») › **English (U.K.)**. Es el inglés que [Apple enseña en la tienda de España](https://developer.apple.com/help/app-store-connect/reference/app-information/app-store-localizations/); el de Estados Unidos no saldría. El nombre, el subtítulo y la dirección de privacidad se ponen en **Información de la app**, con el mismo menú. El idioma principal sigue siendo Español (España). [S]

**Capturas:** si no se suben otras, salen las españolas. Convienen las mismas ocho con la app en inglés. Aún no están hechas.

**Nombre** (10/30) y **subtítulo** (30/30, justo):

```text
Faraday.gg
```

```text
Put a number on your intuition
```

**Texto promocional** (152/170 caracteres):

```text
Three new questions every day and one rule: whoever gets closest wins. Challenge your friends, draw real charts and step inside photos from another era.
```

**Descripción** (1.927/4.000 caracteres). El último párrafo dice cómo pasar la app al inglés.

```text
How many ants weigh as much as you? How tall is a tower you've seen a thousand times? You don't have to know. You have to get close.

Faraday.gg is a game about making good guesses. We ask a question, you type a number and see how close you got. Nobody knows the exact answer, and that's the fun: you think, compare, hesitate between thousands and millions, and go for it.

DAILY CHALLENGE
Three new questions every day, the same for everyone. You get 90 seconds for each, a calculator, and a hint if you're stuck. At the end you see the answer, where it comes from and how you did. Share your result and see who can beat it.

DUELS
Play against one or two opponents. Whoever gets closer takes health from the other. Send a friend a link, find an opponent or practice with Faraday-bot.

TRACE THE TREND
You see half of a real chart. Draw what happened next with your finger, then find out what really did.

ASCENT
We give you a category and you give us an answer. The rarer it is, the higher you climb. The first thing that comes to mind won't take you far.

LIVING ARCHIVE
Step inside an old photo, look around and guess the year before time runs out.

WITH YOUR FRIENDS
Start a league with your group: every week, whoever gets closest wins. Chat with your friends and challenge them whenever you like.

YOUR QUESTIONS
Submit a question and vote on everyone else's.

YOUR CHARACTER
Play to level up, complete missions and earn medals, and dress your character your way.

You can play without an account. If you create one, your progress is saved and waiting for you on any device. And if you lose your connection, you can still play today's challenge.

Faraday is named after Michael Faraday, who knew little math and still changed electricity. His thing was imagining the answer and then checking it. That's the game.

The app opens in Spanish. To switch to English, scroll to the bottom of the home screen and tap "English".
```

**Palabras clave** (97/100 bytes):

```text
estimate,guess,trivia,quiz,duel,friends,daily,challenge,facts,brain,math,questions,puzzle,general
```

**Novedades** (152/4.000 caracteres). No sale en la primera versión: solo si el inglés llega en una actualización.

```text
You can now play in English. Scroll to the bottom of the home screen and tap "English". Questions, duels, charts and notifications will switch with you.
```

**Direcciones:** privacidad, `https://[dominio]/legal/en/privacidad.html`; asistencia, `https://[dominio]/legal/en/ayuda.html`; marketing, `https://[dominio]/?idioma=en`.

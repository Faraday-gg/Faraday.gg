# Social

Todo lo que se hace con otras personas fuera de una partida: amigos, ligas, Circuito, preguntas de la comunidad, la plaza y las denuncias.

## Archivos

| Parte | Navegador | Servidor |
| --- | --- | --- |
| Amigos y chat | `dist/social.js`, `dist/amigos.css` | `lib/social.mjs`, `lib/social-store.mjs` (`/api/social`) |
| Ligas | `dist/ligas.js` | `lib/ligas.mjs` (`/api/liga`) |
| Circuito | `dist/circuito.js` | `lib/referidos.mjs` (`/api/referido`) |
| Comunidad | `dist/comunidad.js` | `lib/comunidad.mjs` (`/api/comunidad`) |
| Plaza | `dist/lobby.js`, `dist/lobby-world.js`, `dist/chat-dock.js` | `lib/lobby.mjs`, `lib/lobby-store.mjs` (`/api/lobby`) |
| Denuncias | `dist/moderacion.js` | `lib/moderacion.mjs`, `lib/moderacion-store.mjs`, `lib/panel-denuncias.mjs`, `lib/palabras.mjs` |

La voz y el chat de una partida están en [duelos](duelos.md). Los avisos push, en [avisos](../avisos.md).

## Amigos

Hace falta cuenta. Se hacen por enlace o buscando el nombre de usuario.

- Buscar devuelve hasta ocho apodos y un identificador de búsqueda. Pedir amistad crea una **solicitud** que no da acceso a nada hasta que se acepta. Cada persona puede tener 30 enviadas sin respuesta.
- La lista se ve en la portada, en el menú y en el cajón, separada en «En línea» y «Desconectados», con el personaje de cada uno. Cada persona decide si comparte su actividad.
- El chat guarda los últimos 60 mensajes de cada amistad.
- «Retar» crea un duelo y manda su código por el chat. Dura 10 minutos y solo se ofrece mientras el duelo siga esperando rival.

**No se puede romper:** la búsqueda nunca devuelve el enlace de invitación, porque haría amigos sin que el otro acepte. El aviso de un reto no sale en mitad de una partida.

## Ligas

Grupos de hasta 15 personas con una clasificación de lunes a domingo (hora de Madrid). Cada jugador puede estar en diez. Se entra con `?liga=CÓDIGO`.

- La nota es la media de los días de la semana, desde que se creó la liga. Cada día aporta la distancia media de su reto, **jugado ese mismo día**, que calcula el servidor. El archivo no cuenta, y hoy solo entra si ya se ha jugado.
- Un día cerrado sin jugar vale como la peor distancia de la liga ese día y, como poco, 10×.
- Al abrir el juego en una semana nueva sale el resumen de la anterior.

## Circuito de amigos

Quien invita y quien es invitado ganan. Todos los enlaces que se comparten llevan `?de=CÓDIGO`: los pone `Circuito.link(url)`.

- **Vínculo:** solo con jugadores nuevos, sin respuestas guardadas.
- **Conexión:** cuando el invitado tiene cuenta y ha jugado el reto del día en tres días distintos de sus primeros 14. Quien juega sin cuenta se conecta al crearla, con los días que ya llevaba.
- **Invitado:** un cofre Rayo y la gorra Enchufe al completar su primer reto del día, y 150 ≈ al conectarse.
- **Quien invita:** un cofre Rayo por conexión hasta la décima; después, 50 ≈, con un máximo de 20 al mes. Además, piezas propias en 1, 5 y 10 conexiones y un cofre Tormenta en la tercera.
- **Corriente compartida:** 30 días con +15 de batería para los dos cada día que juegan ambos, solo con amigos con cuenta y cinco al día como mucho.

**No se puede romper:** los topes y la cuenta obligatoria frenan a quien inventa jugadores ([0157](../decisiones/0157-freno-a-las-cuentas-en-serie.md)). Con cuenta, los premios los reparte el servidor y el navegador no suma nada por su lado.

## Preguntas de la comunidad

Con cuenta, se proponen preguntas (50 ≈, tres por ronda) y se votan las de los demás (10 ≈ por voto). Las tres más votadas forman el reto del lunes ([0172](../decisiones/0172-lunes-de-la-comunidad-de-verdad.md)), con el nombre y el avatar de su autor, que gana 200 ≈.

- La ronda de un lunes se propone y vota del domingo de ocho días antes al sábado de dos días antes.
- El título se guarda como pregunta, con «¿» y «?». Si quien la propone juega en inglés, solo con «?».
- El domingo, víspera del lunes, `communityDay` mira las seis más votadas de la ronda (con un voto al menos; las que tienen denuncias por revisar no salen) y toma las tres primeras válidas. **Sustituyen al reto escrito a mano si nadie lo ha respondido.** Con una o dos, se completa con ese reto o, si no lo hay, con la jornada generada; sin ninguna, el lunes se queda como estaba.
- Solo se descarta la que no tiene una cifra fiable, y sin una búsqueda terminada no hay cifra. Si falla OpenAI o una fuente, la propuesta sigue abierta y se reintenta ese domingo; desde las 16:00 de Madrid se guarda lo que haya.
- `save_generated_day` guarda, marca y paga de una vez; si una elegida cambia mientras tanto, se vuelve a elegir. Un apodo retirado después cambia también en el reto, y una cuenta borrada pierde la autoría.
- Si un lunes pasa sin jornada de la comunidad, sus propuestas con votos pasan a la ronda abierta (`community_carry`).
- Cada ronda admite 300 preguntas. Mandar dos veces la misma cobra una.
- **En pausa si no puede salir.** Sin `OPENAI_API_KEY`, `CRON_SECRET` o la función `save_generated_day`, `ronda` responde `open: false`, y proponer y votar, 503 sin cobrar. El servidor lo vuelve a mirar cada cinco minutos, y siempre antes de cobrar una propuesta o un voto.
- Al proponer, OpenAI filtra la pregunta. Sin el permiso de la persona (`openai: true`), el servidor responde 400 y no envía nada.
- Las propuestas que no salen no devuelven los faradios, a propósito.
- Lo escrito en una propuesta se guarda como borrador en el navegador y se borra al enviarla.

## Plaza (lobby) y su chat

**Retirada de la portada.** `lobby.js` y `lobby-world.js` están en el repositorio, pero `dist/index.html` no los carga. `chat-dock.js` sí se carga, pero recibe los mensajes de la plaza y sin ella no tiene ninguno. La ruta `/api/lobby` sigue viva.

Si se vuelve a encender: reparte a los jugadores en salas de 20, funciona con cuenta y sin ella, y no hay ninguna fila compartida, para que los pulsos no compitan. El navegador manda uno cada 1,5 s con actividad, 6 s en reposo y 8 s dentro de un juego. Las medidas de la sala están repetidas en `lib/lobby.mjs` y `dist/lobby-world.js` y deben coincidir. Antes de encenderla, mira sus pendientes en [mejoras](../mejoras/README.md).

## Denunciar, bloquear y filtrar

Vale para la web y la app. Apple lo exige.

- Todas las pantallas abren el mismo diálogo (`Moderation.report`, `Moderation.tools`). Una pantalla nueva que enseñe algo escrito por otro jugador tiene que llevarlo.
- **El texto denunciado lo copia el servidor;** nunca lo manda quien denuncia. Quien es denunciado no sabe quién fue.
- Bloquear quita emparejamientos, chats y amistad. A la persona bloqueada no se le dice.
- Tres denuncias de cuentas distintas ocultan una pregunta de la comunidad (mira las 1000 abiertas más recientes). Lo demás lo resuelve una persona en `/api/denuncias`.
- **Para entrar en `/api/denuncias`** hace falta la web, un correo confirmado que esté en `MODERATION_EMAILS` y **haber entrado con el código del correo**: con Google, Discord o Apple no abre. La cuenta de revisión de Apple nunca entra.
- **Prometemos revisar cada denuncia en 24 horas.** Alguien tiene que mirarlas a diario.
- El filtro tapa un apodo con asteriscos, pero nunca lo rechaza. Todo texto de un jugador se limpia con `cleanText` (`lib/palabras.mjs`) y se pinta como texto, nunca como HTML.

## Borrar la cuenta

`lib/borrado.mjs` (`POST /api/auth/borrar`). Es inmediato y no tiene vuelta atrás. Lo propio desaparece; lo compartido (respuestas, duelos, mercado) se queda con un alias.

- **El orden:** se guarda la huella de una sanción, se sale de las partidas abiertas, se cancela la suscripción de Stripe, se borran los datos (`account_erase`) y se cierra la cuenta.
- **Si hay una suscripción de Stripe en vigor y no se puede cancelar, se para antes de borrar los datos:** nadie debe seguir pagando por una cuenta que no existe. Si no consta ninguna en vigor, se borra y queda un aviso en el registro. La de Apple no se puede cancelar desde el servidor: se avisa y se enlaza a sus ajustes.
- Si falla el último paso, los datos ya no están y la cuenta sigue abierta: al jugador se le pide que pulse otra vez.
- **Una tabla nueva con datos de jugadores se añade a `account_erase`.** Si no, borrar la cuenta deja restos.
- Una sanción sobrevive al borrado con una huella del correo hasta su fecha de fin.

## Cómo se prueba

`social`, `ligas`, `referidos`, `circuito-servidor`, `comunidad`, `lunes-comunidad`, `lobby`, `chat-dock`, `moderacion`, `panel-denuncias`, `nombres`, `borrar-cuenta`, `avisos` y `avisos-push` (`node tests/<nombre>.test.mjs`).

En local no hay cuentas sin Supabase: amigos se prueba con sus pruebas y la comunidad, además, con `node scripts/comunidad-demo.mjs`: en marcha en el puerto 4650, en pausa en el 4651, y en los dos el reto de hoy con preguntas de la comunidad. Las ligas funcionan sin cuenta: crea una y ábrela en otro navegador.

Por qué es así: [decisiones](../decisiones/README.md), temas `social` y `cuentas` (denuncias y borrado).

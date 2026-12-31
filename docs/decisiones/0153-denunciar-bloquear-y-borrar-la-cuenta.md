# 0153. Denunciar, bloquear y borrar la cuenta

- **Estado:** vigente
- **Fecha:** 2026-12-29
- **Quién:** Luis, con Claude Code
- **Tema:** cuentas
- **Nota:** La página de denuncias y el correo a los responsables están hechos y sin encender: falta `MODERATION_EMAILS`.
- **Relación:** la necesita la [0152](0152-aplicacion-de-iphone.md); responde a la mejora «Moderación del chat público del lobby» de la [0128](0128-chat-del-lobby-en-todos-los-juegos.md)

## Contexto

Apple exige a toda app con contenido de los jugadores un filtro, un modo de denunciar, otro de bloquear y un contacto (norma 1.2), y a toda app con cuentas, poder borrarla desde dentro (5.1.1). El RGPD pide lo mismo para la web, que no tenía ninguna de las dos cosas.

## Decisión

- **Vale para la web y para la app.** Denunciar y bloquear están en los chats, en los apodos, en los nombres de liga y en las preguntas de la comunidad (`lib/moderacion.mjs`, `dist/moderacion.js`). En el chat con un amigo, tocando el mensaje o con «Denunciar» debajo del chat; en un duelo de tres se pregunta a cuál de los dos; una solicitud de amistad también se puede denunciar o bloquear antes de contestarla.
- **También donde solo se lee un apodo:** vitrinas, búsqueda de amigos y solicitudes enviadas, intercambios, Circuito, clasificación de la cumbre, la pregunta del día de la comunidad y la invitación a una liga (ahí solo denunciar: desde fuera no se sabe quién la creó). Son los mismos dos botones en todas (`Moderation.tools`). En el Salón, las mesas solo enseñan a los amigos, que se denuncian en «Amigos» o en su chat.
- **Con quien hay un bloqueo no se ve** su vitrina. Solo quien bloquea deja de ver los intercambios ya cerrados con la otra persona (los abiertos le siguen saliendo, para poder cancelarlos) y la ve como «Jugador bloqueado» en el Circuito y la cumbre; a la persona bloqueada no se le dice nada: ahí le sale «Jugador», su lista de intercambios no cambia y, si escribe el código de uno en el que no estaba, se le contesta que ya no está abierto sin tocar la sala. En una liga compartida sigue en la clasificación.
- **Filtro** (`lib/palabras.mjs`): insultos, odio, sexo y amenazas en español e inglés. En los textos largos, palabras enteras y unas pocas frases; en apodos y nombres de liga, además, letras separadas, cifras por letras y algunas palabras dentro de otras. Un apodo se tapa con asteriscos, nunca se rechaza: quien tenga un apodo que no pasa sigue jugando y los demás lo ven tapado desde la siguiente vez que lo manda.
- **El texto denunciado lo copia el servidor,** nunca lo manda quien denuncia. Quien es denunciado no sabe quién lo hizo.
- **Bloquear** quita los emparejamientos, los chats y la amistad entre los dos. Dentro de un duelo de dos cierra también las frases, las reacciones, la voz y la revancha, y se le dice a quien bloquea; al otro solo le sale que el chat está cerrado. Se deshace en «Tu cuenta › Jugadores bloqueados». Al denunciar va marcado, menos con un amigo: ahí se dice que se borran la amistad y la conversación, y lo marca quien denuncia.
- **Tres denuncias de cuentas distintas ocultan una pregunta** de la comunidad hasta que se revisa. Al borrar la cuenta, sus denuncias quedan para revisar pero dejan de contar para esto, y sus votos en preguntas abiertas se restan. Nada más es automático: lo demás lo resuelve el responsable en la página privada `/api/denuncias` (`lib/panel-denuncias.mjs`, solo para los correos de `MODERATION_EMAILS`) o, si hace falta, desde el editor SQL con `report_resolve`. El nombre de una liga se retira, pero no se sanciona: no se sabe quién lo puso.
- **Prometemos revisar cada denuncia en 24 horas.** Es lo que pide Apple. Con `MODERATION_WEBHOOK_URL` llega un aviso a un canal, sin el texto ni los nombres. **Desde el 30-12-2026** lo principal es el correo a los responsables (`MODERATION_EMAILS`): uno enseguida, otro al acabar la hora si ha habido más y un repaso diario de las que sigan sin revisar ([cómo se pone](../plus-web.md#correo-de-las-denuncias)). El canal queda como opción.
- **Antes de escribir por primera vez** en un sitio que ven los demás se aceptan unas normas cortas.
- **Borrar la cuenta** es inmediato y no tiene vuelta atrás (`lib/borrado.mjs`). Está en «Tu cuenta» y en «Perfil › Tu cuenta». Lo que es solo del jugador desaparece; lo que comparte con otros (cifras de las medias, duelos, mercado) se queda con un alias al azar que no se guarda en ningún sitio. Antes se cierran sus páginas de pago abiertas y se cancela Stripe: si no se puede cancelar, no se borra nada. Quien juega sin cuenta puede borrar sus datos en la misma pantalla. Los demás dispositivos lo descubren al volver a abrir el juego: su sesión ya no vale y su jugador no es de ninguna cuenta (`player_taken`), así que se vacían, estrenan jugador y lo dicen.
- **Borrar la cuenta no quita una sanción.** Si está sancionada al borrarse, se guarda una huella de su correo (un HMAC que no deja leerlo; los alias con «+» y los puntos de Gmail cuentan como el mismo) hasta que acabe la sanción, y la cuenta nueva con ese correo la recibe hasta la misma fecha. Se dice en la pantalla de borrar y en la política de privacidad. Si no se puede guardar, no se borra nada; si no se puede mirar al entrar, se entra igual y se mira en la siguiente visita.
- **Las preguntas propuestas pasan por OpenAI solo con permiso,** que se pide con una casilla.

## Alternativas consideradas

- **Un correo para pedir el borrado.** Apple no lo admite y alguien tendría que hacerlo a mano.
- **Borrar también las respuestas.** Cambiaría las medias y los duelos de los demás.
- **Moderar los mensajes con OpenAI.** Cuesta dinero y retrasa el chat. Se puede añadir si hay abusos.

## Consecuencias

- **Primero las migraciones, luego el código.** Sin ellas, denunciar y borrar responden 503 y avisan; el resto del juego sigue igual.
- Alguien tiene que mirar las denuncias a diario mientras haya chat.
- Una tabla nueva con datos del jugador tiene que añadirse a `account_erase`.

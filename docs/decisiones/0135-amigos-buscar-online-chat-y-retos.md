# 0135. Amigos: buscar por nombre de usuario, personaje a la vista, chat y retos

- **Estado:** implementada (migración `20261201120000_amigos_solicitudes` aplicada el 2026-12-01)
- **Fecha:** 2026-12-01
- **Quién:** Luis, con Claude Code

## Contexto

En el cajón «Amigos y ligas» solo se podía hacer amigos con el enlace de amistad o desde el lobby. Luis pidió:

- poder **buscar por nombre de usuario**;
- que en «Con amigos» (en la portada y desde cualquier sitio) se vea **quién está en línea**;
- **quitar el botón de amigos de la cabecera** (arriba a la derecha), porque ya está en «Con amigos»;
- que se vea **el personaje de cada amigo**;
- **chat entre amigos** y poder **retar o invitar a una partida** directamente.

## Decisión

### Buscar por nombre de usuario y solicitudes

- Nueva acción `buscar` en `/api/social`: apodos que contienen lo buscado (mínimo dos letras, sin distinguir mayúsculas), hasta 8, sin uno mismo ni las amistades bloqueadas. Cada resultado dice si ya sois amigos o si hay una solicitud enviada o recibida.
- Cada resultado lleva un **identificador de búsqueda** (`token`, un resumen SHA-256 del jugador y el ámbito): no es su invitación (que haría amigos al instante) ni su hash. Para pedir amistad (`solicitar`) se manda el apodo y ese identificador, y el servidor vuelve a buscar.
- La amistad pedida así es una **solicitud**: una fila de `social_contacts` con `requested_by` (quien la pidió). No cuenta como amistad (ni chat, ni lista, ni lobby) hasta que el otro la acepta (`aceptar`, que pone `requested_by` a null). `rechazar` borra la fila (sirve también para cancelar la propia). Si los dos se la piden, la segunda acepta la primera; si uno abre el enlace del otro, también.
- Como mucho 30 solicitudes sin responder por jugador.
- Migración `20261201120000_amigos_solicitudes`: añade `requested_by` y da permiso de borrado a `service_role`. Mientras no esté aplicada, la lista funciona como antes y `solicitar` responde que aún no está disponible.

### Personaje, en línea y novedades

- Cada amigo se ve con su **personaje de cuerpo entero** (no solo la cara) en el cajón, en la portada y en la cabecera del chat.
- «Con amigos» de la portada sigue separada en «En línea» y «Desconectados», y ahora avisa de solicitudes recibidas, retos pendientes y mensajes nuevos. En el móvil, la tira enseña primero a los amigos y después los avisos.
- La entrada «Amigos y ligas» del **menú** (que se abre desde cualquier pantalla) dice cuántos amigos hay en línea y cuántas novedades, con un punto rojo.
- Los mensajes no leídos se calculan en el navegador: `amigos` devuelve la fecha del último mensaje del amigo (`last`) y el navegador recuerda hasta dónde se ha leído cada chat (`localStorage`, `faraday:amigos-leido`).

### Retar e invitar

- Botón **Retar** en cada amigo y en el chat: se elige el juego (los de `Duel.GAMES`), se crea el duelo con `Duel.create` (si ya se esperaba un duelo igual, se reutiliza su código: así sirve para invitar a la partida que ya tienes abierta) y se manda el código por el chat con la acción nueva `retar`.
- El reto es un mensaje más de la conversación (`kind: 'reto'`, juego y código). Dura 10 minutos. Quien lo recibe lo ve resaltado en la lista, en la portada y en el chat, con **Aceptar reto**, que entra con `Duel.join`. Además sale un aviso abajo con «Aceptar» (en la portada y en el resumen de una partida; nunca en mitad de una, tampoco entre pregunta y pregunta, ni con otra pantalla encima; en la sala de duelos y al acabar uno sale arriba, para no tapar los botones), y el botón «Amigos» y el del menú llevan un punto rojo.
- El reto solo se ofrece mientras su duelo siga esperando rival: cancelado o jugado, `amigos` deja de mandarlo y en el chat sale «Reto cerrado». Antes de entrar se pregunta otra vez (acción `reto`), y si ya no vale sale un mensaje corto sin cambiar de pantalla. Si mientras se pregunta (red lenta) se ha empezado una partida, el duelo no se abre encima: el aviso vuelve al salir. El aviso apartado con la X (o ya aceptado) no vuelve al recargar: se guarda en el aparato lo que dura el reto (`localStorage`, `faraday:retos-apartados`).
- Si el reto no se puede enviar, el duelo creado se cancela.

### Cabecera

- Se quita el botón de personas de la cabecera de la portada. Se llega a amigos desde «Con amigos» y desde el menú.

## Alternativas descartadas

- **Usar las señales del lobby para las solicitudes:** caducan a los 10 minutos y solo llegan a quien está en el lobby.
- **Añadir amigos directamente al buscarlos, sin solicitud:** cualquiera podría meterse en la lista de otro.
- **Devolver el enlace de invitación en la búsqueda:** haría amigos sin que el otro aceptara.
- **Una tabla nueva para los retos:** el chat ya guarda los mensajes con control de versión; el reto cabe como un mensaje más.
- **Contar los mensajes no leídos en el servidor:** exige guardar por jugador hasta dónde ha leído; de momento basta con el navegador.

## Consecuencias

- El apodo del perfil de amigos pasa a ser buscable por cualquier jugador con perfil de amigos. Se avisa al activarlo.
- La lista de amigos lee también los mensajes de cada conversación (hasta 60 por amistad) para saber el último y los retos.
- La lista se refresca cada 24 s mientras el jugador esté activo, también dentro de los juegos, para que el menú esté al día.
- La migración `20261201120000_amigos_solicitudes` la aplicó Luis desde el editor SQL el 2026-12-01; desde entonces funcionan las solicitudes por nombre.

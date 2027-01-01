# Mejoras

Lo que hoy sigue sin arreglar en lo que ya existe, por orden. Una fila por problema. **Al resolverlo, se borra la fila.** Las propuestas nuevas van en [ideas](../ideas/README.md).

Guías que aún hacen falta: [vigilar los lunes de la comunidad y los retos de OpenAI](activar-jornada-diaria.md) y [datos de las preguntas por vigilar](auditoria-preguntas.md).

## Con fecha

| Qué | Por qué importa | Qué lo desbloquea |
| --- | --- | --- |
| Diez unidades de colección de prueba, antes del 1-2-2027 | Los números 1 a 5 de `voltio` y de `amperio` están en la cuenta de Luis y no los compró nadie. Para quitarlos se borran esas filas de `collectibles` y se pone `minted` a 0 en `edition_counters`, **solo si no se ha emitido ninguna más**. | Decide Luis, con la limpieza de datos de prueba |
| Foto del toro de Osborne, antes del 9-2-2027 | Sale ese día (`content/jornadas/2027-02-09.json`). La licencia cubre la foto, no la figura ni la marca, y Apple lo mira (norma 5.2). | Cambiar la foto |
| Temporada 3 del pase, antes del 29-3-2027 | La 2 acaba el 28 de marzo (`lib/pase.mjs`). Sin otra tabla, el pase desaparece de Misiones y solo queda el aviso para recoger lo ganado. | Diseñarla |
| Más retos, antes del 29-3-2027 | Los escritos a mano acaban el 28 de marzo. Desde el 29 los escribe OpenAI, [unos 15 $ al mes](activar-jornada-diaria.md#cuánto-cuesta) aunque no juegue nadie, y sin saldo la web se queda sin reto. | Escribir más, o meter saldo |
| LaLiga en Ascensión, julio de 2027 | La categoría `laliga-2026-27` es la de la temporada en curso: hay que cambiar ascensos y descensos cada verano. | Que acabe la temporada |

## Antes de vender Plus

| Qué | Por qué importa | Qué lo desbloquea |
| --- | --- | --- |
| Probar el cobro contra Stripe de verdad | Solo se ha probado con un Stripe de mentira. Faltan un alta, una renovación, un cobro fallido y una baja con sus tarjetas de prueba ([guía](../plus-web.md)). | La cuenta de Stripe |
| IVA y facturas de la suscripción | Los precios se crean con los impuestos incluidos, pero falta decidir cómo se declara el IVA y cómo se dan las facturas. | Luis, con su asesor |
| Revisar los cofres que se compran con faradios | El premio es al azar y juegan menores. **No vendas nunca faradios por dinero mientras existan** ([0027](../decisiones/0027-cofres.md), [0055](../decisiones/0055-tokenomics-suscripcion-y-mercado.md)): los convertiría en juego con dinero. Vigilar la ley española de menores en entornos digitales y la *Digital Fairness Act*. | Luis y Álvaro |
| Borrar la cuenta justo cuando se publica su pregunta | Si `account_erase` coincide con `save_generated_day`, sus votantes pueden recuperar lo pagado aunque la pregunta salga, o una de las dos se cancela y hay que repetirla. Nada queda a medias. | Que `account_erase` bloquee las propuestas antes de devolver votos: una migración |
| Retirar del todo una pregunta ya publicada | Una denuncia o un borrado de cuenta después de publicarse quita o cambia al autor, pero la pregunta sigue en el reto y en el archivo. | Decidir cómo se oculta sin cambiar notas ni clasificaciones |
| Edición numerada cobrada y no entregada | Si la base de datos cae justo entre cobrar y apuntar la unidad, el jugador paga y no la recibe (`comprar-edicion`, en `lib/comunidad.mjs`). Hace falta una función que haga las dos cosas a la vez. | Una migración |
| Una misión se da por recogida antes de pagarla | `mision`, en `lib/comunidad.mjs`, la apunta y paga después: si el servidor cae entre medias, se pierden sus faradios. El pase ya paga primero ([0158](../decisiones/0158-repetir-no-cobra-dos-veces.md)). | Hacer lo mismo aquí |
| Quien paga Plus podría ver columnas de anuncios | Si el servidor falla al mirar el plan, contesta «gratuito» (`lib/suscripcion.mjs`), y a los ocho segundos sin respuesta la web deja de esperar (`dist/progress.js`). | Distinguir «no tiene» de «no se sabe», antes de encender los anuncios |
| Elegir proveedor de anuncios para continuar | La espera de 15 y 60 segundos es una simulación ([0099](../decisiones/0099-anuncios-para-continuar.md)). El proveedor tiene que confirmar la recompensa. Falta también limpiar su historial guardado. | Dominio y una cuenta |

## Antes de publicar la app

| Qué | Por qué importa | Qué lo desbloquea |
| --- | --- | --- |
| Entrar con Google puede volver a la dirección antigua | No consta que se cambiara `Site URL` en Supabase. Si sigue la vieja, quien entra acaba en una web que no responde. También hay que ver que la app de Google no siga «En pruebas»: así solo entran las personas apuntadas a mano ([estado](../estado.md), [servicios](../servicios.md#supabase)). | Luis: entrar y mirarlo |
| El código por correo no llega a cualquiera | Supabase solo escribe a las direcciones del equipo. Faltan un correo propio y la plantilla con el código ([pasos](../publicar-app-iphone.md#1-dominio-y-correo)). | Dominio y Brevo |
| Datos del titular en los textos legales | Sin las variables `LEGAL_…`, las páginas no dicen quién está detrás. Lo piden la ley y Apple ([0164](../decisiones/0164-desistimiento-y-titular.md)). | Luis, en Vercel |
| Probar la app en un iPhone de verdad | Se ha visto en simuladores. Faltan el teclado, la vibración, el aviso diario, compartir, abrir un enlace, la isla y la fluidez del avatar. | Cuenta de Apple y TestFlight ([guía](../publicar-app-iphone.md)) |
| Memoria de la app en una sesión larga | En las pruebas con WebKit la página llegó a 1,1 GB y se cerró sola tres veces, sin causa conocida. Cuarenta duelos, Ascensiones y armarios seguidos no la hacen crecer. | Medirla con Xcode en un iPhone |
| Fijar por contenido el paquete de Swift de archivos | `@capacitor/filesystem` baja `ion-ios-filesystem` por etiqueta, y una etiqueta se puede mover. Hay que guardar `Package.resolved` y archivar con `-onlyUsePackageVersionsFromResolvedFile`. | Un Mac, por ejemplo el del ensayo de TestFlight |
| Los enlaces no abren la app | Un enlace de duelo, liga o amistad se abre en Safari aunque la app esté instalada. Faltan `applinks:` en `App.entitlements` y el archivo `apple-app-site-association` en la web. La app ya sabe qué hacer con el enlace. | Cuenta de Apple y dominio |
| Dos detalles de las capturas | El título de Ascensión queda sobre las nubes, y varias medallas seguidas tapan el perfil. | Un cambio pequeño |
| El inglés de la app, sin compilar | El paso del idioma a la parte nativa y sus diálogos en inglés se escribieron en Swift desde Windows, sin compilar ni probar. El permiso de fotos de `Info.plist` sigue solo en español ([idiomas](../modulos/idiomas.md)). | Un Mac: el ensayo de TestFlight |
| Ficha y capturas en inglés | El texto está en la [ficha](../ficha-app-store.md). Las capturas en inglés no están hechas y el idioma se añade a mano en App Store Connect. | Cuenta de Apple |

## Pruebas con cuentas, teléfonos y personas de verdad

| Qué | Qué falta por ver |
| --- | --- |
| Economía con cuenta | Cobrar un capítulo de la guía (apunte `guia` en `ledger`), comprar una edición, vender, pujar, encargar, intercambiar, enseñar la vitrina, reciclar, fundir y jugar una clasificatoria |
| Entre varias personas | Un duelo de tres, el Hold'em del Salón y ver los gestos, la ropa y los mensajes del otro |
| Teléfonos | Que Instagram reciba la tarjeta y que «Invitar a tu grupo» abra WhatsApp, en iPhone y Android. El armario y la guía en un móvil real, y la guía con lector de pantalla |
| Accesos | Entrar con Discord y con Twitch: solo se comprobó que redirigen bien |
| Voz de los duelos | Probarla con micrófonos y redes reales. No hay servidor TURN (`dist/voice.js`), así que en algunas redes no conectará, y la conexión directa enseña la IP al rival. Decide Luis si se limita a duelos con código o entre amigos ([0126](../decisiones/0126-voz-entre-preguntas-en-los-duelos.md)) |
| Sonidos (Luis) | Se hicieron sin poder oírlos: reto, medallas, duelos, cofres, «¡Casi casi!», «¡Ay!» y reacciones del avatar, monedas, ruleta del archivo y tragaperras. También la barra de volumen en un móvil |
| Gestos del avatar (Luis) | Verlos a velocidad real: se revisaron fotograma a fotograma |
| Fotos de la web | En noviembre había 13 rotas en cinco jornadas. Pasar `node scripts/comprobar-fotos.mjs` por la web publicada |
| El inglés | Lo han traducido y revisado modelos. Falta que alguien de habla inglesa juegue un rato y lo lea, y ver llegar en inglés un aviso del navegador y un correo de Plus de verdad |

## Cuando haya jugadores

| Qué | Por qué importa | Qué lo desbloquea |
| --- | --- | --- |
| Separar pruebas y producción en Supabase | Las vistas previas escriben en la base de datos de verdad ([0001](../decisiones/0001-supabase-un-solo-entorno.md)). | Plan de pago |
| Copias de seguridad y avisos de fallos | No hay ninguna copia automática ni nada que avise si el servidor falla. | Luis y Álvaro |
| Superar el tope diario de ganancias | `earn` mira lo ganado y luego paga: varios cobros a la vez pueden pasar de 400 ≈ ([0095](../decisiones/0095-plus-y-premios-de-traza.md)). | Una migración que compruebe y pague a la vez |
| Entrar a la vez en muchas salas de duelo | Con peticiones simultáneas y jugadores inventados se puede pasar del tope de cinco duelos. | Un candado en la base de datos |
| Relojes que solo lleva el navegador | En el reto diario y en Traza individual, el servidor no sabe cuándo empezó cada ronda: quien modifique el cliente tiene tiempo ilimitado. En los duelos sí manda el servidor ([0127](../decisiones/0127-tiempo-limite-en-todos-los-modos.md)). | Guardar cuándo se sirvió: una migración |
| Los años de Archivo Vivo son públicos | Están en `dist/archivo-vivo-rondas.js`. Por eso sus duelos no admiten apuestas ni pagan faradios; **no lo cambies sin sacar antes los años**. Aun así, ganarlos cuenta para las misiones de duelos. | Servir las fotos sin el año |
| Medallas y ropa que declara el navegador | Con un navegador manipulado se consigue una medalla, y con ella su pieza ([0080](../decisiones/0080-piezas-que-solo-se-ganan.md)), o se aparece con una edición ajena en duelos, ligas y comunidad. | Llevar las medallas al servidor y cruzar lo puesto con `items` y `collectibles` |
| Cuentas falsas que cobran la guía | Comprar a otros e intercambiar pide nivel 10 y una semana de antigüedad ([0157](../decisiones/0157-freno-a-las-cuentas-en-serie.md)). Queda el robot paciente. Vigilar en `ledger` el motivo `guia` seguido de `mercado-compra`; lo siguiente sería pedir más días. Falta que Álvaro confirme la regla. | Verlo en el libro |
| `/api/lobby` sigue abierta | La portada ya no la usa, pero responde: con cookies inventadas se puede llenar de fantasmas y cada pulso gasta lecturas. | Cerrarla, o una regla del cortafuegos de Vercel |
| Consultas que crecen con la gente | La media de respuestas lee todas las de la pregunta en cada envío; el calendario se pide a Supabase en cada carga; cada jugador pregunta por su duelo una vez por segundo. | Calcular en la base de datos, guardar unos minutos y vigilar los límites del plan gratuito |
| Índices que faltan | `answers` por `player_hash` (recuperar el progreso) y los duelos de un jugador, que hoy recorren `duels.state` entero ([0042](../decisiones/0042-reconectar-a-la-partida.md)). | Una migración |
| Tablas que no se limpian | `duels` y `daily_results` crecen siempre. Las ligas solo usan esta semana y la anterior. **Antes de borrar duelos:** de ellos salen las preguntas ya vistas ([0048](../decisiones/0048-calculo-y-sin-repetir-en-duelos.md)) y la recuperación de una apuesta abierta ([0044](../decisiones/0044-apuestas-en-duelos.md)). | Una tarea programada |
| Subastas que nadie cierra | Se cierran cuando alguien abre el mercado ([0074](../decisiones/0074-mercado-con-pujas-e-indicadores.md)). Si nadie entra, comprador y vendedor esperan. | Una tarea programada que llame a `market_settle` |
| Mercado con muchos anuncios o ventas | El tablón los devuelve todos de una vez, y los indicadores salen solo de las últimas 300 ventas. | Paginar y calcular en la base de datos |
| Ajustar con datos lo que se puso a ojo | «¡Casi casi!» (si pasa mucho del 10 %, endurecerlo), medallas, apuestas, acabados, cofres, Traza, Ascensión, Circuito y perfiles del simulador. Lo emitido y gastado de verdad está en `ledger_daily`. | Unas semanas de juego |
| Página de denuncias | Falta: descartar varias a la vez; limitar por conexión; saber quién puso el nombre a una liga; avisar si quien resuelve es el denunciado; historial de sanciones; juntar los apodos de una misma persona; recordar más de 500 denuncias retiradas por persona; que el 404 tarde lo mismo que una ruta inventada; rechazar peticiones sin `Origin`; ocultar la lista al volver hasta comprobar la sesión; no elegir por el apodo en la cumbre si hay dos iguales; no contar la denuncia de una cuenta borrada, y distinguir «＆» de su ausencia. | Que lleguen denuncias |

## Lo demás

### Fallos pequeños

| Qué | Por qué importa |
| --- | --- |
| Un progreso grande falla solo en local | `preview-server.mjs` corta `/api/progreso` en 65.536 bytes y el servidor admite 120.000 (`stateBytes`, en `lib/comunidad.mjs`) |
| Tres segundos de lectura en Ascensión | La partida individual los da antes de arrancar el reloj (`lib/ascension.mjs`) y el duelo no (`lib/duelos-juegos.mjs`). La [0137](../decisiones/0137-duelos-iguales-que-la-partida-individual.md) los quiere iguales |
| Un reto con menos de tres preguntas | `dist/app.js` da por hecho que son tres y enseña una tarjeta vacía. El servidor lo evita si el repositorio tiene la jornada entera |
| La casilla de la cifra borra las letras | Quien escribe «2 millones» se queda con «2», sin aviso (reto del día) |
| La racha del perfil puede no ser la del servidor | El perfil pinta la del navegador y solo copia la otra al protegerla (`applyServer`, en `dist/progress.js`) |
| Fecha del tope de duelos sin cuenta | Usa la del aparato (`dist/duel.js`); las misiones, la de Madrid |
| Dos pestañas sin conexión | Con la misma cuenta, los aciertos pueden contarse dos veces o perderse |
| Cancelar una práctica con la red lenta | Los botones de duelos no responden hasta que contesta el servidor (`begin`, en `dist/duel.js`) |
| El apodo de Amigos se queda atrás | El servidor solo lo escribe al activar Amigos (`lib/social.mjs`): si luego se cambia, los amigos ven el viejo |
| La vitrina también | Enseña el nombre y el avatar del día en que se publicó ([0079](../decisiones/0079-vitrina-de-colecciones.md)) |
| Cambiar un precio en el mercado | Retira el anuncio y lo vuelve a poner. En otro aparato, el historial dice «La retiraste de la venta». Hace falta una acción propia en `lib/mercado.mjs` |
| Ventanas de confirmar del navegador | Renovar el enlace de amistad y bloquear a un amigo usan `confirm()` (`dist/social.js`) y no parecen del juego |
| Pistas en las fotos | El texto alternativo y el autor se leen mientras se responde (`dist/community.js`) y podrían dar pistas. No se han revisado |
| «1 victorias», «1 faradios», «Quedan 1 segundos» | Lo que oye quien usa un lector de pantalla no distingue el singular, en ninguno de los dos idiomas: el historial de duelos y los puntos de una ronda (`dist/duel.js`, `dist/duel-games.js`), el saldo (`dist/market.js`, `dist/progress.js`) y el reloj (`dist/round-timer.js`, `dist/app-ios-pantallas.js`) |
| «1 pies» al responder en otra unidad | El resultado, la voz y la tarjeta de compartir no ponen el singular («1 pies», «1 feet»): `nombre`, en `dist/unidades.js`, da el del selector |
| Abandonar un duelo de tres | El aviso dice «los otros dos seguirán jugando» aunque ya solo quede un rival (`close`, en `dist/duel.js`) |
| `moreDaysMarkup` no la llama nadie | Está en `dist/app.js`. Se puede borrar |

### Avatar y pantallas

| Qué | Por qué importa |
| --- | --- |
| Avatar con muchas piezas | Con ocho piezas nuevas para la portada entre 0,3 y 1 segundo en un móvil lento ([0146](../decisiones/0146-armario-ampliado-y-trajes.md)). Se arregla repartiéndolo en varios fotogramas |
| Pelo y manos | La melena, el pelo largo y «Cortina» atraviesan la capucha; al estirarse o rascarse, la cabeza tapa las manos |
| El armario reinicia la animación | Al probar una pieza se pierde el giro que se le había dado al avatar |
| La silueta de reserva no enseña los acabados | Solo se nota antes de cargar el 3D o si el navegador no puede con él ([0072](../decisiones/0072-acabados.md)) |
| Póker a 375 px | Unas cartas tapan la ficha de otro jugador y la de tu apuesta puede quedar sobre las comunes (`dist/casino.css`) |
| Duelo a 320 px | Un apodo largo en «está pensando» puede quedar tapado por «Confirmar» |
| Duelo de Ascensión a 375 px | El panel de la pregunta queda en una columna estrecha encima del dibujo, con el texto partido palabra a palabra, y «Confirmar» se sale. Visto en Chrome a 375 px, en español y en inglés; falta verlo en un móvil (`dist/duel-games.js`, `dist/ascension.css`) |
| Estampados largos de la espalda | CALCULISTA, DOCTORANDO, CIENTÍFICO, ESTIMADOR, RACHA DE 30 y EN EL CLAVO pierden el borde de las letras de los lados, también en español. Se arregla bajando el ancho máximo de `word` (`dist/avatar3d.js`) |
| Lista de unidades a 375 px | Si no cabe debajo, se abre hacia arriba y tapa parte del enunciado hasta que se elige; con «miles de millones de dólares» tapa también la casilla (`dist/unidades.js`, `dist/unidades.css`). Falta verla con el teclado del móvil abierto |
| Ronda de un duelo respondida en otra unidad | La cifra de cada jugador sale sin su unidad y debajo va la original; la unidad solo está arriba, junto a la real. En el repaso final sí sale (`dist/duel.js`) |
| Eje de la gráfica de la comunidad | En español pone «5840,7 M», sin punto de millares (`compactNumber`, en `dist/community.js`) |
| Teclas del Salón a 375 px | La tira de teclas (WASD…) se corta por los lados y en un móvil sobra |

### Contenido

| Qué | Por qué importa |
| --- | --- |
| Cuenta por pasos del archivo | A 115 de las 276 preguntas de `content/archivo/` les falta `calc` ([0029](../decisiones/0029-calculo-por-pasos.md)): la cuenta dice «Multiplicado por» y no qué es cada número |
| Español de España en el archivo | Quedan palabras como «móvil», «ordenador» o «patata» ([0046](../decisiones/0046-preguntas-de-latinoamerica.md)) |
| Calorías de la empanada (`archivo-2026-09-24-2`) | No se ha encontrado una ficha oficial que respalde las 333 kcal por 100 g y los 130 g por pieza |
| Puntos del Nobel en Ascensión | Casi todas las respuestas de seis categorías valen 85: un nombre famoso y uno desconocido puntúan igual |
| Errata de la Tomatina en el banco | «unas 100.000 kg» sigue en `content/banco-base.json`, que no se puede tocar; en la web y en `dist/questions.json` ya está corregida |
| Preparadores de `research/` atrasados | Los de Ascensión y Traza generan los datos de antes de la auditoría. **Si se ejecutan tal cual, devuelven los valores viejos** |
| `dist/questions.js` y `dist/questions.json` | Son dos copias que se mantienen a mano. La primera debería generarse |

### Inglés

| Qué | Por qué importa |
| --- | --- |
| Retos de OpenAI y lunes de la comunidad | `lib/generar.mjs` solo escribe en español, y las preguntas de la comunidad salen en el idioma de quien las propone, unidad incluida: quien juegue en inglés las verá en español. Hace falta cada lunes con preguntas de jugadores y, desde el 29-3-2027, a diario. Tampoco se sabe qué hace con una pregunta en inglés el editor que resuelve el lunes (`resolutionPrompt`), que escribe en español: podría traducirla o ponerle «¿» |
| Correos para entrar con código | La plantilla está en el panel de Supabase y solo en español |
| Lo publicado que cambie sin pasar por el repositorio | El inglés solo casa con la pregunta que conoce el repositorio o `content/en/solo-web.json`. Si en la web cambia otra, sale en español y nada avisa. El 1-1-2027 se midió a mano, pidiendo a la web los 146 días jugados |
| Buscadores | El inglés no tiene dirección propia ni `hreflang`: Google solo ve la web en español |
| Página que no existe | En la web contesta Vercel y no se ha mirado en qué idioma sale |
| Las páginas legales en inglés no las ha visto un abogado | Los términos están elegidos y explicados en el [glosario](../modulos/idiomas-glosario.md#las-páginas-legales-y-el-correo-de-plus). Vale la versión española |
| Respuestas que escribiría un estadounidense | Faltan en Ascensión, también en español: Santa Claus, Tooth Fairy, Saturday Night Live, Arrested Development, baseball player, St. Paul, Brooklyn (`content/ascension.json`) |
| Fallos del banco de Ascensión vistos al traducir | Epi y Blas tienen cruzados los alias «Beto» y «Enrique»; «Dos sabuesos: Música maestro» no parece un título real; la serie de Buzz Lightyear y los sobrinos de Donald salen dos veces; Tuyuyú y Jabirú son la misma ave |
| Nombres españoles que en inglés son otra respuesta | Jugando en inglés gana lo inglés, también el plural que deduce el juego: «natillas» cuenta como Natilla colombiana y no como Natillas. Son 21 nombres y habría que mirarlos uno a uno (`lib/ascension.mjs`, `lib/ascension-ingles.mjs`) |
| Unidades de la comunidad escritas en inglés | `dist/medidas.js` solo reconoce unidades en español: «meters» ofrece miles y millones en vez de pies, y «miles» se lee como los miles españoles y queda sin selector. La cuenta es correcta. Jugando en inglés una pregunta escrita en español, el resultado mezcla idiomas: «36,000 minutes · 600 horas» |
| El filtro de textos de la app se fía de la línea | `scripts/ios/textos.mjs` da por protegido un texto si en su misma línea hay una guarda `window.FaradayApp`, aunque la guarda sea de la otra rama. Hoy no hay ningún caso |

### Código y servicios

| Qué | Por qué importa | Qué lo desbloquea |
| --- | --- | --- |
| Three.js viene de una web ajena | Lo piden a jsDelivr `dist/avatar3d.js`, `dist/casino.js` y `dist/lobby.js`: si falla, no hay avatar 3D ni Salón, y recibe la IP de cada visita. La app ya lleva su copia. | Permiso de Luis para traerlo al repositorio |
| Tabla `usernames` sin dueño | Está en la base de datos (migración `20261111125432`) y nada del repositorio la usa. Si tiene filas, no se borran al borrar la cuenta. | Luis: contarlas y decidir |
| Funciones de la economía en Supabase | A `progress_save`, `progress_credit`, `wallet_move` y `community_vote` les falta `set search_path = ''`. Riesgo bajo: solo las llama el servidor. `progress_credit` y la `progress_save` de seis parámetros no se usan y se pueden borrar. | Una migración, con permiso de Luis |
| Proteger `main` y `preprod` en GitHub | Un push directo solo lo impide la norma de [AGENTS.md](../../AGENTS.md). | Luis o Álvaro |
| Juntar las hojas de estilo | La portada pide decenas de archivos CSS antes de pintar. Unirlos obliga a añadir un paso al publicar. | Luis y Álvaro |
| Margen de la prueba de la economía | `tests/economia.test.mjs` exige que el jugador diario gaste como mucho el 95 % de lo que gana, y está cerca del límite: una pieza de pago nueva puede hacerla fallar. | Revisar el objetivo |
| El simulador no recicla ni funde | No se sabe cuántos faradios emite reciclar a quien abre muchos cofres ([0071](../decisiones/0071-fundicion.md)). | Añadirlo a `scripts/simular-economia.mjs` |
| Recompras de piezas recicladas | Lo reciclado antes del 26-12-2026 no está contado: cada una de esas piezas se puede recomprar una vez sin pagar. | Permiso de Luis para mirar `ledger` |

### Por decidir

| Qué | Quién |
| --- | --- |
| PR #210 (categorías del avatar, con otra forma de cargar piezas) y #211 (preguntas doradas): seguirlas o cerrarlas | Luis |
| Vitíligo, pecas, lunares y marca de nacimiento cuestan 80 ≈ y son rasgos reales ([0149](../decisiones/0149-armario-casi-todo-de-pago.md)). Basta con ponerles precio 0 | Luis |
| Lo que se trae al crear la cuenta: la regla la propuso un agente y no consta que se confirmara ([0065](../decisiones/0065-cierre-de-la-economia-en-el-servidor.md)) | Luis |
| Duelos de tres: si el segundo cobra más que el tercero, si hay clasificatoria y si el bote se reparte ([0082](../decisiones/0082-duelos-1vs1vs1.md)) | Luis |
| Si usar una pista cuenta igual en ligas y medallas ([0039](../decisiones/0039-pistas.md)) | Luis y Álvaro |
| Diseño propio y calendario para las ediciones de colección, y más piezas de suscriptor: las que hay son de muestra | Luis y Álvaro |
| Si se pueden vender los acabados y fundir las unidades numeradas, y qué pasa con su número | Luis y Álvaro |
| Mercado: bajar la comisión del 10 % o permitir más de tres anuncios ([0073](../decisiones/0073-mercado-de-ediciones.md)) | Luis y Álvaro |
| Mercado, lo que pidieron en las pruebas: historial de compras, intercambiar desde una vitrina, seguir una subasta, filtrar por precio, acceso en la portada del móvil y número de serie en el armario ([0142](../decisiones/0142-mercado-rediseno.md)) | Luis y Álvaro |
| Once detalles más del tema eléctrico ([0148](../decisiones/0148-pulido-general-y-tema-electrico.md)): una curiosidad mientras buscas rival, una frase cuando al avatar le da un calambre, «Circuito abierto» sin amigos, limaduras de hierro al terminar Traza, un saludo cuatro días al año, un mensaje en la consola, una chispa en el reloj del reto, enchufes de verdad en el Circuito, una chispa en la batería de los cofres, un arco al abrir un cofre y una línea de luz al entrar en un juego | Luis elige |

# Arquitectura

Faraday.gg es un juego web de estimación en español: tres preguntas al día, duelos y otros tres juegos (Traza la tendencia, Ascensión y Archivo Vivo), con un avatar en 3D y una moneda propia, los faradios (≈). El mismo código se publica como web y va dentro de una app de iPhone.

Este documento dice **qué hay y en qué archivo**. Cómo funciona cada parte está en [docs/modulos/](docs/modulos/README.md); las cuentas, las variables y los despliegues, en [docs/servicios.md](docs/servicios.md); las tablas, en [docs/base-de-datos.md](docs/base-de-datos.md).

## Capas

| Capa | Con qué | Dónde |
| --- | --- | --- |
| Web | HTML, CSS y JavaScript del navegador, sin framework ni empaquetador. Three.js se carga de una CDN | `dist/` |
| API | Node con módulos ES y sin dependencias de npm. Recibe un `Request` y devuelve un `Response` | `lib/api.mjs`, que usan `api/index.mjs` (Vercel) y `preview-server.mjs` (local) |
| Datos | Supabase por su API REST, sin SDK. En local, archivos JSON en `runtime/` | `lib/stores.mjs` y los `lib/*-store.mjs`: dos almacenes con la misma interfaz |
| Contenido | Se escribe en el repositorio y se sirve desde Supabase | `content/`, `content-engine.mjs`, `dist/questions.json` |
| App de iPhone | Capacitor, con una copia preparada de `dist/` que llama a la API publicada | `ios-app/`, `scripts/ios/` |

El navegador nunca habla con Supabase: todo pasa por la API. Lo que cambia en directo se pregunta cada poco. La única conexión abierta es la voz de los duelos, directa entre los dos navegadores.

## Recorrido de una partida

1. El navegador carga `questions.js` (respaldo) y `daily-content.js`, que la API genera con las jornadas de los últimos 30 días. Las más antiguas van solo como resumen y se piden a `/api/day` al abrirlas. Las futuras dan 404.
2. `POST /api/jugador` reconoce a quien juega: por su cuenta o por la cookie `faraday_jugador`.
3. `app.js` enseña las preguntas y calcula la distancia: `max(estimación / referencia, referencia / estimación)`. `1×` es exacta. La nota del día es la media de las tres.
4. `POST /api/answers` guarda cada respuesta con un hash del jugador y devuelve cómo respondieron los demás. `POST /api/daily-scores` compara la nota del día.
5. `progress.js` reparte experiencia, faradios y misiones. Con cuenta, las cuentas las hace el servidor (`POST /api/progreso`).

## Rutas de la API

| Ruta | Módulo |
| --- | --- |
| `/daily-content.js`, `/api/calendar`, `/api/day`, `/api/jugador`, `/api/answers`, `/api/daily-scores` | `lib/api.mjs` |
| `/api/auth/<acción>` | `lib/auth.mjs`, `lib/borrado.mjs` |
| `/api/progreso`, `/api/comunidad` | `lib/comunidad.mjs` |
| `/api/duelo` · `/api/liga` · `/api/referido` · `/api/social` · `/api/lobby` · `/api/casino` | `duelos` · `ligas` · `referidos` · `social` · `lobby` · `casino` |
| `/api/tendencias` · `/api/ascension` · `/api/continuacion` | `tendencias` · `ascension` · `continuaciones` (también Archivo Vivo) |
| `/api/moderacion` · `/api/denuncias` | `moderacion` · `panel-denuncias` |
| `/api/avisos` · `/api/avisos-enviar` | `avisos` |
| `/api/stripe` · `/api/apple` | Avisos de cobro: `stripe` · `apple-compras` |
| `/api/publicidad` · `/ads.txt` | `publicidad` |
| `/api/generar-dia` · `/api/repasar-devoluciones` | Tareas programadas |

Una ruta con más de un nivel tiene que estar en `rewrites` de `vercel.json`, y un archivo que la función lea en marcha, en `includeFiles`. Si no, funciona en local y falla en Vercel.

## Mapa: la web (`dist/`)

Cada `.js` puede tener al lado un `.css` con su mismo nombre. `dist/index.html` es la página del juego y carga los archivos en orden: unos usan variables globales de otros. Las legales están aparte, en `dist/legal/`.

**Base y pantallas comunes**
- `dist/i18n.js`: idioma de la web; va el primero. `dist/i18n/en.js`: el inglés, generado ([idiomas](docs/modulos/idiomas.md))
- `dist/app.js`: el reto, el bloc, la navegación y la protección contra dobles toques
- `dist/community.js`: cliente de la API, jugador, gráficos y resultados
- `dist/auth.js`: inicio de sesión y «Tu cuenta»
- `dist/progress.js`: progreso, perfil, armario, tienda y sincronización con la cuenta
- `dist/sound.js`: todos los sonidos, generados sin archivos
- `dist/home-cover.js`: para la portada cuando otra pantalla la tapa
- `dist/momentos.js`: turno de las ventanas que salen solas al acabar una partida
- `dist/guia.js`: guía por capítulos, con premios · `dist/faraday.js`: «¿Por qué Faraday?» y qué es un faradio
- `dist/avisos.js`: pantalla de avisos y planificador de los del teléfono
- `dist/sw.js`: solo enseña los avisos push de la web; no guarda páginas
- `dist/moderacion.js`: denunciar y bloquear desde cualquier pantalla
- `dist/styles.css`, `dist/home.css`: estilos generales y de la portada

**Reto diario y archivo**
- `dist/questions.js`: copia de respaldo de `dist/questions.json` · `dist/categories.js`: categorías, con su icono y su color
- `dist/archive.js`: calendario del archivo y reto sorpresa
- `dist/round-timer.js`: reloj del reto, Traza y Archivo Vivo
- `dist/reactions.js`: el avatar junto a la pregunta · `dist/casi.js`: momento «¡Casi casi!»
- `dist/pistas.js`: una pista por pregunta
- `dist/medidas.js`: en qué unidades se puede responder a cada pregunta y sus conversiones, sin pantalla
- `dist/unidades.js`, `dist/unidades.css`: el selector de unidad de la casilla en el reto y los duelos, y las cifras del resultado en la unidad elegida
- `dist/share-card.js`: imagen para compartir el día o un duelo

**Traza, Ascensión y Archivo Vivo**
- `dist/tendencias.js`: partida de Traza
- `dist/tendencias-tablero.js`: gráfica y trazo, compartidos con el duelo
- `dist/ascension.js`: partida de Ascensión
- `dist/ascension-flight.js`: paisaje y vuelo, compartidos con el duelo · `dist/ascension-audio.js`: su sonido · `dist/ascension-chart.js`: histograma y curva
- `dist/ascension-final.js`: final, rango, racha y tarjeta
- `dist/archivo-vivo.js`: partida de Archivo Vivo
- `dist/archivo-vivo-rondas.js`: fotos, años y puntos; lo usa también el servidor · `dist/archivo-vivo-visor.js`: visor de 360°

**Duelos**
- `dist/duel.js`: portal, marcador, reloj y final
- `dist/duel-games.js`: los otros tres juegos dentro del duelo · `dist/duel-chat.js`: reacciones y chat
- `dist/voice.js`: voz entre preguntas · `dist/reconectar.js`: volver a un duelo en marcha
- `dist/ranked.js`: clasificatorias y rangos
- `dist/bets.js`: apuestas en pantalla · `dist/bets-rules.js`: reglas de las apuestas, sin pantalla
- `dist/duel-lobby.css`, `dist/duel-tres.css`, `dist/duel-versus.css`: portal, duelo de tres y pantalla «VS»

**Social**
- `dist/social.js`: amigos, presencia, chat y retos
- `dist/ligas.js`: ligas semanales · `dist/circuito.js`: invitar amigos, con premio
- `dist/comunidad.js`: proponer y votar preguntas
- `dist/lobby.js`, `dist/lobby-world.js`: plaza en 3D; **no se cargan**
- `dist/chat-dock.js`: chat de la plaza; se carga, pero sin la plaza no tiene mensajes · `dist/amigos.css`: lista de amigos

**Avatar**
- `dist/avatar.js`: catálogo de piezas y precios; lo usa también el servidor
- `dist/avatar3d.js`: construye, anima y pinta el personaje
- `dist/avatar-skins.js`: personajes completos · `dist/avatar-logos.js`: las marcas inventadas de la casa
- `dist/celebrations.js`: qué gesto sale en cada resultado y rueda de emotes
- `dist/armario/`: dibujos que se piden solo cuando hacen falta · `dist/armario.css`: probador y tienda

**Economía**
- `dist/chests.js`: cofres y sorteo; lo usa también el servidor
- `dist/chest-open.js`: apertura de un cofre (estilos en `dist/chest.css`) · `dist/coin-fly.js`: monedas que vuelan al saldo
- `dist/pase.js`: pase de misiones
- `dist/market.js`: mercado, intercambios y vitrinas
- `dist/medals.js`: medallas · `dist/stats.js`: estadísticas del perfil

**Salón**
- `dist/casino.js`: mundo, mesas y monedero de prueba
- `dist/casino-world.js`: la sala en 3D · `dist/casino-tables.js`: dibujo de las mesas
- `dist/casino-rules.js`: reglas y cuentas; lo usa también el servidor
- `dist/casino-slots.js`: tragaperras · `dist/casino-friends.js`: presencia y póker con amigos
- `dist/casino-chat.js`: chat, gestos y salto · `dist/casino-sound.js`: sonidos de mesa

**Plus y anuncios**
- `dist/plus-page.js`: página de Plus
- `dist/plus-offers.js`: ofertas dentro de cada juego
- `dist/continuations.js`: seguir jugando tras un anuncio
- `dist/ads.js`: anuncio con recompensa, hoy simulado · `dist/side-ads.js`: columnas laterales en escritorio

**Solo de la app de iPhone** (la web no los pide)
- `dist/app-ios.js`: crea `window.FaradayApp` y habla con el teléfono
- `dist/app-ios-pantallas.js`: recarga, avisos de red y vibración
- `dist/app-ios-plus.js`: Plus con la compra de Apple · `dist/app-ios-valorar.js`: cuándo se pide la valoración

Además: `dist/assets/` (fotos), `dist/fonts/` (tipografías con su licencia) y `dist/legal/` (páginas legales y desistimiento; en inglés, `dist/legal/en/`).

## Mapa: el servidor (`lib/`)

**Base**
- `lib/idioma.mjs`: el idioma de cada petición y las etiquetas para traducir ([idiomas](docs/modulos/idiomas.md)) · `lib/idiomas-en.mjs`: el inglés del servidor, generado
- `lib/contenido-idioma.mjs`: las preguntas en inglés (`content/en/`), puestas encima al responder
- `lib/juegos-idioma.mjs`: Ascensión y Traza en inglés, igual · `lib/ascension-ingles.mjs`: plurales, artículos y palabras corrientes del inglés para comparar respuestas
- `lib/api.mjs`: todas las rutas
- `lib/stores.mjs`: almacén local y de Supabase
- `lib/auth.mjs`: sesión con Supabase Auth
- `lib/apple-acceso.mjs`: «Continuar con Apple»: guardar y retirar el permiso · `lib/borrado.mjs`: borrar la cuenta o los datos de un invitado
- `lib/avisos.mjs`, `lib/avisos-store.mjs`: avisos push de amigos y duelos
- `lib/push.mjs`: firma, cifra y manda los avisos
- `lib/correo.mjs`: correos de Plus y de las denuncias · `lib/titular.mjs`: datos legales del titular

**Juegos**
- `lib/duelos.mjs`: estado, reloj y vida de cada duelo
- `lib/duelos-juegos.mjs`: tiempos y reglas de cada juego en duelo · `lib/voz.mjs`: conexión de la voz
- `lib/rangos.mjs`: clasificatorias · `lib/apuestas.mjs`: bote de los duelos
- `lib/tendencias.mjs`: Traza
- `lib/ascension.mjs`, `lib/ascension-store.mjs`: Ascensión · `lib/archivo-vivo.mjs`: Archivo Vivo
- `lib/continuaciones.mjs`: recibos de los anuncios y retos extra
- `lib/casino.mjs`, `lib/casino-store.mjs`: Salón compartido

**Social**
- `lib/social.mjs`, `lib/social-store.mjs`: amigos y chat
- `lib/ligas.mjs`: ligas · `lib/referidos.mjs`: Circuito de amigos
- `lib/lobby.mjs`, `lib/lobby-store.mjs`: plaza pública
- `lib/moderacion.mjs`, `lib/moderacion-store.mjs`: denuncias, bloqueos y sanciones
- `lib/panel-denuncias.mjs`: página privada de denuncias (con `lib/panel-denuncias.html`)
- `lib/palabras.mjs`: filtro de palabras y limpieza de textos

**Economía**
- `lib/comunidad.mjs`: progreso, saldo y libro contable, y las preguntas de la comunidad, con el generador del lunes
- `lib/premios.mjs`: faradios del reto, los duelos y Traza
- `lib/misiones.mjs`: experiencia, nivel, misiones y tope diario · `lib/cofres.mjs`: cofres de la cuenta
- `lib/catalogo.mjs`: catálogo y precios, leídos de `dist/avatar.js`
- `lib/pase.mjs`: pase y temporadas · `lib/guia.mjs`: premios de la guía
- `lib/mercado.mjs`: anuncios, subastas y órdenes · `lib/intercambios.mjs`: intercambios privados · `lib/vitrina.mjs`: vitrinas

**Plus y publicidad**
- `lib/suscripcion.mjs`: quién tiene Plus y qué da
- `lib/stripe.mjs`: cobro en la web y desistimiento
- `lib/apple-compras.mjs`: compra en el iPhone
- `lib/publicidad.mjs`: anuncios laterales y `/ads.txt`

**Contenido**
- `lib/publicar.mjs`: sube a Supabase lo que ha cambiado · `lib/generar.mjs`: jornada diaria con OpenAI · `lib/fotos.mjs`: comprueba que cargan las fotos

## Mapa: guiones y lo demás

- `scripts/publicar-contenido.mjs`: publica el contenido; lo ejecuta Vercel
- `scripts/escribir-titular.mjs`: pone el titular en las páginas legales al desplegar · `scripts/generar-jornada.mjs`: genera una jornada a mano
- `scripts/comprobar-fotos.mjs`: fotos que no cargan en un despliegue · `scripts/mercado-demo.mjs`: mercado de demostración · `scripts/comunidad-demo.mjs`: comunidad en marcha y en pausa, y un reto con sus preguntas
- `scripts/simular-economia.mjs`, `scripts/simular-traza.mjs`: efecto de las cifras en la economía
- `scripts/probar-cobro.mjs`: prueba el cobro de Plus en local
- `scripts/stripe-preparar.mjs`: prepara la cuenta de Stripe · `scripts/stripe/simulado.mjs`: un Stripe de mentira para las pruebas
- `scripts/apple/clave-web.mjs`: clave para entrar con Apple en la web
- `scripts/ios/preparar-web.mjs`, `scripts/ios/textos.mjs`: copia de la web para la app y textos que no pueden ir
- `scripts/ios/simulador.mjs`, `scripts/ios/capturas.mjs`: iPhone simulado y capturas de la tienda
- `scripts/ios/simulador/apple.mjs`, `scripts/ios/simulador/cuentas.mjs`, `scripts/ios/simulador/letra.mjs`, `scripts/ios/simulador/telefono.mjs`, `scripts/ios/simulador/tienda.mjs`: piezas de ese simulador
- `scripts/idiomas.mjs`: textos sin marcar o sin traducir y diccionarios del inglés (`idiomas/en/`); `scripts/idiomas-lector.mjs`: su lector de JavaScript y HTML
- `scripts/idiomas-contenido.mjs`: comprueba las preguntas traducidas al inglés (`content/en/`): forma, revisión y cifras
- `scripts/documentos.mjs`: genera el índice de decisiones
- `scripts/ios/legales.mjs`: titular en los textos legales de la app
- `content/`: jornadas y bancos privados · `research/`: fuentes y preparación editorial
- `supabase/migrations/`: migraciones · `tests/`: pruebas · `runtime/`: datos locales, fuera de Git
- `.github/workflows/`: compilar la app y subirla a TestFlight

## Reglas que valen en todas partes

- **Lo que da premios lo decide el servidor.** El navegador enseña y pide.
- **Hay cifras repetidas en `dist/` y `lib/`**, porque quien juega sin cuenta no pasa por el servidor. Se cambian en los dos sitios; las pruebas avisan si no coinciden.
- **La app se detecta con `window.FaradayApp`**, nunca mirando el navegador. Sin él, la web no cambia.
- **Un segundo toque antes de 400 ms en el mismo sitio no cuenta** si ahí ya hay otro botón ([0156](docs/decisiones/0156-dos-toques-no-gastan-ni-destruyen.md)). Vale para todas las pantallas; no pongas otra protección encima.
- **Las tipografías tienen un año de caché.** Si cambia una, su archivo tiene que cambiar de nombre.
- **Una pantalla nueva a pantalla completa** se añade a `screen-in` y a `LAYERS`: ver [modalidades y Plus](docs/modalidades-y-plus.md#pantallas-nuevas).

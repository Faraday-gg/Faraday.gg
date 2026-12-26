# 0148. Pulido general de la web y tema eléctrico de Faraday

- **Estado:** implementada; pendiente de revisar en la PR
- **Fecha:** 2026-12-25
- **Quién:** Luis, con Claude Code y Codex
- **Relación:** revisa detalles de muchas decisiones anteriores; la tabla de abajo dice cuáles. No cambia reglas de juego, puntos ni premios. No necesita migración.

## Contexto

Luis pidió buscar pequeños detalles que mejorar, sobre todo en el móvil, que es donde más se juega. Ponía tres ejemplos de la portada: las rendijas del fondo, el logotipo que no se terminaba de ver y la plataforma que no encajaba con el avatar. También que la web se notara de Faraday, que se dedicó a la electricidad. Salieron 109 propuestas; se han hecho las 97 que él aprobó.

## Decisión

### Cómo se ve

- **Portada sin cuadrícula ni líneas de fondo**, con el logotipo entero y el avatar apoyado en su plataforma. La cuadrícula era uno de los acentos de la [0103](0103-portada-en-una-pantalla.md), de Álvaro; ya está avisado.
- **Nada se corta ni se tapa** a 375 y 320 px: avisos, botones de confirmar, nombres, casillas y títulos.
- **Una sola forma de cada cosa:** punto de miles siempre, «N.º», «puntos», el mismo botón principal, la misma × de cerrar y las mismas flechas.
- **Nombres:** «Amigos», «Ligas con amigos» e «Invitar amigos». El juego de fotos es siempre «Archivo Vivo». La medalla de nivel es «Subida de tensión», para no repetir «Alto voltaje» con la apuesta.

### Tema de Faraday

- El disco de cobre de la portada gira al tocarlo, como el suyo de 1831.
- Un arco eléctrico salta entre «Tú» y «Real» al clavarla.
- Una frase según el resultado: «Chispazo de genio», «Algún cable suelto», «Cortocircuito. Mañana se arregla».
- «¿Por qué Faraday?» en el pie de la portada y tras el primer reto, y qué es un faradio al tocar el saldo (`dist/faraday.js`).
- La historia de la jaula en el Circuito de amigos, un rayo cuando respondes primero en un duelo y «Se ha ido la corriente» sin conexión.

### Fluidez

- El avatar de la portada y sus brillos se paran cuando hay otra pantalla encima (`dist/home-cover.js`).
- Las cartas del armario se dibujan por tandas al acercarse, no todas al abrir.
- Las tipografías se sirven desde `dist/fonts/`, con su licencia, y no desde Google Fonts. `vercel.json` les pone caché de un año.
- Las pantallas entran con un movimiento corto (`screen-in`, `dist/styles.css`) y los botones se hunden al tocarlos. Con «reducir movimiento», no.

## Decisiones que revisa

| Decisión | Qué cambia |
| --- | --- |
| [0012](0012-tarjeta-de-respuesta-clara.md) | La unidad va dentro de cada caja, «Tú» y «Real». |
| [0014](0014-distribucion-simulada-y-cifras.md) | Con 0 % dice «De las más lejanas · simulación», y el rótulo se aparta si choca con «Tú». |
| [0020](0020-multiplicador-suave-y-cifras-geist.md) | Geist se sirve desde `dist/fonts/`. |
| [0021](0021-explicacion-en-tarjeta-y-seguir-jugando.md) | Una cifra que no cabe se encoge y, si aun así no entra, se parte tras un punto de miles. |
| [0030](0030-momento-casi-casi.md) | La celebración suma el arco eléctrico. |
| [0032](0032-tarjeta-para-stories.md) | «Nº» pasa a «N.º» y la ventana de compartir se abre por arriba. |
| [0033](0033-avatar-en-el-reto-y-recompensa.md) | En móviles bajos, el avatar de la pregunta mide 96 px. |
| [0034](0034-dano-progresivo-en-duelos.md) | El daño sale solo en el marcador, y las reglas explican el ×0,2 de la práctica. |
| [0035](0035-medallas-e-insignias.md) | La medalla de nivel se llama «Subida de tensión», y el aviso espera si hay un duelo, un menú o un cofre abiertos. |
| [0038](0038-circuito-de-amigos.md) | El acceso se llama «Invitar amigos»; dentro sigue siendo «Circuito de amigos». |
| [0040](0040-chat-en-los-duelos.md) | El botón del chat va en la cabecera cuando no cabe junto a la tarjeta (menos de 1104 px). |
| [0041](0041-menu-rediseno.md) | En el menú, «Duelos» e «Invitar amigos». |
| [0047](0047-probador-y-cartas-de-la-tienda.md) | En ordenador, la ficha del avatar se desplaza por dentro si no cabe. |
| [0103](0103-portada-en-una-pantalla.md) | Se quita la cuadrícula del fondo. |
| [0105](0105-vestibulo-con-progreso-y-amigos.md) | El acceso a las ligas se llama «Ligas con amigos». |
| [0109](0109-archivo-vivo-primera-persona.md) | La foto y su pie son un solo botón. |
| [0110](0110-pie-y-paginas-legales.md) | Google Fonts sale de la lista de servicios que reciben la IP y entra jsDelivr, que ya la recibía. |
| [0122](0122-salon-gestos-correr-saltar-y-chat.md) | En pantallas táctiles, el registro del chat del Salón se apaga a los 6 segundos. |
| [0129](0129-celebraciones-emotes-y-amigos-con-avatar.md) y [0135](0135-amigos-buscar-online-chat-y-retos.md) | «Amigos y ligas» pasa a «Amigos». |
| [0130](0130-reto-diario-boton-principal.md) | Sin reto de hoy, el botón dice «Jugar un reto del archivo» y abre el calendario. |
| [0132](0132-resumen-del-reto-diario.md) | Frase según la media y tarjeta «Por qué Faraday» tras el primer reto. «Mejor que el X %» no sale con 0 %. |
| [0141](0141-salon-saldo-sonidos-y-reloj.md) | En el móvil, tus fichas se leen en tu placa y desaparece el botón de sonido repetido de la tragaperras. |

## Qué queda para más adelante

Doce propuestas, en [mejoras](../mejoras/README.md): once detalles más del tema de Faraday, para no cansar, y juntar las hojas de estilo, que cambia cómo se publica la web y hay que decidirlo entre Luis y Álvaro.

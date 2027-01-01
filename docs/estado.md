# Cómo está todo hoy

**Repasado:** 2027-01-01

Esta página se **cambia**, no crece: se borra lo que deja de ser verdad. Cómo se llegó aquí está en el [historial](historial.md) y el porqué, en las [decisiones](decisiones/README.md).

## Dónde estamos

- La web está publicada en <https://faraday-gg-two.vercel.app>, todavía sin dominio propio. `main` y `preprod` llevan el mismo juego; lo que haya de más en `preprod` se ve con `git log origin/main..origin/preprod`.
- Es la fase de antes del lanzamiento: juegan Luis, Álvaro y gente conocida. Los fallos se corrigen y se publican pronto, con el sí de siempre.
- La app de iPhone está hecha, y pasa la compilación y el recorrido en un iPhone simulado de GitHub. No se ha enviado a Apple ni se ha probado en un iPhone de verdad.

## Qué está encendido

| Parte | Estado | Qué falta |
| --- | --- | --- |
| Reto diario, Traza, Ascensión, Archivo Vivo, duelos, Salón, ligas, amigos, armario, mercado y pase | Encendido | Nada |
| Retos escritos a mano | Hasta el 28-3-2027 (`content/jornadas/`) | Los que siguen |
| El juego en inglés, en la web y en la app | Encendido. Por defecto sale en español; el inglés se elige en la cabecera de la portada, en su pie, en «Tu cuenta» o con `?idioma=en` | Que lo lea alguien de habla inglesa: [idiomas](modulos/idiomas.md) |
| Entrar con Google | Encendido, pero **sin confirmar que vuelva a la dirección actual** de la web | Probarlo. Si acaba en `faraday-gg.vercel.app`, se arregla en [Supabase](servicios.md#supabase) |
| Entrar con un código por correo | A medias: solo llega a direcciones del equipo de Supabase | Dominio y Brevo |
| Avisos de amigos y duelos en la web | Encendidos | Ver llegar uno de verdad |
| Anuncios | Simulados | Dominio y cuenta de AdSense: [guía](anuncios-activacion.md) |
| Cobro de Plus | Apagado; hecho y probado con un Stripe de mentira | Jugadores, dominio, titular, Stripe y Vercel de pago: [guía](plus-web.md) |
| Datos del titular en los textos legales | Sin poner | Las variables `LEGAL_…` |
| Página para resolver denuncias (`/api/denuncias`) | Apagada; responde 404 | `MODERATION_EMAILS`: [guía](plus-web.md#correo-de-las-denuncias) |
| Entrar con Apple, y avisos de amigos y duelos en el iPhone | Apagados. Los recordatorios del propio teléfono no dependen de esto | Cuenta de Apple y sus claves: [guía](publicar-app-iphone.md) |
| Preguntas de la comunidad | Encendidas: cada lunes es suyo, si hay preguntas con votos | Ver salir bien el primer lunes: [qué mirar](mejoras/activar-jornada-diaria.md) |
| Retos escritos por OpenAI | Encendidos, pero solo escriben desde el 29-3-2027, cuando acaban los escritos a mano. Desde ese día gastan aunque no juegue nadie | Saldo en OpenAI o más retos a mano |
| Lobby 3D de la portada | Retirado; el código sigue en el repositorio | Nada: no se va a encender |

## Qué viene, por orden

1. **Luis:** entrar en la web con Google y ver que vuelve bien, y encender la página de denuncias.
2. **Luis, en enero:** dominio, correo del juego con Brevo y datos del titular en Vercel.
3. **Luis, después:** cuenta de Apple, a su nombre. Con ella, la primera versión de la app: solo España, sin Plus y con «Continuar con Apple».
4. **Antes del 1 de febrero:** limpiar los datos de prueba, conservando nivel, faradios y armario de la gente conocida. Hay que volver a preguntar antes de borrar nada.
5. **Cuando haya jugadores:** abrir el cobro de Plus.

El resto está en [mejoras](mejoras/README.md).

## Fechas

| Fecha | Qué |
| --- | --- |
| 1-2-2027 | Empieza la temporada 2, «La feria del buen ojo» ([0167](decisiones/0167-temporada-2-y-plus-sin-faradios.md)) |
| 9-2-2027 | Sale la pregunta del toro de Osborne: cambiar antes la foto |
| 28-3-2027 | Acaban la temporada 2 y los retos escritos. Hacen falta la temporada 3 y más retos |

## Trabajo abierto en GitHub

- PR #210 (piezas de avatar por categorías) y PR #211 (preguntas doradas): paradas desde el 23-12-2026. Falta decidir si se siguen. Las diez preguntas doradas hay que corregirlas antes.

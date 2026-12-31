# 0172. Los lunes son de la comunidad, aunque haya reto escrito a mano

- **Estado:** sin encender
- **Fecha:** 2026-12-31
- **Quién:** Luis, con Claude Code
- **Tema:** contenido
- **Nota:** Faltan la migración `20261231120000_jornadas_de_la_comunidad` y `OPENAI_API_KEY`. Mientras tanto, proponer y votar están en pausa.
- **Cambia a:** la [0017](0017-jornada-diaria-generada-con-openai.md) y la [0145](0145-jornadas-a-mano-hasta-marzo.md), en que lo escrito a mano va siempre antes, y la [0052](0052-preguntas-de-la-comunidad.md), en cómo se resuelve la ronda.

## Contexto

Proponer cuesta 50 faradios y votar, 10, y la pantalla promete que las tres más votadas salen el lunes. No salían: los días con reto a mano se saltaban y los hay hasta el 28 de marzo. Se cobraba por algo que no podía pasar.

## Decisión

- **El lunes, las preguntas de la comunidad sustituyen al reto escrito a mano**, siempre que nadie lo haya respondido. Con una o dos válidas, el resto se completa con el reto a mano y, cuando ya no lo haya (29-3-2027), con la jornada que se genera. Sin ninguna, el lunes se queda como estaba. Los demás días no cambian.
- **Guardar, marcar y pagar es una sola transacción.** `save_generated_day` cambia la jornada, marca las propuestas y paga a sus autores de una vez. Si una elegida ha cambiado mientras tanto (retirada, cuenta borrada, denuncias), no guarda nada y se vuelve a elegir. No toca una jornada con respuestas.
- **La autoría sigue a la propuesta.** Un apodo que cambia una denuncia cambia también en el reto publicado, y al borrar la cuenta se quita.
- **El publicador no pisa el lunes:** desde el sábado no toca el lunes siguiente.
- **Si no puede salir, no se cobra.** Sin la clave, el secreto o la función en la base de datos, proponer y votar responden 503 y la pantalla dice que está en pausa. Tampoco se cobra con la ronda llena (300 preguntas) ni dos veces la misma pregunta, y la ronda es la que está abierta al cobrar.
- **Cada propuesta se resuelve por separado**, con seis búsquedas como mucho, y solo entre las seis más votadas de la ronda. Sin una búsqueda terminada no hay cifra. Solo se descarta la que OpenAI dice que no tiene una cifra fiable; un fallo pasajero la deja abierta.
- **Las fuentes tienen que abrirse.** Una que rechaza a los robots vale; una que da otro error, no; una caída no basta si ninguna otra se abre; las redirecciones se siguen tres veces como mucho y solo a direcciones https con dominio.
- **El domingo hay varios intentos.** Hasta las 16:00 de Madrid se espera a la que falle por algo pasajero si faltan preguntas o si va por delante de alguna elegida; desde entonces se guarda lo que haya.
- **Un lunes que falla no hace perder la ronda.** Sus propuestas con votos pasan, con ellos, a la votación abierta.
- **El permiso para enviar el texto a OpenAI lo exige el servidor**, no solo la casilla.
- **Modelos:** `gpt-6.2-sol` escribe y `gpt-6.1-terra` filtra. OpenAI apagó `gpt-5` y `gpt-5-mini` el 11 de diciembre de 2026 y [recomienda estos](https://developers.openai.com/api/docs/deprecations.md).

## Qué se descartó

- **Dejar los lunes sin reto escrito:** si OpenAI fallara, ese día no habría reto.
- **Devolver los faradios:** la ronda se conserva y así no hace falta otra clase de movimiento en el libro.
- **Una sola llamada con las seis candidatas**, como hasta ahora: un fallo tiraba todas y no cabía en el tiempo de Vercel.

## Consecuencias

- El reto a mano sustituido ya no sale ese día. Sus preguntas siguen en el repositorio.
- Cada lunes cuesta dinero en OpenAI. El cálculo está en la [guía para encenderlo](../mejoras/activar-jornada-diaria.md#cuánto-cuesta).
- Los topes de tres por autor y 300 por ronda se miran al proponer. Las que pasan de ronda cuentan para ellos y pueden superarlos: ya están pagadas, y se enseñan igual.
- Desde el 4-1-2027, si un lunes no se puede leer no se enseña el reto a mano, tampoco con la comunidad apagada: podría rechazarse lo que se responda o se pague en él. Es preferible que tarde en salir.
- Una pregunta ya publicada no se retira: solo su autoría. Está en [mejoras](../mejoras/README.md).

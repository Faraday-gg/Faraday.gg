# Reto diario y archivo

Tres preguntas al día sobre cifras reales. Se responde con una estimación y se ve lo cerca que ha quedado. «El archivo» deja jugar cualquier día ya publicado.

## Archivos

| Archivo | Qué hace |
| --- | --- |
| `dist/app.js` | Preguntas, resultado, resumen del día y bloc con calculadora |
| `dist/community.js` | Envía las respuestas y pinta la comparación con los demás |
| `dist/archive.js` | Calendario del archivo y «Reto sorpresa» |
| `dist/round-timer.js` | Reloj: 90 s por pregunta |
| `dist/reactions.js`, `dist/casi.js` | Gestos del avatar y momento «¡Casi casi!» |
| `dist/pistas.js` | Pistas |
| `dist/medidas.js` | En qué unidades se puede responder a cada pregunta y cómo se convierten. Sin pantalla |
| `dist/unidades.js` | El selector de unidad de la casilla, lo que recuerda el navegador y las cifras del resultado en la unidad elegida. Lo usan también los [duelos](duelos.md) |
| `dist/share-card.js` | Imagen vertical para compartir |
| `lib/api.mjs` | `/api/calendar`, `/api/day`, `/api/jugador`, `/api/answers`, `/api/daily-scores` |

De dónde salen las preguntas: [contenido](contenido.md).

## Cómo funciona

- **Distancia.** `max(estimación / referencia, referencia / estimación)`. `1×` es exacta. La nota del día es la media de las tres.
- **Unidad.** Si la pregunta admite más de una, se elige al lado de la casilla (metros, pies, millas; unidades, docenas, miles…). Cambiarla no toca la cifra escrita. La cifra se convierte en el navegador: el servidor recibe siempre la unidad de la pregunta. Sale marcada la de la pregunta o, para quien usa el sistema imperial, su pareja natural (metros → pies, km → millas). Solo se recuerda el sistema: el de la última medida elegida o, sin ninguna, el del idioma del navegador. El tiempo, las cosas que se cuentan y el dinero salen siempre en la original. El resultado enseña «Tú» y «Real» en la unidad con la que se respondió (sin respuesta, en la que habría salido marcada), con la original debajo; la explicación sigue en la original. El eje de la gráfica va en la misma unidad, salvo que una escala deje la cifra real por debajo de 0,01: ahí va en la de la pregunta y lo dice. Si el día o la hora de una pregunta no son los de siempre (jornadas de marcha, «25 km al día», Júpiter…), esa opción no se ofrece: se decide por `id` en `dist/medidas.js`, leyendo el enunciado.
- **Tiempo.** 90 segundos por pregunta. El plazo es una fecha de fin guardada: recargar o volver a la portada no lo reinicia. Solo se para durante el anuncio de una pista. Al acabarse se envía la cifra escrita, en la unidad que esté elegida; sin cifra, la pregunta queda sin respuesta y el día sin media, así que no cuenta para la racha, el premio ni las ligas.
- **Quién juega.** Cada navegador tiene un identificador anónimo en `localStorage` y en la cookie `faraday_jugador` (`HttpOnly`, un año). Si el navegador vacía `localStorage`, la cookie lo devuelve junto con las respuestas guardadas. Con sesión, manda el jugador de la cuenta. El servidor guarda solo un hash. No se usan la IP ni la huella del dispositivo.
- **Comparación.** Se compara con todas las respuestas de los demás al mismo identificador de pregunta y con la cifra de ahora: subir la `revision` no las quita. Con menos de 30 respuestas reales se enseña una muestra simulada en el navegador, marcada como «simulación». La curva del día también se simula por debajo de 30. «Mejor que el X %» sale desde cinco personas.
- **«¡Casi casi!».** Por debajo de 1,1×. Cuenta una vez por pregunta; a las diez se desbloquea una sudadera. Qué parte de los demás la clavó (`near`) sale solo de respuestas reales. En los duelos solo es un indicador.
- **Pista.** Una por pregunta, por 100 ≈ o viendo un anuncio. Dice entre qué potencias de 10 está la respuesta y con qué datos se calcula. Los límites se pasan a la unidad elegida, salvo si solo cambia la escala (docenas, miles…).
- **Hoy y archivo no pagan igual.** La racha y las ligas solo cuentan el reto jugado en su día. El archivo es gratis y sin límite.
- **Reto extra.** Tras el de hoy se pueden jugar tres preguntas antiguas como práctica ([plus](plus.md)).
- **Sin conexión** con la API se conservan las estimaciones y se dice que no hay comparación.

## Qué no se puede romper

- **Las respuestas simuladas no se guardan nunca** ni se mezclan con las reales: la única base de datos es la de producción.
- **Una pregunta jugada conserva su cifra.** Para corregirla se sube su `revision` ([contenido](contenido.md)).
- **Los días futuros dan 404** en `/api/day`: si no, se verían las respuestas antes de tiempo.
- **La pista no enseña el título del razonamiento:** muchas veces es la respuesta. Tampoco un dato con un número que no esté en el enunciado.
- **La tarjeta para compartir no enseña ninguna cifra real.**
- **Las unidades que se ofrecen no dependen de la respuesta,** y la pista convierte sus límites en vez de buscar otros: si no, cambiar de unidad daría pistas gratis.
- **La unidad en la que se respondió solo está en ese navegador.** Si no se sabe, o la cifra guardada ya no es la misma, se enseña todo en la original.
- **Una pregunta sin responder no se envía** ni se inventa una cifra.
- **Mientras se responde, los créditos de la foto van sin enlace.** La ficha de Wikimedia Commons suele decir qué se ve y daría la respuesta. El enlace vuelve en la explicación, y ahí no se puede quitar: es la atribución que pide la licencia. Vale también para los duelos.
- **La foto de la pregunta se pide sin esperar** (`eager`): con carga diferida, en el móvil [no aparece](../trampas.md#una-foto-no-aparece-en-el-móvil-aunque-su-dirección-responde).
- El identificador evita repetidos por descuido, pero no demuestra quién es nadie: quien quiera puede crear más. Nada que dé premio puede fiarse solo de él.

## Cómo se prueba

`community`, `vercel`, `casi`, `pistas`, `medidas`, `unidades`, `cifra`, `tiempos`, `sin-red`, `dia-nuevo`, `hora-local`, `repetir`, `toques` y `tarjetas` (`node tests/<nombre>.test.mjs`).

En pantalla: responde las tres, vuelve a una por los pasos 1, 2, 3 y Total, abre «Cómo se calcula», comparte y entra en un día del archivo. Prueba también a dejar que se acabe el tiempo con una cifra escrita en otra unidad.

Por qué es así: [decisiones](../decisiones/README.md), tema `reto`.

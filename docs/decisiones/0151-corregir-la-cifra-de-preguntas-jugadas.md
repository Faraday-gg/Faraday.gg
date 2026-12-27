# 0151. Corregir la cifra de una pregunta ya jugada subiendo su revisión

- **Estado:** vigente. Luis la aceptó el 2026-12-27. Cambia una norma de Álvaro ([0088](0088-conservar-referencias-publicadas.md))
- **Fecha:** 2026-12-27
- **Quién:** Luis, con Claude Code
- **Relación:** amplía la [0088](0088-conservar-referencias-publicadas.md). Sin migración

## Contexto

Luis pidió auditar todas las preguntas porque ninguna respuesta puede salir de un dato inventado o antiguo. La auditoría encontró fallos también en las que ya se han jugado ([lista completa](../mejoras/auditoria-2026-12-correcciones.md)). Siguen en el archivo y se pueden jugar cualquier día, pero la 0088 conserva para siempre la cifra con la que se publicaron: corregir el repositorio no servía de nada.

## Decisión

- **Subir `revision` es corregir a propósito.** Si el repositorio trae el mismo id, la misma unidad y la misma posición con una revisión mayor que la publicada, el publicador escribe también la cifra nueva, aunque la pregunta tenga respuestas. El registro de publicación enumera las corregidas.
- **Sin subir la revisión, todo sigue como en la 0088:** se conserva la referencia publicada. Así, un cambio por descuido no altera la puntuación de nadie.
- **La unidad no se puede cambiar.** Una estimación en metros no se puede comparar con una respuesta en kilómetros: esa pregunta se cambia por otra.
- **La pregunta del día no se corrige hasta que acaba el día.** El resultado diario de las ligas se calcula con la cifra que está publicada en ese momento. El publicador la salta y la corrige en la siguiente publicación. Para corregirla ese mismo día se añade `--corregir-hoy=AAAA-MM-DD` al `buildCommand` de `vercel.json`: solo vale para esa fecha y se quita después. Se usó el 27 de diciembre de 2026, porque aún no había jugadores fuera del círculo de Luis.
- **Las que solo están en la web** se corrigen con `content/correcciones-web.json`. Son las que el publicador conserva por la 0088 y el repositorio ya cambió por otras, o las que conserva porque algún dato guardado no coincide (la de la Tomatina, `piloto-v2-15`). Si el publicador no conserva la pregunta, manda el repositorio y la entrada no actúa. Cada entrada lleva `id`, `title` (el enunciado publicado, para no tocar otra pregunta que use el mismo id), `revision` (la publicada más uno) y `fields` con los campos nuevos, enteros. Una vez aplicada, no vuelve a escribir.
- **Las que aún no han salido** no usan la revisión: llevan un id nuevo acabado en `-v2`, porque nadie las ha contestado.

### Qué le pasa a quien ya la jugó

La tabla `answers` guarda la estimación, no los puntos. El navegador y el servidor calculan el acierto cada vez con la cifra vigente, así que en su historial, en el archivo y en las clasificaciones que se calculan al leer ve el acierto con la cifra buena: puede subir o bajar. No cambia lo que ya se repartió: resultados diarios de las ligas, medallas, misiones, experiencia y faradios. En once de las corregidas en diciembre de 2026, el propio enunciado daba el dato viejo (por ejemplo, los 11 km de murallas de Cartagena): quien hizo bien la cuenta con él ve bajar su acierto.

## Alternativas consideradas

- **Dejar la cifra vieja y añadir una nota** («con el dato de 2025 saldrían 18.700»). No toca la puntuación de nadie, pero el juego seguiría dando por buena una respuesta que sabe que es falsa.
- **Quitar esas preguntas del archivo.** Se perderían las respuestas y quedarían jornadas incompletas.
- **Publicarlas con un id nuevo.** La posición ya está ocupada por la que se jugó, y la 0088 conserva esa.

## Consecuencias

- Al corregir una pregunta ya jugada hay que subir `revision` en 1 y comprobar que la unidad es la misma. Lo valida `research/validar-archivo.mjs`.
- Once posiciones enseñan en la web una pregunta distinta de la del repositorio con el mismo id. A esas **no** se les sube la revisión en el repositorio: el publicador pondría encima la otra. Si hay que corregirlas, van en `content/correcciones-web.json`.

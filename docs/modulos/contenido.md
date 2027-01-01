# Contenido

Las jornadas, las preguntas y sus fotos. Se escriben en el repositorio y la web las sirve desde Supabase.

## Archivos

| Archivo | Qué es |
| --- | --- |
| `content/archivo/AAAA-MM-DD.json` | Jornadas anteriores al estreno, desde el 9 de agosto de 2026 (reto N.º 1) |
| `dist/questions.json`, `dist/questions.js` | Piloto, del 9 al 15 de noviembre de 2026, y su copia para el navegador |
| `content/jornadas/AAAA-MM-DD.json` | Jornadas escritas a mano desde el 16 de noviembre de 2026 |
| `content/banco-base.json` | Preguntas del piloto tal como se publicaron. Base fija del banco |
| `content/correcciones-web.json` | Correcciones de preguntas que ya solo están en la web |
| `content/ascension.json`, `content/tendencias*.json` | Bancos de [Ascensión](ascension.md) y [Traza](traza.md) |
| `content/en/` | El inglés de las preguntas, un archivo por día ([idiomas](idiomas.md#un-día-de-preguntas-en-inglés)). Lo pone `lib/contenido-idioma.mjs` al responder. `solo-web.json` es el de las preguntas que [ya solo están en la web](idiomas.md#lo-que-ya-solo-está-en-la-web) |
| `content-engine.mjs` | Decide qué jornada toca cada fecha. `LAST_DAY` es el último día con contenido |
| `lib/publicar.mjs`, `scripts/publicar-contenido.mjs` | Publicación |
| `lib/generar.mjs`, `scripts/generar-jornada.mjs` | Generación con OpenAI |
| `dist/categories.js` | Categorías |
| `research/` | Instrucciones, planes, fuentes y comprobadores |

## Cómo se sirve

La API lee de Supabase. Si una fecha no está publicada o Supabase falla, usa `content-engine.mjs`: archivo, piloto, jornadas a mano y, si falta alguna, un banco finito de plantillas. La misma fecha da siempre lo mismo. **Excepción:** desde el 4-1-2027, un lunes que no se puede leer no sale del repositorio, porque puede estar sustituido: se sirve la última lectura de la instancia o, si no la hay, el navegador lo vuelve a pedir. Una pista solo se cobra de una pregunta que esté en su día o en una práctica de hoy. Todas las fechas son de Madrid.

El inglés no pasa por Supabase ni por el publicador: viaja con la función de Vercel y solo se usa si su `revision` y el título en español son los de la pregunta publicada. **Al corregir una pregunta se corrige también su archivo de `content/en/`**; si no, vuelve a salir en español.

Una pregunta lleva categoría, cifra de referencia, unidad, cálculo por pasos, supuestos y fuentes. Foto, solo si ayuda a imaginar la escala. `ambito` dice si es mundial, de España o de Latinoamérica.

La unidad es una sola, pero quien juega puede [responder en otras](reto.md) (pies, millas, miles, docenas…). Cuáles se ofrecen lo dice `dist/medidas.js` a partir del texto de la unidad. **Una unidad que no esté ahí hay que añadirla,** a la lista que le toque: si no, falla la prueba `medidas`. Las opciones nunca se eligen mirando la respuesta ([0173](../decisiones/0173-elegir-la-unidad-al-responder.md)).

## Añadir jornadas

1. Lee [research/jornadas-instrucciones.md](../../research/jornadas-instrucciones.md).
2. Pon los temas en el plan (`research/jornadas-plan.mjs`) y escribe un archivo por día en `content/jornadas/`. El calendario se alarga solo: `LAST_DAY` sale del último archivo.
3. Para las fotos, `node research/foto-commons.mjs buscar "texto"` busca en Wikimedia Commons, solo con licencia libre. Con `bajar "File:Nombre.jpg" AAAA-MM-DD POSICIÓN` la descarga y prepara la atribución. El texto alternativo (`alt`) lo escribes tú.
4. Comprueba: `node research/validar-jornadas.mjs DESDE HASTA`. Para el archivo, `node research/validar-archivo.mjs DESDE HASTA`.
5. Entre el 15 y el 20 % de las preguntas escritas a mano llevan foto. Si te sales, falla `editorial`.
6. `node research/auditar-preguntas.mjs` repasa las operaciones de todo el banco sin red.

## Publicar

**No se hace a mano.** Al desplegar producción, Vercel ejecuta `scripts/publicar-contenido.mjs --vercel` y sube solo lo que ha cambiado. Desplegar una vista previa no publica nada, **pero jugar en ella sí escribe**: usa la misma base de datos, guarda las respuestas y, si falta la jornada o la pregunta que respondes, la crea con lo que haya en esa rama.

Para ver qué cambiaría, sin escribir nada:

```sh
node --env-file=.env scripts/publicar-contenido.mjs --prueba
```

Sin `--prueba` escribe en producción: hace falta permiso del responsable. `node scripts/comprobar-fotos.mjs` lista las fotos que no cargan en la web publicada; solo lee.

## Corregir una pregunta

| Caso | Qué se hace |
| --- | --- |
| Aún no ha salido | Se cambia y se le pone un id nuevo acabado en `-v2` |
| Ya se ha jugado y la cifra está mal | Se corrige con el mismo día, posición y unidad y **se sube `revision`** en uno ([0151](../decisiones/0151-corregir-la-cifra-de-preguntas-jugadas.md)) |
| Ya se ha jugado y la unidad está mal | No se puede cambiar, ni poner otra pregunta en su sitio |
| La web enseña otra pregunta con ese mismo id | `content/correcciones-web.json`, con el título publicado, su revisión y los campos que cambian, y su inglés en `content/en/solo-web.json` |
| Es la de hoy | Espera a que acabe el día: las ligas ya la están usando |

**Antes de subir `revision`, mira que el enunciado publicado sea el mismo que el del repositorio.** Hay identificadores que en la web tienen otra pregunta, y el publicador no compara el título: la cifra nueva caería en la pregunta que no es.

## Generación diaria

El código crea cada noche, a las 00:01 de Madrid, la jornada del día siguiente con OpenAI y búsqueda web. La llaman `pg_cron` de Supabase y, de respaldo, el cron de Vercel, en `/api/generar-dia` con `CRON_SECRET`. Si está encendida lo dice [estado](../estado.md); cómo comprobarla, apagarla y cuánto cuesta, la [guía](../mejoras/activar-jornada-diaria.md).

- **Lo escrito a mano manda, salvo los lunes con preguntas de la comunidad.** No toca una jornada con respuestas ni una generada completa. Sí sustituye una del banco automático que nadie haya jugado.
- El domingo prepara el lunes con las [preguntas de la comunidad](social.md#preguntas-de-la-comunidad), con varios intentos. Si aún no ha podido, responde 502 y `pendiente`.
- Las jornadas generadas (`source = 'ia'`) no las toca el publicador; desde el sábado, tampoco el lunes siguiente.
- La guarda `save_generated_day` de una vez: o cambian la jornada y sus tres preguntas, o nada. Si alguien ya ha respondido, no la toca.
- Para ver una sin guardarla: `node --env-file=.env scripts/generar-jornada.mjs AAAA-MM-DD --prueba`, con una fecha sin jornada a mano (sin fecha usa mañana, y la omite si ya está escrita). Usa la clave de OpenAI, que es de pago aunque no se guarde.

## Qué no se puede romper

- **Sin jornadas, la web se queda sin reto.** Hay que escribir más o encender la generación antes de `LAST_DAY`.
- **Sin subir `revision`, el publicador conserva la cifra publicada.** Está hecho a propósito: un descuido no puede cambiar la nota de nadie.
- **`dist/questions.json` y `dist/questions.js` se cambian juntos.**
- **`content/banco-base.json` no se toca:** el banco cambiaría.
- **Los bancos de Ascensión y Traza no pueden pasar a `dist/`:** llevan las respuestas.
- Un archivo de contenido nuevo que lea el servidor va en `includeFiles` de `vercel.json`.
- Toda foto lleva autoría y licencia compatible. Todo dato, su fuente enlazada.
- Español que se entienda en España y en América: sin palabras de un solo país ni «vosotros».

## Cómo se prueba

`editorial`, `publicar`, `generar`, `comunidad`, `lunes-comunidad`, `reto-sustituido` y `community` (`node tests/<nombre>.test.mjs`). El criterio para contrastar fuentes está en la [auditoría editorial](../mejoras/auditoria-preguntas.md).

Por qué es así: [decisiones](../decisiones/README.md), tema `contenido`.

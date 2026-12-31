# 0145. Jornadas escritas a mano hasta el 28 de marzo de 2027

- **Estado:** vigente en parte
- **Fecha:** 2026-12-25
- **Quién:** Luis, con Claude Code
- **Tema:** contenido
- **Cambiada por:** [0172](0172-lunes-de-la-comunidad-de-verdad.md)
- **Nota:** Ampliada el 2026-12-30.
- **Relacionada con:** [0013](0013-preguntas-de-cultura-general.md), [0017](0017-jornada-diaria-generada-con-openai.md), [0046](0046-preguntas-de-latinoamerica.md) y [0052](0052-preguntas-de-la-comunidad.md)

## Contexto

Las jornadas escritas a mano acababan el 14 de diciembre de 2026. Desde el 15 tenía que crearlas cada noche la generación con OpenAI, pero nunca se activó ([pasos pendientes](../mejoras/activar-jornada-diaria.md)). La web se quedó sin reto nuevo.

## Decisión

- **77 jornadas más, del 15 de diciembre de 2026 al 1 de marzo de 2027:** 231 preguntas en `content/jornadas/` (138 mundiales, 47 de España y 46 de Latinoamérica), con las reglas de `research/jornadas-instrucciones.md`. 42 llevan foto (el 18 %), todas de Wikimedia Commons con su licencia.
- **27 jornadas más, del 2 al 28 de marzo de 2027** (ampliación del 30 de diciembre): 81 preguntas con las mismas reglas, 15 de ellas con foto. Cada dato pasa por tres manos: quien escribe la pregunta, quien busca los datos sin ver la respuesta y quien compara las dos versiones y corrige.
- **Navidad, a ratos:** en diciembre y hasta Reyes hay preguntas navideñas algunos días, no todos.
- **El último día sale de los archivos:** `LAST_DAY` (`content-engine.mjs`) es la fecha del último archivo de `content/jornadas/`. Para alargar el calendario basta con añadir archivos.
- **La función de Vercel lleva `content/jornadas/*.json`** (`includeFiles` de `vercel.json`).
- **Lo escrito a mano manda:** la generación con OpenAI se salta las fechas que ya tienen jornada, como hasta ahora.

## Alternativas descartadas

- **Activar ya la generación con OpenAI:** necesita una clave de pago, variables en Vercel, un secreto en Supabase y corregir y aplicar una migración. Nunca se ha probado con la API real y publica sin revisión humana.
- **Repetir preguntas del archivo:** quien juega a diario las reconocería.

## Consecuencias

- El 29 de marzo de 2027 vuelve a no haber reto si no se escriben más jornadas o se activa la generación.
- Hasta entonces no hay «lunes de la comunidad» ni preguntas de actualidad.
- Las respuestas de los próximos meses están en un repositorio público, aunque `/api/day` ya no las sirve antes de su día.
- Algunos datos cambian con el tiempo (récords, población, precios). Cada pregunta dice de cuándo es el dato en `assumptions` o en su fuente.

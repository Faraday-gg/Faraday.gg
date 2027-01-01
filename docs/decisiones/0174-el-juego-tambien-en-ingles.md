# 0174. El juego también en inglés, con el español de origen

- **Estado:** vigente
- **Fecha:** 2026-12-31
- **Quién:** Luis, con Claude Code
- **Tema:** plataforma

## Contexto

Todo el juego estaba solo en español: pantallas, preguntas, gráficas, respuestas de Ascensión, correos, avisos, páginas legales y la app de iPhone. Luis quiere que se pueda jugar entero en inglés sin dejar de estar en español.

## Decisión

- **Dos idiomas: español e inglés de Estados Unidos.** El español es el de origen y el de por defecto. No se mira el idioma del navegador: el inglés se elige en el selector o con `?idioma=en`.
- **La clave de cada texto es el propio texto en español.** El código sigue leyéndose en español y, si falta una traducción, sale el español. El inglés va en diccionarios aparte (`idiomas/en/`), que una herramienta junta.
- **Lo que se guarda y lo que se compara va en español**, y se traduce al enseñarlo. La base de datos no cambia: no hay migración. El idioma de cada jugador se apunta en lo que ya se guarda de su progreso.
- **Las preguntas, las gráficas y las respuestas en inglés se ponen encima de las españolas al responder** (`content/en/`). Si la pregunta española ha cambiado desde que se tradujo, sale en español antes que una traducción vieja.
- **Los avisos y los correos van en el idioma de quien los recibe**, no de quien los provoca.
- **En Ascensión, jugando en inglés gana el nombre inglés.** Se siguen aceptando los nombres en español, y siempre se guarda la respuesta española: la rareza y las clasificaciones son las mismas para todos.
- **Al traducir no se convierten unidades ni monedas.** Las cifras son las mismas; solo cambia cómo se escriben. Quien juega sí puede [responder en otra unidad](0173-elegir-la-unidad-al-responder.md), con las mismas opciones y cuentas en los dos idiomas. La moneda del juego es *farads*.
- **De las páginas legales vale la española.** La inglesa es una traducción de cortesía y lo dice.
- **Cambiar de idioma recarga la página.**
- Cómo se marca un texto y dónde está cada cosa: [idiomas](../modulos/idiomas.md). Términos y tono: [glosario](../modulos/idiomas-glosario.md).

## Qué se descartó

- **Elegir el idioma por el navegador:** por ahora el juego es para España y Latinoamérica, y el inglés no lo ha leído nadie de habla inglesa.
- **Claves con nombre (`pase.titulo`) y el español en otro diccionario:** obligaba a reescribir todas las pantallas y a leer el código sin saber qué dice.
- **Otra web para el inglés:** dos despliegues y dos contenidos que mantener.
- **Guardar las respuestas y los textos en el idioma de quien juega:** partiría las clasificaciones y obligaría a migrar la base de datos.
- **Pasar a millas, libras o dólares:** cambiaría las respuestas y habría dos juegos distintos.

## Consecuencias

- Un texto nuevo no está terminado hasta que está marcado y traducido: `tests/idiomas-completo.test.mjs` falla si falta uno, y también si una pregunta, una gráfica o una categoría no tiene su inglés.
- Quien cambia una pregunta en español sube su `revision`, y esa pregunta sale en español hasta que se vuelva a traducir.
- Quien cambia una página legal cambia la inglesa en la misma PR.
- Siguen solo en español lo que escriben los jugadores, los retos que escriba OpenAI, los correos de Supabase para entrar con código y la página privada de denuncias. Lo pendiente está en [mejoras](../mejoras/README.md).
- La categoría de Ascensión que depende de cómo se escribe el nombre en español (territorios que empiezan y acaban por la misma letra) lo dice en su título inglés.

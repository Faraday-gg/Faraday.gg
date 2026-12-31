# 0173. Elegir la unidad al responder

- **Estado:** vigente
- **Fecha:** 2026-12-31
- **Quién:** Luis, con Claude Code
- **Tema:** reto

## Contexto

Cada pregunta tenía una sola unidad, casi siempre métrica. Luis vio en el juego fermi.gg que se puede responder en pies o en metros y pidió llevarlo a todas las preguntas, con unidades que tengan sentido en cada una, para que el juego sirva en cualquier país. fermi.gg solo ofrece un interruptor métrico/imperial, y solo en una de cada diez preguntas; aquí se pide más.

## Decisión

- **Una lista corta por pregunta**, de 2 a 5 unidades: las vecinas de la original y sus equivalentes del otro sistema (una pregunta en metros ofrece cm, metros, km, pies y millas). Vale para longitud, peso, volumen, velocidad, superficie, temperatura y tiempo.
- **Lo que se cuenta y el dinero llevan la misma escala en todas las preguntas:** unidades, miles, millones y miles de millones. Y docenas en lo que se cuenta por docenas. La moneda no se cambia.
- **Los ritmos** («galletas/s») se pueden dar por segundo, minuto, hora o día.
- **Sin elección:** proporciones y porcentajes («veces», «de cada 100»).
- **Las opciones salen del texto de la unidad** y, en unas pocas excepciones, del identificador de la pregunta. **Nunca de la respuesta:** si «millones» saliera solo cuando la cifra es grande, regalaría la pregunta.
- **El servidor no cambia.** El navegador convierte la cifra a la unidad de la pregunta antes de enviarla, también cuando se acaba el tiempo. La nota es una proporción, así que no depende de la unidad.
- **Sale marcada la unidad de la pregunta** o, con el sistema imperial, su pareja natural (metros → pies, km → millas). Solo se recuerda el sistema: el de la última medida elegida o, sin ninguna, el del primer idioma del navegador (imperial para Estados Unidos, Liberia y Myanmar). Las escalas y el tiempo no se recuerdan.
- **Cambiar de unidad no cambia la cifra escrita.**
- **El resultado sale en la unidad en la que se respondió**, con la original al lado. El cálculo y la explicación siguen en la original.
- Vale en el reto diario, el archivo, las prácticas y los duelos de estimación.

## Qué se descartó

- **Solo el interruptor métrico/imperial**, como fermi.gg: deja fuera el tiempo y las cosas que se cuentan, que son la mayoría de las preguntas.
- **Guardar las opciones en cada pregunta:** habría que republicar todo el contenido y cambiar la base de datos, y las preguntas de la comunidad o generadas se quedarían sin selector. Con la tabla por unidad, lo tienen solas.
- **Ajustar las opciones al tamaño de la respuesta:** da pistas.
- **Recordar la última unidad elegida:** quien elegía millas en una pregunta de kilómetros las veía en la siguiente de metros, y una unidad que no esperas es una respuesta mal enviada.
- **Cambiar de moneda:** haría falta un tipo de cambio con fecha.
- **Convertir la cifra escrita al cambiar de unidad:** quien escribe 100 y elige millas quiere decir 100 millas.

## Consecuencias

- Una pregunta con una unidad nueva tiene que añadirla a `dist/medidas.js`: lo vigila la prueba `medidas`.
- La unidad en la que se respondió solo se guarda en el navegador. En otro aparato, el resultado sale en la original.
- Con °F, la nota sigue siendo la proporción en °C, y una cifra que no pase de 0 °C no se puede enviar.
- Los enunciados y las explicaciones siguen escritos en la unidad original.

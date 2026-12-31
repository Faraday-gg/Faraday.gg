# 0159. Ascensión: tres segundos para leer, el premio al llegar y preguntas de todos los días

- **Estado:** vigente
- **Fecha:** 2026-12-30
- **Quién:** Luis, con Claude Code
- **Tema:** ascension
- **Nota:** Encargo de Luis: «mejorar el juego de Ascensión y hacerlo más parecido a krillion.io».
- **Antecedentes:** [0123](0123-vuelo-y-sonido-de-ascension.md), [0136](0136-ascension-pixel-art-y-variedad.md) y [0140](0140-ascension-45-segundos.md), que siguen valiendo salvo lo de abajo.

## Contexto

Se jugaron partidas enteras a Krillion y a otros 21 juegos web de una partida al día. Lo que engancha es el ritmo (leer, escribir, subir, saber qué has sacado al llegar) y que a cualquiera se le ocurre algo en dos segundos. Ascensión enseñaba el premio antes del vuelo, llenaba de texto cada pausa y preguntaba sobre todo por listas cerradas: elementos, premios Nobel o países.

## Decisión

**Ritmo**
- Tres segundos para leer sin reloj y después los 45 de siempre. Al llegar a cero se envía lo que haya escrito.
- El nivel, los puntos y los metros no se ven hasta que el avatar llega. Lo raro vuela más tiempo, de 2,2 a 4,8 segundos, y un toque lo termina.
- Listas, fuentes y respuestas de los demás, al final.

**Preguntas**
- 33 listas abiertas y largas (frutas, series, cosas que se enchufan, razas de perro…), con nombres de España y de América: unas 25.000 respuestas. Cada una la puntuó a ciegas otro agente en lo reconocible.
- Cada día salen cinco abiertas y dos cerradas, las que más tiempo llevan sin salir. Una abierta vuelve a los seis días y una cerrada, al mes.
- Nivel nuevo de 15 puntos, «Muy vista»: la que uno cree original y dicen muchos.
- Una errata clara se corrige sola. Si solo se parece, o la palabra existe en otra lista, se pregunta «¿Querías decir…?» y no se pierde la ronda.

**Motivos para volver**
- Cinco rangos para la nota, tarjeta para compartir sin destripar y racha propia. La mejor racha regala acompañantes de vuelo a los 5, 14, 30, 60 y 100 días: no se venden ni se pierden.
- Cuántas personas dieron tu misma respuesta se enseña solo desde 20 partidas terminadas ese día.

## Alternativas descartadas

- **Puntuar según lo que responde la gente.** Con pocos jugadores sería ruido, y se podría amañar.
- **Copiar su océano, sus frases o sus preguntas.** Solo se toma el ritmo. El cielo, el propulsor, las listas y los textos son de Faraday.
- **Bajar a 30 segundos.** Los 45 los decidió Luis.

## Consecuencias

- La partida guarda los identificadores de sus preguntas, no una copia entera: ocupa unos 450 bytes. **Las partidas nuevas no las entiende la versión anterior del servidor:** si hubiera que volver atrás, las de ese día fallarían hasta el siguiente.
- Al publicar un banco con otra versión, la diaria de quien no la haya abierto cambia. Conviene hacerlo cerca de medianoche.
- Las preguntas que cruzan dos condiciones salen uno de cada cuatro días, antes a diario: hay ocho y repetirlas más cansaría.
- La racha busca por jugador sin índice. Con muchos jugadores hará falta uno en `(scope, player_hash, day)`.

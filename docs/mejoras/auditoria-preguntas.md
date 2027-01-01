# Datos de las preguntas: criterio y qué vigilar

Las preguntas se auditaron una a una en diciembre de 2026. Lo que cambió está en [auditoria-2026-12.md](../../research/auditoria-2026-12.md).

## Criterio

- **Manda el último dato publicado por la fuente más directa.** Si otra fuente seria da otra cifra, se dice en `assumptions`.
- Cada cifra lleva una fuente que alguien ha abierto y que la dice de verdad. Que el enlace cargue no basta.
- Un supuesto del juego (lo que pesa una maleta, lo que dura un gesto) vale si es razonable y se declara como supuesto.
- Al corregir, el primer agente abre las fuentes y rehace la cuenta. El segundo calcula la suya **antes** de ver la del juego.
- No cambies el objetivo de una pregunta ya publicada con el mismo id: usa uno nuevo ([0088](../decisiones/0088-conservar-referencias-publicadas.md)). Para corregir su cifra, sigue la [0151](../decisiones/0151-corregir-la-cifra-de-preguntas-jugadas.md).
- **No ejecutes tal cual los programas de `research/` que preparan Traza y Ascensión:** devuelven los datos de antes de la auditoría.

Errores que más se repetían: datos de hace dos años, cifras redondas de internet que la fuente no da, el peso o la medida de otra cosa y frases que dejaban de ser verdad al hacer la cuenta.

`node research/auditar-preguntas.mjs --json` hace el inventario del repositorio con valor calculado, respuesta, fuentes y alertas. No usa la red.

## Datos por vigilar

Estaban al día el 27-12-2026, pero es fácil que cambien antes de que salga la pregunta o poco después. Las fechas son de 2027.

| Sale | Dato | Dónde mirarlo |
| --- | --- | --- |
| 2/1 | Estrellas del Paseo de la Fama de Hollywood | Web del paseo |
| 7/1 | Ceros quitados al bolívar, si Venezuela vuelve a cambiar la moneda | Banco Central de Venezuela |
| 14/1 | Récord de distancia de un avión de papel | Guinness |
| 20/1 | Récord de salto con pértiga de Duplantis | World Athletics |
| 21/1 | Población de España (sale en varias preguntas) | INE, estadística continua |
| 28/1 | Mensajes diarios de ChatGPT | OpenAI |
| 30/1 | Naranjos de Sevilla | Ayuntamiento |
| 6 y 7/2 | Carnavales de Río y de Oruro | Organizadores, tras la edición de 2027 |
| 11/2 | Exportación de flores de Colombia | Asocolflores |
| 12/2 | Cuenta de Big Mac de Don Gorske | Guinness |
| Archivo | Salario mínimo de 2027 (1.286 € según el BOE) y visitantes del Louvre de 2026 | BOE y museo |

## Dudas vistas al traducir

Salieron al pasar las preguntas y las gráficas al inglés. No se ha tocado el español ni se han abierto las fuentes. Al corregir una, sube su `revision` y corrige también su inglés (`content/en/`).

| Dónde | Qué |
| --- | --- |
| 2026-12-29-2 (lince) | «28 veces más» debería ser «28 veces»: 2.663 ÷ 94 = 28 |
| `historia-mundial-ventaja` (Traza) | El título pregunta cuántos goles hubo y la gráfica mide la diferencia. El inglés ya pregunta por la diferencia |
| 2026-08-13 | El tema dice «Donuts» y la pregunta 1 es de Oreo |
| 2026-12-13-1, paso 3 | «un estadio lleno, y aún sobraría gente para la grada» no se entiende |
| 2026-12-11-1, paso 1 | Dice «cientos de millones de toneladas» y son 139,4 millones |
| 2027-03-19-2 | «58 metros de grosor», pero se usa como contorno |
| 2026-09-18-3, último paso | Compara Estados con plazas de San Pedro |
| 2026-10-21-3 | Da por cerrada la tercera vuelta y salen 2,99 |
| Tomatina (`dist/questions.json` y `content/banco-base.json`), paso 2 | «unas 100.000 kg» → «unos» |
| 2026-09-21-1 | 6.988 plazas en la fuente y 7.084 en la ficha |
| 2026-10-02-2 | Parte de 68 millones de habitantes y usa 60 |
| 2026-09-20-1 | «casi todo el valor es plata», frente a 714,07 € y 761,09 € |
| 2026-10-10-3 | Los 75 caballos no encajan con relevos cada 10-15 millas |
| 2026-10-16-1 | 9.987.128 está redondeado antes de multiplicar |
| 2027-03-15-1 | Dos fuentes con el mismo `fact` |
| `wiki-La_casa_de_papel` (Traza) | Fecha en 2018 el estreno en Netflix; puede ser diciembre de 2017 |
| 2026-08-22-3, 2026-08-30-1 y 2026-09-10-1 | Redacción: «Con las unas 850 columnas», «das miles cada hora» (son 1.020) y «La Fórmula 1 mide 3,337 km» |
| `historia-huracan-tropicos`, `historia-f1-sebastian-vettel`, `wiki-Copa_Libertadores`, `wiki-Tour_de_Francia` (Traza) | Redacción: una frase redundante, «por dorsal y piloto» no se entiende y a dos títulos les falta el artículo |

## Preguntas doradas de la PR #211

Las 31 preguntas de esa PR, sin fusionar, también se comprobaron. No se han tocado. Antes de fusionarla conviene corregir diez:

| Pregunta | Qué falla |
| --- | --- |
| `dorada-04` | El Transiberiano cruza ocho husos horarios; siete son las horas de diferencia |
| `dorada-07` | La NASA dice 925.335 libras; con las 925.000 escritas la cuenta no da la respuesta |
| `dorada-08` | La cuenta usa 1,609 y la respuesta, 1,609344 |
| `dorada-16` | El diámetro del Sol es de 1.391.400 km, no 1.392.700 |
| `dorada-19` | Las mediciones del Nilo llegan a 7.088 km, no a 6.853 |
| `dorada-20` | Hyperion medía 116,22 m en 2026, no 115,9 |
| `dorada-23` | Ethnologue cuenta 7.170 lenguas en su edición de 2026, no 7.168 |
| `dorada-29` | El estudio más reciente da 206.000 m³/s para el Amazonas, como el resto del juego |
| `dorada-30` | El recuento de 2023 da 32 billones de células de media entre hombre y mujer, no 37,2 |
| `dorada-31` | La página enlazada no trae ni las coordenadas ni la distancia |

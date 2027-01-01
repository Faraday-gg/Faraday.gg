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
| Archivo | Cosecha mundial de bananas de 2026 (la de 2025 salió el 31-12-2026) | FAOSTAT, cultivos |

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

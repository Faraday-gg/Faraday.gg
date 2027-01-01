# Idiomas

El juego se escribe en español y se traduce al inglés. El español es el texto de origen y el idioma por defecto; el inglés va en diccionarios aparte. Los términos y el tono del inglés están en el [glosario](idiomas-glosario.md).

## Qué idioma ve cada uno

- Hay dos: `es` y `en` (inglés de Estados Unidos, `en-US`).
- Por defecto, español. No se mira el idioma del navegador: `DETECTAR` en `dist/i18n.js` está en `false`.
- Se elige en la cabecera de la portada (`ES | EN`), en su pie, en «Tu cuenta» o abriendo la web con `?idioma=en` (o `?idioma=es`). Se guarda en `localStorage` (`faraday-idioma`) y en la cookie `faraday_idioma`, que es la que lee el servidor.
- Si falta lo guardado en `localStorage`, vale la cookie: borrar la cuenta vacía el almacenamiento y el idioma no se pierde.
- Si al cargar la cookie no coincide con el idioma, la página se recarga una vez porque `daily-content.js` ha podido pedirse ya en el otro. Si no se puede guardar la cookie o recargar, se vuelve a pedir el calendario con `?idioma=` antes de arrancar el juego.
- El selector lleva códigos y no banderas porque una bandera es un país, no un idioma: la de España deja fuera a quien juega desde América.
- Cambiar de idioma recarga la página: el idioma no cambia con la página abierta. Por eso el selector no está en las barras de juego.
- Un botón con `data-idioma="en"` cambia el idioma sin más código. La app de iPhone lleva el mismo selector. Al prepararla, `scripts/ios/preparar-web.mjs` quita de `i18n/en.js` los textos de las pantallas que no viajan; `scripts/ios/textos.mjs` busca en el inglés palabras que allí no pueden salir ([app de iPhone](app-iphone.md)).
- El servidor mira por orden `?idioma=` en la dirección, la cabecera `X-Faraday-Idioma` y la cookie `faraday_idioma`. Si no hay nada, elige español. Tanto la app de iPhone como la web mandan la cabecera al pedir `/api/…` para que cambiar de idioma en otra pestaña no afecte a la partida abierta. En la web, `daily-content.js` se pide con la cookie.

## Cómo se marca un texto en la web (`dist/`)

`dist/i18n.js` se carga el primero y crea `window.I18n`. Cada archivo pide su etiqueta con su **espacio**, que es el nombre del archivo sin extensión (`dist/pase.js` → `pase`, `dist/armario/caras.js` → `armario-caras`, `dist/index.html` → `index`):

```js
const t=window.I18n?.de('pase')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
t`Termina en ${n} días`      // plantilla con huecos
t('Cofre')                    // cadena suelta
```

- **Todos los archivos usan ese trozo entero**, no solo los del servidor: casi todos se cargan también en alguna prueba que no tiene `I18n`, y ahí la reserva devuelve el español. Va dentro de la función que envuelve el archivo.
- En español, `t` devuelve exactamente el mismo texto que había. En inglés busca la clave en el diccionario del espacio; si falta, devuelve el español y la apunta en `I18n.faltan`.
- La clave es el texto en español con los huecos numerados: `Termina en {0} días`.
- `t` solo vale con textos escritos ahí mismo. `t(variable)` no se puede: la herramienta no sabría qué clave es.
- En un archivo que no va dentro de una función o un módulo, `const t` chocaría con el de otro archivo: ahí la etiqueta lleva un nombre propio (`const tApp=window.I18n?.de('app')??…`).
- Si una función tiene un parámetro o una variable `t` (el tiempo, por ejemplo), tapa la etiqueta: se cambia el nombre de uno de los dos. `comprobar` avisa.
- Si en un mismo archivo un texto en español necesita dos traducciones distintas, se pide una segunda etiqueta con otro espacio (`I18n.de('pase-botones')`).
- El inglés de los archivos que también carga el servidor (`dist/avatar.js`, `dist/chests.js`, `dist/categories.js`, `dist/casino-rules.js`, `dist/bets-rules.js`, `dist/archivo-vivo-rondas.js`) va además en `lib/idiomas-en.mjs`.

El HTML fijo (`dist/index.html`) se marca con atributos y se traduce antes de que arranque el resto:

- `data-i18n` en un elemento: la clave es su contenido en español, con sus etiquetas. Se sustituye todo su interior antes de que corra ningún otro guion. No se marca un elemento dentro de otro ya marcado.
- `data-i18n-attrs="aria-label title"`: traduce esos atributos; la clave es el valor de cada uno.
- El `<title>`, la descripción y los enlaces a `legal/` se traducen solos. Lo que lleva su propio `lang` no se traduce.

### Normas al marcar

1. Todo lo que un jugador puede leer u oír pasa por `t`: textos, `aria-label`, `title`, `alt`, `placeholder`, lo que se pinta en un lienzo, avisos, `alert` y `confirm`.
2. **Una frase, una clave.** No se montan frases con trozos (`'queda'`/`'quedan'` + número + `'premio'`/`'premios'`): en inglés el orden cambia. Se escribe la frase entera en cada rama: ``n===1?t`Te queda 1 premio`:t`Te quedan ${n} premios` ``.
3. El español tiene que salir igual que antes, letra por letra. Las pruebas lo vigilan.
4. Los números y las fechas que se enseñan usan `window.I18n?.locale||'es-ES'` en lugar de `'es-ES'`. Los que se usan para calcular (`en-CA` para sacar la fecha de Madrid) no se tocan.
5. No se marca lo que no se lee: clases, identificadores, nombres de acciones, claves de almacenamiento, valores que se comparan, direcciones y mensajes de `console`.
6. Lo que llega del servidor ya viene en el idioma del jugador: no se vuelve a traducir en la pantalla.

## Cómo se marca un texto en el servidor (`lib/`)

`lib/idioma.mjs` guarda el idioma de la petición en curso y da las mismas etiquetas. El espacio es `srv-` y el nombre del módulo (`lib/duelos.mjs` → `srv-duelos`).

```js
import {de,marca,traducir} from './idioma.mjs';
const t=de('srv-duelos');
return {error:t`Te faltan ${n} faradios`};
```

- `t` traduce en el momento en que se llama, con el idioma de quien hace la petición. `lib/api.mjs` atiende cada petición dentro de `conIdioma(idiomaDe(request), …)`; fuera de una petición, español.
- Una tabla que se crea al cargar el módulo no puede usar `t`: todavía no hay petición. Sus textos se marcan con `marca('srv-pase')`, que los deja en español, y se traducen al responder con `traducir('srv-pase',texto)`. Vale también con huecos (`` m`Máximo ${RULES.max}` ``). El espacio se escribe ahí mismo, no en una constante. Una respuesta fija guardada en una constante (`const failed={…}`) pasa a ser una función.
- **Lo que se guarda va en español.** Un texto que acaba en la base de datos se marca con `marca`, no con `t`, y se traduce al enseñarlo. Lo mismo lo que se compara.
- El apodo automático («Jugador 746») se guarda y se envía en español. Al enseñarlo pasa por `apodoVisible(nombre)` en el servidor y por `I18n.apodo(nombre)` en la pantalla.
- Los números y las fechas que van dentro de un texto usan `localeActual()`. `log(…)` no se marca.
- Un aviso o un correo va en el idioma de quien lo recibe, no de quien lo provoca: `conIdioma(await idiomaDeJugador(jugador),()=>…)`. `lib/avisos.mjs` y `lib/stripe.mjs` ya lo hacen, así que ahí basta con marcar.
- `idiomaDeJugador` (`lib/comunidad.mjs`) lee `stats.idioma` de `player_progress`. Lo apunta la acción `estado` de `/api/progreso` cuando cambia: es el último idioma en que ha jugado con su cuenta. Sin cuenta, español.
- Los archivos de `dist/` que carga el servidor crean sus tablas en español. Al responder se traducen con el espacio del archivo: `traducir('avatar',pieza.name)`. `lib/catalogo.mjs` y `lib/cofres.mjs` les pasan un `I18n` que sigue el idioma de la petición. Los que se cargan con `import` (`casino-rules`, `archivo-vivo-rondas`) no tienen `window`: su etiqueta se pide con `globalThis.I18n?.de('…')??…`.

## Dónde está el inglés

| Qué | Dónde | Quién lo usa |
| --- | --- | --- |
| Textos de pantallas y del servidor | `idiomas/en/<espacio>.json`: `{"clave en español": "English"}` | `scripts/idiomas.mjs juntar` hace con ellos `dist/i18n/en.js` y `lib/idiomas-en.mjs` |
| Preguntas del reto y del archivo | `content/en/jornadas/`, `content/en/archivo/`, `content/en/piloto/` (un archivo por día) y `content/en/banco-base.json` | El servidor las superpone a la pregunta en español |
| Preguntas y temas que ya solo están en la web | `content/en/solo-web.json` | Igual |
| Traza | `content/en/tendencias*.json`, con el mismo nombre que el archivo en español | Igual |
| Ascensión | `content/en/ascension.json` (lo general) y `content/en/ascension/<categoría>.json` | Igual |
| Páginas legales | `dist/legal/en/` | Enlaces del juego cuando está en inglés |

`dist/i18n/en.js` y `lib/idiomas-en.mjs` se generan y se guardan en Git. Nunca se editan a mano: se cambia el `.json` y se vuelve a juntar.

Supabase guarda solo el español. El inglés del contenido no pasa por la base de datos ni por `scripts/publicar-contenido.mjs`: viaja con la función de Vercel.

### Un día de preguntas en inglés

Mismo nombre de archivo que el día en español. Solo lleva lo que se lee; nunca la respuesta, las direcciones ni los identificadores.

```json
{
  "id": "2027-01-01",
  "theme": "…",
  "questions": {
    "jornada-2027-01-01-1-v2": {
      "revision": 1,
      "tag": "…", "title": "…", "detail": "…", "unit": "…",
      "math": "…", "assumptions": "…", "confidence": "…",
      "sources": [{"title": "…", "fact": "…"}],
      "reasoning": {"heading": "…", "steps": ["…"]},
      "calc": {"intro": "…", "rows": [{"label": "…", "value": "…"}], "result": "…"},
      "image": {"alt": "…"}
    }
  }
}
```

- `revision` es la de la pregunta en español que se tradujo. Si no coincide con la publicada, el jugador ve esa pregunta en español. También si el título publicado no es el del repositorio (hay identificadores que en la web llevan otra pregunta) o si una lista no tiene los mismos elementos.
- Las cifras de `referenceExpression` las pasa el servidor a la forma inglesa: no va en el archivo.
- Lo hace `lib/contenido-idioma.mjs`, con una copia y justo al responder: el día, el calendario, los duelos y el reto extra. Quien enseñe una pregunta en otro sitio la pasa por `traducirPregunta`.
- Las listas (`sources`, `steps`, `rows`) llevan los mismos elementos y en el mismo orden que en español. Un campo que no existe en español no se pone.
- `content/en/banco-base.json` es `{"questions": {…}}`, con la misma forma.
- El nombre del día («Lunes») no va: lo pone el servidor.

### Lo que ya solo está en la web

La web conserva preguntas que el repositorio no tiene: las de plantilla (`daily-v1-…`) de siete días de noviembre de 2026 y las que se jugaron con otro enunciado o se han corregido con `content/correcciones-web.json`. Su inglés está en `content/en/solo-web.json`, que lleva también el español publicado porque no hay otro sitio de donde leerlo:

```json
{
  "days": {"2026-11-16": {"es": "<tema publicado>", "en": "…"}},
  "questions": {"<id>": {"es": {"revision": 1, "title": "…", "…": "…"}, "en": {"revision": 1, "title": "…", "…": "…"}}}
}
```

- `es` y `en` tienen la misma forma que una pregunta de un día. `es` solo sirve para casar y para comprobar: nunca se enseña ni se publica.
- Vale la regla de siempre: mismo identificador, misma `revision` y mismo título. El tema, para su día y si es el mismo.
- **Quien añada o cambie una corrección en `content/correcciones-web.json` cambia aquí `es` y `en`** con la revisión nueva. El comprobador da error si no cuadran.
- Si lo publicado cambia por otro camino, esa pregunta vuelve a salir en español y aquí no avisa nadie.

### Las unidades en inglés

- Una pregunta traducida lleva dos unidades: `unit`, la que se lee («million dollars»), y `unitEs`, la española («millones de dólares»). La pone `lib/contenido-idioma.mjs`; quien arme una pregunta campo a campo, como los duelos, tiene que pasarla.
- Qué opciones hay y cómo se convierte lo decide siempre la española ([elegir la unidad](../decisiones/0173-elegir-la-unidad-al-responder.md)). La inglesa solo da nombres: otra conversión sería una respuesta mal puntuada.
- Los nombres de las medidas y las escalas están en `idiomas/en/medidas.json`. Lo que se cuenta sale de `unit`, sin su escala ni su ritmo: por eso se escribe `million …`, `billion …`, `…/s` o `… per minute`.
- En qué unidad se respondió se guarda por identificador, y la cifra a medias, a la española: cambiar de idioma no las cambia.
- En iPhone, el calendario inglés guardado antes del selector no trae la unidad original. La app solo reutiliza copias inglesas con `conUnidadesOriginales`, también al recuperar días que el servidor no ha podido leer. Hasta recibir una copia nueva usa el calendario en español que viaja en la app, si lo hay.
- Sin `unitEs` (las preguntas de la comunidad) manda `unit`: «thousand toallas».
- Las listas que pasan por `lista(…)` en `dist/medidas.js` reconocen unidades españolas y no se traducen: `comprobar` se las salta (`RECONOCEN`).

### Traza y Ascensión en inglés

- Traza: `{"<id>": {"es": "<título en español>", "title", "detail", "unit", "labels", "source": {"title", "provider", "license"}, "context": {"story"}}}`. Solo los campos que la gráfica tenga. `es` sirve para avisar si el español cambia.
- Ascensión, por categoría: `{"es": "<título en español>", "title": "…", "description": "…", "answers": {"<nombre en español>": "English name"}}`. Están **todas** las respuestas, también las que se escriben igual. Si hacen falta más formas de escribirla: `{"name": "…", "aliases": ["…"]}`. Los plurales, los singulares y el artículo los pone el juego: no hacen falta como alias. En inglés se siguen aceptando los nombres y alias en español, pero gana lo inglés: que una forma inglesa sea también un alias español de otra respuesta es solo un aviso; que valga para dos respuestas en inglés es un error. Puede llevar además `excludedGuesses` (lo que en inglés tampoco vale) y `sources` (los títulos de las fuentes, en el mismo orden).
- Lo hace `lib/juegos-idioma.mjs`, al responder. Si `es` no es el título en español de ahora, sale en español.
- `content/en/ascension.json` lleva lo general: `{"rarityNote": "…", "attribution": "…"}`.

### Las páginas legales en inglés

- Están en `dist/legal/en/`, con el mismo nombre de archivo que en español. **Vale la española:** la inglesa es una traducción de cortesía y lo dice arriba (menos la de ayuda).
- Quien cambia una cambia la otra en la misma PR, también la fecha. `tests/titular.test.mjs` compara títulos, `id`, listas, tablas, enlaces y fecha; que digan lo mismo hay que leerlo.
- No cargan `i18n.js`. Los datos del titular los pone `lib/titular.mjs` en el idioma del `<html lang>` de la página, con las claves de `srv-titular`.
- `dist/legal/desistir.js` es el mismo para las dos: cada texto lleva sus dos idiomas, `t('español','English')`.
- El apartado 7 de los términos usa las mismas frases que el correo de Plus (`idiomas/en/srv-correo.json`): si cambia uno, cambia el otro. Lo vigila `tests/desistimiento.test.mjs`.

## Comprobar

```bash
node scripts/idiomas.mjs comprobar dist/pase.js     # claves sin traducir, sobrantes, huecos que no cuadran y textos sin marcar
node scripts/idiomas.mjs extraer dist/pase.js       # crea o completa idiomas/en/pase.json con las claves que faltan
node scripts/idiomas.mjs pares pase                 # español e inglés lado a lado, para revisar
node scripts/idiomas.mjs ignorar dist/pase.js "Texto" # apunta un falso aviso en idiomas/ignorar.json
node scripts/idiomas.mjs juntar                     # rehace dist/i18n/en.js y lib/idiomas-en.mjs; con --comprobar solo mira si están al día
node scripts/idiomas-contenido.mjs content/en/jornadas/2027-01-01.json   # forma, revisión y cifras de un día
```

- Un texto sin marcar que no es para el jugador (un falso aviso) se apunta con `ignorar`, no a mano: varios pueden escribir a la vez en `idiomas/ignorar.json`.
- En el navegador: `http://127.0.0.1:4173/?idioma=en`. `I18n.faltan` dice qué claves se han pedido y no estaban.
- Lo que `comprobar` no mira nunca, con su porqué, está en `NO_SE_MIRAN` (`scripts/idiomas.mjs`).
- `tests/idioma-servidor.test.mjs` prueba el idioma de cada petición y por dónde salen las preguntas. `tests/idiomas.test.mjs` prueba las herramientas y falla si los archivos generados no están al día. `tests/idiomas-completo.test.mjs` pasa `comprobar` a todo el juego y mira que cada pregunta tenga su inglés.

## Qué no se traduce

- Las preguntas de plantilla (`daily-v1-…`) que no estén en `content/en/solo-web.json`. Solo saldría una nueva si faltara una jornada escrita a mano.
- Lo que escriben los jugadores: nombres, chat y preguntas de la comunidad.
- Los retos que escriba OpenAI: salen solo en español hasta que el generador escriba también el inglés.
- La copia de respaldo `dist/questions.js`, que solo se ve si la API no contesta.
- La plaza en 3D (`dist/lobby.js`, `dist/lobby-world.js`), que no se carga, y la página privada de denuncias.
- Los correos que manda Supabase para entrar con código: su plantilla está en el panel de Supabase.

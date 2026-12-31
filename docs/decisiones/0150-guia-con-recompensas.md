# 0150. Guía de la web con recompensas, por capítulos y sin molestar

- **Estado:** vigente en parte
- **Fecha:** 2026-12-26
- **Quién:** Luis, con Claude Code
- **Tema:** interfaz
- **Cambiada por:** [0157](0157-freno-a-las-cuentas-en-serie.md)
- **Relación:** paga como la bienvenida y el pase ([0133](0133-pase-de-batalla-de-misiones.md)), con el libro contable de la [0057](0057-libro-contable-de-faradios.md); amplía el tope de la primera subida de la [0065](0065-cierre-de-la-economia-en-el-servidor.md); usa el vuelo de faradios de la [0068](0068-faradios-que-vuelan-al-saldo.md) y el estilo de la [0148](0148-pulido-general-y-tema-electrico.md). Sin migración.

## Contexto

Quien entra por primera vez ve muchas cosas a la vez (reto, duelos, tres juegos más, armario, misiones, ligas, mercado) y nadie se las explica. Luis pidió una guía como la de otras webs: avisos que señalan cada parte y la explican, con recompensa, que se pueda saltar sin problema y que vuelva a salir sola de vez en cuando o cuando el jugador vaya a hacer algo.

## Decisión

### Ocho capítulos cortos

| Capítulo | Avisos | Premio |
|---|---|---|
| Bienvenida | 4 | 50 ≈ |
| Reto diario | 4 | 30 ≈ |
| Armario | 4 | 30 ≈ |
| Misiones y cofres | 3 | 30 ≈ |
| Duelos | 4 | 30 ≈ |
| Los otros juegos (Traza, Ascensión y Archivo Vivo) | 3 | 30 ≈ |
| Amigos y ligas | 3 | 30 ≈ |
| Mercado | Su propia bienvenida, que ya existía | 30 ≈ |
| **Todos** | | **260 ≈ y un cofre Rayo** |

- Cada aviso lleva «Saltar», «Atrás», «Siguiente» y por dónde va. El último botón dice el premio. Escape también salta.
- Saltar no pierde nada: el capítulo queda pendiente en el panel «Guía», al que se llega por el menú y por un botón de la portada que lleva un punto mientras quede algo. Desde ahí se empieza, se repite (sin volver a cobrar) y se apaga o enciende que salga sola.
- Tocar un botón o un enlace señalado lo abre de verdad y aparta la guía, sin contar como salto; si lo que abre tiene capítulo propio sin ver, sale antes. Lo señalado que no abre nada no hace nada.
- El aviso nunca tapa lo que señala: si no cabe al lado, señala una parte más pequeña o sale centrado y sin foco.

### Cuándo sale sola

La regla es una función sin efectos (`Guia.decide`, en `dist/guia.js`).

- **Jugador nuevo:** la bienvenida, con la portada quieta un segundo. Si llega con una invitación (valga o no el código), nada sale solo hasta que la atiende y vuelve a la portada.
- **Primera vez en cada sección:** su capítulo, una vez. En el reto y en los juegos con reloj sale al tocar el botón, **antes** de abrirlos, y al acabar (o saltar) se abre lo que se había tocado. A quien ya ha jugado alguna vez a ese juego no le sale: llegaría tarde y le retrasaría la partida. Ese capítulo queda en el panel, con su premio.
- **Al volver otro día:** una tarjeta que no bloquea nada y se va a los 10 segundos. Al día siguiente, a los 3 días de esa, a los 7 y a los 14; después, nunca más.
- **Quien ya jugaba:** solo la tarjeta «Nuevo: guía con premios», una vez. También quien entra en un navegador nuevo con una cuenta que ya había jugado y no ha cobrado ningún capítulo, si la guía aún no ha empezado en ese navegador.
- **Dos capítulos saltados seguidos:** deja de salir sola, lo dice una vez, en la portada, y se puede deshacer. Solo cuentan los que han salido solos.
- **Topes:** tres capítulos por visita y 30 segundos entre dos apariciones. No cuentan para lo que el jugador toca: si pulsa el reto justo después de la bienvenida, ve antes su capítulo (desde el 2026-12-29; antes se quedaba sin él y el reto empezaba sin explicar). Sí cuentan si acaba de saltarse un capítulo: quien salta no ve otro encima, y el resultado de su primera pregunta le explica qué es 1×.
- **Nunca** con una ronda o un reloj en marcha, con algo abierto encima, mientras se escribe o con la pestaña oculta. Las tarjetas se quitan al cambiar de pantalla, las monedas que vuelan también, el premio no se anuncia encima de una partida y el aviso del cofre final espera a que no haya ninguna. Un reloj abandonado hace días no cuenta.
- **Sin trabajo de fondo:** con la guía completa, apagada o la pestaña oculta no queda ningún reloj en marcha.

### Quién paga

- **Con cuenta, el servidor:** acción `guia` de `/api/progreso`, con las reglas en `lib/guia.mjs`. Se guarda en `player_progress.stats.guia` y se apunta en el libro con el motivo `guia` y el capítulo como referencia, así que no se paga dos veces. Un capítulo desconocido se rechaza.
- **Sin cuenta, el navegador**, como los demás premios de invitados.
- **Fuera del tope diario** de 400 ≈: es un premio único.
- **Al crear la cuenta después**, los capítulos cobrados viajan con el progreso. Esa primera subida los apunta en el libro capítulo a capítulo, con la misma referencia que el cobro normal: aunque otra subida borre lo declarado, no se pagan dos veces. También admite las piezas compradas con ellos y el cofre final.
- **Si falla la red** al cobrar, o la cuenta aún no está enlazada, el capítulo queda como terminado. Se cobra al volver a enlazar la cuenta o desde el panel. Si se termina otro mientras se cobra uno, espera su turno.

### Las cifras

Se quedan las propuestas. Los 260 ≈ son algo más de un día de un jugador diario (unos 239 ≈ al día según la [0066](0066-cifras-de-la-economia-nueva.md)) y se cobran una sola vez en la vida, así que no mueven la economía. Dan para estrenar el armario con cuatro o cinco piezas de las sencillas (desde 50 ≈), que es lo que se busca ahora que casi todo se paga ([0149](0149-armario-casi-todo-de-pago.md)).

### Cuentas falsas

El servidor no puede saber si alguien ha leído los avisos: quien pida los ocho premios los cobra. Una cuenta nueva pasa de traer 100 ≈ a poder sumar 360 ≈ y un cofre. Se pueden pasar a otra cuenta comprándole caro un artículo en el mercado: para **vender** hace falta nivel 10 y correo comprobado, pero para **comprar** no. Quitando la comisión del 10 %, cada cuenta falsa puede dar a la principal unos 324 ≈, frente a los 90 ≈ de antes. También podría comprar un artículo de colección y pasarlo por un intercambio. Las piezas normales que da el cofre no se pueden pasar. Con la [0154](0154-que-se-guarda-al-crear-la-cuenta.md) son 460 ≈ (unos 414 para la principal): se aceptan también los faradios del cofre de bienvenida.

Lo cierra la [0157](0157-freno-a-las-cuentas-en-serie.md): nivel 10 para comprar a otros jugadores y para intercambiar. No se cerró aquí porque esa vía ya existía, pide una cuenta por cada cobro y cambiarla afecta al mercado. Si se ve abuso en el libro (motivo `guia` seguido de `mercado-compra`), lo más sencillo es pedir un nivel mínimo para comprar a otros jugadores y para intercambiar.

### Código

- `dist/guia.js` y `dist/guia.css` (nuevos): capítulos, reglas de aparición y pantalla, sin librerías. Lo que es de la pantalla se guarda en `casi-casi:guia`.
- `lib/guia.mjs` (nuevo): cifras y cuentas. `lib/comunidad.mjs`: la acción `guia` y lo cobrado antes de la primera subida.
- `dist/progress.js`: `payGuide`, `guide` y `played`. `dist/index.html`: el botón de la portada y la entrada del menú.
- `tests/guia.test.mjs` (nuevo, en la lista de [AGENTS.md](../../AGENTS.md)): comprueba también que las cifras del servidor y del navegador coinciden.

## Alternativas descartadas

- **Un recorrido largo al entrar.** Es lo que la gente salta sin leer.
- **Una librería de guías.** Añade peso y una dependencia para algo que hace un `<dialog>` del navegador.
- **Enseñar el capítulo del reto dentro de la pregunta.** Gastaría el tiempo del jugador: el reloj empieza al verla.
- **Un capítulo por cada juego.** Serían diez, y tres de ellos de un solo aviso.
- **Meter el Salón.** Es un sitio de fichas de prueba con ruleta y póker, y juegan menores: la guía no lleva hasta él.
- **Reiniciar los avisos cada cierto tiempo.** Molesta a quien ya dijo que no.

## Consecuencias

- **Cada pantalla que cambie puede dejar un aviso sin nada que señalar.** No se rompe: el aviso sale centrado o se salta, pero conviene revisar `CHAPTERS` al rediseñar una sección.
- **Los textos caben en dos líneas a 375 px;** a 320 px algunos ocupan tres.
- **Quien toque un juego antes de 30 segundos tras saltarse un capítulo no ve el de ese juego.** Como después ya habrá jugado, queda solo en el panel y en la tarjeta de pendientes.
- **Cerrar sesión deja la guía sin cobrar en ese navegador.** Lo que se cobre ahí como invitado no pasa a una cuenta que ya existe.

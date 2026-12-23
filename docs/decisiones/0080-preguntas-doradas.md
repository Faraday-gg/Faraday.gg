# 0080. Preguntas doradas

- **Estado:** propuesta (código en la rama `feat/preguntas-doradas`; sin migraciones: no toca el esquema de Supabase)
- **Fecha:** 2026-11-16
- **Quién:** Luis, con Claude Code

## Contexto

Luis quiere un momento especial dentro de las partidas normales: una pregunta «dorada» que sale pocas veces, más difícil que las demás y de ámbito mundial (nada de España ni de países hispanohablantes), con un premio grande para quien casi la clava, la opción de volver a intentarlo viendo anuncios, música épica y un avatar que se vuelve loco.

## Decisión

### Cuándo sale

- **Un 2 % por hueco.** Un hueco es cada pregunta del reto de hoy (antes de la pregunta 1, 2 y 3) y cada ronda de un duelo 1 vs 1, normal o clasificatorio.
- **Reto diario (y, con él, las ligas).** Va como **pregunta extra antes** de la pregunta del día: no sustituye a ninguna, no cuenta para la puntuación diaria, ni para las ligas ni para las respuestas de la comunidad. Solo el reto de **hoy**; el archivo no tiene doradas. El servidor decide qué huecos son dorados con un número estable de (jugador, hueco) y un secreto, así que recargar no cambia lo que toca.
- **Duelos.** La ronda dorada **sustituye** a una ronda normal y **no quita vida a nadie**. Así no hay ventaja injusta ni se filtra la cifra por los puntos (con puntos y daño, la diferencia daría la respuesta). Cada jugador gana su cofre por separado.
- Para probar a mano, `DORADA_PROB=1 node preview-server.mjs` hace doradas todas las rondas de los duelos.

### Las preguntas

`content/doradas.json`: 31 preguntas de ámbito mundial (espacio, geografía, cuerpo humano, récords…), todas con cifra, cálculo y fuente. La prueba `tests/doradas.test.mjs` vigila que ninguna hable de España ni de países hispanohablantes. Son «más difíciles» por su magnitud (nadie sabe de memoria cuántas neuronas tiene el cerebro), no por ser rebuscadas.

### Acertar y el premio

- Se acierta a **menos de 1,2×** de la cifra real (el mismo multiplicador del juego: entre real ÷ 1,2 y real × 1,2).
- Premio: **80 % cofre épico y 20 % cofre legendario.** Se traduce en los cofres que ya existen: **Tormenta** (épico: una pieza épica segura, con un 12 % de que sea legendaria) y **Faraday** (legendario: una pieza legendaria segura). El cofre que toca es fijo para (jugador, hueco): no se puede volver a tirar.
- El premio llega como un **billete firmado** (HMAC) que genera el servidor al acertar. Con cuenta se cobra con `POST /api/progreso` (`cobrar-dorada`): una vez por hueco, a nombre de su dueño y con un tope de 3 cofres dorados al día. Sin cuenta se apunta en el navegador, como el resto de su progreso (con el mismo tope de 3 al día).

### Fallar y reintentar

- **La cifra real no se enseña a quien falla, ni cuánto se ha acercado.** Solo se enseña al acertar. Así no se puede aprender y repetir (el banco es pequeño) ni ir afinando.
- Hay **un reintento** por pregunta, tras ver **2 anuncios seguidos** (`Ads.sequence(2)`; con la suscripción no hay anuncios y el reintento es directo). Si se cierra un anuncio antes de tiempo, no hay reintento.
- En el reto, recargar tras fallar vuelve a la pantalla del fallo: no hay intento gratis.
- En los duelos, el reintento va por el servidor (`action: 'reintento'`) y se puede hacer en cualquier momento mientras exista el duelo, también desde el repaso final. El primer intento es el que cuenta en la ronda; el reintento solo vale para el cofre.

### Música y avatar

- `Sound.epic()` (dist/sound.js): bucle de cuatro compases a 140 pulsos en re menor, sin archivos (timbales, bajo al galope, cuerdas con reverberación, tema de metales y un barrido), solo mientras se responde una dorada. Respeta el botón de sonido.
- Avatar: nuevo ánimo `frenzy` y gesto `locura` (dist/avatar3d.js): brazos como aspas, cabeza de un lado a otro, saltos, ojos como platos, y un grito al aparecer la pregunta. Con «reducir movimiento» activado no se mueve.

## Alternativas descartadas

- **Sustituir una pregunta del reto por la dorada.** Rompería la puntuación diaria, las ligas y la distribución de la comunidad, que cuentan las tres preguntas fijas.
- **Que la ronda dorada del duelo también haga daño.** Los puntos darían la cifra real por la espalda y el reintento daría ventaja en la vida.
- **Reintentos ilimitados.** Con solo acierto/fallo como respuesta, se podría buscar la cifra a base de anuncios.
- **Enseñar la cifra tras el último fallo.** Con 31 preguntas se aprenderían de memoria.
- **Crear tipos de cofre nuevos «épico» y «legendario».** Ya hay seis cofres y su economía está simulada (decisiones 0055 y 0066); se reutilizan Tormenta y Faraday.

## Límites conocidos

- En el reto diario el servidor no cuenta los intentos por hueco (no tiene estado entre peticiones): el reintento lo controla el navegador. Lo que sí limita el servidor es el premio: un cofre por hueco, solo en huecos que él mismo ha sorteado y como mucho 3 al día con cuenta. Contarlo en el servidor necesitaría guardar los intentos con el progreso (ver [mejoras](../mejoras/README.md)).
- Los anuncios siguen siendo simulados (decisión 0039): cuando entren los reales, solo cambia `dist/ads.js`.
- La probabilidad y el reparto de cofres están en `GOLDEN` (`lib/doradas.mjs`); el tamaño del premio conviene revisarlo con el simulador de economía antes de pasar a producción.
- Variable de entorno opcional `DORADA_SECRET`: si no existe, se usa `SUPABASE_SECRET_KEY`. Cambiarla invalida los billetes sin cobrar y cambia qué huecos son dorados.

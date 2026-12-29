# 0156. Dos toques seguidos no borran, cobran ni destruyen nada

- **Estado:** implementada; pendiente de revisar
- **Fecha:** 2026-12-29
- **Quién:** Claude Code, por encargo de Luis (revisión de la web y la app)

## Contexto

Un doble toque borraba la cuenta, compraba un cofre al cerrar otro, confirmaba «Cambiar», «Reciclar» y «Fundir», aceptaba las normas de convivencia sin leerlas o empezaba a buscar rival: la pantalla nueva ponía otro botón justo debajo del dedo.

## Decisión

- **Una sola protección** (`dist/app.js`): un toque no cuenta si llega antes de 400 ms del anterior, a menos de 40 px, y ahí ya hay otra cosa. Repetir el mismo botón (también si cambia su texto, como la casilla de la ruleta que suma fichas, salvo que pase a pedir «Confirmar»), tocar otro que ya estaba a la vista, el teclado y los toques desde código pasan siempre.
- **Borrar la cuenta o los datos:** «Borrar para siempre» no responde hasta un segundo después de verse y va a la izquierda, lejos del botón que abre el paso (a la derecha).
- **Comprar un cofre pide confirmar**, como cambiar una misión.

## Alternativas descartadas

- **Ignorar todos los toques durante 400 ms al abrir cada pantalla:** había que avisar desde cada pantalla y se notaba al jugar deprisa.
- **Una espera distinta en cada botón con «Confirmar»:** deja fuera las pantallas que se abren encima de un botón.

## Consecuencias

Quien toque dos veces el mismo punto muy deprisa, con la pantalla cambiando entre medias, tiene que tocar otra vez. Lo comprueba `tests/toques.test.mjs`.

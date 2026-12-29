# 0155 — Lo jugado en varios dispositivos se suma

- **Fecha:** 2026-12-29
- **Quién:** Luis, con Claude Code
- **Estado:** implementada; pendiente de revisar. La migración `20261230120000_guardado_con_version` (sin aplicar) cierra el cruce que queda.
- **Modifica:** qué progreso manda al entrar, de la [0052](0052-preguntas-de-la-comunidad.md) y la [0154](0154-que-se-guarda-al-crear-la-cuenta.md)

## Contexto
Con la misma cuenta en la app y en la web, abrir una con datos viejos subía su copia entera y borraba lo jugado en la otra: días, medallas, misiones y ropa. Además, el reto hecho en una se volvía a pedir en la otra y salía con otra nota.

## Decisión
1. **Sin cambios no se guarda.** Abrir la app, o que el Circuito conteste lo mismo, no manda nada. Al volver de segundo plano se pide lo último antes de guardar.
2. **Cada guardado lleva versión** (`state.rev`, dentro del progreso). El servidor rechaza con un 409 (`code: 'version'`) el que se hizo sobre una anterior y devuelve lo último. En Supabase se comprueba en la misma petición que escribe.
3. **El navegador junta los dos y lo vuelve a mandar.** Recuerda lo que había en la última versión común, y con ella sabe qué cambió cada uno. Días, medallas, contadores y estadísticas se suman; dos rachas que se tocan se unen, y si solo cambió en un lado vale esa, aunque baje; en la ropa y los ajustes vale el último cambio; en la ropa cuenta la hora en que se cambió uno (`lookAt`), no la del último guardado. Las misiones no se suman al juntar: las cuenta el servidor, que ya ve los dos, y mientras llega su cifra vale la mayor. Las piezas son del inventario del servidor: al juntar no se elige una lista, se suman las dos (menos las que aquí ya se vendieron o fundieron) y se pide el inventario antes de volver a guardar. La primera vez, sin versión común, se queda lo mayor de cada lado.
4. **Los días de la cuenta van en cada `/api/jugador`** con sesión, y se piden al volver a la app. Si una pregunta ya se respondió en otro dispositivo o en otra pestaña, vale aquella cifra, se repinta y se avisa.
5. **Una sesión caducada no es cerrar la sesión.** Con un 401, o si al abrir el servidor ya no ve la sesión y nadie ha pulsado «Cerrar sesión», no se vacía nada, no se celebra lo que no se ha cobrado y se invita a entrar otra vez. Los premios pendientes se cobran al volver a entrar en la misma cuenta. Desde el perfil se puede salir, y entonces sí se empieza de cero. Antes de invitar a entrar se pregunta al servidor si la cuenta sigue: si se borró desde otro dispositivo, el navegador se vacía entero, se recarga y lo dice. Lo mismo si al entrar vuelve sin nada una cuenta que ya había guardado.
6. **El reto de hoy hecho sin cuenta y subido a una cuenta que ya existía cuenta en ella:** día, racha, misión y premio, que el servidor paga una sola vez. El resto de lo jugado sin cuenta sigue sin sumarse.
7. **El saldo y las misiones se corrigen al fallar.** Si una compra se rechaza por falta de saldo, se lee el de la cuenta; y ante cualquier otro 409 (ya comprado, ya recogido) se piden saldo, piezas, cofres y misiones, y lo que ya estaba hecho se dice así. Lo que quedó sin guardar, ropa incluida, se manda al volver la red. Un inventario o un estado que se pidió antes de una compra y llega después se descarta y se pide otra vez. Si la app se abre sin red y aún no ha podido leer la cuenta, no se compra, ni se abre un cofre, ni se recoge nada: se avisa.
8. **Dos pestañas son dos dispositivos.** Cada una junta con su propia copia de la última versión común, que guarda en memoria; lo apuntado en el navegador (progreso, enlace con la cuenta y esa copia) se escribe junto y solo sirve para arrancar. Si una cierra sesión, borra la cuenta o entra en otra, las demás se recargan y no escriben ni mandan nada con el jugador anterior. Una respuesta del servidor que llega después de salir o entrar se descarta. Los premios por cobrar que apuntó una pestaña los conserva la otra al guardar. Sin cuenta, cada pestaña parte de lo último que guardó la otra.

## Alternativas descartadas
- **Fusionar en el servidor.** Sin la versión común no se distingue «dos aciertos en cada lado» de «los mismos dos», y mandarla dobla el tamaño de cada guardado.
- **Una columna de versión.** Más clara, pero pide una migración.

## Consecuencias
- Una pestaña abierta con el código anterior deja de guardar cuando la cuenta ya tiene versión, hasta que se recarga. No pierde lo suyo: al recargar se junta.
- Si un guardado cambia también el saldo, se escribe en dos pasos y entre ellos cabe otro dispositivo; igual con dos primeros guardados a la vez. Con la migración `20261230120000_guardado_con_version`, el segundo paso no pisa una versión distinta; hasta aplicarla, ese cruce sigue abierto.
- Cada carga con sesión hace una lectura más de las respuestas del jugador.
- Si se juega la misma partida en los dos a la vez, puede contarse dos veces en algún contador que solo se enseña. Los premios no: los paga el servidor una vez.
- Distinguir una sesión caducada de una cuenta borrada en otro aparato necesita la migración `20261230110000_borrar_cuenta`. Mientras no esté aplicada, los dos casos se ven igual: se avisa y se conserva la copia local hasta entrar o salir.
- Lo prueban `tests/aparatos.test.mjs` y `tests/sesion.test.mjs`.

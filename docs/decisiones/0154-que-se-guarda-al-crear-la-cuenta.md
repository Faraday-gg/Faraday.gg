# 0154. Qué se guarda al crear la cuenta

- **Estado:** aplicada en el código, **pendiente de que Luis la confirme**; pendiente de aplicar `player_taken` (va en la migración `20261230110000_borrar_cuenta`)
- **Fecha:** 2026-12-29
- **Quién:** Claude Code, por encargo de Luis (revisión de la web y la app)
- **Cambia a:** la [0065](0065-cierre-de-la-economia-en-el-servidor.md) (lo que se acepta la primera vez), la [0063](0063-cofres-en-el-servidor.md) y la [0071](0071-fundicion.md) (piezas que no se funden)

## Contexto

La 0065 limita lo que trae una cuenta nueva por los días que jugó el reto del día. Quien creaba la cuenta **antes de acabar su primer reto** tenía cero días y perdía, sin aviso, cosas que había ganado de verdad:

- la pieza del cofre de bienvenida, si costaba más de 300 ≈;
- cualquier pieza con acabado (dorada, cromada u holográfica), aunque tuviera días de sobra: el servidor no conocía su clave;
- toda la experiencia, y los faradios de los duelos y del archivo.

Es justo el momento en el que la app invita a crear la cuenta. Pero el tope no se puede quitar: el navegador no es de fiar, y crear cuentas en serie no puede dar piezas ni faradios.

Una precisión: las piezas del catálogo **no se venden en el mercado**, que solo admite ediciones numeradas. Se convierten en faradios de una sola forma, la fundición, y con esos faradios sí se compra en el mercado.

## Decisión

**1. Lo que ganó jugando se comprueba, no se declara.** El servidor ya guarda las respuestas, los retos completos y los duelos de quien juega sin cuenta, con el mismo identificador que luego adopta la cuenta. Al crearla, repasa todo eso con las mismas cuentas que para quien tiene cuenta (experiencia, misiones, nivel, batería y tope diario) y sale un segundo tope. Vale **el mayor de los dos**: el de los días de la 0065 o el de lo comprobado (`pastWorth`, `lib/comunidad.mjs`).

Los faradios de cofres que declara solo cuentan por el de bienvenida, y los contadores de los duelos (primera victoria del día, racha y tope) siguen donde iban ([0157](0157-freno-a-las-cuentas-en-serie.md)).

**1 bis. Las misiones hechas sin cuenta se recogen al crearla.** Los contadores de hoy, de la semana y del pase se rehacen con la fecha en que se respondió cada cosa. Lo que ya se recogió sin cuenta queda recogido (y los cambios de misión, hechos); el resto se puede recoger una vez, y su premio se descuenta del tope de faradios que se trae. Con cuenta, las misiones que se ven son las del servidor.

**2. Las piezas que no caben se quedan fijas.** Son del jugador y se las pone, pero no se reciclan ni se funden: no valen faradios. Así da igual cuántas cuentas se creen. Como mucho, tres por cada cofre que pudo abrir, y solo de las que salen en cofres. Se guardan en `items` con origen `invitado`, sin migración.

**3. Las piezas con acabado cuentan con el precio de la normal.** El servidor comprueba que existen la pieza y el acabado.

**4. Los cofres caros piden sus días.** Una cuenta recién creada podía declarar dos cofres Faraday o diez cofres de mala suerte seguidos. Ahora Imán y Dinamo piden 3 días de retos; Tormenta, 7; Faraday, 30; y la mala suerte no pasa de los cofres que pudo abrir.

**5. La app lo dice.** Al entrar: «Guardado en tu cuenta: 260 faradios, nivel 2 y 3 piezas.» Si algo no ha cabido: «No ha cabido todo: faltan 120 faradios y 2 piezas.» Al recuperar una cuenta que ya existía, lo que tiene.

**6. Una cuenta nueva nunca se queda con el jugador de otra.** Si a alguien se le acaba la sesión y en su dispositivo entra otra persona con un correo nuevo, las dos cuentas compartían progreso. El servidor pregunta antes a la base de datos (`player_taken`) y, si el jugador ya tiene cuenta, da uno nuevo. El navegador olvida los días y el apodo de la otra. Mientras la función no esté aplicada, todo sigue como antes.

**7. El apodo y el historial de duelos viajan con la cuenta**, dentro del progreso (`state.nick`, `state.duelo`), sin migración. El apodo pasa por el filtro de palabras. Si se cambia en dos dispositivos, vale el último que se cambió.

Además, abrir la app ya no cuenta como un cambio. Contaba, y con dos dispositivos el que se abría el último pisaba la ropa elegida en el otro, al revés de lo que dice la [0052](0052-preguntas-de-la-comunidad.md).

## Alternativas descartadas

- **Subir el tope de piezas** (por ejemplo, a 1.500 ≈). Cada cuenta nueva podría declarar una legendaria y reciclarla por 280 ≈.
- **Que el servidor sortee el cofre de bienvenida.** Lo más limpio, pero habría que hacerlo también para quien juega sin cuenta y sin conexión, y no arregla la experiencia ni los faradios.
- **Pedir que se acabe un reto antes de crear la cuenta.** Pone una barrera donde más falta hace que no la haya.

## Consecuencias

- Una cuenta nueva puede llegar con hasta tres piezas que no ganó, inventándoselas (seis si dice que ha acabado la guía). Solo sirven para vestir.
- **Una cuenta falsa puede traer 100 ≈ más que antes**: lo máximo que sale en el cofre de bienvenida (de media, unos 40), que el servidor no puede comprobar. Diciendo que ha acabado la guía llega a 460 ≈; antes, a 360. Se pueden pasar a otra cuenta por el mercado ([0150](0150-guia-con-recompensas.md)). Si se abusa, basta con poner `FIRST.lot` a 0.
- **Lo que ya entró en la cuenta no se cobra otra vez.** Los duelos, por cuándo terminaron: el que acaba con la cuenta ya creada se paga, aunque la sala se abriera antes (`stats.at`). Los retos y las respuestas, por la lista de lo repasado al crearla (`stats.counted`: jornadas completas y respuestas sueltas): la web vuelve a mandar las de un día cada vez que se abre, y sin esa lista el archivo jugado sin cuenta se cobraba dos veces.
- Al entrar en una cuenta que **ya existía** manda la cuenta: lo ganado sin cuenta en ese dispositivo no se suma, y ahora se avisa.
- Las cuentas que ya comparten jugador siguen así; borrar una no toca el progreso de la otra ([0153](0153-denunciar-bloquear-y-borrar-la-cuenta.md)).
- Lo prueban `tests/cierre.test.mjs`, `tests/auth.test.mjs` y, lo que va entre dispositivos, `tests/celebraciones.test.mjs`. Con `--dias-reales`, el simulador de iPhone aplica los topes de una cuenta nueva.

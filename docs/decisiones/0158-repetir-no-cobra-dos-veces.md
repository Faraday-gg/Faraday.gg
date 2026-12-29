# 0158 · Repetir una operación no la cobra dos veces, y la bienvenida de una cuenta nueva la da el servidor

- **Fecha:** 2026-12-29
- **Estado:** Aplicada en el código; pendiente de confirmar
- **Quién:** Luis, con Claude Code

## Contexto

Si el servidor cobraba y la respuesta se perdía por la red, el juego invitaba a repetir: el segundo cofre se cobraba otra vez, cambiar misión cobraba y seguía enseñando la vieja. Y quien creaba su cuenta en un móvil donde otra persona había cerrado sesión empezaba con 0 ≈ y sin cofre.

## Decisión

1. Lo que mueve faradios (comprar y abrir cofres, edición de colección, reciclar, fundir, cambiar misión, proteger la racha y comprar u ordenar en el mercado) viaja con una referencia (`op`) que pone el navegador y repite hasta tener respuesta. El servidor guarda las 20 últimas en `stats.ops` y a una repetida contesta lo que ya hizo, sin volver a hacerlo. No hace falta migración.
2. Si la respuesta no llega, se vuelve a pedir una vez (en el mercado, solo «vender ya»: la unidad no se puede vender dos veces). Si tampoco, la referencia se queda apuntada en el navegador y la pantalla pide el estado real (saldo, cofres, piezas, misiones y cuáles de las pendientes están hechas).
3. Una propuesta de la comunidad igual a otra propia de la misma ronda no se cobra otra vez.
4. Al cerrar sesión, el navegador apunta que la bienvenida ya no la da él (`welcome: 'cuenta'`). Si después se crea una cuenta nueva, el servidor pone los 100 ≈ (motivo `bienvenida`, referencia `alta`) y el cofre Chispa al primer guardado, y la guía empieza de cero. Los 100 ≈ salen de dentro del tope de lo que se puede traer ([0154](0154-que-se-guarda-al-crear-la-cuenta.md)), no se suman a él.
5. Antes de pedir que se repita algo, la pantalla mira si ya está hecho: en el mercado (comprar, pujar, ofrecer, poner en venta, retirar y vender ya) vuelve a leer el tablón, y en el pase vuelve a leer el pase. Si consta, lo dice como si hubiera llegado la respuesta; si no, o sin red para mirarlo, sale el aviso de siempre.
6. Crear una liga o un intercambio sin respuesta no se da por fallido: el navegador pide la lista, compara con las que había antes y, si está, la abre. Si tampoco puede mirar, dice que no lo sabe y al volver a tocar «Crear» lo comprueba antes de crear otra. Sin corte de por medio se pueden tener dos con el mismo nombre.

## Alternativas descartadas

- **Guardar la referencia solo en el libro (`ledger`):** vale para no cobrar, pero no para saber qué se entregó (qué premios salieron del cofre).
- **Una tabla nueva de operaciones:** pide migración y `stats` ya se guarda con control de versión.
- **Dar la bienvenida desde el navegador al cerrar sesión:** salir y entrar la repetiría.

## Consecuencias

- Una pieza del armario no lleva referencia: si el 409 «ya es tuya» llega tras el reintento automático de esa misma compra, se enseña como compra hecha («¡Conseguido!»); si llega a la primera (comprada en otro aparato), «Ya era tuya».
- La respuesta confirmada de Ascensión se apunta además en el teléfono (`faraday:ascension:pendiente`), con su jugador y su ronda: si la app se cierra antes de enviarla, se envía sola al volver a esa ronda con tiempo.
- Si la petición aún está en el servidor cuando llega el reintento, una orden de compra del mercado podría ponerse dos veces (se puede cancelar). En los cofres, el segundo cobro se devuelve.
- Un cofre que se corta a medio repartir queda apuntado como pendiente (`pending`): al repetirlo se entrega lo mismo que salió, sin sortear otra vez.
- En un móvil donde alguien cerró sesión antes de este cambio, la cuenta nueva sigue sin bienvenida.

# 0157. Freno a las cuentas en serie: batería, mercado y nivel en los duelos

- **Estado:** aplicada en el código, confirmada por Luis el 2026-12-29; pendiente de que Álvaro la vea
- **Fecha:** 2026-12-29
- **Quién:** Luis, con Claude Code
- **Relación:** cambia la corriente compartida de la [0038](0038-circuito-de-amigos.md) y la [0064](0064-premios-del-circuito-en-el-servidor.md), quién puede comprar en la [0073](0073-mercado-de-ediciones.md) y la [0078](0078-ordenes-de-compra-y-lista-de-deseos.md), quién puede intercambiar en la [0075](0075-intercambios-privados.md) y de dónde sale el nivel de la [0043](0043-clasificatorias-y-rangos.md) y la [0044](0044-apuestas-en-duelos.md). Cierra lo que dejó abierto la [0150](0150-guia-con-recompensas.md). Sin migración.

## Contexto

La revisión de seguridad encontró tres formas de ganar sin jugar, comprobadas con guiones:

1. **Batería sin límite.** Cada invitado del Circuito cargaba +15 al día a quien lo invitó, sin tope y aunque fuera un jugador inventado sin cuenta. Con 100 inventados: 15 cofres Chispa en 2 segundos.
2. **Premios de bienvenida que cambian de cuenta.** Una cuenta nueva cobra la guía, le compra caro un artículo a la cuenta buena, se borra y vuelve a empezar con el mismo correo: unos 380 ≈ por vuelta.
3. **Nivel inventado.** El servidor se creía el nivel que mandaba el navegador en los duelos. Con `level:99`, una cuenta de nivel 1 entraba en las clasificatorias y apostaba 150 ≈, que pide nivel 15.

## Decisión

| Qué | Antes | Ahora |
|---|---|---|
| Amigos que cargan la batería | Todos | Los que tienen cuenta, **5 al día** como mucho |
| Comprar, pujar u ofrecer en el mercado | Cualquier cuenta | **Nivel 10** |
| Intercambiar | Cualquier cuenta | **Nivel 10** los dos |
| Vender, comprar, pujar, ofrecer e intercambiar | El mismo día de crear la cuenta | Además, **7 días de cuenta**; retirar un anuncio no los pide |
| Faradios de cofres que trae una cuenta nueva | 100 por cada cofre que pudo abrir | 100, solo por el de bienvenida |
| Duelos al crear la cuenta | Volvían a empezar | Siguen donde iban: primera victoria del día, racha y tope |
| Premios del Circuito | Valía un invitado sin cuenta | La conexión pide que el invitado tenga cuenta |
| Nivel en los duelos, con cuenta | El que mandaba el navegador | El del servidor |
| Nivel en los duelos, sin cuenta | El que mandaba el navegador | El que diga, hasta el que dan los retos y duelos que el servidor tiene guardados (el mismo tope que al crear la cuenta) |

- Si un amigo crea la cuenta después, los días de la última semana que jugasteis los dos sí cargan.
- Las pantallas lo dicen antes de tocar: el mercado, la ficha de cada artículo e Intercambios enseñan el nivel que falta. Mirar, los deseados y las vitrinas siguen abiertos.
- Si no se puede comprobar el nivel (la base de datos falla), cuenta como nivel 1 y el duelo se juega igual, sin apuesta.

### Por qué nivel 10

Se buscó el más bajo que hiciera que no compensara. El 2026-12-29 hay 142 jornadas de archivo. Un guion que las conteste todas nada más crear la cuenta suma 3.550 XP (nivel 8) y, con todo lo demás que se puede hacer en un día, unos 4.450: nivel 9. El 10 pide 4.500, así que ya no se llega el primer día. Además es el que se pide para vender, comprar ediciones, apostar y jugar clasificatorias: un solo número que explicar.

### Días de cuenta y lo que se cerró el mismo día

La revisión de la cuarta vuelta encontró que el nivel 10 sí se alcanzaba el primer día: se jugaba como invitado, se creaba la cuenta y los duelos de después daban otra vez la experiencia entera. Además, la cuenta nueva traía 100 ≈ por cada cofre que hubiera podido abrir, y el archivo entero da muchos: unos **3.160 ≈ por vuelta** a la cuenta buena.

- Los 7 días se cuentan desde el día en que el servidor empezó a llevar el progreso (`stats.since`). Las cuentas sin ese dato son anteriores a que se apuntara y no esperan. También los pide vender (poner en venta y aceptar una oferta): sin eso, la cuenta nueva compraba una edición en el armario (1.200 ≈) y se la dejaba a la otra por 1 ≈. Quien tenga algo en venta puede retirarlo; cambiar el precio es volver a venderlo, así que espera.
- **Con el mismo guion**, el primer día pasan **0 ≈** por vuelta. Esperando los 7 días, la cuenta nueva llega con unos 1.235 ≈ y la buena gana unos 1.110 ≈ por vuelta (después de la comisión).
- Circuito: quien juega sin cuenta sigue contando y se conecta al crearla, con los días que ya llevaba, aunque haya pasado el plazo. Las conexiones ya apuntadas no se tocan. Con muchos correos todavía se pueden fabricar conexiones, a un correo y tres días cada una.

## Alternativas descartadas

- **Nivel 5.** Lo pasa un guion en segundos.
- **Un tope de amigos sin pedir cuenta.** Cinco jugadores inventados al día seguirían dando batería gratis.
- **Guardar una huella del correo de las cuentas borradas.** Obliga a conservar un dato de quien ha pedido que se borre todo y a decirlo en la página de privacidad. Con el nivel, los premios de una cuenta nueva ya no se pueden pasar a otra.
- **Quitar las apuestas a quien juega sin cuenta.** No hace falta: sin cuenta no se pone ni se cobra ningún bote en el servidor.

## Consecuencias

- **Quien empieza tarda al menos una semana en poder vender, comprar o intercambiar.** Hoy no hay jugadores reales a los que quitárselo.
- **No para a un robot paciente.** Puede crear cuentas por adelantado y usarlas a la semana. Si se ve en el libro (`guia` y, días después, `mercado-compra` de todo el saldo), habrá que subir los días o pedir retos del día jugados.
- **El lobby enseña el mismo nivel que comprueba el servidor**, aunque allí solo se ve. Se recuerda cinco minutos para no preguntarlo en cada pulso.
- Pruebas: `tests/nivel-servidor.test.mjs` (nueva), `trampas`, `referidos`, `mercado`, `ordenes`, `intercambios` y `circuito-servidor`.

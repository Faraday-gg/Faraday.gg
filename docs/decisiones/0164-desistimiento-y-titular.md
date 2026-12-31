# 0164. Desistir de Plus en 14 días y contratar con todo claro

- **Estado:** sin encender
- **Fecha:** 2026-12-30
- **Quién:** Luis, con Claude Code
- **Tema:** plus
- **Nota:** El cobro sigue apagado: faltan Stripe, el correo, los datos del titular y `PLUS_VENTA`.
- **Corrige:** la [0139](0139-plus-mensual-y-anual.md). **Continúa:** [0077](0077-cobro-con-stripe.md).

## Contexto

Quien contrata por internet tiene 14 días para arrepentirse. Desde el 25-1-2027 la web debe tener un botón para hacerlo. Esto es una lectura de las normas, no asesoramiento legal.

## Decisión

- **Antes de pagar:** junto al precio, qué se paga, cómo se renueva, los 14 días y quién vende. Una casilla sin marcar (empezar hoy, mayor de edad o con permiso, términos), que exige también el servidor. La fecha, el plan y la versión de los términos quedan en la suscripción de Stripe.
- **Desistir:** `legal/desistir.html`, en dos pasos y sin pedir el motivo. Se llega desde la página de Plus, el perfil y los términos.
- **Se devuelve todo** y Plus acaba al momento. Cobrar los días usados daría céntimos y habría que calcularlos y explicarlos. Los premios recogidos se quedan.
- **Plazo:** hasta que acaba el día 14 después del alta, hora de Madrid, según la fecha de Stripe. Una renovación no abre otro; un contrato nuevo, sí.
- **Sin cuenta:** el correo de confirmación lleva un enlace firmado que abre los mismos pasos. También valen el formulario y un correo.
- **Un fallo a medias** no deja a nadie sin dinero y sin Plus: primero se apunta la petición en Stripe, después se devuelve y al final se cancela. Los avisos de Stripe terminan lo que falte y, si se agotan, un repaso diario. Stripe no devuelve dos veces el mismo cobro.
- **Devolver a mano o perder el dinero por una disputa** del último cobro cancela la suscripción y quita Plus. Antes seguía activo.
- **Quien tenga el enlace** no ve de quién es: el correo sale tapado y, ya desistido, no sale. El acuse va también a la dirección de la compra, en un envío aparte.
- **Una sola suscripción por jugador.** La segunda pagada, o la de una cuenta borrada, se devuelve y se cancela. Con la duda no se cancela nada; si no se puede mirar en Stripe, no se vende.
- **Titular:** sus datos solo existen en variables de entorno. Sin ellos no se vende.
- **La venta está apagada mientras `PLUS_VENTA` no valga `abierta`** (Luis, 30-12-2026: el cobro espera a tener jugadores). Mientras, la página de Plus sigue como en la 0139: los dos planes con los precios de referencia y «Disponible muy pronto» sin poder pulsarse. Cerrarla no quita nada a quien ya compró.
- **Quien desiste no puede volver a contratar durante un año** (Luis, 30-12-2026), y se le avisa antes de confirmar.

## Lo que la 0139 decía mal

- **El botón de Stripe sí se puede cambiar.** Con `submit_type=pay` dice «Pagar» y no «Suscribirse», que es dudoso como aviso de que se paga.
- **El aviso de renovación de 15 días** sale del artículo 97.1.p de la ley de consumidores, no de la Ley 10/2025 directamente. No hemos encontrado que sin él se pueda rechazar la renovación «sin pagar».
- **El desistimiento** ya está resuelto, y la página lo dice.

## Alternativas descartadas

- **Pedir el correo de la compra para mandar un enlace:** abre una puerta para averiguar quién ha comprado.
- **Guardar los desistimientos en una tabla:** pide una migración, y Stripe ya guarda lo demás del contrato.

## Consecuencias

- El nombre y el correo de quien desiste quedan en los metadatos de su suscripción en Stripe.
- Cambiar los términos obliga a cambiar `TERMS` en `lib/stripe.mjs`; `tests/desistimiento.test.mjs` lo vigila, y también que el correo y los términos digan lo mismo.
- No se ha probado contra Stripe de verdad: no hay cuenta.

# 0162. Plus en el iPhone con la compra de Apple, apagado hasta tener la cuenta

- **Estado:** implementada y apagada (`APPLE_IAP`)
- **Fecha:** 2026-12-30
- **Quién:** Claude Code, por encargo de Luis
- **Antecedentes:** [0139](0139-plus-mensual-y-anual.md) y [0152](0152-aplicacion-de-iphone.md), que dejó Plus fuera de la app.

## Decisión

- La app vende los mismos dos planes, a los mismos precios, con la compra de Apple. Los precios los da Apple y no se menciona otra forma de pagar.
- El servidor comprueba cada compra con el certificado raíz público de Apple. No hacen falta claves secretas ni dependencias.
- Una compra da Plus a una sola cuenta. Quien paga en la web lo tiene también en la app, y nadie puede pagar dos veces.
- Se enciende con una variable del servidor. Sin ella, la app queda como estaba. Pasos, en [plus-iphone.md](../plus-iphone.md).

## Alternativas descartadas

- **Un intermediario como RevenueCat:** otra cuenta, otra comisión y otro destinatario de datos.
- **Enlazar a la web para pagar:** Apple solo lo permite en algunos países y con condiciones propias.

## Consecuencias

Apple se queda el 15 % con su programa para pequeñas empresas. La pista Plus del pase reparte diez cofres al azar: antes de encender la compra hay que decidir si se cambian por premios a la vista. No se ha compilado en un Mac con una compra real.

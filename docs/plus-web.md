# Faraday Plus en la web

**Estado (30-12-2026): apagado.** El código está hecho, pero no hay cuenta de Stripe y nada se ha probado contra Stripe de verdad. **No se abre el cobro** hasta tener el dominio y lo que falta abajo. Decisiones: [0077](decisiones/0077-cobro-con-stripe.md) y [0139](decisiones/0139-plus-mensual-y-anual.md). La app de iPhone cobra por Apple: [plus-iphone.md](plus-iphone.md).

## Probar en el ordenador

Producción y las Preview comparten base de datos: con claves de prueba en Vercel, un pago de mentira daría Plus de verdad. **Las claves de prueba no se ponen nunca en Vercel.** Se prueba aquí:

```bash
node scripts/probar-cobro.mjs            # Stripe de mentira: sin cuenta ni internet
node scripts/probar-cobro.mjs --stripe   # tu Stripe en modo de pruebas; pide la clave sin enseñarla
```

La ventana dice la dirección, el correo, el código, las tarjetas y qué debe verse. Usa una ventana de incógnito. Ctrl+C lo cierra y borra los datos.

| | Stripe de mentira | Tu Stripe en pruebas |
| --- | --- | --- |
| Alta, rechazo, confirmación del banco, portal y baja | Sí | Sí, en las páginas de Stripe |
| Baja inmediata y devolución, en `/prueba` | Sí | Sí |
| Renovar, cobro fallido y adelantar el tiempo, en `/prueba` | Sí | No |

- Rechaza las claves reales y no usa ninguna variable de Supabase.
- Con Stripe hace falta una clave `sk_test_…`. Los avisos no llegan al ordenador: el guion los lee cada tres segundos y los entrega firmados. Así se prueba lo que hace el juego con ellos, no el destino de avisos.
- Al adelantar el tiempo solo cambia el reloj del servidor: mira Plus, no el reto del día.
- Hoy, devolver el dinero no quita Plus: hay que dar también de baja.

## Activar

En este orden:

1. Crear la cuenta de Stripe, en pruebas, y hacer el recorrido de arriba.
2. Comprar el dominio y conectarlo: ver «Cambiar de dominio».
3. Resolver lo que falta (abajo), el alta en Hacienda y Vercel Pro, porque el plan gratuito no deja cobrar.
4. Activar la cuenta real en Stripe. La revisión puede tardar varios días.
5. Preparar Stripe con la clave real. Pide confirmarlo antes de cambiar nada:

   ```bash
   node scripts/stripe-preparar.mjs --web https://<dominio>
   ```

6. En Vercel, **solo en Production**, poner `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_ID` y `STRIPE_PRICE_ID_YEAR`, y volver a desplegar. **Desde ese momento se puede contratar.**
7. Comprobar y hacer una compra de verdad: ver Plus en el juego, darse de baja y devolverla desde Stripe.

**Falta antes de cobrar:** publicar los datos de quien vende (con correo y teléfono), el correo de confirmación, los 14 días para arrepentirse, el aviso antes de renovar el plan anual y decidir qué se hace con los faradios de Plus.

## Comprobar

```bash
node scripts/stripe-preparar.mjs --web https://<dominio> --comprobar
```

Solo mira. Dice lo que está bien, lo que impide cobrar y lo que hay que mirar a mano en Stripe. Si alguien paga y no recibe Plus, mira en Stripe los avisos fallidos del destino y reenvíalos. Si se perdió el secreto de los avisos, repite el guion con `--rehacer-avisos` y cambia `STRIPE_WEBHOOK_SECRET`.

## Apagar

- **Dejar de vender:** quitar `STRIPE_PRICE_ID` en Vercel y volver a desplegar. **Ojo:** apaga también el portal y los avisos. Quien ya paga sigue pagando, no puede darse de baja desde el juego y su renovación no se apunta.
- Por eso, si hay suscriptores, antes hay que cancelar en Stripe sus suscripciones, avisarles y devolver lo que toque. El Plus ya apuntado dura hasta su fecha.
- No se borran la cuenta, los precios ni el destino de avisos.

## Cambiar de dominio

1. **Vercel:** añadir el dominio y esperar el certificado. No redirigir todavía la dirección vieja.
2. **Supabase**, *URL Configuration*: el dominio en *Site URL* y `https://<dominio>/api/auth/callback` en *Redirect URLs*.
3. **Google:** el dominio en los orígenes y en la marca. La dirección de vuelta es la de Supabase y no cambia.
4. **Código y app:** la dirección está escrita en `dist/app-ios.js`, `scripts/ios/preparar-web.mjs` y algún sitio más: búscala. La tarea de avisos de la base de datos necesita una migración nueva.
5. **Stripe:** repetir `stripe-preparar.mjs` con la dirección nueva. Cambia el destino que ya existe y conserva su secreto. No crees otro a mano: el servidor solo admite uno.
6. **Al final, redirigir la vieja, salvo `/api/*`:** Stripe da por fallido un aviso redirigido, y ahí siguen llamando la app instalada, Apple y las tareas de Supabase.

Suscripciones, clientes y precios no cambian. Lo guardado en el navegador va por dirección: quien juega sin cuenta empieza de cero.

# 0169. «Continuar con Apple» en la app, con la hoja del sistema

- **Estado:** sin encender
- **Fecha:** 2026-12-30
- **Quién:** Luis, con Claude Code
- **Tema:** cuentas
- **Nota:** Faltan la cuenta de Apple y las variables `APPLE_SIGNIN_*`.
- **Amplía:** [0022](0022-inicio-de-sesion-desde-el-servidor.md) y [0054](0054-inicio-de-sesion-con-apple-discord-y-twitch.md)

## Contexto

La app solo dejaba entrar con un código por correo. Apple exige, además, retirar su permiso al borrar una cuenta creada con ella.

## Decisión

- La app abre la hoja de Apple y manda el resultado a nuestro servidor (`/api/auth/apple-inicio` y `/api/auth/apple-app`), que lo canjea en Supabase. La sesión sigue solo en cookies que el navegador no puede leer.
- Se enciende con tres variables `APPLE_SIGNIN_*` y Apple activado en Supabase. Va encendida desde la primera versión: Apple no admite funciones dormidas (norma 2.5.19).
- La ficha de Apple que permite retirar el permiso se guarda cifrada en los datos internos del usuario en Supabase. Al borrar la cuenta se retira; si no se puede, la cuenta se borra igual y se explica cómo hacerlo a mano.

## Alternativas descartadas

- **Abrir la web de Apple dentro de la app:** peor experiencia y otra clave que caduca cada seis meses.
- **Una tabla nueva para la ficha:** pide una migración y no protege más.

## Consecuencias

- La ficha se cifra con una clave derivada de `SUPABASE_SECRET_KEY`: si se cambia esa clave, quien ya entró tendrá que retirar el permiso a mano al borrar su cuenta.
- El botón de la web sí usa una clave que caduca a los seis meses (`scripts/apple/clave-web.mjs`).
- Una sanción sigue también al identificador de Apple: borrar la cuenta y volver ocultando el correo no la quita.
- No se une a una cuenta ya abierta con otro correo: quien oculte el suyo empieza otra partida, y la pantalla lo avisa.

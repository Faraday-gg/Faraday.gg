# Faraday.gg

«Ponle cifra a tu intuición.» Un juego de estimación en español: tres preguntas nuevas cada día, duelos, gráficas que se dibujan a ojo (Traza la tendencia), respuestas poco comunes (Ascensión) y fotos de las que hay que adivinar el año (Archivo Vivo). Es una web y una app de iPhone con el mismo código.

## Arrancar en local

Hace falta Node 24 (la versión que pide la app; la web no usa ninguna dependencia de npm ni se compila).

```sh
node preview-server.mjs
```

Abre <http://127.0.0.1:4173>. Las respuestas se guardan en `runtime/`, que no va a Git. Con `PORT`, `HOST` y `ANSWERS_FILE` se cambian el puerto, la dirección y el archivo.

**Hazlo en una terminal sin `SUPABASE_URL` ni `SUPABASE_SECRET_KEY`.** Si están las dos, el servidor usa la base de datos de verdad, aunque no cargues ningún `.env`.

- **Sin Supabase no hay inicio de sesión.** Lo que pide cuenta, como el mercado, solo enseña la invitación a entrar. Para verlo lleno: `node scripts/mercado-demo.mjs` ([cómo se usa](docs/modulos/economia.md#ver-el-mercado-en-local)).
- **Con Supabase:** copia `.env.example` como `.env`, pon la clave y arranca con `node --env-file=.env preview-server.mjs`. **Cuidado: es la base de datos de producción.** No hay otra, y lo que hagas queda guardado ahí.
- Los archivos de `runtime/` valen para desarrollar con un solo servidor. Publicada, la web usa Supabase. En un alojamiento solo de archivos no se guardan respuestas: hace falta este servidor o la función de Vercel.

## Pasar las pruebas

```sh
node tests/todas.mjs
```

Una suelta: `node tests/duelos.test.mjs`. Usan archivos temporales y un Supabase simulado. `todas.mjs` les quita además las claves que haya en la terminal, para que ninguna toque datos reales. Qué prueba corresponde a cada parte está en su [módulo](docs/modulos/README.md).

Los cambios de pantalla se miran además en el navegador, también en ancho de móvil (375 px).

## Ver la app de iPhone en Windows

```sh
cd ios-app
npm ci
npm run simulador
```

Abre un iPhone simulado en el navegador. Se entra con cualquier correo y el código `000000`, y los datos van aparte, en `runtime/ios-simulador`. No sustituye a un teléfono: el teclado, la vibración y los gestos solo se ven de verdad en uno.

| Orden (dentro de `ios-app/`) | Qué hace |
| --- | --- |
| `npm run web` | Prepara la copia de `dist/` que va en la app. Se para si queda un texto que no puede ir |
| `npm run sincronizar` | Lleva esa copia y los complementos al proyecto de Xcode |
| `npm run comprobar` | Revisa el proyecto de Xcode sin necesidad de un Mac |

Para compilarla hace falta un Mac con Xcode o el flujo `iOS` de GitHub Actions. Más, en [app de iPhone](docs/modulos/app-iphone.md).

## Dónde está cada cosa

| Busco… | Está en |
| --- | --- |
| Cómo está todo hoy | [docs/estado.md](docs/estado.md) |
| Qué hace cada archivo | [ARQUITECTURA.md](ARQUITECTURA.md) |
| Cómo funciona una parte y cómo se prueba | [docs/modulos/](docs/modulos/README.md) |
| Por qué algo es así | [docs/decisiones/](docs/decisiones/README.md) |
| Vercel, Supabase, variables y cuentas | [docs/servicios.md](docs/servicios.md) |
| Las tablas y las migraciones | [docs/base-de-datos.md](docs/base-de-datos.md) |
| Añadir o corregir preguntas | [docs/modulos/contenido.md](docs/modulos/contenido.md) |
| Cómo se trabaja: ramas, PR y permisos | [AGENTS.md](AGENTS.md) |
| Todos los documentos | [docs/README.md](docs/README.md) |

El contenido se publica solo al desplegar producción: no hay que subirlo a mano.

## Fuentes y licencias

Cada pregunta enlaza sus fuentes y cada foto lleva su autoría y su licencia a la vista. Al cambiar una foto hay que conservar una licencia compatible y su atribución. Las tipografías llevan su licencia en `dist/fonts/`.

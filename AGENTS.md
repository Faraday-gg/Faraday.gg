# Faraday.gg: normas para agentes

Valen para cualquier persona o agente (Claude, Codex, Gemini u otro) que cambie este repositorio. Todo se escribe en español.

## Antes de empezar

1. Lee [docs/estado.md](docs/estado.md): cómo está todo hoy. Es corto.
2. Abre solo los documentos de lo que vas a tocar. [docs/README.md](docs/README.md) dice cuál para cada cosa; no los leas todos.
3. `git fetch origin`, `git status -sb` y comprueba que estás en la carpeta y la rama de tu tarea. **Compruébalo otra vez antes de cada commit y cada push:** otra sesión puede haber cambiado la rama. Si hay cambios que no son tuyos, no los toques y pregunta.

## Comandos

```bash
node preview-server.mjs                   # la web en http://127.0.0.1:4173
node tests/todas.mjs                      # todas las pruebas
node tests/todas.mjs duelos pase          # solo las que llevan eso en el nombre
node scripts/documentos.mjs               # rehace el índice de decisiones y avisa de lo que falta en los documentos
cd ios-app && npm ci && npm run simulador # la app de iPhone en Windows
cd ios-app && npm run comprobar           # si tocas ios-app/
```

**Arranca el servidor sin `SUPABASE_URL` ni `SUPABASE_SECRET_KEY` en el entorno.** Con las dos puestas, lo que juegues en local se guarda en la base de datos de verdad.

## Ramas y PR

- `main` es lo que ve la gente. `preprod` es donde se junta y se prueba, y la rama por defecto. **Nadie sube nada directamente a ninguna de las dos.** GitHub no lo impide.
- Cada tarea, una carpeta y una rama desde `origin/preprod`: `feat/...` o `fix/...`, nunca `main/...` ni `preprod/...`. Si Orca ya las ha creado, úsalas, también para los ajustes de después. No reutilices una rama fusionada.
- Commits en español y en presente, diciendo qué hacen: `Corrige la imagen de la pregunta 18`. Añade archivo a archivo, nunca `git add -A`.
- El trabajo se deja primero en local, para que se pueda ver. Subir la rama, abrir la PR y fusionarla necesitan el sí de Luis o de Álvaro: para esa PR, o como permiso general que ya haya dado para las suyas. Pedir un cambio no es un permiso para subirlo.
- La PR va a `preprod` con la plantilla rellenada para quien no ha visto la conversación. Si falta trabajo, como borrador (`--draft`).
- Si subes más commits, cuenta en un comentario qué cambia. A cada comentario de revisión se le contesta: qué has hecho o por qué no.
- Se fusiona con las comprobaciones en verde. Sin fusión automática y sin saltarse un control obligatorio. Si el contenido ha cambiado desde que te dieron el sí, enséñalo antes.
- **Publicar** es fusionar `preprod` en `main`, por PR, y necesita un sí expreso cada vez, también con prisa. Antes, mira qué sube con `git diff --stat origin/main...origin/preprod`.
- Nunca `push --force` en `main` ni `preprod`: para deshacer, otra PR con `git revert`. No cierres PR ni borres ramas o espacios que no te hayan pedido.
- En GitHub se actúa como `borgesinmas` (Luis) o `sistemavivacegroup` (Álvaro), cada uno con la suya. Compruébalo con `gh auth status` antes de subir o comentar. **Nunca con una cuenta de Yellow Glasses** (`*-yellowglasses`): ni PR, ni comentarios, ni ramas. Si falta la cuenta buena, deja el trabajo en local y dilo.

## Lo que no se hace sin un sí expreso

- **Supabase tiene un solo entorno, el de producción.** No apliques migraciones, no borres datos ni cambies permisos. Las migraciones se escriben en `supabase/migrations/` y las aplica Luis.
- No ejecutes a mano `scripts/publicar-contenido.mjs`: Vercel publica las preguntas al desplegar `main`.
- **Ningún agente sube la app a Apple** ni aprueba el entorno `testflight` de GitHub: lo hace en persona Luis o Álvaro ([guía](docs/publicar-app-iphone.md)).
- No añadas dependencias, servicios de fuera ni variables nuevas sin explicarlo en la PR. La raíz no tiene dependencias de npm y así se queda; las de la app viven en `ios-app/`.

## El repositorio es público

- Nunca pongas en un commit, aunque no lo subas, ni en una PR: claves, contraseñas, `.env`, `runtime/`, `.openai/hosting.json` ni datos de personas. Si se cuela una clave, avisa enseguida: borrarla en otro commit no basta, hay que cambiarla.
- Las claves viven en Vercel o en tu `.env`. Hay dos excepciones: la del reloj está también en Supabase, y la de subir la app, en el entorno `testflight` de GitHub. Nunca en el código, en `dist/` ni en un chat.

## Al cambiar el código

- `dist/` es la web y también la app de iPhone. Lo que es solo de la app se mira con `window.FaradayApp`; lo que es solo de la web se marca con `data-solo-web`.
- La lógica del servidor está en `lib/api.mjs` y la comparten el servidor local y la función de Vercel.
- Lo que da premios, cobra o decide quién gana lo decide el servidor, no la pantalla.
- Haz cambios pequeños. No reformatees ni «mejores» lo que la tarea no pide: apúntalo en [docs/mejoras/](docs/mejoras/README.md).
- Conserva la autoría y la licencia de cada imagen y la fuente de cada pregunta.
- Lo visual se mira antes de entregarlo: en el navegador, primero a 375 px y luego en ancho, y en la app con `npm run simulador`.
- **Una modalidad nueva** lee antes [docs/modalidades-y-plus.md](docs/modalidades-y-plus.md). Usa la oferta de Plus común (`dist/plus-offers.js`) y, si se continúa con anuncios, `dist/continuations.js`, registrada también en el servidor. Los límites y las ventajas los dice el servidor: no inventes bloqueos ni prometas lo que no hace. Nunca dentro de una ronda ni a quien ya tiene Plus.
- En `ios-app/`: tras crear un `.swift`, `node ios-app/herramientas/registrar-swift.mjs`; tras cambiar un complemento, `npm run sincronizar`.

## Los documentos van en la misma PR

Lo que no está escrito en el repositorio no existe para el otro. Si tu cambio deja un documento diciendo algo que ya no es verdad, o añade un archivo, una variable, una migración o una decisión, corrígelo en la misma PR **sin preguntar**. Se cambia lo que ya no vale; no se añade debajo. Qué va en cada sitio: [docs/README.md](docs/README.md). No hay bitácora: lo que has hecho se cuenta en la PR.

`tests/documentos.test.mjs` vigila tamaños, enlaces, índices y que cada archivo, variable y migración esté nombrado, y GitHub lo pasa en cada PR. Que lo escrito sea **verdad** no lo puede mirar una prueba: repásalo tú.

## Antes de entregar

- `node tests/todas.mjs` entero en verde. Si algo falla, arréglalo o explícalo; no des la tarea por hecha.
- En la PR, el rojo «Account is blocked» de Vercel es de una cuenta antigua y no cuenta; el despliegue bueno es el de la cuenta `avorarpp`. El Mac de GitHub (`iOS`) tarda o no llega: solo hay que esperarlo si cambias `ios-app/`.
- Di qué has cambiado, en qué carpeta y rama está, cómo se prueba, qué has comprobado y si está en local, subido o publicado. No des un enlace que no hayas abierto.

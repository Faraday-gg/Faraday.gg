# Instrucciones para agentes de IA

Lee también [ARQUITECTURA.md](ARQUITECTURA.md), [README.md](README.md) y [docs/README.md](docs/README.md) antes de modificar el proyecto. Estas reglas son obligatorias para cualquier persona o agente (Claude, Codex, Copilot, Cursor u otro) que cambie este repositorio, y se aplican a todo él.

## Flujo de trabajo

Cada tarea independiente parte de `origin/preprod`. En Orca, reutiliza el workspace y la rama de la tarea. Entrega los cambios para revisión local antes de subirlos. Abrir una PR y fusionarla requieren autorizaciones distintas. Nadie trabaja ni sube cambios directamente a `main` ni a `preprod`.

## Ramas

| Rama | Para qué | Quién escribe en ella |
|---|---|---|
| `main` | Producción. Lo que hay aquí es lo que ve la gente. | La PR `preprod` → `main` con autorización explícita de Luis o Álvaro. |
| `preprod` | Integración y pruebas. Rama por defecto del repositorio. | PR revisadas que fusiona un responsable o, por encargo expreso, su agente tras pasar las comprobaciones. |
| `feat/...` | Una funcionalidad nueva. | El agente que hace la tarea. |
| `fix/...` | Una corrección. | El agente que hace la tarea. |

- Una rama por tarea independiente. Al crearla, usa nombres como `feat/ranking-semanal` o `fix/imagen-pregunta-18`. Si Orca ya asignó un nombre a la rama de la tarea, consérvalo aunque tenga otro prefijo.
- No uses nombres que empiecen por `main/` o `preprod/`, ni reutilices una rama ya fusionada: crea otra.
- GitHub no bloquea los push directos a `main` ni a `preprod` en este repositorio. Lo que lo impide es esta norma, así que cúmplela aunque técnicamente puedas saltártela.

## Trabajo compartido entre Luis y Álvaro

En este proyecto trabajamos dos personas, Luis (`borgesinmas`) y Álvaro (`sistemavivacegroup`), Owners los dos de la organización de GitHub `Faraday-gg`, donde está el repositorio público [`Faraday-gg/Faraday.gg`](https://github.com/Faraday-gg/Faraday.gg), cada una con sus propios agentes. Los dos tenemos que poder saber en todo momento qué ha hecho el otro sin preguntárselo, así que **lo que no está escrito en el repositorio no existe**:

| Dónde | Qué se apunta |
|---|---|
| [ARQUITECTURA.md](ARQUITECTURA.md) | Stack, entornos y servicios: proyecto y URL de Supabase, repositorio, Vercel. Se actualiza cuando cambia cualquiera de ellos. |
| [docs/decisiones/](docs/decisiones/) | Cada decisión técnica o de producto, con el motivo y las alternativas descartadas. |
| [docs/bitacora/](docs/bitacora/) | Qué se hizo en cada sesión de trabajo y cada cambio o intento en un servicio externo (Supabase, Vercel, GitHub, cuentas), aunque no salga bien. |
| [docs/ideas/](docs/ideas/) | Propuestas aún sin decidir. |
| [docs/mejoras/](docs/mejoras/) | Problemas y deuda técnica detectados que no se arreglan en la tarea actual. |

Reglas para agentes:

- Al empezar una tarea, lee la bitácora del mes y las decisiones vigentes para saber qué ha hecho el otro colaborador.
- Si tocas un servicio externo, añade la entrada en `docs/bitacora/` en la misma PR. Si tomas o cambias una decisión, crea su archivo en `docs/decisiones/`.
- Todo esto va en Markdown, en español, sin claves, tokens, contraseñas ni datos de jugadores, y entra por PR como el código.
- **Sincronizar al terminar.** Cuando el colaborador haya hecho varios cambios y la tarea parezca terminada, pregúntale: «¿Quieres sincronizar ya o más tarde?». Si dice que sí, actualiza los `.md` siguiendo [.claude/skills/sincronizar/SKILL.md](.claude/skills/sincronizar/SKILL.md) antes de abrir o actualizar la PR. En Claude Code es la skill `/sincronizar`; los demás agentes siguen el mismo archivo como procedimiento.
- Supabase tiene **un solo entorno** (`main`, producción): no hay base de datos de preprod. Ver [decisión 0001](docs/decisiones/0001-supabase-un-solo-entorno.md).

## Antes de empezar

1. Comprueba la carpeta, la rama y el estado con `git rev-parse --show-toplevel`, `git status -sb` y `git worktree list`. Las consultas y revisiones de solo lectura se pueden hacer en el espacio principal sin crear nada.
2. Antes de editar, ejecuta `git fetch origin`. Si hay cambios ajenos, no los borres ni los mezcles y consulta al colaborador antes de tocarlos. Si la rama es dudosa, ya está fusionada o estás en HEAD separado, aclara la situación antes de escribir.
3. **Tarea en curso.** Trabaja en el mismo workspace y la misma rama para los ajustes, pruebas, nuevos chats y comentarios de revisión de esa tarea. No crees otra rama ni otro worktree para cada petición.
4. **Tarea independiente en Orca.** Si aún no tiene workspace, crea uno desde `origin/preprod` en el proyecto Git del repositorio. Deja el espacio principal en `preprod` y trabaja en la carpeta nueva. Si Orca ya creó la rama de tarea, úsala directamente. Si estás fuera de Orca y necesitas una rama nueva en una copia libre, usa `git switch --no-track -c feat/descripcion-breve origin/preprod`.
5. Antes de cada commit y push, comprueba que sigues en la carpeta y rama de la tarea. Si han cambiado de forma inesperada, para y avisa.

## Mientras trabajas

- Haz cambios pequeños y centrados en la tarea. No reformatees ni "mejores" archivos que no hacen falta para ella; si ves algo que conviene arreglar, propónlo como tarea aparte.
- Commits en español, en presente y en tercera persona, describiendo qué hace el cambio: `Añade ranking semanal`, `Corrige la imagen de la pregunta 18`. Añade con `git add <archivo>` solo lo que pertenece a la tarea; nunca `git add -A` a ciegas.
- Nunca incluyas en commits ni en PR: `runtime/` (respuestas de jugadores), `.openai/hosting.json`, `.env`, claves, tokens ni contraseñas. Si un secreto llega a un commit, avisa enseguida: borrarlo en otro commit no basta, hay que cambiarlo.
- Conserva las atribuciones y licencias de las imágenes y las fuentes de cada pregunta.
- Los cambios visuales se miran antes de entregarlos: arranca la app y comprueba la pantalla que has tocado.

## Modalidades y suscripción

- Toda modalidad nueva debe integrar el módulo común `dist/plus-offers.js` en un momento adecuado, como el resumen, y registrar su contexto; sigue [docs/modalidades-y-plus.md](docs/modalidades-y-plus.md). No copies tarjetas de suscripción por modalidad.
- Si tiene cupo de partidas, edición diaria o continuación con anuncios, toma el límite y las ventajas de la respuesta del servidor. Si no tiene límite, usa una invitación general sin inventar bloqueos. No prometas que Plus elimina un límite si no está decidido e implementado. El precio y el paquete definitivo se acuerdan aparte.
- Toda modalidad con continuación mediante anuncios debe usar `dist/continuations.js` y registrar su política en el servidor: primer anuncio completado por modalidad/día de 15 s y siguientes de 60 s en pruebas, sin máximo; Plus omite anuncios. Valida recibos y conserva los límites económicos. No añadas anuncios a modos que ya sean gratuitos sin límite. Sigue la misma guía.
- Mantén la oferta fuera de las rondas activas, ocúltala a suscriptores y conserva la alternativa gratuita disponible. Los límites económicos y desbloqueos por nivel no se presentan como ventajas de pago.

## Comprobaciones antes de abrir la PR

- Siempre que cambies el servidor, el contenido diario, las preguntas o el flujo de respuestas:

  ```bash
  node tests/community.test.mjs
  node tests/editorial.test.mjs
  node tests/vercel.test.mjs
  node tests/publicar.test.mjs
  node tests/generar.test.mjs
  node tests/duelos.test.mjs
  node tests/duelos-tres.test.mjs
  node tests/celebraciones.test.mjs
  node tests/ascension.test.mjs
  node tests/ascension-api.test.mjs
  node tests/ascension-banco.test.mjs
  node tests/ascension-anuncios.test.mjs
  node tests/ascension-servidor.test.mjs
  node tests/ascension-final.test.mjs
  node tests/ascension-chart.test.mjs
  node tests/ascension-flight.test.mjs

  node tests/anuncios.test.mjs
  node tests/publicidad.test.mjs
  node tests/continuaciones.test.mjs
  node tests/plus-offers.test.mjs
  node tests/momentos.test.mjs
  node tests/valorar.test.mjs
  node tests/apple-compras.test.mjs
  node tests/apple-acceso.test.mjs
  node tests/clave-apple.test.mjs
  node tests/side-ads.test.mjs
  node tests/cofres.test.mjs
  node tests/casi.test.mjs
  node tests/auth.test.mjs
  node tests/ligas.test.mjs
  node tests/comunidad.test.mjs
  node tests/social.test.mjs
  node tests/lobby.test.mjs
  node tests/chat-dock.test.mjs
  node tests/voz.test.mjs
  node tests/duelos-juegos.test.mjs
  node tests/tiempos.test.mjs
  node tests/sin-red.test.mjs
  node tests/referidos.test.mjs
  node tests/medallas.test.mjs
  node tests/estadisticas.test.mjs
  node tests/pistas.test.mjs
  node tests/cifra.test.mjs
  node tests/rangos.test.mjs
  node tests/apuestas.test.mjs
  node tests/premios-traza.test.mjs
  node tests/economia.test.mjs
  node tests/premios.test.mjs
  node tests/misiones.test.mjs
  node tests/pase.test.mjs
  node tests/guia.test.mjs
  node tests/tienda.test.mjs
  node tests/cofres-servidor.test.mjs
  node tests/circuito-servidor.test.mjs
  node tests/cierre.test.mjs
  node tests/cuenta-nueva.test.mjs
  node tests/tope-diario.test.mjs
  node tests/trampas.test.mjs
  node tests/archivo-vivo.test.mjs
  node tests/archivo-vivo-anuncios.test.mjs
  node tests/casino.test.mjs
  node tests/casino-multiplayer.test.mjs
  node tests/tendencias.test.mjs
  node tests/nivel-servidor.test.mjs
  node tests/ediciones.test.mjs
  node tests/sumideros.test.mjs
  node tests/fundicion.test.mjs
  node tests/acabados.test.mjs
  node tests/armario-propio.test.mjs
  node tests/mercado.test.mjs
  node tests/intercambios.test.mjs
  node tests/confirmar.test.mjs
  node tests/suscripcion.test.mjs
  node tests/ganadas.test.mjs
  node tests/stripe.test.mjs
  node tests/stripe-preparar.test.mjs
  node tests/probar-cobro.test.mjs
  node tests/titular.test.mjs
  node tests/correo.test.mjs
  node tests/desistimiento.test.mjs
  node tests/ordenes.test.mjs
  node tests/vitrina.test.mjs
  node tests/tarjetas.test.mjs
  node tests/moderacion.test.mjs
  node tests/panel-denuncias.test.mjs
  node tests/nombres.test.mjs
  node tests/borrar-cuenta.test.mjs
  node tests/app-ios.test.mjs
  node tests/app-pantallas.test.mjs
  node tests/avisos.test.mjs
  node tests/avisos-push.test.mjs
  node tests/toques.test.mjs
  node tests/aparatos.test.mjs
  node tests/sesion.test.mjs
  node tests/repetir.test.mjs
  node tests/dia-nuevo.test.mjs
  node tests/hora-local.test.mjs
  ```

- Cambios de interfaz: `node preview-server.mjs`, abre la app en el navegador y revisa lo que has cambiado, también en ancho de móvil.
- Lo que cambies en `dist/` llega también a la app de iPhone ([decisión 0152](docs/decisiones/0152-aplicacion-de-iphone.md)): `tests/app-ios.test.mjs` avisa si un texto habla de anuncios, Plus o el Salón. Míralo en la app con `cd ios-app && npm ci && npm run simulador`.
- Si tocas `ios-app/`: `npm run comprobar` allí dentro. Tras crear un archivo `.swift`, `node ios-app/herramientas/registrar-swift.mjs`; tras cambiar un complemento, `npm run sincronizar`.
- Ningún agente aprueba el entorno `testflight` de GitHub ni sube la app: lo hace en persona Luis o Álvaro ([guía](docs/publicar-app-iphone.md)).
- Si una comprobación falla, no abras la PR como lista: arréglalo o explícalo en la PR.

## Revisión local y PR hacia `preprod`

1. **Revisión local.** Deja los cambios probados en el workspace. Indica la carpeta, la rama y cómo probarlos allí. Espera a que el responsable autorice subir los cambios o pida abrir la PR. Pedir una modificación o sincronizar la documentación no autoriza un push.
2. **Publicación.** Si te piden abrir la PR, sube la rama y abre una sola PR hacia `preprod`. Si ya existe, actualízala en la misma rama cuando te lo pidan. Si el responsable prefiere abrirla, limita tu intervención a lo que haya solicitado.
3. **Fusión.** Deja la PR abierta para revisión. Solo puedes fusionarla si Luis o Álvaro lo pide expresamente para esa PR y las comprobaciones pasan. No actives el merge automático. Si cambia el contenido después de la autorización, presenta los cambios antes de fusionar. Respeta las autorizaciones ya dadas para la misma versión y el mismo alcance.

Comprueba la identidad de GitHub antes de publicar (`gh auth status`). Usa `borgesinmas` para Luis o `sistemavivacegroup` para Álvaro. Nunca publiques desde una cuenta de Yellow Glasses (`*-yellowglasses`) ni desde la de otra persona. Si falta la cuenta correcta, conserva los cambios en local y entrega la descripción preparada.

```bash
git push -u origin HEAD
gh pr create --base preprod --head "$(git branch --show-current)" --title "Añade ranking semanal" --body-file <archivo-con-la-descripcion>
```

- **Título:** igual que un buen commit, en español y diciendo qué cambia.
- **Descripción:** rellena la plantilla [.github/pull_request_template.md](.github/pull_request_template.md): qué y por qué, cómo probarlo, comprobaciones con su resultado y riesgos o pendientes. Escríbela para alguien que no ha visto la conversación.
- Si la tarea no está terminada, abre la PR como borrador (`--draft`) y dilo en la descripción.
- Respeta los controles obligatorios de GitHub. No cierres PR, borres ramas ni elimines workspaces manualmente salvo petición expresa. Tras el merge, deja la limpieza a GitHub y Orca según su configuración. Si queda trabajo local pendiente, avisa y consérvalo.

### Comentarios en la PR

El agente también mantiene la conversación de la PR:

- Cuando subas más commits a una PR abierta, deja un comentario con lo que ha cambiado: `gh pr comment <número> --body "..."`.
- Si el propietario pide cambios o deja comentarios de revisión, léelos (`gh pr view <número> --comments`), aplica los cambios en la misma rama y responde a cada comentario diciendo qué hiciste o por qué no lo hiciste.
- Si encuentras un problema que no vas a resolver en esta PR, déjalo escrito en un comentario o en la descripción, no solo en el chat.
- Escribe los comentarios en español, concretos y sin relleno. No menciones a nadie con `@usuario` salvo que haga falta avisarle.

## Paso a producción (`preprod` → `main`)

Solo cuando Luis o Álvaro autorice expresamente esa publicación.

1. Revisa qué va a subir: `git diff --stat origin/main...origin/preprod`.
2. Abre la PR `gh pr create --base main --head preprod`, con un resumen de todas las PR que incluye.
3. Comprueba el contenido y el resultado de las comprobaciones. Fusiona la PR autorizada cuando esté lista. Si la rama incorpora más cambios durante el trabajo, comprueba de nuevo qué va a subir antes del merge.

Las urgencias siguen el mismo camino (`fix/...` → `preprod` → `main`), solo que más rápido. Para deshacer algo ya fusionado se abre otra PR con el `git revert`; nunca se reescribe el historial de `main` ni de `preprod` con `push --force`.

## Entrega al colaborador

Al terminar cada tarea, dile al colaborador, de forma clara:

1. Qué se añadió o corrigió y cualquier decisión relevante.
2. La carpeta del workspace, la rama exacta y cómo probar los cambios localmente.
3. Qué comprobaciones ejecutaste y su resultado.
4. Si quedó en local, si se subió o si hay una PR. En ese caso, incluye el enlace verificado y su estado real.

Si no puedes subir la rama o abrir la PR (por ejemplo, porque no tienes sesión en GitHub), explica el impedimento y dale los comandos que faltan. Nunca afirmes que existe un enlace que no has comprobado.

## Proyecto

- El mismo proyecto es la web y la aplicación de iPhone. La app vive en `ios-app/` (Capacitor, con sus propias dependencias) y lleva una copia preparada de `dist/`. Lo que solo es de la app se mira con `window.FaradayApp`; sin él, la web no cambia. Lo que solo es de la web se marca en el HTML con `data-solo-web`.
- La aplicación usa HTML, CSS y JavaScript en `dist/` y contenido diario en `content-engine.mjs`. La lógica de la API vive en `lib/api.mjs` y la comparten el servidor local (`preview-server.mjs`) y la función de Vercel (`api/index.mjs`). No hay dependencias de npm.
- Las respuestas se guardan en `runtime/answers.json` en local y en Supabase en Vercel (`lib/stores.mjs`). Supabase tiene un solo entorno (`main`, producción, sin preprod); sus datos están en [ARQUITECTURA.md](ARQUITECTURA.md#entornos-y-servicios) y el esquema en [docs/base-de-datos.md](docs/base-de-datos.md). Los cambios de esquema van como migración en `supabase/migrations/` y se documentan en ese archivo en la misma PR. No apliques migraciones, borres datos ni cambies políticas en Supabase sin confirmación explícita del responsable.
- La clave secreta de Supabase solo existe en variables de entorno (Vercel o `.env` local). Nunca en el código, en `dist/` ni en el navegador. Cuando se cree el proyecto de Vercel, documéntalo en ARQUITECTURA.md.
- Registra en [docs/](docs/README.md) lo que el otro colaborador debe saber: decisiones en `docs/decisiones/`, cambios en servicios externos (Supabase, Vercel, GitHub) en `docs/bitacora/`, propuestas en `docs/ideas/` y deuda técnica en `docs/mejoras/`.
- El contenido (jornadas, preguntas e imágenes) se sirve desde Supabase. Se edita en `dist/questions.json`, `content-engine.mjs` y `dist/assets/`, y se publica solo: el despliegue de producción de Vercel (al fusionar en `main`) ejecuta `scripts/publicar-contenido.mjs`, que sube únicamente lo que ha cambiado. Las Preview no publican. No lo ejecutes a mano sin confirmación del responsable.
- El repositorio es público: no escribas en él datos personales, claves ni nada que no deba verse.
- No añadas dependencias, servicios externos ni claves nuevas sin dejarlo explicado en la PR.

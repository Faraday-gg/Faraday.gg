# 0133. Pase de batalla de misiones: una temporada de 30 niveles movida por misiones, con pista gratuita y pista Plus

- **Estado:** prototipo (sin migración: no cambia el esquema)
- **Fecha:** 2026-12-01
- **Quién:** Luis, con Claude Code
- **Relacionada con:** [0061](0061-experiencia-y-misiones-en-el-servidor.md) (misiones en el servidor), [0069](0069-protector-de-racha-y-cambio-de-mision.md) (cambio de misión), [0076](0076-suscripcion-sin-cobro.md) y [0077](0077-cobro-con-stripe.md) (Plus). **Sustituye en la práctica** a la rama `feat/pase-de-batalla` (su decisión 0079 nunca se fusionó: el número chocaba con otra decisión y la rama iba 195 commits por detrás de `preprod`).

## Contexto

Luis quiere que la pestaña «Misiones» sea más progresiva, como los pases de Fortnite, Clash Royale o Clash of Clans, y que pagar el Pase de Batalla desbloquee misiones y recompensas nuevas. Hasta ahora había tres misiones al día y tres a la semana que se terminaban y no llevaban a ningún sitio.

## Decisión

### Cómo funciona

- **Temporadas.** La primera, «Pioneros de la ciencia», del 1 de diciembre de 2026 al 31 de enero de 2027 (fechas de Madrid). Fuera de temporada el pase no suma.
- **30 niveles, 120 puntos de pase (PP) cada uno.** Los PP no son la experiencia: salen de **recoger misiones**.
  - Misión del día: +10 PP; las tres del día: +10 más. Misión de la semana: +30; las tres: +30 más.
  - Misiones Plus: +15 PP las del día, +50 las de la semana.
  - Hitos: de +20 a +100 PP por paso (gratis) o de +30 a +150 (Plus).
- **Tres vistas** dentro de «Misiones»: **Misiones** (las de siempre más las Plus), **Hitos** y **Premios** (la pista de niveles, con la fila gratuita arriba y la de Plus debajo, como Clash Royale).
- **Hitos.** Cadenas de cinco pasos con metas cada vez más altas (por ejemplo, responder 20, 60, 150, 300 y 600 preguntas), medidas en toda la temporada. El siguiente paso se desbloquea al recoger el anterior. Cuatro son gratuitos (Estimador, Francotirador, Constante, Duelista) y tres de Plus (Campeón, Archivista, Afinado).
- **Misiones Plus:** dos al día y dos a la semana, sorteadas por fecha como las demás. Se ven y **avanzan para todos**, pero solo se recogen con Plus; quien se suscribe más tarde recoge las que ya tenía hechas.
- **Un solo pago.** Plus (decisión 0077) incluye la pista del pase, las misiones Plus y los hitos Plus. No hay producto de Stripe nuevo.
- **Lo ganado no se pierde.** Los niveles se alcanzan jugando, con Plus o sin él; los premios de Plus de niveles ya alcanzados se recogen de golpe al suscribirse. Lo no recogido de una temporada se puede recoger en la siguiente.

### Premios de la temporada 1

Los de la pista Plus, según la [decisión 0163](0163-premios-de-plus-a-la-vista.md), que cambió sus diez cofres por piezas fijas. Desde la [0167](0167-temporada-2-y-plus-sin-faradios.md) la pista Plus ya no da faradios: sus 1.510 son ahora piezas.

| | Pista gratuita | Pista Plus |
|---|---|---|
| Faradios | 590 | 1.510 |
| Cofres | 10 (Chispa, Imán, Rayo, Dinamo) | Ninguno |
| Piezas del catálogo | 2 (New Balance y Martens, hombre y mujer) | 14, y una más al acabar cada uno de los tres hitos Plus |

Las piezas son las del catálogo de la tienda: no hay arte nuevo. Se dan la de hombre y la de mujer y no caducan con la suscripción.

### Lo que no se hace, a propósito

Juegan menores (decisión 0035), así que: **no se compran niveles**, ni con dinero ni con faradios; **no hay castigo por faltar un día**; nada recogido caduca. Plus acelera (más misiones, más puntos), pero la pista gratuita se completa jugando con regularidad: las misiones y los hitos gratuitos dan hasta unos 4.500 PP en la temporada y hacen falta 3.600.

### Código

- `lib/pase.mjs` (nuevo): temporada, tabla de premios, misiones Plus, hitos y cuentas (`passBox`, `passBump`, `claimPlusMission`, `claimChain`, `passClaim`, `passView`). Todo vive en `player_progress.stats.pass`, que ya existía como JSON: **sin migración**.
- `lib/misiones.mjs`: `roll` deja el pase al día y `bump` suma cada contador también al día, la semana y la temporada del pase.
- `lib/comunidad.mjs`: recoger una misión de siempre da PP; acciones nuevas de `/api/progreso`: `pase` (cómo va; también sin cuenta), `pase-mision`, `pase-hito` y `pase-recoger`. Los faradios se apuntan en el libro con el motivo `pase` y la referencia del premio; no pasan por el tope diario, como los cofres y el premio por nivel.
- `dist/pase.js` y `dist/pase.css` (nuevos): cabecera, pestañas, hitos y pista. No tienen reglas: pintan lo que dice el servidor. `dist/progress.js` los monta en la pestaña «Misiones» y muestra los PP en cada misión.
- `tests/pase.test.mjs` (nuevo, en la lista de [AGENTS.md](../../AGENTS.md)).

## Alternativas descartadas

- **Cobrar el pase aparte de Plus.** Dos productos de pago son dos precios que explicar y un cobro nuevo en Stripe (con migración). Se puede revisar si se quiere vender el pase por temporada.
- **Rebasar `feat/pase-de-batalla`** (30 niveles por experiencia): arrastraba 195 commits de desfase y movía el pase con la experiencia, no con las misiones, que es lo que se pedía.
- **Piezas nuevas del pase** (científicos, estampados 3D): son semanas de arte; se usan piezas del catálogo.
- **Copiar las reglas en el navegador** para que funcione sin cuenta: habría dos versiones y el avance se podría inventar. Sin cuenta se ve la temporada entera, pero no se avanza.

## Consecuencias

- **Entra economía nueva:** 590 faradios y 10 cofres gratis, y 1.510 faradios más con Plus, por temporada, además de piezas de 320 a 2.000 ≈ de valor. Conviene revisarlo con el simulador de economía (0056) antes de pasar a producción.
- **Sin Stripe, el botón de Plus no se puede probar** desde el pase: dice que todavía no se puede contratar.
- **Cada temporada necesita su tabla de premios.** La segunda tiene que estar lista antes del 1 de febrero de 2027, o el pase desaparece de la pestaña ese día.
- **El aviso de premios pendientes de la temporada anterior** está hecho, pero no se ha visto en el navegador porque solo hay una temporada.
- **Los contadores de los hitos empiezan el 1 de diciembre:** lo respondido antes no cuenta.

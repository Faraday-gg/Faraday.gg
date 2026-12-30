# 0161. Los avisos: pocos, elegidos y que se apagan solos

- **Estado:** implementada; los de amigos y duelos, apagados hasta poner las claves
- **Fecha:** 2026-12-29
- **Quién:** Claude Code, por encargo de Luis («pensar la manera correcta de crear las notificaciones»)

## Contexto

La app repetía siete avisos semanales sin fin y la web no avisaba de nada. Se estudió cómo lo hacen 23 apps y otras 23 en su código abierto.

## Decisión

- **Todo apagado hasta que el jugador lo enciende.** La invitación sale al acabar el reto: el primer día, tras siete retos más y con siete días de racha. Tres veces en total.
- **Los que programa el teléfono** (reto, racha, liga, cofres y Ascensión): uno al día como mucho, a la hora a la que suele jugar, ninguno si ya ha jugado, y silencio de 21:00 a 9:00 salvo hora elegida a mano. Quien deja de entrar recibe los siete primeros días, el 10, el 14 y el 21, y se acabó.
- **Los que provoca otra persona** (reto a duelo, solicitud de amistad y te han superado) van por push: dos al día y siete a la semana. Solo el nombre público de un amigo; nunca mensajes, edad ni pagos.
- No se premia por activarlos: Apple lo prohíbe.
- Sin dependencias: la firma y el cifrado salen de `node:crypto`. Cómo se encienden: [docs/avisos.md](../avisos.md).

## Alternativas descartadas

- **Avisar a las 22:00 para salvar la racha,** como Duolingo: aquí juegan menores.
- **Permiso provisional de iOS:** los avisos llegan callados y la app creería que suenan.
- **Un servicio externo de avisos:** otra cuenta y otro destinatario de datos para algo que cabe en un archivo.

## Consecuencias

El aviso local no sabe si se ha jugado en la web, así que las frases son ciertas aunque llegue tarde. Lo comprueban `tests/avisos.test.mjs` y `tests/avisos-push.test.mjs`.

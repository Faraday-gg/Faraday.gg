---
name: sincronizar
description: Repasa los documentos del proyecto contra el trabajo hecho y corrige lo que ya no es verdad (docs/estado.md, módulos, decisiones, base de datos, servicios, mejoras, historial). Úsala al terminar una tarea grande, antes de abrir la PR, o cuando alguien diga "sincroniza", "sincronizar" o "actualiza los .md".
---

# Sincronizar los documentos

La norma está en [docs/README.md](../../../docs/README.md): qué documento hay para cada cosa y cómo se escribe. Léela primero. Esto es el orden para repasarlos.

1. **Reúne lo que ha cambiado.** `git fetch origin`, `git log --oneline origin/preprod..HEAD`, `git diff --stat origin/preprod...HEAD` y `git status --short`. Suma lo que ha pasado en la conversación y no está en el código: decisiones de Luis o de Álvaro, cambios en Supabase, Vercel, GitHub u otra cuenta, y problemas que se han dejado sin arreglar.
2. **Busca lo que ha dejado de ser verdad.** Para cada cambio, `grep` de su nombre en `AGENTS.md`, `ARQUITECTURA.md`, `README.md` y `docs/`. Corrige la frase; no añadas otra debajo.
3. **Escribe lo nuevo en su sitio:**
   - `docs/estado.md`: qué está publicado, encendido o pendiente. Cambia la fecha de «Repasado».
   - `docs/modulos/<tema>.md`: si cambia cómo funciona algo.
   - `docs/decisiones/`: un archivo nuevo si se ha elegido un camino. Marca la que cambia y ejecuta `node scripts/documentos.mjs`.
   - `docs/base-de-datos.md`: si hay migración, con su estado.
   - `docs/servicios.md`: si se ha tocado una cuenta o hay una variable nueva.
   - `docs/trampas.md`: si un fallo costó entenderlo y puede volver.
   - `docs/mejoras/README.md`: lo que se deja sin arreglar. Borra lo que se ha arreglado.
   - `docs/historial.md`: una línea por cambio que note quien juega.
4. **Comprueba.** `node scripts/documentos.mjs` tiene que decir «Documentos al día».
5. **Va en la misma PR** que el trabajo, en su propio commit. No pidas permiso para corregir documentos; para subir y fusionar, lo que diga [AGENTS.md](../../../AGENTS.md).

- No escribas nada que no hayas comprobado. Si no sabes quién decidió algo, pregúntalo.
- No cuentes la sesión: eso va en la descripción de la PR.

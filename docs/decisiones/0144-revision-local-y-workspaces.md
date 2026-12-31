# 0144. Revisión local y espacios de trabajo en Orca

- **Estado:** vigente en parte
- **Fecha:** 2026-12-23
- **Quién:** Luis, con Codex
- **Tema:** plataforma
- **Cambiada por:** [0171](0171-documentos-cortos-y-vigilados.md)
- **Sustituye a:** [0089](0089-merge-automatico-de-pr.md)

## Contexto

Orca ya crea una rama al preparar un workspace de tarea. Crear otra dentro de él complica la revisión. La fusión automática tampoco dejaba tiempo para probar los cambios en local.

## Decisión

Cada tarea independiente usa una rama desde `origin/preprod`. En Orca, los ajustes relacionados se hacen en el mismo workspace. El agente entrega el resultado local y espera autorización para publicarlo. Solo fusiona una PR hacia `preprod` si un responsable lo pide expresamente y las comprobaciones pasan. La publicación en `main` sigue requiriendo permiso específico.

## Alternativas descartadas

Alternar ramas en la carpeta principal puede interferir con otros chats. Crear un workspace para cada ajuste dispersa los cambios de una misma tarea.

## Consecuencias

El responsable puede probar la tarea en su carpeta y pedir cambios antes del push. GitHub puede retirar la rama remota tras la fusión. La limpieza de workspaces se configura en cada instalación de Orca y debe conservar el trabajo pendiente.

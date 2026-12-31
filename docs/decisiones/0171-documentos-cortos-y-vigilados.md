# 0171. Documentos cortos, verdaderos hoy y vigilados por una prueba

- **Estado:** vigente
- **Fecha:** 2026-12-31
- **Quién:** Luis, con Claude Code
- **Tema:** plataforma
- **Cambia a:** la [0144](0144-revision-local-y-workspaces.md), en qué permiso vale para fusionar en `preprod`.

## Contexto

Todo se apuntaba en Markdown dentro del repositorio, y eso funciona: lo leen Luis, Álvaro y cualquier agente, y cambia a la vez que el código. Lo que fallaba era el uso. Las normas mandaban leer unos 900 KB antes de cada tarea, los documentos solo crecían y buena parte ya no era verdad: decisiones publicadas que seguían como «propuesta», archivos sin nombrar y cifras de noviembre.

## Decisión

- **Los documentos siguen en Markdown y en el repositorio.** Se empieza por una página, `docs/estado.md`, y lo demás se abre solo si la tarea lo toca.
- **Dicen lo que es verdad hoy.** Se corrige la frase que ya no vale en lugar de añadir otra. La norma entera está en [docs/README.md](../README.md).
- **Se cierra la bitácora.** Lo que seguía sirviendo está en `historial.md`, `servicios.md`, `trampas.md`, los módulos y las mejoras. Qué se hace en cada tarea se cuenta en su PR.
- **Cada cambio corrige sus documentos en la misma PR, sin preguntar.** `tests/documentos.test.mjs` avisa de lo que una prueba puede ver (tamaños, enlaces, índices y archivos, variables o migraciones sin nombrar), y GitHub lo pasa en cada PR. Que lo escrito sea verdad lo mira quien hace el cambio.
- **El permiso para fusionar en `preprod` puede ser general.** Luis o Álvaro lo dan para una PR o para todas las suyas. Publicar en `main` sigue pidiendo un sí cada vez.

## Alternativas descartadas

- **Un gestor de tareas, Notion o un buscador aparte.** Se separan del código, piden otra cuenta y los agentes de cada uno no los ven igual.
- **La memoria de cada agente.** Solo la ve ese agente en ese ordenador.
- **Seguir con la bitácora, más corta.** Repite lo que ya cuenta cada PR y nadie la poda.

## Consecuencias

- Una tarea nueva empieza leyendo unas pocas páginas.
- Añadir un archivo, una variable o una migración sin nombrarlo hace fallar las pruebas.
- El texto de la bitácora sigue en Git: el último commit que la tiene es `14493b3`.

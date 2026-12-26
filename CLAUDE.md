# Instrucciones para Claude Code

Este proyecto mantiene sus reglas para agentes de IA en [AGENTS.md](AGENTS.md). Léelas y síguelas siempre, en especial:

- **Ramas y revisión.** Sigue el flujo de `AGENTS.md`. En Orca reutiliza el workspace y la rama de la tarea. Mantén `main` y `preprod` libres de cambios directos. Entrega primero la revisión local. Espera autorización para subir cambios o abrir la PR y autorización expresa para fusionarla.
- **Trabajo compartido:** en el proyecto trabajan Luis y Álvaro. Antes de empezar, lee [ARQUITECTURA.md](ARQUITECTURA.md) (entornos, Supabase, servicios) y [docs/](docs/README.md) (bitácora del mes y decisiones vigentes) para saber qué ha hecho el otro.
- **Sincronizar:** cuando el colaborador haya hecho varios cambios y la tarea parezca terminada, pregúntale «¿Quieres sincronizar ya o más tarde?». Si dice que sí, usa la skill `/sincronizar` antes de abrir o actualizar la PR.
- **Cuenta de GitHub:** **nunca abras una PR (ni comentes, ni subas nada) con una cuenta de Yellow Glasses** (`*-yellowglasses`). Antes de `gh pr create`, comprueba con `gh auth status` que la cuenta activa es la del colaborador (`borgesinmas` para Luis, `sistemavivacegroup` para Álvaro). Si falta la cuenta correcta, conserva los cambios en local y entrega la descripción preparada.
- **Supabase:** hay un solo entorno (`main`, producción). No apliques migraciones, borres datos ni cambies políticas sin confirmación explícita.

@AGENTS.md

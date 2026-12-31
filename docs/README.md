# Documentos del proyecto

Aquí está lo que hace falta saber y no se ve en el código. Lo leen Luis, Álvaro y sus agentes. **No se lee entero:** se empieza por [estado.md](estado.md) y se abre solo lo que toque la tarea.

## Qué hay y cuándo leerlo

| Documento | Léelo cuando… |
| --- | --- |
| [estado.md](estado.md) | Empieces cualquier tarea. Cómo está todo hoy: qué está publicado, qué está apagado y qué falta. |
| [../ARQUITECTURA.md](../ARQUITECTURA.md) | No sepas en qué archivo está algo. |
| [modulos/](modulos/) | Vayas a tocar una parte del juego. Un archivo por tema: cómo funciona y qué no se puede romper. |
| [decisiones/](decisiones/README.md) | Vayas a cambiar cómo se comporta algo. Las vigentes mandan. Busca por tema en el índice. |
| [base-de-datos.md](base-de-datos.md) | Toques Supabase: tablas, permisos o una migración. |
| [servicios.md](servicios.md) | Toques Vercel, Supabase, GitHub, una variable de entorno o una cuenta de fuera. |
| [trampas.md](trampas.md) | Algo falle sin motivo claro. Fallos ya vistos y cómo se evitan. |
| [mejoras/](mejoras/README.md) | Busques qué arreglar, o encuentres un problema que no vas a arreglar ahora. |
| [ideas/](ideas/README.md) | Propongas algo o quieras saber si ya se pensó. |
| [historial.md](historial.md) | Necesites saber cuándo cambió algo. Una línea por cambio. |

## Dónde se escribe cada cosa

| Lo que quieres apuntar | Dónde va | Cómo |
| --- | --- | --- |
| Qué has hecho y cómo lo has probado | La descripción de la PR | No se repite aquí |
| Algo se enciende, se apaga, se publica o deja de faltar | `estado.md` | Se **cambia** la línea que ya no es verdad |
| Cómo funciona una parte | `modulos/<tema>.md` | Se cambia el texto; no se añade «ahora además» |
| Se ha elegido un camino y descartado otros | `decisiones/NNNN-titulo.md` | Archivo nuevo. Si cambia una anterior, se marca la anterior |
| Una tabla, función, permiso o migración | `base-de-datos.md` y su carpeta | En la misma PR que la migración |
| Un cambio en Supabase, Vercel, GitHub u otra cuenta | `servicios.md` | Una fila en «Cambios» y se corrige el dato |
| Un fallo que costó entender | `trampas.md` | Síntoma, causa y qué hacer |
| Un problema que no se arregla ahora | `mejoras/README.md` | Una fila. Al resolverlo, se **borra** la fila |
| Cambio que nota quien juega | `historial.md` | Una línea con su PR |

## Normas

- **Se dice lo que es verdad hoy.** Nada de «antes era», «se cambió el día tal» ni párrafos que se van sumando: eso está en Git y en la PR.
- Sin cifras que cambian solas (cuántas preguntas, pruebas o piezas hay). Se dice dónde se miran.
- Frases cortas y en español corriente, para alguien que no ha visto la conversación.
- Un tema por archivo, en minúsculas, con guiones y sin tildes en el nombre. Todo archivo está enlazado desde un índice.
- Ningún documento pasa de 40 KB: se parte.
- El repositorio es público. Nunca claves, tokens, contraseñas, correos, DNI ni datos de jugadores. Las variables, solo por su nombre.
- Los documentos cambian **en la misma PR** que lo que describen, sin que nadie lo pida.

`node tests/documentos.test.mjs` comprueba lo que se puede comprobar solo: tamaños, enlaces, índices y que cada archivo, variable y migración esté nombrado en su sitio. GitHub lo pasa en cada PR. Que lo escrito sea verdad lo mira quien hace el cambio.

## Cabecera de una decisión

```markdown
# NNNN. Título

- **Estado:** vigente
- **Fecha:** AAAA-MM-DD
- **Quién:** nombre, con <agente>
- **Tema:** duelos
```

- **Estado** es una de estas palabras, sola: `vigente`, `vigente en parte`, `sin encender` (hecha, espera una cuenta o una variable), `propuesta` (sin hacer), `sustituida` o `retirada`.
- Con `vigente en parte` o `sustituida` va otra línea: `- **Cambiada por:** [NNNN](NNNN-titulo.md)`, con todas las que hagan falta.
- **Tema** es uno solo de estos: `reto`, `traza`, `ascension`, `archivo-vivo`, `duelos`, `social`, `avatar`, `economia`, `plus`, `salon`, `interfaz`, `contenido`, `cuentas`, `app-iphone` o `plataforma`.
- El texto de una decisión no se reescribe. Solo cambian su estado y su «Cambiada por».
- El índice se genera: `node scripts/documentos.mjs`.

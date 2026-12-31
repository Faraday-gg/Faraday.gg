# Trampas

Fallos ya vistos que costó entender. Busca aquí cuando algo falle sin motivo claro. Si das con uno nuevo, añádelo con su síntoma, su causa y qué hacer.

## Al probar

### Una prueba falla al cambiar algo que no tiene nada que ver

- **Síntoma:** `duelos` falla en una comprobación con azar, como la del chat del bot.
- **Causa:** casi todo `tests/duelos.test.mjs` comparte una semilla. Gastar un número al azar de más mueve todos los siguientes.
- **Qué hacer:** no cambies la semilla hasta que pase. Repite el caso muchas veces y exige un margen, o dale a la prueba su propio azar.

### Una prueba empieza a fallar un día cualquiera

- **Síntoma:** ayer pasaba y hoy no, sin cambios. O falla también en ramas que solo tocan documentos.
- **Causa:** usa la fecha de hoy, y ha pasado de día, de mes o el final del calendario escrito.
- **Qué hacer:** dale un reloj fijo, como hace `tests/vercel.test.mjs`, o una fecha muy lejana sin reto.

### Una comprobación de texto no encuentra nunca nada

- **Síntoma:** pasa siempre, incluso con un error puesto a propósito.
- **Causa:** `\b` escrito dentro de una cadena de JavaScript es un retroceso, no un límite de palabra.
- **Qué hacer:** escribe `\\b` en las cadenas. Y prueba toda comprobación nueva con un error de verdad.

### Las pruebas no llegan a empezar

- **Síntoma:** `community` no arranca, o varias se caen con `listen EPERM`.
- **Causa:** `community` usa siempre el puerto 4174 y otro proceso lo tiene. `EPERM` es que el agente trabaja aislado y no puede abrir puertos.
- **Qué hacer:** libera el 4174, o repite con permiso para abrir puertos en `127.0.0.1`. No es un fallo del código.

### El avatar sale quieto, vacío o plano

- **Síntoma:** en el navegador de un agente no se mueve, no se pinta en el armario o todas las capturas son iguales.
- **Causa:** `dist/avatar3d.js` no dibuja con la página oculta (`document.hidden`), y el panel de un agente suele contar como oculto.
- **Qué hacer:** pon la página a la vista y comprueba que `document.hidden` es `false`. Entonces puedes simular el reloj para ver cada postura. El ritmo lo mira una persona.

### La portada se corta por la derecha en un ordenador

- **Síntoma:** en un móvil cabe y en una ventana del mismo ancho se sale.
- **Causa:** en el ordenador, la barra de desplazamiento resta unos 15 px.
- **Qué hacer:** prueba también 15 px por debajo del ancho mínimo y usa `minmax(0,1fr)` en las rejillas.

## En pantalla

### Una foto no aparece en el móvil, aunque su dirección responde

- **Síntoma:** hueco vacío, y el navegador ni siquiera pide la foto.
- **Causa:** con `loading="lazy"` y sin alto propio ocupa 0 px, y el navegador cree que no se ve.
- **Qué hacer:** pide la foto de la pregunta con `questionMedia(q,{eager:true})`. Lo diferido, solo donde la foto ya tenga su sitio.

### El avatar 3D sale aplastado

- **Síntoma:** se ve ancho o chafado al ponerlo en un sitio nuevo.
- **Causa:** tiene ancho y alto fijos. De cuerpo entero su lienzo es 2:3.
- **Qué hacer:** fija solo el ancho y deja que el alto salga solo.

### El saldo del navegador sube dos veces por un premio

- **Síntoma:** justo después de cobrar enseña más faradios que el servidor.
- **Causa:** el servidor paga mientras viaja un guardado, y el navegador suma los dos.
- **Qué hacer:** no pidas un premio con un guardado en marcha. `collect` (`dist/progress.js`) espera a que acabe; un cobro nuevo tiene que hacer lo mismo.

## Al publicar

### Una función dice «no disponible ahora mismo» recién publicada

- **Síntoma:** en la web responde 503 y en local va bien.
- **Causa:** falta aplicar su migración. En local se guarda en archivos y no se nota.
- **Qué hacer:** mira su estado en el [historial de migraciones](base-de-datos.md#historial-de-migraciones) y pide a Luis que la aplique.

### Algo funciona en local y en Vercel no encuentra un archivo

- **Síntoma:** error 500 solo en la web publicada o en la vista previa.
- **Causa:** el servidor lee un archivo que no está en `includeFiles` de `vercel.json`.
- **Qué hacer:** añádelo ahí.

### La vista previa enseña otras preguntas

- **Síntoma:** no salen las de tu rama, o salen mezcladas.
- **Causa:** la vista previa lee la base de datos de producción, y el contenido solo se publica al desplegar `main`.
- **Qué hacer:** compara la jornada de la base de datos con la del repositorio antes de buscar el fallo en el juego. Si allí faltan preguntas, `playableDay` (`lib/api.mjs`) la completa: no quites ese relleno o el reto se queda en blanco.

### Una foto del archivo da 404 aunque esté en el repositorio

- **Síntoma:** la pregunta sale sin foto. La web quita el recuadro sola y no se ve ningún error.
- **Causa:** la base de datos guarda otra versión de la pregunta. El publicador conserva la vieja si ya tiene respuestas y no coinciden el identificador, la posición, la unidad o la cifra.
- **Qué hacer:** `node scripts/comprobar-fotos.mjs` las lista. Compara el identificador publicado con el del repositorio. Si solo cambia la foto, basta con corregirla y publicar. Si es otra pregunta, va en `content/correcciones-web.json` ([cómo](modulos/contenido.md#corregir-una-pregunta)). **No subas `revision` por una foto:** eso deja cambiar también la cifra.

### La vista previa pide contraseña aunque se haya quitado

- **Síntoma:** se desactiva Vercel Authentication y la vista previa la sigue pidiendo.
- **Causa:** se cambió el ajuste del equipo, que solo vale para proyectos nuevos.
- **Qué hacer:** cámbialo en los ajustes del proyecto. Deja activa Git Fork Protection.

### Un acceso está configurado y su botón no sale

- **Síntoma:** el identificador y el secreto están en Supabase, pero la web no enseña el botón.
- **Causa:** el cambio no se guardó, no ha pasado un minuto (el servidor recuerda la lista ese tiempo) o la pestaña estaba abierta de antes.
- **Qué hacer:** pasado un minuto, recarga y abre «Entrar». En la pestaña Red del navegador, la respuesta de `/api/auth/estado` trae `providers`. Si sigue en `false`, vuelve a guardarlo en Supabase.

### Una migración falla al lanzarla a la vez que otra

- **Síntoma:** la herramienta de migraciones de Supabase rechaza la segunda, sin dejar nada a medias.
- **Causa:** les da a las dos la misma versión.
- **Qué hacer:** de una en una y en orden.

## Al trabajar varios a la vez

### Dos ramas usan el mismo número de decisión

- **Síntoma:** al juntarlas hay dos decisiones con el mismo número, o conflicto en el índice.
- **Causa:** cada rama coge el siguiente número libre sin ver las demás.
- **Qué hacer:** junta `preprod` antes de abrir la PR. La que llega después cambia de número, también en los enlaces y en los comentarios del código. `node scripts/documentos.mjs` lo avisa.

### Un commit acaba en la rama de otra tarea

- **Síntoma:** no está en tu rama, sino en la de otro agente.
- **Causa:** dos sesiones trabajaban en la misma carpeta y una cambió de rama.
- **Qué hacer:** una carpeta de trabajo por tarea, y mirar la rama justo antes de cada commit.

### Un archivo sale con media página repetida tras un reemplazo

- **Síntoma:** al cambiar un texto con `replace()` de JavaScript se duplica una parte del archivo.
- **Causa:** en el texto nuevo, `$` seguido de ciertos signos es una orden, no un dólar.
- **Qué hacer:** pasa una función, `texto.replace(viejo, () => nuevo)`, y mira el `git diff` antes de guardar.

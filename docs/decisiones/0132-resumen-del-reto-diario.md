# 0132. Nuevo resumen del reto diario

- **Estado:** vigente en parte
- **Fecha:** 2026-11-29
- **Quién:** Luis, con Claude
- **Tema:** reto
- **Cambiada por:** [0148](0148-pulido-general-y-tema-electrico.md)

## Contexto

La pantalla que aparece al terminar las tres preguntas del reto diario era larga y poco clara. En el móvil ocupaba unas tres pantallas. La etiqueta «Tú» del gráfico iba pegada al número grande y lo cortaba. No se decía si el resultado era bueno o malo. Debajo había tanto Plus y anuncios que pesaban más que el resultado. Luis pidió compararla con la de fermi.gg, otro juego diario de estimación, y mejorarla.

## Decisión

Misma estructura que fermi.gg, con el estilo de Faraday:

- **Una tarjeta con lo importante:**
  - la puntuación en grande;
  - una etiqueta «Mejor que el X %» (solo con 5 o más jugadores, como antes);
  - el gráfico «Cómo le fue a todos», ya debajo del número y no detrás;
  - las tres preguntas en filas compactas, con el texto cortado a dos líneas (el completo aparece al pasar el ratón), su distancia y una flecha que dice si te quedaste corto (↓) o te pasaste (↑). Pulsar una lleva a su resultado.
- **Dos botones:** «Compartir» (la tarjeta para stories de siempre) y «Copiar texto». Este último copia el resultado sin destripar las respuestas: número de reto, media, un emoji por pregunta según lo cerca que quedó, las tres distancias y el enlace.
- **Debajo, tarjetas blancas aparte:**
  - «Jugar el reto de hoy», solo si se está repasando otro día y el de hoy sigue pendiente. No hay cuenta atrás hasta el siguiente reto: Luis no la quiere.
  - «Tus últimos 7 días», con la media de cada día (se puede abrir cada uno) y el enlace «Explorar el archivo».
  - «Tus cifras»: media, mejor día, racha y retos jugados.
- **Plus y la continuación con anuncios, al final.** Plus es una franja oscura y baja, con el título, una línea de ventajas y el botón amarillo «Descubrir Plus»: no puede confundirse con la tarjeta amarilla del resultado. Siguen apareciendo solo tras el reto de hoy completo, como antes.
- «Volver al inicio» pasa a un enlace al pie; «Seguir jugando» (día anterior y siguiente) lo sustituyen los 7 días y el archivo.
- En el resumen no se ve el avatar, para que la tarjeta respire.

## Alternativas descartadas

- **Mantener la tarjeta larga y solo recortar textos:** el problema era de estructura, no de redacción.
- **Quitar Plus del resumen:** las normas del proyecto piden la oferta en el resumen de cada modalidad; va al final y compacta.

## Consecuencias

- Las cifras de los 7 días y de «Tus cifras» salen de lo jugado en este navegador (o de la cuenta, si hay sesión), igual que el calendario del archivo.
- «Copiar texto» necesita permiso del navegador para el portapapeles; si falla, se avisa.

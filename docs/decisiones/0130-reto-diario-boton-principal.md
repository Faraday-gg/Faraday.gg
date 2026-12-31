# 0130. El reto diario, botón principal de la portada

- **Estado:** vigente en parte
- **Fecha:** 2026-11-29
- **Quién:** Luis, con Claude
- **Tema:** interfaz
- **Cambiada por:** [0148](0148-pulido-general-y-tema-electrico.md)

## Contexto

En la portada, el reto diario era una tarjeta más de la columna «Jugar», con un botón pequeño, mientras que lo más llamativo eran los botones amarillos de «Descubrir Plus» y «Abrir cofre». Luis quiere que el reto diario sea la llamada principal, junto al avatar, y que sea un botón sencillo.

## Decisión

- **Un botón coral bajo el avatar** con el símbolo ≈ de Faraday y el texto «Reto diario». Nada más: ni número de reto, ni tiempo, ni explicación. Tiene un brillo suave que late (no con «reducir movimiento»).
- Usa `data-play`, así que `app.js` lo engancha y lo desactiva igual que antes cuando no hay reto.
- **La tarjeta del reto sale de la columna «Jugar»** para no repetirlo. Sigue en el DOM porque `app.js` le pone el progreso del día.
- **«Descubrir Plus» y «Abrir cofre» pasan a contorno** amarillo, para que ningún otro botón compita con el del reto.
- **En una columna (móvil y tableta vertical) la portada se puede desplazar.** Antes cabía entera en la pantalla; con el botón nuevo el avatar quedaba aplastado.

## Alternativas descartadas

Luis vio sobre la portada real, en escritorio y móvil:

- Botón grande con «Jugar el reto de hoy», número de reto y tiempo por pregunta: demasiado texto.
- El avatar haciendo la primera pregunta en un bocadillo: más texto y el avatar más pequeño.
- Tarjeta del reto con cuenta atrás y explicación: demasiada información.
- Botón crema con el día del calendario y botón amarillo con icono de jugar: eligió el coral con el ≈ de la marca.

## Consecuencias

- El progreso del día («Continuar reto», «Ver resultado») ya no se ve en la portada; el botón dice siempre «Reto diario».
- En móvil hay que desplazarse para ver el final de la portada (amigos y enlaces legales).

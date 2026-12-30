# 0167. Temporada 2 del pase, «La feria del buen ojo», y pista Plus sin faradios

- **Estado:** aprobada por Luis e implementada, sin publicar
- **Fecha:** 2026-12-30
- **Quién:** decide Luis; lo hace Claude Code
- **Cambia:** los premios de Plus de la [0133](0133-pase-de-batalla-de-misiones.md) y la [0163](0163-premios-de-plus-a-la-vista.md)

## Contexto

La temporada 1 acaba el 31 de enero de 2027 y no había otra preparada: sin temporada, el pase no suma. Además, la pista Plus daba faradios, y Luis no quiere que la moneda del juego se reciba por pagar.

## Decisión

- **Fechas:** del lunes 1 de febrero al domingo 28 de marzo de 2027 (56 días), haya aplicación o no. Empieza sola.
- **Plus no da faradios en ninguna temporada:** ni en niveles, ni en misiones, ni en hitos. Da piezas, gestos, colores de pelo y puntos de pase. La pieza repetida sigue devolviendo el 20 %. La pista gratis sí puede dar faradios. Quien ya recogió un premio anterior lo sigue viendo como era (`was`).
- **Lo ganado en la pista Plus no se recicla ni se funde:** niveles e hitos, en cualquier temporada, desde que se publique. El servidor lo guarda con la pieza (`items.source` = `pase-plus`, sin migración) y la Fundición la enseña apagada: «Ganada con Plus: es para siempre». Lo que ya se tenía antes y lo de la pista gratis se recicla como siempre.
- **Cada temporada lleva lo suyo:** puntos por nivel (`step`), hitos (`chains`) y premios (`rewards`) en `lib/pase.mjs`. La 2 pide 85 puntos por nivel; la 1 sigue en 120.
- **Seis piezas nuevas que no vuelven:** los trajes de pregonero y pregonera, el tarro de caramelos, el globo y las gafas doble diana y doble noria. Ni tienda, ni cofres, ni mercado de la casa. Se dice «Solo en esta temporada», una vez y sin cuentas atrás, porque juegan menores.
- **Lo ganado no caduca:** acabada una temporada, haya otra o no, se recogen los premios de los niveles alcanzados y de los hitos cumplidos a tiempo, en todas las temporadas. Un aviso arriba del pase lo recoge todo. Desde el día siguiente no suma puntos ni cumple hitos: un hito cumplido y recogido tarde da sus faradios, su cofre o su pieza, pero no sus puntos. Lo de Plus sigue pidiendo tener Plus al recogerlo. Quien no jugó no ve el aviso.
- **Un premio publicado no se cambia por otra pieza.** La tabla de la temporada 1 es la publicada, con piezas donde Plus daba faradios.
- **Al recoger se manda la temporada que se está viendo.** Si ya es otra, el servidor no cobra nada (`otra-temporada`) y la pantalla se pone al día. Desde el 1 de febrero, a una pestaña antigua que no la manda se le pide recargar, sin cobrar nada.
- **Ningún premio puede ser algo que la cuenta ya tenga de serie.** Lo vigila `tests/pase.test.mjs`.

El ritmo sale de `node scripts/simular-economia.mjs pase t2`, jugando solo contra Faraday-bot y con costumbres supuestas: gratis y a diario, nivel 30 hacia el día 38; tres días por semana, nivel 22 gratis y los 30 con Plus.

## Alternativas descartadas

- **«Cartógrafos de lo desconocido» y «Del átomo a la galaxia»** como tema.
- **Menos puntos por nivel:** ayudaría a quien entra tres días por semana, pero quien entra a diario acabaría demasiado pronto.
- **Subir los puntos de las misiones Plus** para compensar los faradios: con Plus y a diario ya se llega al 30 el día 22.

## Consecuencias

- Aceptado: si un nivel Plus que daba faradios se quedó a medias justo antes de publicar, pagado y sin apuntar, al reintentarlo llega además la pieza. Como mucho regala una, y aún no hay jugadores.
- El 29 de marzo hace falta otra temporada, o no hay pase.
- Faltan por escribir los retos diarios del 2 al 28 de marzo (27 días, 81 preguntas). Sin ellos no se llega a este ritmo.
- El pase gratuito suma unos 30 faradios al día. A quien complete la tienda, hacia el día 500, le sobrarán: revisarlo antes de un año.
- Con los primeros jugadores, comprobar cuántos duelos ganan al bot, cuánto juegan al día y en qué nivel van a mitad de temporada.

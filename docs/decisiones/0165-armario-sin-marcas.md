# 0165. El armario, con marcas de la casa

- **Estado:** aceptada (Luis la vio el 2026-12-30)
- **Fecha:** 2026-12-30
- **Quién:** decide Luis; lo hace Claude Code
- **Sustituye a:** la [0026](0026-marcas-reales-en-la-tienda.md) y los cuatro personajes ajenos de la [0112](0112-skins-de-personajes.md)

## Contexto

La tienda tenía 84 prendas con nombres y logotipos de marcas reales y cuatro personajes de cine, sin permiso de sus dueños. La 0026 ya decía que había que retirarlos antes de cobrar dinero. Plus se va a cobrar, y la app de iPhone llevaba un segundo juego de nombres y dibujos para no enseñarlos.

## Decisión

- **Seis marcas de la casa**, inventadas y dibujadas en `dist/avatar-logos.js`, con nombre, logotipo, letra y colores propios:

  | Marca | Qué hace | Dibujo |
  |---|---|---|
  | Inercia | deporte | una bola lanzada y su estela |
  | Calambre | cancha | una onda cuadrada; su número es el 50, los hercios del enchufe |
  | Por Poco | calle | un aro abierto y la bola que se escapa por el hueco |
  | Pararrayos | montaña | una cumbre partida por un rayo |
  | Hilo de Cobre | taller | una bobina, con vueltas de cobre en la prenda |
  | Casa Leyden | lujo | la botella de Leyden y las ramas doradas de una descarga |

- **Cada pieza conserva su hueco, precio, rareza y tipo de prenda.** Cambian el nombre, el logotipo, los colores y lo que copiaba un diseño ajeno (bandas, franjas laterales, cajas, telas y combinaciones de color famosas). Ninguna lleva bandas paralelas iguales en costados, mangas o perneras, y Por Poco no junta rojo con blanco.
- **Cuatro personajes propios** en el sitio de los ajenos: Limaduro (herrero con un imán por cornamenta), Lucerna (luciérnaga), Osciloco (osciloscopio con piernas) y Plasmarina (reina de las lámparas de plasma).
- **Los identificadores no cambian** (`nike-dunk`, `costume:stitch`…). De ellos dependen los inventarios, los looks guardados, los cofres y el mercado. No se enseñan en ninguna pantalla.
- **Los premios del pase son los mismos.** Los nueve de la temporada 1 que llevaban marca siguen en su nivel, con el mismo identificador y su nombre y dibujo nuevos ([0163](0163-premios-de-plus-a-la-vista.md)).
- **Un solo armario para la web y la app.** Se quita la sustitución de `avatar.js` y la de `scripts/ios/preparar-web.mjs`.
- **Los cuatro personajes pueden salir en un cofre, pero casi nunca:** cuando un premio sale legendario, 1 de cada 1.000 veces es uno de los que faltan, elegido por igual (`CHARACTERS` y `CHARACTER_ODDS` en `dist/chests.js`). Lo pidió Luis: que salgan, con una probabilidad exageradamente baja.
  - Es una probabilidad fija, no un peso entre las legendarias que quedan: a quien ya tiene las demás no le sube. Si no le toca personaje, recibe el lote de faradios de siempre.
  - Vale para todos los cofres que dan legendarias y para la garantía del décimo. La pestaña Cofres lo dice en «Probabilidades».
  - Solo con cuenta: jugando sin ella no salen ni se anuncian, porque al registrarse se perderían.
  - Siguen en `NOT_DRAWN`: no salen de la Fundición ni se aceptan como sacados de un cofre jugando sin cuenta. En la tienda se compran como siempre.
- `tests/armario-propio.test.mjs` falla si vuelve una marca o un personaje de la lista a los nombres, los logotipos o el código que los dibuja.

## Alternativas descartadas

- **Sortear los personajes como otra legendaria cualquiera.** Fue lo primero que se hizo; salían demasiado, y más cuantas menos legendarias faltaban.
- **Borrar las piezas.** Quien las tiene las perdería.
- **Cambiar solo el nombre.** El dibujo seguiría siendo de otros.
- **Cambiar los identificadores.** Obliga a migrar datos de producción sin que nadie vea la diferencia.

## Consecuencias

- Quien compró una pieza por la marca la conserva con otro nombre y otro dibujo.
- Se buscó en internet cada nombre y no salió ninguna marca de ropa igual. **No es una búsqueda legal**: si algún día se vende ropa de verdad o se registra una de estas marcas, hay que consultarlo en la OEPM y la EUIPO.
- Los identificadores siguen llevando palabras ajenas en el código, que es público. Es la parte que queda.

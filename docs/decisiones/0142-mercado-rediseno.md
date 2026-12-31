# 0142. Mercado rehecho para que se entienda a la primera

- **Estado:** vigente en parte
- **Fecha:** 2026-12-04
- **Quién:** Luis, con Claude
- **Tema:** economia
- **Cambiada por:** [0157](0157-freno-a-las-cuentas-en-serie.md)

## Contexto

El mercado ([decisiones 0073](0073-mercado-de-ediciones.md), [0074](0074-mercado-con-pujas-e-indicadores.md), [0075](0075-intercambios-privados.md), [0078](0078-ordenes-de-compra-y-lista-de-deseos.md) y [0079](0079-vitrina-de-colecciones.md)) funcionaba, pero apenas se entendía: palabras distintas para lo mismo («comerciable», «orden», «retenido»), avisos que movían la página, confirmaciones sin el total a la vista y ninguna explicación de qué se puede hacer. Luis pidió que se pareciera a los mercados de Roblox, EA FC Ultimate Team y otros juegos, y que lo probaran usuarios simulados.

Se probó con **siete usuarios de prueba** (agentes de IA que hacían de jugadores con perfiles distintos: un niño que juega a Roblox, un veterano de EA FC Ultimate Team, una jugadora de 47 años con móvil pequeño que nunca ha usado un mercado de juego, un comprador de skins de Steam con monitor grande y atajos, una jugadora con poco saldo que quiere vender, una especialista en accesibilidad con tablet y teclado, y un coleccionista de números bajos), **dos rondas cada uno**, con capturas, sobre un mercado de demostración con datos inventados. Notas medias de 1 a 10: «se entiende» 7,0 → 8,0 y «parece profesional» 6,4 → 7,3. Ninguno encontró un fallo que bloqueara una compra o una venta en la segunda ronda.

## Decisión

Solo cambia el navegador (`dist/market.js`, `dist/market.css`, `dist/index.html` y dos detalles de `dist/progress.js`). Las reglas y el servidor (`lib/mercado.mjs`) son los mismos: 10 % de comisión, 3 anuncios, nivel 10 para vender, 5 ofertas y 5 % de subida por puja.

- **Palabras fijas:** «artículos de colección» (antes «comerciables»), «Comprar ya» (precio fijo), «subasta» y «pujar», «oferta» (dices cuánto pagarías por cualquier unidad y esperas a que un vendedor acepte; antes «orden de compra») y «apartados» (faradios reservados en pujas y ofertas). En el armario, la etiqueta pasa a «De colección».
- **Cabecera y secciones:** título, botón de ayuda «?» y saldo que se pulsa para ver lo disponible y lo apartado. Debajo, cinco secciones: Comprar, Vender, Pujas y ofertas, Intercambios y Vitrinas, con contadores. En el móvil van abajo, como en las aplicaciones de compraventa.
- **Comprar:** una tarjeta por artículo («Comprar ya desde…», cuántas hay en venta y en subasta). Dentro, primero «Comprar ya» de más barata a más cara y luego las subastas; buscador por nombre o número (si ese número no está en venta, enseña los cercanos), filtro «A mi alcance», filtros activos a la vista y «Te faltan X» cuando no llega el saldo. En escritorio las filas van en cuatro columnas alineadas.
- **Ficha del artículo:** primero tus unidades; «Nueva, en el armario» cuando sale más barata allí (lleva a esa pieza en el armario); la unidad más barata de otro jugador con «Comprar ya» y «Hacer una oferta»; aceptar al momento la oferta más alta si tienes una unidad; ofertas de compradores y datos de precio (última venta y su variación, media y ventas de 7 días, gráfica con escala y últimas ventas).
- **Vender:** «Mi colección», «En venta N de 3» y «Vendidas y terminadas» con lo recibido. La hoja de venta deja elegir precio fijo o subasta, enseña siempre «Tú recibes» con la comisión, trae precios de referencia que se pulsan para usarlos, avisa si un comprador ya ofrece ese precio o más y pide una segunda pulsación si el precio es muy raro. «Cambiar precio» sin retirar el anuncio a mano, y retirar pide «¿seguro?» en la propia fila. Quien aún no puede vender ve por qué.
- **Pujas y ofertas:** cuánto tienes apartado y dónde; primero las pujas en las que te han superado (con el dinero ya devuelto) y «Pujar más»; tus ofertas «N de 5».
- **Intercambios:** tres pasos visibles (Invitar · Elegir · Confirmar), valor orientativo de cada lado, hoja de revisión antes de confirmar, quién falta por confirmar, cancelación en dos pasos y «¡Intercambio hecho!».
- **Vitrinas:** se explica qué se enseña y qué no; tu vitrina se publica u oculta con un botón.
- **Avisos:** lo que pasa mientras miras (te superan, vendes, ganas) sale como aviso breve y una pastilla «N novedades · Ver» que no mueve la página. Arriba se ven como mucho dos avisos, con «Quitar todos», y cada sección enseña solo los suyos.
- **Hojas de confirmar:** total y botones siempre a la vista; Intro no confirma por accidente; las flechas suben y bajan el importe; Escape cierra un solo nivel; el foco no se escapa y vuelve al botón que abrió la hoja; los errores se anuncian a los lectores de pantalla; números con punto de millares.
- **Tamaños:** ningún texto por debajo de 12 px ni botón por debajo de 40 px (ayuda y cerrar, 44 px). Probado a 360, 375, 768, 1024 y 1366 px de ancho.
- **Cada cuánto pide el tablón:** antes, cada 20 s siempre que el mercado estuviera abierto, incluso con la pestaña oculta. Ahora, cada 20 s; cada 10 s si tienes pujas, ofertas o anuncios; cada 5 s en los dos últimos minutos de una subasta; y nada con la pestaña oculta.
- **Fuera del mercado:** la entrada del menú dice «Mercado — Compra, vende e intercambia». Se arregla una carrera en `dist/progress.js` por la que el mercado pedía «Entra para usar el mercado» a quien ya había iniciado sesión, si `/api/jugador` contestaba antes de que se cargara ese archivo.
- **Mercado de demostración:** `scripts/mercado-demo.mjs` arranca un servidor local con ocho cuentas inventadas (una por puerto, desde el 4600) y jugadores de guion que pujan, compran y aceptan intercambios. No toca `runtime/` ni Supabase.

## Alternativas descartadas

- **Tabla densa y ordenable en escritorio**, como el mercado de Steam. Es lo que pedía el coleccionista, pero con dos artículos a la venta no aporta y asusta al resto. Se puede añadir cuando haya muchos artículos.
- **Profundidad de mercado y gráfica de volumen.** Igual: útil con mucho movimiento, ruido hoy.
- **Confirmar con un modal de pantalla completa**, como EA FC. Las hojas sobre la propia pantalla dejan ver qué se está comprando.

## Consecuencias

- La ayuda dice «Aquí no se usa dinero de verdad: los faradios se ganan jugando». Hay que mantenerlo cierto si algún día se venden faradios.
- Lo que «Cambiar precio» recuerda para no enseñar «La retiraste de la venta» se guarda en el navegador: en otro dispositivo sí sale. Necesita una acción propia en el servidor (anotado en [mejoras](../mejoras/README.md)).
- Quedan sin hacer, porque necesitan servidor o decisión de producto: historial de compras, proponer un intercambio desde una vitrina, seguir una subasta concreta, filtro de precio mínimo y máximo, acceso al mercado en la portada del móvil, valor distinto por número de serie, y las peticiones de los usuarios de bajar la comisión al 5 % o permitir más de 3 anuncios. Están en [mejoras](../mejoras/README.md).
- Los usuarios de prueba eran agentes de IA, no jugadores: conviene mirar con jugadores reales sobre todo el móvil pequeño y la primera visita.

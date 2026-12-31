# Avatar, armario y celebraciones

Cada jugador tiene un personaje en 3D, de hombre o de mujer, que se viste en el armario y reacciona a lo que pasa.

## Archivos

| Archivo | Qué hace |
| --- | --- |
| `dist/avatar.js` | Catálogo: piezas, precios, rarezas y qué se conserva. **Lo carga también el servidor** (`lib/catalogo.mjs`) |
| `dist/avatar3d.js` | Construye el personaje con Three.js, lo anima y lo pinta en cada hueco `avatar-view` |
| `dist/armario/` | Dibujos por apartado, que se piden cuando un avatar los lleva o al abrir el armario o el Salón |
| `dist/avatar-skins.js` | Personajes completos y ayudas para montarlos |
| `dist/avatar-logos.js` | Las seis marcas inventadas de la casa |
| `dist/celebrations.js` | Qué gesto sale en cada resultado y rueda de emotes |
| `dist/progress.js` | Pantalla del armario, compras y look guardado |

## Cómo funciona

- **Look.** Un objeto `{hueco: identificador}`. `avatar.js` lo traduce a lo que hay que dibujar. Todo se hace con formas y texturas pintadas: no hay modelos descargados.
- **Si un dibujo no llega**, el avatar sale con la forma básica de la pieza y se vuelve a pedir.
- **Qué se paga.** Casi todo. Queda gratis lo básico, incluidos los seis tonos de piel y el aspecto de salida de cada cuerpo. Otras piezas se ganan: por nivel, por «Casi casi», por el Circuito o por rango.
- **Quien ya jugaba conserva lo que usaba.** `freeUntil` marca lo que antes era gratis, y `Avatar.conserved` decide qué se queda. La usan el navegador y el servidor.
- **Acabados.** Cromado, holográfico y dorado. Van en el identificador, detrás de dos guiones (`pieza--or`), y solo salen en cofres.
- **Gestos.** Son piezas del catálogo, en el hueco `emote`: se compran, salen en cofres, se reciclan y se funden.
- **Celebraciones.** `Progress.reaction(modo, momento)` elige el gesto. Hay siete tramos según la distancia del reto, cinco en Traza y seis en Ascensión, además de victoria, empate, derrota, saludo y premio. Se puede elegir uno para todos los modos y una excepción para uno solo.
- **El gesto original sale siempre,** se tenga o no. Tenerlo hace falta para ponerlo en otro momento o en la rueda.
- **Rivales.** El navegador manda las piezas y los gestos. El servidor limpia la forma y los reenvía, sin comprobar que se tengan.

## Añadir una pieza

1. Su fila en `MORE`, en `dist/avatar.js`.
2. Su dibujo, en el archivo de su apartado dentro de `dist/armario/`.
3. `node tests/tienda.test.mjs`.

Un apartado nuevo del armario se añade también a `AVATAR_SLOTS` (`lib/duelos.mjs`). Lo que no esté en esa lista, o tenga un identificador de más de 28 caracteres, el servidor lo quita sin avisar: tú lo ves y los demás no.

## Qué no se puede romper

- **Los identificadores no se cambian nunca,** aunque lleven un nombre antiguo. De ellos dependen los inventarios, los looks guardados, los cofres y el mercado. No se enseñan en pantalla.
- **Ninguna marca ni personaje ajeno** en nombres, logotipos o diseños ([0165](../decisiones/0165-armario-sin-marcas.md)). Lo vigila `tests/armario-propio.test.mjs`.
- **El aspecto de salida y los tonos de piel básicos son gratis.**
- **La ropa y los gestos no dan ventaja** en ningún juego.
- **Con «reducir movimiento», nada se anima.**
- La portada para su avatar cuando otra pantalla la tapa (`dist/home-cover.js`). Una pantalla nueva que no se registre ahí deja el avatar gastando batería debajo.

## Cómo se prueba

`tienda`, `armario-propio`, `celebraciones`, `acabados` y `fundicion` (`node tests/<nombre>.test.mjs`).

En pantalla: perfil → Armario. En «Celebraciones» se elige primero **¿Cuándo?** y después **¿Qué hace?**. Para ver la herencia, pon Salto en «Todos los modos / ¡Casi casi!» y Saludo en «Archivo / ¡Casi casi!»: el reto usa Salto y el archivo, Saludo. Recarga y comprueba que sigue. Mira también a la mujer y el ancho de móvil.

Por qué es así: [decisiones](../decisiones/README.md), tema `avatar`.

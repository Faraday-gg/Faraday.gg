# Módulos

Un archivo por tema: qué es, dónde está, cómo funciona, qué no se puede romper y cómo se prueba. Abre solo el de la parte que vayas a tocar.

| Módulo | De qué va |
| --- | --- |
| [reto](reto.md) | El reto diario y el archivo: preguntas, distancia, comparación con los demás, pistas y tarjeta para compartir |
| [traza](traza.md) | Traza la tendencia: dibujar el tramo oculto de una gráfica |
| [ascension](ascension.md) | Ascensión: respuestas poco comunes, vuelo, clasificación y prácticas |
| [archivo-vivo](archivo-vivo.md) | Archivo Vivo: adivinar el año de una foto y visor de 360° |
| [duelos](duelos.md) | Duelos de dos y de tres, clasificatorias, apuestas, chat y voz |
| [social](social.md) | Amigos, ligas, Circuito, comunidad, plaza, denuncias y bloqueos |
| [avatar](avatar.md) | Armario, personaje en 3D, gestos y celebraciones |
| [economia](economia.md) | Faradios, cuenta, misiones, cofres, pase, mercado y guía |
| [salon](salon.md) | El Salón, con faradios de prueba |
| [plus](plus.md) | Faraday Plus, anuncios y continuaciones |
| [contenido](contenido.md) | Jornadas, bancos, publicación y generación diaria |
| [app-iphone](app-iphone.md) | La app de iPhone |
| [idiomas](idiomas.md) | Español e inglés: cómo se marca un texto, dónde va la traducción y cómo se comprueba |
| [idiomas-glosario](idiomas-glosario.md) | Términos del juego en inglés, estilo y cómo se escriben las cifras |

Para saber qué hace un archivo concreto, [ARQUITECTURA.md](../../ARQUITECTURA.md). Por qué algo es así, [decisiones](../decisiones/README.md).

## Sonido

Es común a todo el juego: sale por una ganancia general de `dist/sound.js`. **Un sonido nuevo tiene que pasar por ella.** Si se conecta directo a la salida, no hace caso del silencio ni de la barra de volumen.

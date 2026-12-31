# 0147. Los gestos se consiguen, y las celebraciones se eligen en dos pasos

- **Estado:** vigente en parte
- **Fecha:** 2026-12-26
- **Quién:** Luis, con Claude Code y Codex
- **Tema:** avatar
- **Cambiada por:** [0149](0149-armario-casi-todo-de-pago.md)
- **Cambia a:** la [0096](0096-celebraciones-por-resultado.md) y la [0129](0129-celebraciones-emotes-y-amigos-con-avatar.md) en lo que decían de que todos los gestos están incluidos, sin precio, rareza ni dueño. Los tramos, la herencia por modo y dónde se guarda la elección no cambian. No necesita migración.

## Contexto

Luis usó la pantalla de Celebraciones y no se entendía: ni qué estabas eligiendo, ni por qué cambiaba el icono de cada fila, ni la rareza de los gestos. Además, quiere que las celebraciones se compren y no vengan todas desbloqueadas.

## Decisión

### Los gestos son piezas

- El catálogo pasa de 23 a **63 gestos**: 16 gratis (los que el juego usa de serie), 41 por faradios (de 60 a 2.000 ≈) y 6 por nivel.
- Son piezas del catálogo (`emote`, `dist/avatar.js`), con rareza. Se compran, salen en cofres, se reciclan y se funden, y cuentan en la colección. No se venden en el mercado, que solo admite ediciones numeradas.
- **Siete que antes eran gratis ahora se pagan:** Robot, Aspersor, Disco, Twist, Balanceo, Dab y Correr en el sitio. Quien ya tenía alguno elegido en una celebración o en su rueda lo conserva (`state.kept`, viaja con la cuenta). Un gesto conservado no se recicla, no se funde y no sale en cofres.
- Si a un jugador le falta el gesto elegido, el avatar hace el original del juego y la elección no se pierde.

### Celebraciones en dos pasos

1. **¿Cuándo?** Los doce momentos, cada uno con un icono que no cambia, una frase con un ejemplo («Es 100 y dices 150») y el gesto que lleva puesto.
2. **¿Qué hace?** Todos los gestos en cartas con foto, rareza y precio, con buscador y filtros. Si es tuyo, se pone al tocarlo; si no, se prueba y se compra ahí mismo, y queda puesto en ese momento.

Los momentos «Por poco» y «Desmayo» pasan a llamarse «Cerca» y «Ni de cerca», porque también había gestos con esos nombres. La categoría «Gesto» (la de la cara) pasa a llamarse «Cara».

### Rueda de emotes

- «Tu rueda» va arriba en Emotes: hasta diez gestos, en el orden que elija el jugador. La automática baja de doce a diez.
- El Salón usa la rueda del jugador; antes tenía una fija.
- Los gestos de nombre largo llevan uno corto para la rueda, de 12 letras como mucho.

### Qué comprueba el servidor

El precio, el nivel y el inventario al comprar, abrir cofres, reciclar y fundir. Enseñar un gesto en el Salón o en un duelo no se comprueba, igual que la ropa: es solo apariencia y no da faradios.

## Alternativas descartadas

- **Dejar gratis los de siempre y cobrar solo los nuevos.** Luis pidió que no vengan todos desbloqueados.
- **Quitar los siete a todo el mundo.** Quien los usaba perdería algo que ya tenía.
- **Que el icono del momento sea el del gesto elegido.** Es justo lo que confundía: cambiaba el icono y ya no se sabía de qué momento era la fila.
- **Comprobar en el servidor cada gesto que se enseña.** Una consulta más por gesto para algo que no da ventaja.

## Consecuencias

- Una pestaña abierta con la versión anterior no conoce los gestos nuevos. Si guarda, quita su elección en Celebraciones o en la rueda; la compra no se pierde.
- Escape en el segundo paso cierra el perfil entero, como en el resto del juego.

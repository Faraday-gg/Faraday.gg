# 0160. Plus y la valoración salen en su momento, y nunca dos ventanas a la vez

- **Estado:** sin encender
- **Fecha:** 2026-12-30
- **Quién:** Luis, con Claude Code
- **Tema:** plus
- **Nota:** La ventana de Plus espera a que se pueda contratar, y la de valorar, a que la app esté en la tienda. El gestor `dist/momentos.js` ya reparte la invitación a los avisos.

## Contexto

Plus se ofrecía con una tarjeta fija al final de cada juego y nada pedía la valoración de la app. Se estudió cómo lo hacen unas 60 apps, 23 de ellas en su código abierto.

## Decisión

**Un solo gestor,** `dist/momentos.js`, decide qué sale. Como mucho una ventana automática por final de partida y 24 horas entre dos de cualquier tipo. Orden: avisos, valorar, Plus. Nunca durante una ronda, un cofre, un vuelo o la guía. Lo que la persona toca no espera turno.

**Plus** sale en dos sitios, como media pantalla con la opción gratis al lado y del mismo tamaño:

- Al tocar «seguir» en un límite: una vez al día entre todos los juegos.
- Al acabar una partida quien lleva tres anuncios o más en siete días, con su dato real («Esta semana has esperado 2 min 15 s de anuncios»): una cada siete días y, tras dos «no», treinta de descanso.
- Nunca a quien ya tiene Plus, el primer día, al perder la racha o un duelo, ni el día que se pide valorar.

**Valorar** usa la ventana de Apple, solo en la app, tras un buen resultado y con cinco días jugados, siete desde el primero, sin fallos ni cobros ese día y 120 días desde la vez anterior. Tres al año como mucho. No se pregunta antes si le gusta: Apple prohíbe filtrar a los descontentos.

## Alternativas descartadas

- **Ventana al abrir la app o antes de jugar:** es lo que más enfada en las reseñas y aún no se ha visto nada que valga la pena pagar.
- **Descuentos con cuenta atrás o botones de «no» escondidos:** contra las decisiones 0095, 0097, 0138 y 0139.
- **Enseñar la ventana antes de poder cobrar:** gastaría el momento de cada persona en algo que no puede comprar. En local sí sale, para verla.

## Consecuencias

Todo juego nuevo avisa de su final con `faraday:final` ([modalidades-y-plus.md](../modalidades-y-plus.md)). La memoria es del aparato: en otro móvil se empieza de cero. Falta el número de la app en la tienda para «Valorar Faraday» en el menú (`TIENDA`, en `dist/app-ios-valorar.js`).

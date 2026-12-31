# Ajustes de la economía

**Propuesta por:** Luis, con Claude Code

## Qué

| Ajuste | Hoy | Propuesta |
| --- | --- | --- |
| Experiencia del duelo | 100 por ganar, 50 más en la primera victoria del día y 10 por ronda (`lib/misiones.mjs`) | 60, 40 y 5 |
| Misiones por dificultad | Se sortean sin mirar la dificultad | Una fácil fija, una media y una difícil, sin repetir modo de juego |
| Días jugados | Se premia la racha, que se rompe al faltar | Piezas a los 3, 7, 14, 30, 50 y 100 días jugados, aunque no sean seguidos |
| Más en qué gastar | Piezas, cofres, acabados y ediciones | Conjuntos con descuento, recolores baratos y un título por nivel |

## Por qué

- Ganar duelos da mucha más experiencia que el reto del día.
- El sorteo puede pedir «Juega un duelo» y «Gana un duelo» el mismo día, y sin ellas no hay cofre.
- Premiar los días jugados no castiga a quien falta uno.

## Dudas y riesgos

- Las cifras son nuestras, no copiadas. Mejor cambiarlas con datos de juego: ver «Ajustar con datos» en [mejoras](../mejoras/README.md#cuando-haya-jugadores).
- Bajar la experiencia no quita la ya ganada, pero frena a quien juega sobre todo duelos.
- No copiar la tienda diaria que rota: se parece a las ofertas con cuenta atrás, que están descartadas ([0024](../decisiones/0024-avatar-faradios-y-misiones.md)).

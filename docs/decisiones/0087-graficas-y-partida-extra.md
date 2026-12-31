# 0087. Gráficas ampliadas y partida extra en Traza la tendencia

- **Estado:** vigente en parte
- **Fecha:** 2026-11-17
- **Quién:** Álvaro, con Codex
- **Tema:** traza
- **Cambiada por:** [0090](0090-curva-editable-y-banco-de-historias.md), [0091](0091-reanudar-trazos-y-partidas-extra.md), [0092](0092-graficas-con-pendientes-estables.md), [0094](0094-revelacion-y-trazos-individuales.md), [0099](0099-anuncios-para-continuar.md), [0104](0104-trazo-suave-y-lectura-cercana.md)
- **Amplía:** [decisión 0086](0086-traza-la-tendencia.md).
- **Actualización:** [Decisión 0090](0090-curva-editable-y-banco-de-historias.md) para editar el trazo y renovar el banco activo.

## Decisión

- El tramo oculto ocupa el 63 % del eje horizontal y se distingue del historial con una marca de corte. El gráfico divide cada intervalo en 16 segmentos de dibujo, dibuja guías y muestra fecha y valor mientras se arrastra. Se puntúa solo en las fechas que tienen observaciones reales.
- El avatar queda de pie a la izquierda en escritorio y encima de la gráfica en móvil. Durante el arrastre sigue el puntero o el dedo mediante el sistema de mirada del avatar. Al revelar, el resultado da uno de cinco niveles y el correspondiente gesto.
- El banco de juego tiene 102 gráficas. 75 son series mensuales de visitas a artículos de Wikipedia en español sobre videojuegos, música, cine, deporte y curiosidades, de [Wikimedia Analytics](https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/documentation/access-policy.html), licencia CC0. Las 27 restantes son series WDI sobre Internet, viajes, energía y naturaleza. Se conserva el banco anterior para que un jugador que ya empezó la edición pueda terminarla.
- Tras completar las tres gráficas de la diaria se ofrece una partida extra de tres gráficas distintas. El servidor guarda un único desbloqueo por día y jugador. La suscripción activa lo concede sin publicidad. El flujo gratuito usa el anuncio de prueba de Faraday, con espera de 15 segundos. La comparación comunitaria sigue usando intentos reales de la misma gráfica.
- «Ver suscripción» abre el plan de Faraday. La contratación usa el flujo de Stripe disponible en el perfil cuando está configurado.

## Consecuencias

- Usa las migraciones `20261119111347_tendencias` y `20261119111359_repeticiones_tendencias`.
- El anuncio de prueba simula la espera y permite ensayar el flujo. Queda pendiente la integración con publicidad real y la confirmación de impresiones del proveedor.

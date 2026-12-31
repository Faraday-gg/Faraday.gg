# 0131. Duelos de estimación: 2 minutos y 45 segundos al responder

- **Estado:** vigente
- **Fecha:** 2026-11-29
- **Quién:** Luis, con Claude Code
- **Tema:** duelos

## Decisión

- La pregunta del duelo de estimación dura **2 minutos** (antes 60 s).
- Cuando responde el primer jugador, los demás tienen **45 segundos completos desde ese momento** (antes 20 s como máximo).
- El reloj corto **reinicia** el plazo: si el primero responde cuando quedan 10 s, el rival no se queda con 10 s, tiene 45 s. Antes el plazo solo podía recortarse (`min`).
- **En el último segundo no se reinicia** (desde el 29-12-2026). Al agotarse el reloj, el navegador envía la cifra que haya escrita, como en el reto del día. Esa respuesta cuenta, pero no da 45 s más al rival, que ya ha tenido la ronda entera.

## Motivo

Con poco tiempo restante, responder pronto dejaba al rival casi sin margen. Ahora siempre tiene 45 s para pensar.

## Alcance

Los tiempos nuevos solo afectan a estimación. Ascensión, Traza y Archivo Vivo conservan los suyos, pero comparten la regla de reinicio (`deadline = respuesta + rushMs`), ya que `record` es común. Ver [decisión 0127](0127-tiempo-limite-en-todos-los-modos.md).

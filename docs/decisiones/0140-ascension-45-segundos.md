# 0140. Ascensión: 45 segundos por respuesta

- **Estado:** vigente
- **Fecha:** 2026-12-02
- **Quién:** Luis, con Claude
- **Tema:** ascension

## Contexto

Ascensión daba 25 segundos por respuesta ([0098](0098-ascension-respuestas-raras.md), [0127](0127-tiempo-limite-en-todos-los-modos.md)). Al jugarla, Luis considera que es demasiado poco: hay que leer la categoría, pensar una respuesta rara y escribirla.

## Decisión

- **Partida individual (edición diaria y prácticas):** 45 s por respuesta (`ASCENSION_SECONDS` en `lib/ascension.mjs`). El plazo lo sigue midiendo el servidor.
- **Duelo de Ascensión:** 45 s por ronda (`GAME_RULES.ascension.roundMs` en `lib/duelos-juegos.mjs`), para que el duelo siga igual que la partida individual ([0137](0137-duelos-iguales-que-la-partida-individual.md)). Se mantienen los 10 s para el rival tras la primera respuesta.

## Alternativas descartadas

- **Cambiar solo la partida individual:** el duelo quedaría con un tiempo distinto al de la partida que se practica a diario.

## Consecuencias

- Una partida completa puede durar hasta 7 × 45 s ≈ 5 min y cuarto, frente a unos 3 min antes.
- Las partidas ya empezadas con el plazo anterior conservan su `deadline` guardado; las rondas nuevas usan 45 s.
- Con más tiempo es más fácil buscar respuestas en internet; si se nota en la clasificación, revisar.

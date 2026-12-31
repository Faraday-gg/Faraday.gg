# Base de datos: duelos y rangos

Vuelve al [índice](../base-de-datos.md).

## `duels`

Una fila por duelo ([0023](../decisiones/0023-duelos-1vs1.md), `lib/duelos.mjs`). No tiene relación con otras tablas: las preguntas van por su id dentro de `state`.

| Columna | Reglas | Qué es |
| --- | --- | --- |
| `id` | `uuid`, clave primaria | Lo genera el servidor. |
| `code` | único, 6 caracteres `A-Z2-9` | Para invitar a un amigo. |
| `status` | `waiting`, `playing` o `finished` | Copia de `state.status`, para poder buscar. |
| `public` | por defecto `false` | `true`: partida rápida. Cualquiera puede entrar mientras espera. |
| `state` | `jsonb` | El duelo completo: jugadores (hash, apodo, avatar, nivel, vida y apuesta), preguntas, rondas, horas límite y los últimos mensajes del chat (`chat`, `chatSeq`). |
| `version` | por defecto 1 | Sube con cada escritura. |
| `updated_at` | lo pone el servidor | La última escritura. En un duelo en espera, alguien de la sala sigue conectado; en uno de tres puede no ser quien lo creó. |

El modo, el rango al empezar y el resultado de una clasificatoria van también en `state` (`mode`, `players[].rank`, `rankResult`, `rankSettled`).

**No se puede romper:**

- **Toda escritura exige la versión leída** (`?id=eq.X&version=eq.N`). Si otra petición se adelantó, se vuelve a leer y se repite. Sin ese filtro, dos jugadores que responden a la vez se pisan.
- Consultar el estado (`estado`) también puede escribir: si el reloj cambia algo, si hay que limpiar un apodo, al liquidar el resultado y cada 4 segundos mientras se espera rival.
- El tope diario de duelos del plan gratuito se cuenta aquí, por el día en que **empieza** la partida (`state.startedAt`), sin las esperas canceladas. Aquí solo se cuentan: si quedan o no lo decide el plan del jugador y los anuncios que haya visto.
- Los duelos terminados no se borran. Al borrar una cuenta, la partida se queda para el rival, sin el apodo, el avatar, el chat ni la voz de quien se va. Solo desaparecen sus salas en las que aún no había entrado nadie.
- Buscar los duelos de un jugador recorre `state` sin índice. Si crecen mucho, hará falta uno.

Índice `duels_waiting_idx`: duelos públicos en espera, por fecha.

## `ranks`

El rango de cada jugador en las clasificatorias ([0043](../decisiones/0043-clasificatorias-y-rangos.md), `lib/rangos.mjs`).

| Columna | Reglas | Qué es |
| --- | --- | --- |
| `player_hash` | clave primaria | |
| `rating` | 0 o más, por defecto 300 | 100 por división desde Bronce III (0). Desde 2100, Científico. |
| `games`, `wins`, `losses`, `draws` | 0 o más | Las 5 primeras partidas son de posicionamiento. |
| `shield` | 0 a 10 | Partidas de colchón tras subir: mientras queden, perder no baja de división. |
| `peak` | 0 o más | El máximo alcanzado. |
| `seen` | `jsonb` | Los últimos 30 duelos apuntados, con su resultado. |
| `name`, `avatar` | apodo de hasta 16 | Para la clasificación de la cumbre. |
| `version` | por defecto 1 | Como en `duels`. |

**No se puede romper:** antes de sumar se mira `seen`. Si el duelo ya está, se devuelve el mismo resultado sin tocar la fila. Es lo que impide que un duelo cuente dos veces.

Índice `ranks_rating_idx`: solo desde 2100, para la cumbre.

## Permisos

Las dos tablas tienen RLS y ningún permiso para `anon` ni `authenticated`. Si `duels` falla, `/api/duelo` responde 503 y el resto de la API sigue. Si falla `ranks`, solo se cae la clasificatoria: los duelos normales funcionan y los puntos pendientes se apuntan en la consulta siguiente.

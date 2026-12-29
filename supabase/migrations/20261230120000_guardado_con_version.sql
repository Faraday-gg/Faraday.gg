-- Guardado con versión (decisión 0155). progress_save ya no pisa el progreso si lo guardado es de otra versión (state.rev):
-- dos primeros guardados a la vez, o uno con cambio de saldo que se cruza con el de otro aparato. En ese caso solo mueve el
-- saldo, y el servidor (lib/comunidad.mjs) contesta con lo último para que el navegador lo junte. Un guardado sin versión
-- (el servidor de antes, si hay que volver atrás) se escribe como siempre: «<>» con un nulo no se cumple.
-- Es la función de 20261115162701_libro_contable con ese único cambio («set state»). No toca datos ni permisos, y el código
-- funciona igual con ella o sin ella: sin aplicarla, solo queda abierto ese cruce.
-- Documentación: docs/base-de-datos.md

create or replace function public.progress_save(p_player text, p_state jsonb, p_delta integer, p_day date, p_daily_cap integer, p_first_cap integer, p_moves jsonb)
returns integer language plpgsql as $$
declare
  current_row public.player_progress;
  accepted integer;
  result integer;
  running integer;
  entry record;
begin
  select * into current_row from public.player_progress where player_hash = p_player for update;
  if not found then
    insert into public.player_progress (player_hash, state, coins, gain_day, gained)
    values (p_player, p_state, greatest(0, least(p_delta, p_first_cap)), p_day, 0)
    on conflict (player_hash) do nothing
    returning coins into result;
    if result is not null then
      if result <> 0 then
        insert into public.ledger (player_hash, amount, reason, source, balance, day)
        values (p_player, result, 'saldo-inicial', 'navegador', result, p_day);
      end if;
      return result;
    end if;
    select * into current_row from public.player_progress where player_hash = p_player for update;
  end if;
  if current_row.gain_day is distinct from p_day then current_row.gained := 0; end if;
  accepted := least(p_delta, greatest(0, p_daily_cap - current_row.gained));
  update public.player_progress
     set state = case when current_row.state->>'rev' <> p_state->>'rev' then current_row.state else p_state end,
         coins = greatest(0, current_row.coins + accepted),
         gain_day = p_day,
         gained = current_row.gained + greatest(accepted, 0),
         updated_at = now()
   where player_hash = p_player
  returning coins into result;
  running := current_row.coins;
  for entry in
    select key as reason, (value #>> '{}')::numeric::integer as amount
      from jsonb_each(coalesce(p_moves, '{}'::jsonb))
     where jsonb_typeof(value) = 'number' and key ~ '^[a-z0-9-]{1,32}$'
  loop
    if entry.amount <> 0 then
      running := running + entry.amount;
      insert into public.ledger (player_hash, amount, reason, source, balance, day)
      values (p_player, entry.amount, entry.reason, 'navegador', running, p_day);
    end if;
  end loop;
  if result <> running then
    insert into public.ledger (player_hash, amount, reason, source, balance, day)
    values (p_player, result - running, 'tope', 'navegador', result, p_day);
  end if;
  return result;
end $$;

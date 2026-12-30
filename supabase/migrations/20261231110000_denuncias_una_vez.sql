-- Una denuncia se resuelve una sola vez y queda guardado quién lo hizo (página de denuncias, lib/panel-denuncias.mjs).
-- Se puede pegar más de una vez: no borra ni cambia ningún dato. Documentación: docs/base-de-datos.md

begin;

-- Quién: SHA-256 de 'moderador:' y el id de la cuenta. No es la huella del jugador que usan las demás tablas, así que no lo señala
-- en ellas. Nula en las que ya estaban resueltas y en las que se resuelven desde el editor SQL.
alter table public.reports add column if not exists resolved_by text check (resolved_by ~ '^[a-f0-9]{64}$');
comment on column public.reports.resolved_by is 'Huella de la cuenta que la resolvió desde la página de denuncias. Nula si no se sabe.';

-- La de tres valores se quita antes de crear la de cuatro: con las dos, una llamada con dos o tres valores sería ambigua.
-- Todo va en la misma transacción, así que nadie llega a ver que falta.
drop function if exists public.report_resolve(bigint, text, integer);

-- Resuelve una denuncia y las demás abiertas del mismo contenido. Desde el editor SQL, como siempre:
--   select public.report_resolve(12, 'descartada');           no pasa nada
--   select public.report_resolve(12, 'retirada');             borra el mensaje o la pregunta, o cambia el apodo o la liga
--   select public.report_resolve(12, 'sancionada', 7);        además, 7 días sin escribir
-- Devuelve {ok, target, reports}, {error:'no-existe'} o, si ya estaba resuelta, {error:'resuelta', status, at, by} sin tocar nada.
create or replace function public.report_resolve(p_report bigint, p_action text, p_days integer default 7, p_by text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_report public.reports;
  v_count integer;
begin
  if p_action is null or p_action not in ('descartada', 'retirada', 'sancionada') then return jsonb_build_object('error', 'accion'); end if;
  select * into v_report from public.reports where id = p_report;
  if v_report.id is null then return jsonb_build_object('error', 'no-existe'); end if;
  -- El turno es del contenido, no de la fila: dos personas pueden pulsar en dos denuncias distintas del mismo mensaje.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('report_resolve:' || v_report.kind || ':' || v_report.ref, 0));
  select * into v_report from public.reports where id = p_report for update;
  if v_report.id is null then return jsonb_build_object('error', 'no-existe'); end if;
  if v_report.status <> 'abierta' then
    return jsonb_build_object('error', 'resuelta', 'status', v_report.status, 'at', v_report.resolved_at, 'by', v_report.resolved_by);
  end if;
  if p_action <> 'descartada' then
    if v_report.kind = 'lobby' and to_regclass('public.lobby_events') is not null then
      delete from public.lobby_events where kind = 'chat' and from_hash = v_report.target_hash and n::text = split_part(v_report.ref, ':', 2);
    elsif v_report.kind = 'duelo' then
      update public.duels set version = version + 1, state = jsonb_set(state, '{chat}', coalesce(
             (select jsonb_agg(m order by o) from jsonb_array_elements(state->'chat') with ordinality as c(m, o)
               where m->>'n' <> split_part(v_report.ref, ':', 3)), '[]'::jsonb))
       where id::text = split_part(v_report.ref, ':', 2) and jsonb_typeof(state->'chat') = 'array';
    elsif v_report.kind = 'amigo' then
      update public.social_contacts set version = version + 1, messages = coalesce(
             (select jsonb_agg(m order by o) from jsonb_array_elements(messages) with ordinality as c(m, o)
               where m->>'id' <> split_part(v_report.ref, ':', 3)), '[]'::jsonb)
       where id::text = split_part(v_report.ref, ':', 2);
    elsif v_report.kind = 'salon' then
      update public.casino_rooms set version = version + 1, state = jsonb_set(state, '{chat}', coalesce(
             (select jsonb_agg(m order by o) from jsonb_array_elements(state->'chat') with ordinality as c(m, o)
               where m->>'n' <> split_part(v_report.ref, ':', 3)), '[]'::jsonb))
       where scope = split_part(v_report.ref, ':', 2) and jsonb_typeof(state->'chat') = 'array';
    elsif v_report.kind = 'liga' then
      update public.leagues set name = 'Liga' where code = split_part(v_report.ref, ':', 2);
    elsif v_report.kind = 'pregunta' then
      update public.community_proposals set status = 'descartada', name = 'Retirada', avatar = '{}', note = ''
       where id::text = v_report.ref and status = 'abierta';
    end if;
    -- El apodo se cambia en todos los sitios donde se guarda. El jugador puede poner otro cuando quiera.
    if v_report.kind = 'apodo' then
      update public.social_profiles set name = 'Jugador' where player_hash = v_report.target_hash;
      update public.league_members set name = 'Jugador' where player_hash = v_report.target_hash;
      update public.referral_codes set name = 'Jugador' where player_hash = v_report.target_hash;
      update public.showcases set name = 'Jugador', updated_at = now() where player_hash = v_report.target_hash;
      update public.ranks set name = 'Jugador', version = version + 1 where player_hash = v_report.target_hash;
      update public.community_proposals set name = 'Jugador' where player_hash = v_report.target_hash;
      update public.trades set a_name = case when a = v_report.target_hash then 'Jugador' else a_name end,
             b_name = case when b = v_report.target_hash then 'Jugador' else b_name end where v_report.target_hash in (a, b);
      if to_regclass('public.lobby_presence') is not null then
        update public.lobby_presence set name = 'Jugador' where player_hash = v_report.target_hash;
      end if;
    end if;
  end if;
  if p_action = 'sancionada' then
    insert into public.sanctions (player_hash, until, reason)
    values (v_report.target_hash, now() + make_interval(days => greatest(1, least(coalesce(p_days, 7), 3650))), 'denuncia ' || p_report)
    on conflict (player_hash) do update set until = greatest(public.sanctions.until, excluded.until), reason = excluded.reason;
  end if;
  update public.reports set status = p_action, resolved_at = now(), resolved_by = p_by
   where status = 'abierta' and target_hash = v_report.target_hash and kind = v_report.kind and ref = v_report.ref;
  get diagnostics v_count = row_count;
  return jsonb_build_object('ok', true, 'target', v_report.target_hash, 'reports', v_count);
end $$;

revoke execute on function public.report_resolve(bigint, text, integer, text) from public, anon, authenticated;
grant execute on function public.report_resolve(bigint, text, integer, text) to service_role;

-- Que la API de Supabase vea el cambio enseguida, sin volver a desplegar.
notify pgrst, 'reload schema';

commit;

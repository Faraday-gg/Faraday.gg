-- 1. Una denuncia se resuelve una sola vez y queda guardado quién lo hizo (página de denuncias, lib/panel-denuncias.mjs).
-- 2. Ninguna denuncia se pierde: la primera de cada contenido se guarda siempre, aunque ya haya muchas contra esa persona.
-- Se puede pegar más de una vez: no borra ni cambia ningún dato. Documentación: docs/base-de-datos.md

begin;

-- Quién: SHA-256 de 'moderador:' y el id de la cuenta. No es la huella del jugador que usan las demás tablas, así que no lo señala
-- en ellas. Nula en las que ya estaban resueltas y en las que se resuelven desde el editor SQL.
alter table public.reports add column if not exists resolved_by text check (resolved_by ~ '^[a-f0-9]{64}$');
comment on column public.reports.resolved_by is 'Huella de la cuenta que la resolvió desde la página de denuncias. Nula si no se sabe.';

-- Las de antes se quitan primero: con dos funciones del mismo nombre, una llamada con dos o tres valores sería ambigua.
-- Todo va en la misma transacción, así que nadie llega a ver que falta.
drop function if exists public.report_resolve(bigint, text, integer);
drop function if exists public.report_resolve(bigint, text, integer, text);
drop function if exists public.report_resolve(bigint, text, integer, text, bigint);

-- ¿Son el mismo apodo, tal como lo guarda un sitio que lo corta a p_max letras? Sin mayúsculas, espacios ni tildes; la eñe (110 + 771 al
-- separarla) es otra letra, y la sigma final (962) es una sigma (963). Igual que sameName en lib/palabras.mjs.
create or replace function public.report_same_name(p_one text, p_other text, p_max integer)
returns boolean language sql immutable set search_path = '' as $$
  select k.one <> '' and k.one = k.other from (select
    regexp_replace(translate(replace(lower(normalize(left(btrim(p_one), p_max), NFKD)), chr(110) || chr(771), chr(241)), chr(962), chr(963)), '[\s\u0300-\u036f\u200b-\u200d\ufe00-\ufe0f<>&"''`]', '', 'g') as one,
    regexp_replace(translate(replace(lower(normalize(left(btrim(p_other), p_max), NFKD)), chr(110) || chr(771), chr(241)), chr(962), chr(963)), '[\s\u0300-\u036f\u200b-\u200d\ufe00-\ufe0f<>&"''`]', '', 'g') as other) k
$$;
revoke execute on function public.report_same_name(text, text, integer) from public, anon, authenticated, service_role;

-- Resuelve una denuncia y las demás abiertas del mismo contenido. Desde el editor SQL, como siempre:
--   select public.report_resolve(12, 'descartada');           no pasa nada
--   select public.report_resolve(12, 'retirada');             borra el mensaje o la pregunta, o cambia el apodo o la liga
--   select public.report_resolve(12, 'sancionada', 7);        además, 7 días sin escribir (el nombre de una liga, no: no se sabe quién lo puso)
-- p_seen = las denuncias que se han leído: las demás de ese contenido siguen abiertas. Sin p_seen se cierran todas.
-- Devuelve {ok, target, reports}, {error:'no-existe'}, {error:'accion'} o, si ya estaba resuelta, {error:'resuelta', status, at, by} sin tocar nada.
create or replace function public.report_resolve(p_report bigint, p_action text, p_days integer default 7, p_by text default null, p_seen bigint[] default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_report public.reports;
  v_count integer;
  v_ids bigint[];
  v_names text[];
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
  if p_action = 'sancionada' and v_report.kind = 'liga' then return jsonb_build_object('error', 'accion'); end if;
  select array_agg(id), array_agg(distinct name) into v_ids, v_names from public.reports
   where status = 'abierta' and target_hash = v_report.target_hash and kind = v_report.kind and ref = v_report.ref
     and (p_seen is null or id = p_report or id = any(p_seen));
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
    -- El apodo se cambia donde siga puesto. Si el jugador ya tiene otro, ese no se toca.
    if v_report.kind = 'apodo' then
      update public.social_profiles set name = 'Jugador' where player_hash = v_report.target_hash
         and exists (select 1 from unnest(v_names) n where public.report_same_name(name, n, 24));
      update public.league_members set name = 'Jugador' where player_hash = v_report.target_hash
         and exists (select 1 from unnest(v_names) n where public.report_same_name(name, n, 16));
      update public.referral_codes set name = 'Jugador' where player_hash = v_report.target_hash
         and exists (select 1 from unnest(v_names) n where public.report_same_name(name, n, 16));
      update public.showcases set name = 'Jugador', updated_at = now() where player_hash = v_report.target_hash
         and exists (select 1 from unnest(v_names) n where public.report_same_name(name, n, 24));
      update public.ranks set name = 'Jugador', version = version + 1 where player_hash = v_report.target_hash
         and exists (select 1 from unnest(v_names) n where public.report_same_name(name, n, 16));
      update public.community_proposals set name = 'Jugador' where player_hash = v_report.target_hash
         and exists (select 1 from unnest(v_names) n where public.report_same_name(name, n, 16));
      update public.trades set a_name = 'Jugador' where a = v_report.target_hash
         and exists (select 1 from unnest(v_names) n where public.report_same_name(a_name, n, 24));
      update public.trades set b_name = 'Jugador' where b = v_report.target_hash
         and exists (select 1 from unnest(v_names) n where public.report_same_name(b_name, n, 24));
      if to_regclass('public.lobby_presence') is not null then
        update public.lobby_presence set name = 'Jugador' where player_hash = v_report.target_hash
           and exists (select 1 from unnest(v_names) n where public.report_same_name(name, n, 24));
      end if;
    end if;
  end if;
  if p_action = 'sancionada' then
    insert into public.sanctions (player_hash, until, reason)
    values (v_report.target_hash, now() + make_interval(days => greatest(1, least(coalesce(p_days, 7), 3650))), 'denuncia ' || p_report)
    on conflict (player_hash) do update set until = greatest(public.sanctions.until, excluded.until), reason = excluded.reason;
  end if;
  update public.reports set status = p_action, resolved_at = now(), resolved_by = p_by where id = any(v_ids) and status = 'abierta';
  get diagnostics v_count = row_count;
  return jsonb_build_object('ok', true, 'target', v_report.target_hash, 'reports', v_count);
end $$;

revoke execute on function public.report_resolve(bigint, text, integer, text, bigint[]) from public, anon, authenticated;
grant execute on function public.report_resolve(bigint, text, integer, text, bigint[]) to service_role;

-- report_add se ejecuta con los permisos del servidor, que hasta ahora solo podía leer y añadir: necesita cambiar ref, y nada más que ref.
grant update (ref) on table public.reports to service_role;

-- Los mismos parámetros y respuestas que antes. Lo que cambia: con p_target_max denuncias en 24 horas contra alguien, {full:true}
-- solo sale si ese contenido ya tiene una abierta, o tres si es una pregunta, que son las que la ocultan. Antes bastaba con denunciarse uno mismo muchas veces para que las demás se perdieran.
-- Y si el apodo o la liga que alguien denunció se retiró y ha vuelto (un mensaje o una pregunta no vuelven), puede denunciarlo otra vez: a la anterior se le añade su número en ref.
create or replace function public.report_add(p_reporter text, p_target text, p_kind text, p_ref text, p_reason text, p_name text, p_body text, p_note text, p_account boolean, p_max integer, p_target_max integer)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_id bigint;
  v_before public.reports;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('reports:' || p_reporter, 0));
  select * into v_before from public.reports where reporter_hash = p_reporter and kind = p_kind and ref = p_ref;
  if v_before.id is not null and not (p_kind in ('apodo', 'liga') and v_before.status in ('retirada', 'sancionada')) then
    return jsonb_build_object('ok', true, 'repeated', true);
  end if;
  if (select count(*) from public.reports where reporter_hash = p_reporter and created_at > now() - interval '24 hours') >= p_max then
    return jsonb_build_object('error', 'tope');
  end if;
  if (select count(*) from public.reports where target_hash = p_target and account = p_account and created_at > now() - interval '24 hours') >= p_target_max
     and (select count(*) from public.reports where status = 'abierta' and target_hash = p_target and kind = p_kind and ref = p_ref) >= (case when p_kind = 'pregunta' then 3 else 1 end) then
    return jsonb_build_object('ok', true, 'full', true);
  end if;
  if v_before.id is not null then
    update public.reports set ref = left(ref, 99) || '#' || id where id = v_before.id;
  end if;
  insert into public.reports (reporter_hash, target_hash, kind, ref, reason, name, body, note, account)
  values (p_reporter, p_target, p_kind, p_ref, p_reason, left(p_name, 40), left(p_body, 600), left(p_note, 300), p_account)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
revoke execute on function public.report_add(text, text, text, text, text, text, text, text, boolean, integer, integer) from public, anon, authenticated;
grant execute on function public.report_add(text, text, text, text, text, text, text, text, boolean, integer, integer) to service_role;

-- Que la API de Supabase vea el cambio enseguida, sin volver a desplegar.
notify pgrst, 'reload schema';

commit;

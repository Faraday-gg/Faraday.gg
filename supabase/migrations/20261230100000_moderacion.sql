-- Denuncias, bloqueos y sanciones (lib/moderacion.mjs, POST /api/moderacion). Norma 1.2 del App Store.
-- 1. reports: lo que un jugador denuncia. El servidor copia él mismo el texto y el apodo denunciados.
-- 2. player_blocks: a quién ha bloqueado cada jugador. Vale para el lobby, los duelos, los amigos (y con ellos, el Salón)
--    y la comunidad.
-- 3. sanctions: quién no puede escribir en los chats ni proponer preguntas, y hasta cuándo. La pone el responsable.
-- 4. sanction_marks: huella del correo de una cuenta sancionada que se borra, para que la sanción siga si vuelve.
-- Los jugadores van como en todo el esquema: SHA-256 de su UUID. Solo escribe el servidor.
-- Documentación: docs/base-de-datos.md

create table public.reports (
  id bigint generated always as identity primary key,
  reporter_hash text not null check (reporter_hash ~ '^[a-f0-9]{64}$'),
  target_hash text not null check (target_hash ~ '^[a-f0-9]{64}$'),
  kind text not null check (kind in ('lobby', 'duelo', 'amigo', 'salon', 'apodo', 'liga', 'pregunta')),
  ref text not null check (char_length(ref) between 1 and 120),
  reason text not null check (reason in ('insultos', 'acoso', 'sexual', 'spam', 'datos', 'otro')),
  name text not null default '' check (char_length(name) <= 40),
  body text not null default '' check (char_length(body) <= 600),
  note text not null default '' check (char_length(note) <= 300),
  account boolean not null default false,
  status text not null default 'abierta' check (status in ('abierta', 'retirada', 'sancionada', 'descartada', 'cerrada')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  check (reporter_hash <> target_hash),
  unique (reporter_hash, kind, ref)
);
comment on table public.reports is 'Denuncias de mensajes, apodos y preguntas. body y name los copia el servidor del original.';
comment on column public.reports.ref is 'Qué se denuncia: lobby:<n>, duelo:<id>:<n>, amigo:<contacto>:<mensaje>, salon:<ámbito>:<n>, apodo:<hash>, liga:<código> o el id de la propuesta.';
comment on column public.reports.account is 'true = quien denuncia tiene cuenta. Solo esas denuncias ocultan una pregunta sin revisión.';
create index reports_open_idx on public.reports (created_at) where status = 'abierta';
create index reports_reporter_idx on public.reports (reporter_hash, created_at desc);
create index reports_target_idx on public.reports (target_hash, created_at desc);

create table public.player_blocks (
  id uuid not null default gen_random_uuid() unique,
  blocker text not null check (blocker ~ '^[a-f0-9]{64}$'),
  blocked text not null check (blocked ~ '^[a-f0-9]{64}$'),
  name text not null default '' check (char_length(name) <= 40),
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
comment on table public.player_blocks is 'Bloqueos entre jugadores. id es lo único que ve el navegador para poder desbloquear.';
create index player_blocks_blocked_idx on public.player_blocks (blocked);

create table public.sanctions (
  player_hash text primary key check (player_hash ~ '^[a-f0-9]{64}$'),
  until timestamptz not null,
  reason text not null default '' check (char_length(reason) <= 300),
  created_at timestamptz not null default now()
);
comment on table public.sanctions is 'Jugadores que no pueden escribir en ningún chat ni proponer preguntas hasta until.';

-- Borrar la cuenta no quita la sanción. mark es un HMAC del correo con una clave que solo tiene el servidor (lib/auth.mjs).
create table public.sanction_marks (
  mark text primary key check (mark ~ '^[a-f0-9]{64}$'),
  until timestamptz not null,
  created_at timestamptz not null default now()
);
comment on table public.sanction_marks is 'Huella del correo de cada cuenta borrada mientras estaba sancionada, hasta que acaba la sanción. No guarda ni el correo ni el jugador.';

-- Guarda una huella al borrar la cuenta. Repetirlo nunca acorta la fecha. De paso borra las caducadas.
create function public.sanction_mark_keep(p_mark text, p_until timestamptz)
returns void language plpgsql set search_path = '' as $$
begin
  delete from public.sanction_marks where until <= now();
  if p_until > now() then
    insert into public.sanction_marks as m (mark, until) values (p_mark, p_until)
    on conflict (mark) do update set until = greatest(m.until, excluded.until);
  end if;
end $$;

-- Al crear una cuenta: si su correo tiene huella vigente, sanciona al jugador hasta esa fecha (sin acortar otra mayor) y la
-- devuelve; si no, null. La huella se queda hasta que caduca, por si vuelve a borrar la cuenta o entra dos veces a la vez.
create function public.sanction_mark_apply(p_mark text, p_player text)
returns timestamptz language plpgsql set search_path = '' as $$
declare
  v_until timestamptz;
begin
  delete from public.sanction_marks where until <= now();
  select until into v_until from public.sanction_marks where mark = p_mark;
  if v_until is not null then
    insert into public.sanctions as s (player_hash, until, reason) values (p_player, v_until, 'cuenta anterior borrada')
    on conflict (player_hash) do update set until = greatest(s.until, excluded.until);
  end if;
  return v_until;
end $$;

-- Apunta una denuncia. Todo va en una transacción para que los topes valgan con peticiones simultáneas.
-- Devuelve {ok:true, id}, {ok:true, repeated:true} o {error:'tope'}. Cuando ya hay p_target_max denuncias del mismo
-- jugador en 24 horas, responde {ok:true, full:true} sin guardar otra: quien denuncia no nota la diferencia. Las de
-- invitados y las de cuentas se cuentan aparte, para que nadie agote su cupo denunciándose con identidades nuevas.
create function public.report_add(p_reporter text, p_target text, p_kind text, p_ref text, p_reason text, p_name text, p_body text, p_note text, p_account boolean, p_max integer, p_target_max integer)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_id bigint;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('reports:' || p_reporter, 0));
  if exists (select 1 from public.reports where reporter_hash = p_reporter and kind = p_kind and ref = p_ref) then
    return jsonb_build_object('ok', true, 'repeated', true);
  end if;
  if (select count(*) from public.reports where reporter_hash = p_reporter and created_at > now() - interval '24 hours') >= p_max then
    return jsonb_build_object('error', 'tope');
  end if;
  if (select count(*) from public.reports where target_hash = p_target and account = p_account and created_at > now() - interval '24 hours') >= p_target_max then
    return jsonb_build_object('ok', true, 'full', true);
  end if;
  insert into public.reports (reporter_hash, target_hash, kind, ref, reason, name, body, note, account)
  values (p_reporter, p_target, p_kind, p_ref, p_reason, left(p_name, 40), left(p_body, 600), left(p_note, 300), p_account)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- Para el responsable, desde el editor SQL de Supabase. Resuelve una denuncia y las demás del mismo contenido:
--   select public.report_resolve(12, 'descartada');           no pasa nada
--   select public.report_resolve(12, 'retirada');             borra el mensaje o la pregunta, o cambia el apodo o la liga
--   select public.report_resolve(12, 'sancionada', 7);        además, 7 días sin escribir
-- Devuelve {ok, target, reports} o {error:'no-existe'}.
create function public.report_resolve(p_report bigint, p_action text, p_days integer default 7)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_report public.reports;
  v_count integer;
begin
  if p_action not in ('descartada', 'retirada', 'sancionada') then return jsonb_build_object('error', 'accion'); end if;
  select * into v_report from public.reports where id = p_report for update;
  if v_report.id is null then return jsonb_build_object('error', 'no-existe'); end if;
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
  update public.reports set status = p_action, resolved_at = now()
   where status = 'abierta' and target_hash = v_report.target_hash and kind = v_report.kind and ref = v_report.ref;
  get diagnostics v_count = row_count;
  return jsonb_build_object('ok', true, 'target', v_report.target_hash, 'reports', v_count);
end $$;

alter table public.reports enable row level security;
alter table public.player_blocks enable row level security;
alter table public.sanctions enable row level security;
alter table public.sanction_marks enable row level security;
revoke all on table public.reports, public.player_blocks, public.sanctions, public.sanction_marks from public, anon, authenticated;
-- Desde el 30-10-2026 Supabase no da permisos solo a las tablas nuevas: sin estas líneas el servidor no puede ni leerlas.
grant select, insert on table public.reports to service_role;
grant select, insert, delete on table public.player_blocks to service_role;
grant select, insert, update on table public.sanctions to service_role;
grant select, insert, update, delete on table public.sanction_marks to service_role;
revoke execute on function public.report_add(text, text, text, text, text, text, text, text, boolean, integer, integer) from public, anon, authenticated;
revoke execute on function public.report_resolve(bigint, text, integer) from public, anon, authenticated;
revoke execute on function public.sanction_mark_keep(text, timestamptz) from public, anon, authenticated;
revoke execute on function public.sanction_mark_apply(text, text) from public, anon, authenticated;
grant execute on function public.sanction_mark_keep(text, timestamptz) to service_role;
grant execute on function public.sanction_mark_apply(text, text) to service_role;
grant execute on function public.report_add(text, text, text, text, text, text, text, text, boolean, integer, integer) to service_role;
grant execute on function public.report_resolve(bigint, text, integer) to service_role;

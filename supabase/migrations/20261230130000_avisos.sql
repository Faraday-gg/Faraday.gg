-- Avisos push de amigos y duelos (lib/avisos.mjs, POST /api/avisos). Qué claves hacen falta y cómo se activan: docs/avisos.md.
-- 1. avisos_preferencias: qué avisos ha encendido cada jugador y cuándo. Todo apagado de entrada.
-- 2. avisos_aparatos: a dónde se manda (un navegador o un iPhone) y en qué zona horaria está.
-- 3. avisos_enviados: qué tipo se mandó y qué día, para los topes. Nunca el texto ni de quién hablaba.
-- 4. aviso_reservar apunta un aviso si cabe en los topes. account_erase borra también todo esto.
-- 5. pg_cron llama cada 15 minutos a /api/avisos-enviar, solo si hay algún aparato apuntado.
-- Los jugadores van como en todo el esquema: SHA-256 de su UUID. Solo escribe el servidor. Documentación: docs/base-de-datos.md

create table public.avisos_preferencias (
  scope text not null check (scope in ('publico', 'preview')),
  player_hash text not null check (player_hash ~ '^[a-f0-9]{64}$'),
  duelo timestamptz,
  amistad timestamptz,
  superado timestamptz,
  texto smallint not null default 1,
  amistad_espera boolean not null default false,
  primary key (scope, player_hash)
);
comment on table public.avisos_preferencias is 'Avisos push encendidos por cada jugador: la fecha en que dijo que sí, o nulo si está apagado.';
comment on column public.avisos_preferencias.texto is 'Versión del texto que leyó al encenderlos (RULES.textVersion en lib/avisos.mjs).';
comment on column public.avisos_preferencias.amistad_espera is 'Tiene solicitudes de amistad por avisar: llegaron de noche o con el tope gastado.';
create index avisos_preferencias_espera_idx on public.avisos_preferencias (scope, player_hash) where amistad_espera;

create table public.avisos_aparatos (
  id text primary key check (id ~ '^[a-f0-9]{64}$'),
  vinculo text unique not null check (vinculo ~ '^[a-f0-9]{64}$'),
  scope text not null,
  player_hash text not null,
  tipo text not null check (tipo in ('web', 'ios')),
  destino text not null check (char_length(destino) <= 1024),
  p256dh text check (char_length(p256dh) <= 100),
  auth text check (char_length(auth) <= 40),
  zona text not null check (char_length(zona) <= 64),
  visto timestamptz not null default now(),
  created_at timestamptz not null default now(),
  foreign key (scope, player_hash) references public.avisos_preferencias (scope, player_hash) on delete cascade,
  check (tipo = 'ios' or (destino like 'https://%' and p256dh is not null and auth is not null))
);
comment on table public.avisos_aparatos is 'Aparatos que reciben avisos push. id = SHA-256 del destino: un aparato es de un solo jugador.';
create index avisos_aparatos_jugador_idx on public.avisos_aparatos (scope, player_hash, visto desc);
create index avisos_aparatos_visto_idx on public.avisos_aparatos (visto);

create table public.avisos_enviados (
  id bigint generated always as identity primary key,
  scope text not null check (scope in ('publico', 'preview')),
  player_hash text not null check (player_hash ~ '^[a-f0-9]{64}$'),
  tipo text not null check (tipo in ('duelo', 'amistad', 'superado')),
  ref text check (char_length(ref) <= 40),
  fallido boolean not null default false,
  dia date not null,
  created_at timestamptz not null default now()
);
comment on table public.avisos_enviados is 'Avisos push mandados en los últimos 30 días, para los topes. dia = la fecha en el aparato; ref evita mandar dos veces lo mismo.';
create index avisos_enviados_jugador_idx on public.avisos_enviados (scope, player_hash, dia);
create index avisos_enviados_dia_idx on public.avisos_enviados (dia);
create index avisos_enviados_creacion_idx on public.avisos_enviados (created_at);

-- Apunta un aviso si cabe en los topes y devuelve su número; si no cabe o ya se mandó (p_ref), null. Con cerrojo por jugador: dos
-- avisos a la vez no se saltan los topes. La semana son los últimos siete días.
create function public.aviso_reservar(p_scope text, p_player text, p_tipo text, p_ref text, p_dia date, p_max_dia integer, p_max_semana integer, p_tipo_dia integer, p_tipo_semana integer)
returns bigint language plpgsql set search_path = '' as $$
declare
  v_id bigint;
  v_dia integer;
  v_semana integer;
  v_tipo_dia integer;
  v_tipo_semana integer;
  v_repetido boolean;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('avisos:' || p_scope || ':' || p_player, 0));
  -- Un proveedor caído no gasta cupo de entregas, pero tampoco se reintenta sin límite.
  if (select count(*) from public.avisos_enviados where scope = p_scope and player_hash = p_player
       and dia = p_dia and tipo = p_tipo and fallido) >= 3 then return null; end if;
  select count(*) filter (where dia = p_dia), count(*), count(*) filter (where dia = p_dia and tipo = p_tipo),
         count(*) filter (where tipo = p_tipo), coalesce(bool_or(tipo = p_tipo and ref = p_ref), false)
    into v_dia, v_semana, v_tipo_dia, v_tipo_semana, v_repetido
    from public.avisos_enviados where scope = p_scope and player_hash = p_player and dia > p_dia - 7 and not fallido;
  if v_repetido or v_dia >= p_max_dia or v_semana >= p_max_semana or v_tipo_dia >= p_tipo_dia or v_tipo_semana >= p_tipo_semana then return null; end if;
  insert into public.avisos_enviados (scope, player_hash, tipo, ref, dia) values (p_scope, p_player, p_tipo, p_ref, p_dia) returning id into v_id;
  return v_id;
end $$;

alter table public.avisos_preferencias enable row level security;
alter table public.avisos_aparatos enable row level security;
alter table public.avisos_enviados enable row level security;
revoke all on table public.avisos_preferencias, public.avisos_aparatos, public.avisos_enviados from public, anon, authenticated;
revoke all on sequence public.avisos_enviados_id_seq from public, anon, authenticated;
grant select, insert, update, delete on table public.avisos_preferencias to service_role;
grant select, insert, update, delete on table public.avisos_aparatos to service_role;
grant select, insert, delete on table public.avisos_enviados to service_role;
grant update (fallido, ref) on table public.avisos_enviados to service_role;
revoke execute on function public.aviso_reservar(text, text, text, text, date, integer, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.aviso_reservar(text, text, text, text, date, integer, integer, integer, integer) to service_role;

-- La misma función de 20261230110000_borrar_cuenta con el paso 10 nuevo. Conserva sus permisos.
create or replace function public.account_erase(p_player text, p_guest boolean default false, p_fee_percent integer default 10, p_dry boolean default true)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_alias text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_name constant text := 'Cuenta borrada';
  v_member jsonb := jsonb_build_object('players', jsonb_build_array(jsonb_build_object('hash', p_player)));
  v_summary jsonb;
  v_coins integer;
  v_row record;
  v_bid record;
  v_state jsonb;
  v_seat integer;
  v_owners integer;
begin
  if p_player is null or p_player !~ '^[a-f0-9]{64}$' then return jsonb_build_object('error', 'jugador'); end if;
  select count(*) into v_owners from auth.users where raw_app_meta_data->>'jugador' is not null
     and encode(sha256(convert_to(lower(raw_app_meta_data->>'jugador'), 'UTF8')), 'hex') = p_player;
  if p_guest and v_owners > 0 then return jsonb_build_object('error', 'con-cuenta'); end if;
  if v_owners > 1 then return jsonb_build_object('error', 'compartido'); end if;

  select jsonb_build_object(
    'coins', coalesce((select coins from public.player_progress where player_hash = p_player), 0),
    'units', (select count(*) from public.collectibles where owner = p_player),
    'listings', (select count(*) from public.listings where seller = p_player and status = 'activo'),
    'leagues', (select count(*) from public.league_members where player_hash = p_player),
    'friends', (select count(*) from public.social_contacts where p_player in (first_player, second_player) and requested_by is null and blocked_by is null),
    'subscription', (select jsonb_build_object('source', source, 'until', until, 'customer', customer, 'ref', ref) from public.subscriptions where player_hash = p_player)
  ) into v_summary;
  if p_dry then return v_summary; end if;

  -- 1. Mercado. Primero se cierran las subastas vencidas, para que cada uno reciba lo que ya había ganado.
  perform public.market_settle(p_fee_percent);
  for v_row in select * from public.listings where seller = p_player and status = 'activo' order by id for update loop
    -- El anuncio se retira y quien iba ganando recupera sus faradios.
    for v_bid in update public.bids set status = 'devuelta', seen = false where listing_id = v_row.id and status = 'activa' returning id, bidder, amount loop
      perform public.market_pay(v_bid.bidder, v_bid.amount, 'mercado-puja-devuelta', v_bid.id::text);
    end loop;
    update public.listings set status = 'retirado', closed_at = now(), seller_seen = true where id = v_row.id;
  end loop;
  for v_row in select id from public.buy_orders where buyer = p_player and status = 'abierta' order by id loop
    perform public.market_order_cancel(v_row.id, p_player);
  end loop;
  update public.trades set status = 'cancelado', version = version + 1, updated_at = now()
   where status = 'abierto' and p_player in (a, b);

  -- 2. Preguntas de la comunidad. Las que no se han publicado se borran y cada voto se devuelve por lo que costó.
  for v_row in
    select v.player_hash, v.proposal_id, -l.amount as paid
      from public.community_proposals p
      join public.community_votes v on v.proposal_id = p.id
      join public.ledger l on l.player_hash = v.player_hash and l.reason = 'comunidad-votar' and l.ref = p.id::text
     where p.player_hash = p_player and p.status = 'abierta' and l.amount < 0
  loop
    perform public.market_pay(v_row.player_hash, v_row.paid, 'comunidad-voto-devuelto', v_row.proposal_id::text);
  end loop;
  delete from public.community_proposals where player_hash = p_player and status <> 'publicada';
  update public.questions q set content = q.content - 'author'
    from public.community_proposals p
   where p.player_hash = p_player and p.question_id = q.id and q.content ? 'author';
  update public.community_proposals p set player_hash = v_alias, name = v_name, avatar = '{}', note = '',
         title = coalesce((select left(q.title, 160) from public.questions q where q.id = p.question_id and char_length(q.title) >= 10), p.title)
   where p.player_hash = p_player;
  -- Sus votos en preguntas aún abiertas se restan: si no, borrar la cuenta y volver a entrar con el mismo correo los suma.
  update public.community_proposals p set votes = greatest(0, p.votes - 1)
    from public.community_votes v where v.player_hash = p_player and v.proposal_id = p.id and p.status = 'abierta';
  delete from public.community_votes where player_hash = p_player;

  -- 3. Duelos: la partida es también del rival. Se quedan el resultado y las rondas; se van apodo, avatar, chat y voz.
  delete from public.duels where status = 'waiting' and state @> v_member and jsonb_array_length(state->'players') = 1;
  for v_row in select id, status, state from public.duels where state @> v_member for update loop
    select o - 1 into v_seat from jsonb_array_elements(v_row.state->'players') with ordinality as e(p, o) where p->>'hash' = p_player limit 1;
    v_state := v_row.state - 'voice';
    if jsonb_typeof(v_state->'chat') = 'array' then
      v_state := jsonb_set(v_state, '{chat}', coalesce((select jsonb_agg(m order by o)
        from jsonb_array_elements(v_state->'chat') with ordinality as c(m, o) where m->'from' is distinct from to_jsonb(v_seat)), '[]'::jsonb));
    end if;
    if v_row.status = 'waiting' and v_seat > 0 then
      v_state := v_state #- array['players', v_seat::text];
    else
      if v_row.status = 'waiting' then v_state := v_state || '{"status":"finished","reason":"cancelado"}'::jsonb; end if;
      v_state := jsonb_set(v_state, array['players', v_seat::text],
        ((v_state->'players'->v_seat) - 'gestures') || jsonb_build_object('hash', v_alias, 'name', v_name, 'avatar', '{}'::jsonb));
    end if;
    update public.duels set state = replace(v_state::text, p_player, v_alias)::jsonb, status = v_state->>'status', version = version + 1 where id = v_row.id;
  end loop;

  -- 4. Salón: el monedero solo se queda, con el alias, si aún hay una mano repartida que lo necesita para pagar.
  for v_row in select scope, state from public.casino_rooms where position(p_player in state::text) > 0 for update loop
    v_state := v_row.state #- array['presence', p_player];
    if jsonb_typeof(v_state->'chat') = 'array' then
      v_state := jsonb_set(v_state, '{chat}', coalesce((select jsonb_agg(m order by o)
        from jsonb_array_elements(v_state->'chat') with ordinality as c(m, o) where m->>'from' is distinct from p_player), '[]'::jsonb));
    end if;
    if not exists (select 1 from jsonb_each(coalesce(v_state->'tables', '{}'::jsonb)) as t(id, mesa) where mesa->'round'->'players' ? p_player) then
      v_state := v_state #- array['wallets', p_player];
    end if;
    update public.casino_rooms set state = replace(v_state::text, p_player, v_alias)::jsonb, version = version + 1 where scope = v_row.scope;
  end loop;

  -- 5. Libro contable: los faradios que quedan se destruyen con un apunte, para que el libro siga cuadrando.
  select coins into v_coins from public.player_progress where player_hash = p_player for update;
  if v_coins > 0 then
    insert into public.ledger (player_hash, amount, reason, source, ref, balance) values (p_player, -v_coins, 'cuenta-borrada', 'servidor', null, 0);
  end if;
  update public.ledger set player_hash = v_alias where player_hash = p_player;

  -- 6. Historial compartido con otros jugadores: se queda a nombre del alias.
  update public.collectibles set owner = case when owner = p_player then v_alias else owner end,
         minted_by = case when minted_by = p_player then v_alias else minted_by end where p_player in (owner, minted_by);
  update public.listings set seller = case when seller = p_player then v_alias else seller end,
         buyer = case when buyer = p_player then v_alias else buyer end,
         top_bidder = case when top_bidder = p_player then v_alias else top_bidder end where p_player in (seller, buyer, top_bidder);
  update public.bids set bidder = v_alias where bidder = p_player;
  update public.buy_orders set buyer = v_alias where buyer = p_player;
  update public.trades set a = v_alias, a_name = v_name, a_avatar = '{}' where a = p_player;
  update public.trades set b = v_alias, b_name = v_name, b_avatar = '{}' where b = p_player;
  -- Un referido ya conectado cuenta para los premios de la otra persona. El que no llegó a conectarse se borra.
  delete from public.referrals where invitee_hash = p_player and connected_at is null;
  update public.referrals set invitee_hash = v_alias where invitee_hash = p_player;
  update public.referrals set inviter_hash = v_alias where inviter_hash = p_player;

  -- 7. Respuestas: cuentan para la media, el percentil y las clasificaciones de todos. Se quedan sin dueño.
  update public.answers set player_hash = v_alias where player_hash = p_player;
  update public.trend_answers set player_hash = v_alias where player_hash = p_player;
  delete from public.ascension_runs where player_hash = p_player and (game <> 0 or finished_at is null);
  update public.ascension_runs set player_hash = v_alias, state = '{}', version = version + 1 where player_hash = p_player;

  -- 8. Lo que es solo suyo se borra.
  delete from public.trend_replays where player_hash = p_player;
  delete from public.continuation_states where player_hash = p_player;
  delete from public.daily_results where player_hash = p_player;
  delete from public.ranks where player_hash = p_player;
  delete from public.items where player_hash = p_player;
  delete from public.wishlist where player_hash = p_player;
  delete from public.showcases where player_hash = p_player;
  delete from public.referral_codes where player_hash = p_player;
  delete from public.subscriptions where player_hash = p_player;
  -- La liga en la que solo estaba él también se borra. Va antes que la pertenencia, que cae con ella (cascade).
  delete from public.leagues l where exists (select 1 from public.league_members m where m.league_id = l.id and m.player_hash = p_player)
     and not exists (select 1 from public.league_members m where m.league_id = l.id and m.player_hash <> p_player);
  delete from public.league_members where player_hash = p_player;
  -- Al borrar el perfil se van con él (cascade) sus amistades y todos los mensajes privados.
  delete from public.social_profiles where player_hash = p_player;
  delete from public.player_progress where player_hash = p_player;

  -- 9. Tablas de migraciones que pueden no estar aplicadas todavía.
  if to_regclass('public.lobby_presence') is not null then delete from public.lobby_presence where player_hash = p_player; end if;
  if to_regclass('public.lobby_events') is not null then delete from public.lobby_events where p_player in (from_hash, to_hash); end if;
  if to_regclass('public.player_blocks') is not null then delete from public.player_blocks where p_player in (blocker, blocked); end if;
  if to_regclass('public.sanctions') is not null then delete from public.sanctions where player_hash = p_player; end if;
  if to_regclass('public.reports') is not null then
    -- Las denuncias contra él ya no tienen contenido que revisar. Las que puso él siguen: van contra otra persona.
    update public.reports set target_hash = v_alias, name = '', body = '', note = '', ref = replace(ref, p_player, v_alias),
           status = case when status = 'abierta' then 'cerrada' else status end, resolved_at = coalesce(resolved_at, now()) where target_hash = p_player;
    -- account = false: se revisan igual, pero ya no cuentan para ocultar sin revisión (con un correo saldrían «tres cuentas»).
    update public.reports set reporter_hash = v_alias, note = '', account = false where reporter_hash = p_player;
  end if;
  -- 10. Avisos push: con las preferencias se van los aparatos (cascade).
  delete from public.avisos_preferencias where player_hash = p_player;
  delete from public.avisos_enviados where player_hash = p_player;
  return v_summary || jsonb_build_object('erased', true);
end $$;

-- El reloj. CRON_SECRET se lee de Vault ('cron_secret'), como en 20261110120000_jornadas_generadas.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

select cron.schedule(
  'enviar-avisos',
  '*/15 * * * *',
  $$
  -- La conservación no depende de las claves de envío ni de que quede algún aparato.
  delete from public.avisos_enviados where created_at < now() - interval '30 days';
  delete from public.avisos_aparatos where visto < now() - interval '90 days';
  select net.http_post(
    url := 'https://faraday-gg-two.vercel.app/api/avisos-enviar',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || decrypted_secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000
  )
  from vault.decrypted_secrets
  where name = 'cron_secret' and nullif(trim(decrypted_secret), '') is not null
    and exists (select 1 from public.avisos_aparatos where scope = 'publico');
  $$
);

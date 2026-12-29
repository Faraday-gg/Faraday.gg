-- Borrar la cuenta y los datos de un jugador (POST /api/auth/borrar, lib/borrado.mjs). Norma 5.1.1(v) del App Store.
-- Lo que es solo del jugador se borra. Lo que comparte con otros (partidas, mercado, libro contable, respuestas de las
-- medias) se queda a nombre de un alias: 64 caracteres al azar, distintos en cada borrado y que no se guardan en
-- ningún sitio, así que nadie puede volver de ese alias al jugador. Todo va en una transacción: o entero o nada.
-- La cuenta (auth.users) la borra después el servidor con la API de administración, y antes ha cancelado Stripe.
-- Documentación: docs/base-de-datos.md. Al final, player_taken evita que una cuenta nueva se quede con el jugador de otra.
--   p_player       SHA-256 del UUID del jugador
--   p_guest        true = lo pide un invitado sin sesión; si ese jugador es de una cuenta, devuelve {error:'con-cuenta'}
--                  Si dos cuentas comparten el jugador (alguien entró por primera vez en el dispositivo de otro), devuelve
--                  {error:'compartido'}: se borra solo la cuenta que lo pide y el progreso se queda en la otra
--   p_fee_percent  comisión del mercado, para cerrar antes las subastas que ya han vencido
--   p_dry          true = no toca nada y devuelve lo que se perdería (para la pantalla de confirmación)
-- Devuelve {coins, units, listings, leagues, friends, subscription} y, si ha borrado, {erased:true}.

create function public.account_erase(p_player text, p_guest boolean default false, p_fee_percent integer default 10, p_dry boolean default true)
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
  return v_summary || jsonb_build_object('erased', true);
end $$;

comment on function public.account_erase(text, boolean, integer, boolean) is 'Borra los datos de un jugador y deja con un alias al azar lo que comparte con otros. Solo la llama el servidor (lib/borrado.mjs).';
revoke execute on function public.account_erase(text, boolean, integer, boolean) from public, anon, authenticated;
grant execute on function public.account_erase(text, boolean, integer, boolean) to service_role;

-- ¿Es ese jugador (UUID) de una cuenta que no sea p_except? El servidor lo pregunta antes de dar a una cuenta nueva el jugador del
-- dispositivo (lib/auth.mjs): si a otra persona se le acabó la sesión ahí, la cuenta nueva empieza con un jugador propio.
create function public.player_taken(p_player text, p_except uuid default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users where lower(raw_app_meta_data->>'jugador') = lower(p_player) and id is distinct from p_except);
$$;
comment on function public.player_taken(text, uuid) is 'Dice si un jugador ya es de otra cuenta. Solo la llama el servidor (lib/auth.mjs).';
revoke execute on function public.player_taken(text, uuid) from public, anon, authenticated;
grant execute on function public.player_taken(text, uuid) to service_role;

-- Jornadas generadas con OpenAI y lunes de la comunidad (lib/generar.mjs y lib/comunidad.mjs, decisiones 0017 y 0172).
-- Sustituye a 20261110120000_jornadas_generadas, que nunca se aplicó. Se puede pegar dos veces: la segunda no cambia nada.
-- 1. days.source admite 'ia'.
-- 2. save_generated_day guarda una jornada y sus tres preguntas y, si son de la comunidad, las marca publicadas y paga a sus
--    autores. Todo en una sola transacción.
-- 3. community_propose no cobra dos veces la misma pregunta ni admite más de 300 por ronda.
-- 4. community_carry pasa a la ronda abierta lo que se quedó sin salir.
-- 5. Si cambia el apodo de una pregunta ya publicada, cambia también el que enseña el reto.
-- 6. pg_cron llama a /api/generar-dia cada noche y varias veces cada domingo, y solo si existe el secreto.
-- El secreto CRON_SECRET no va en el repositorio: está en Vault con el nombre 'cron_secret' y es el mismo que el de Vercel.
-- Documentación: docs/base-de-datos.md

begin;

alter table public.days drop constraint if exists days_source_check;
alter table public.days add constraint days_source_check check (source in ('piloto', 'banco-editorial', 'ia'));
comment on column public.days.source is 'piloto = escrita a mano (content/archivo, dist/questions.json, content/jornadas); banco-editorial = content-engine.mjs; ia = generada con OpenAI o de la comunidad (lib/generar.mjs, lib/comunidad.mjs).';

-- Guarda la jornada p_day ({id, name, theme}) con p_questions (las tres, en orden, tal como las usa la web) y quita las que
-- hubiera. Todo o nada. Devuelve {saved: true}, {saved: false, reason} si alguien ya ha respondido o ya estaba generada, o
-- {saved: false, retry: true, reason} si una de las preguntas de la comunidad ya no puede salir: hay que volver a elegir.
-- Las que traen community.proposal salen con el nombre, el avatar y los votos que tiene ahora su propuesta, que queda
-- «publicada», y su autor cobra p_prize (una vez: la referencia del apunte es la propuesta).
-- Con p_day nulo contesta {ready: true}: así sabe el servidor que esta migración está puesta.
-- Orden de bloqueos: propuestas (por id), jornada, preguntas y, al final, los monederos (por jugador). community_vote bloquea
-- la propuesta y después el monedero de quien vota, así que no pueden esperarse la una a la otra. Con account_erase (que
-- devuelve votos antes de borrar propuestas) sí puede haber un interbloqueo: Postgres deshace una de las dos entera.
create or replace function public.save_generated_day(p_day jsonb, p_questions jsonb, p_source text, p_prize integer default 0)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_day date;
  v_source text;
  v_new boolean;
  v_ids uuid[];
  v_row record;
begin
  if p_day is null or jsonb_typeof(p_day) = 'null' then
    return jsonb_build_object('ready', true);
  end if;
  if jsonb_typeof(p_questions) is distinct from 'array' or jsonb_array_length(p_questions) <> 3 then
    raise exception 'Una jornada lleva tres preguntas';
  end if;
  v_day := (p_day->>'id')::date;
  v_ids := array(select (one.q->'community'->>'proposal')::uuid from jsonb_array_elements(p_questions) as one(q)
                  where one.q->'community'->>'proposal' is not null);
  -- Hasta el final, nadie puede votarlas, retirarlas, borrarlas ni llevárselas a otra ronda.
  perform 1 from public.community_proposals where id = any(v_ids) order by id for update;

  insert into public.days (id, name, theme, source)
  values (v_day, p_day->>'name', coalesce(p_day->>'theme', ''), p_source)
  on conflict (id) do nothing;
  v_new := found;
  select source into v_source from public.days where id = v_day for update;
  -- Con las preguntas bloqueadas, una respuesta que llegue a la vez espera, y no se cuela entre mirar y borrar.
  perform 1 from public.questions where day_id = v_day for update;

  if v_source = 'ia' and (select count(*) from public.questions where day_id = v_day) = 3 then
    return jsonb_build_object('saved', false, 'reason', 'ya estaba generada');
  end if;
  if exists (select 1 from public.answers a join public.questions q on q.id = a.question_id where q.day_id = v_day) then
    return jsonb_build_object('saved', false, 'reason', 'la jornada ya tiene respuestas');
  end if;
  if exists (select 1 from unnest(v_ids) as c(id) left join public.community_proposals p on p.id = c.id
              where p.id is null or p.status <> 'abierta' or p.round <> v_day or p.votes < 1
                 -- Tres denuncias de jugadores con cuenta sin revisar (MODERATION.hide en lib/moderacion.mjs) la ocultan.
                 or (select count(*) from public.reports r
                      where r.kind = 'pregunta' and r.ref = p.id::text and r.status = 'abierta' and r.account) >= 3) then
    -- La fila del día que se acaba de crear no se queda vacía.
    if v_new then delete from public.days where id = v_day; end if;
    return jsonb_build_object('saved', false, 'retry', true, 'reason', 'una de las elegidas ha cambiado mientras se preparaba');
  end if;

  delete from public.questions where day_id = v_day;
  insert into public.questions (id, day_id, position, revision, title, unit, answer, content)
  select one.q->>'id', v_day, one.n, coalesce((one.q->>'revision')::integer, 1), one.q->>'title', one.q->>'unit',
         (one.q->>'answer')::double precision,
         case when p.id is null then one.q
              else one.q || jsonb_build_object('author', jsonb_build_object('name', p.name, 'avatar', p.avatar),
                                               'community', (one.q->'community') || jsonb_build_object('votes', p.votes)) end
    from jsonb_array_elements(p_questions) with ordinality as one(q, n)
    left join public.community_proposals p on p.id = (one.q->'community'->>'proposal')::uuid;
  update public.days set name = p_day->>'name', theme = coalesce(p_day->>'theme', ''), source = p_source where id = v_day;

  for v_row in
    select p.id, p.player_hash, one.q->>'id' as question
      from jsonb_array_elements(p_questions) as one(q)
      join public.community_proposals p on p.id = (one.q->'community'->>'proposal')::uuid
     order by p.player_hash, p.id
  loop
    update public.community_proposals set status = 'publicada', question_id = v_row.question where id = v_row.id;
    if p_prize > 0 then perform public.wallet_move(v_row.player_hash, p_prize, 'comunidad-autor', v_row.id::text); end if;
  end loop;
  return jsonb_build_object('saved', true);
end $$;
revoke execute on function public.save_generated_day(jsonb, jsonb, text, integer) from public, anon, authenticated;
grant execute on function public.save_generated_day(jsonb, jsonb, text, integer) to service_role;

-- La de 20261115162701_libro_contable con dos cambios, los dos antes de cobrar: la misma pregunta y unidad del mismo jugador en
-- la misma ronda no se cobra otra vez (doble pulsación, o se perdió la respuesta), y no se admiten más con 300 en la ronda
-- (RULES.list en lib/comunidad.mjs).
create or replace function public.community_propose(p_id uuid, p_round date, p_player text, p_name text, p_avatar jsonb, p_title text, p_unit text, p_note text, p_cost integer, p_max integer)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_coins integer;
begin
  -- Dos envíos a la vez del mismo jugador se ponen en fila aquí: el segundo ya ve lo que hizo el primero.
  select coins into v_coins from public.player_progress where player_hash = p_player for update;
  if exists (select 1 from public.community_proposals where player_hash = p_player and round = p_round and title = p_title and unit = p_unit) then
    return jsonb_build_object('coins', v_coins);
  end if;
  if (select count(*) from public.community_proposals where player_hash = p_player and round = p_round) >= p_max then
    return jsonb_build_object('error', 'limite');
  end if;
  -- Y un turno por ronda: dos jugadores a la vez no pasan del tope.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('community_propose:' || p_round::text, 0));
  if (select count(*) from public.community_proposals where round = p_round) >= 300 then
    return jsonb_build_object('error', 'lleno');
  end if;
  update public.player_progress set coins = coins - p_cost, updated_at = now()
   where player_hash = p_player and coins >= p_cost
  returning coins into v_coins;
  if not found then return jsonb_build_object('error', 'saldo'); end if;
  insert into public.community_proposals (id, round, player_hash, name, avatar, title, unit, note)
  values (p_id, p_round, p_player, p_name, p_avatar, p_title, p_unit, p_note);
  if p_cost <> 0 then
    insert into public.ledger (player_hash, amount, reason, source, ref, balance)
    values (p_player, -p_cost, 'comunidad-proponer', 'servidor', p_id::text, v_coins);
  end if;
  return jsonb_build_object('coins', v_coins);
end $$;
revoke execute on function public.community_propose(uuid, date, text, text, jsonb, text, text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.community_propose(uuid, date, text, text, jsonb, text, text, text, integer, integer) to service_role;

-- Quien pagó no pierde la ronda por un fallo nuestro: las propuestas abiertas con votos de un lunes que ya pasó (p_today) y
-- no fue de la comunidad (ninguna de su ronda se publicó) pasan a la ronda abierta (p_round), aunque con ellas pase de 300: ya
-- están pagadas. Devuelve cuántas.
create or replace function public.community_carry(p_today date, p_round date)
returns integer language plpgsql set search_path = '' as $$
declare
  v_count integer;
begin
  -- Primero se bloquean y después, en otra sentencia, se mira si su lunes salió: si se estaba guardando a la vez, ya se ve.
  perform 1 from public.community_proposals where status = 'abierta' and votes > 0 and round <= p_today order by id for update;
  update public.community_proposals p set round = p_round
   where p.status = 'abierta' and p.votes > 0 and p.round <= p_today
     and not exists (select 1 from public.community_proposals w where w.round = p.round and w.status = 'publicada');
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke execute on function public.community_carry(date, date) from public, anon, authenticated;
grant execute on function public.community_carry(date, date) to service_role;

-- La autoría de una pregunta publicada sigue a su propuesta: así llega al reto el apodo que cambia una denuncia
-- (report_resolve). Solo donde la pregunta todavía tiene autor: account_erase lo quita antes de dejar la propuesta a nombre de
-- «Cuenta borrada», y no vuelve.
create or replace function public.community_author_follows()
returns trigger language plpgsql set search_path = '' as $$
begin
  update public.questions set content = content || jsonb_build_object('author', jsonb_build_object('name', new.name, 'avatar', new.avatar))
   where id = new.question_id and content ? 'author';
  return null;
end $$;
revoke execute on function public.community_author_follows() from public, anon, authenticated;
drop trigger if exists community_author_follows on public.community_proposals;
create trigger community_author_follows after update of name, avatar on public.community_proposals
  for each row when (new.question_id is not null and (new.name, new.avatar) is distinct from (old.name, old.avatar))
  execute function public.community_author_follows();

-- El reloj, igual que en 20261230130000_avisos: sin el secreto en Vault no llama a nadie. Volver a programar una tarea con el
-- mismo nombre la sustituye.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- pg_cron trabaja en UTC: las 22:01 y las 23:01 son las 00:01 de Madrid en verano y en invierno. La otra llamada es otro intento.
select cron.schedule(
  'generar-jornada',
  '1 22,23 * * *',
  $$
  select net.http_post(
    url := 'https://faraday-gg-two.vercel.app/api/generar-dia',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || decrypted_secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 300000
  )
  from vault.decrypted_secrets
  where name = 'cron_secret' and nullif(trim(decrypted_secret), '') is not null;
  $$
);

-- El lunes de la comunidad no sale hasta medianoche: si algo falla, quedan intentos durante todo el domingo. El de las 15:11
-- cae después de las 16:00 de Madrid, desde cuando se guarda lo que haya (lastCall en lib/generar.mjs).
select cron.schedule(
  'reintentar-lunes',
  '11 6,10,15,18,20 * * 0',
  $$
  select net.http_post(
    url := 'https://faraday-gg-two.vercel.app/api/generar-dia',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || decrypted_secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 300000
  )
  from vault.decrypted_secrets
  where name = 'cron_secret' and nullif(trim(decrypted_secret), '') is not null;
  $$
);

-- Que la API de Supabase vea la función enseguida, sin volver a desplegar.
notify pgrst, 'reload schema';

commit;

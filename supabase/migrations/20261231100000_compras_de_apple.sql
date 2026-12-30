-- Compras de Apple en la app de iPhone (lib/apple-compras.mjs, docs/plus-iphone.md).
-- apple_purchases: una fila por suscripción comprada con la compra de Apple.
--   original_id = la primera transacción de la suscripción (originalTransactionId): no cambia al renovar ni al cambiar de plan.
--   player_hash = la cuenta de Faraday que la usa. Al ser la clave original_id, una compra no puede dar Plus a dos cuentas.
--   signed_at   = cuándo firmó Apple lo último que se aplicó: un aviso más viejo que eso no se aplica.
-- Quién tiene Plus sigue estando en subscriptions (source = 'apple', ref = original_id); el juego solo mira esa tabla.
-- Acceso: como el resto del esquema, solo desde el servidor con la clave secreta (RLS sin políticas).
-- Documentación: docs/base-de-datos.md

create table public.apple_purchases (
  original_id text primary key check (original_id ~ '^[0-9]{1,40}$'),
  player_hash text check (player_hash ~ '^[0-9a-f]{64}$'),
  product text not null check (char_length(product) <= 100),
  environment text not null check (environment in ('Production', 'Sandbox')),
  until timestamptz not null,
  signed_at timestamptz not null,
  purchased_at timestamptz not null,
  expires_at timestamptz not null,
  notified boolean not null default false,
  version integer not null default 1 check (version > 0),
  -- Una compra pendiente de la primera entrega sigue ligada al appAccountToken, a diferencia de una cuenta borrada.
  released boolean not null default false check (not released or player_hash is null),
  state text not null check (state in ('activa', 'gracia', 'caducada', 'devuelta')),
  renews boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index apple_purchases_player_idx on public.apple_purchases (player_hash) where player_hash is not null;

comment on table public.apple_purchases is 'Compras de Apple (docs/plus-iphone.md). original_id = originalTransactionId; player_hash = la cuenta que la usa (null si esa cuenta se borró); until = hasta cuándo da Plus; signed_at = firma de Apple de lo último aplicado; state = activa, gracia, caducada o devuelta.';

alter table public.apple_purchases enable row level security;
revoke all on table public.apple_purchases from public, anon, authenticated;
revoke all on table public.apple_purchases from service_role;
grant select, insert, update on table public.apple_purchases to service_role;

-- La escritura y el acceso se confirman juntos. El bloqueo de la fila serializa dos compras distintas de una cuenta
-- y evita sobrescribir un aviso de Stripe recibido a la vez. Si falla, se revierte también la compra.
create function public.apple_purchases_apply() returns trigger language plpgsql set search_path = '' as $$
declare
  best public.apple_purchases%rowtype;
begin
  insert into public.subscriptions(player_hash, until, source, ref)
    values (new.player_hash, new.until, 'apple', new.original_id)
    on conflict (player_hash) do nothing;
  perform 1 from public.subscriptions where player_hash = new.player_hash for update;
  select * into best from public.apple_purchases where player_hash = new.player_hash order by until desc limit 1;
  update public.subscriptions set until = best.until, source = 'apple', ref = best.original_id, updated_at = now()
    where player_hash = new.player_hash and (source = 'apple' or until <= now());
  return new;
end $$;
revoke execute on function public.apple_purchases_apply() from public, anon, authenticated;
create trigger apple_purchases_apply after insert or update on public.apple_purchases
  for each row when (new.player_hash is not null) execute function public.apple_purchases_apply();

-- Si la suscripción de la web termina con la de Apple en vigor, lo resuelve el servidor al leer (subscriptionOf, lib/apple-compras.mjs):
-- aquí ningún disparador se ejecuta cuando escribe Stripe.

-- Al borrar una cuenta se borra su fila de subscriptions (account_erase). La compra de Apple sigue cobrándose hasta que la
-- persona la cancele en su iPhone: se queda sin dueño, para que pueda usarla con su cuenta nueva y aquí no quede su rastro.
create function public.apple_purchases_release() returns trigger language plpgsql set search_path = '' as $$
begin
  update public.apple_purchases set player_hash = null, released = true, version = version + 1, updated_at = now() where player_hash = old.player_hash;
  return old;
end $$;
revoke execute on function public.apple_purchases_release() from public, anon, authenticated;

create trigger subscriptions_release_apple after delete on public.subscriptions
  for each row execute function public.apple_purchases_release();

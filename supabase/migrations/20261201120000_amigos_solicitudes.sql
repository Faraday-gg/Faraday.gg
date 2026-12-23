-- Solicitudes de amistad por nombre de usuario (decisión 0135). Una amistad con requested_by todavía no está aceptada:
-- requested_by es quien la pidió. Al aceptarla se pone a null; al rechazarla (o cancelarla) se borra la fila.
-- El servidor (lib/social-store.mjs) funciona igual antes de aplicar esta migración, sin solicitudes por nombre.
alter table public.social_contacts
  add column if not exists requested_by text;
alter table public.social_contacts
  drop constraint if exists social_contacts_requested_by_check;
alter table public.social_contacts
  add constraint social_contacts_requested_by_check check (requested_by is null or requested_by in (first_player, second_player));
grant delete on public.social_contacts to service_role;

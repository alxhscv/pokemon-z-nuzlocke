-- ============================================================
--  Cuenta ADMIN (usuario "admin" → email admin@users.pokez)
--  Ejecutar UNA vez en Supabase → SQL Editor, DESPUÉS de crear la cuenta "admin".
--  Es seguro re-ejecutarlo (no borra datos). NO sustituye a schema.sql.
--  El admin no entra en `players`: por eso no sale en ninguna lista de la web.
-- ============================================================

create or replace function public.is_admin()
returns boolean language sql stable set search_path = public as $$
  select coalesce(auth.jwt() ->> 'email', '') = 'admin@users.pokez';
$$;   -- versión básica; al final del archivo se redefine con las cuentas vinculadas

-- el admin puede leer/editar/borrar todo (se suman a las políticas normales)
drop policy if exists players_admin  on public.players;
drop policy if exists entries_admin  on public.entries;
drop policy if exists profiles_admin on public.profiles;
create policy players_admin  on public.players  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy entries_admin  on public.entries  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy profiles_admin on public.profiles for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- borrar una cuenta entera (auth + perfil + players + entries en cascada); solo el admin
create or replace function public.admin_delete_user(uid uuid)
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'solo el admin'; end if;
  if uid = auth.uid() then raise exception 'no puedes borrarte a ti mismo'; end if;
  delete from auth.users where id = uid;
end;
$$;
revoke all on function public.admin_delete_user(uuid) from public, anon;
grant execute on function public.admin_delete_user(uuid) to authenticated;

-- el admin pone una clave nueva a un usuario (se guarda con hash bcrypt; mínimo 6 caracteres). Seguro de re-ejecutar.
create or replace function public.admin_set_password(uid uuid, pass text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_admin() then raise exception 'solo el admin'; end if;
  if length(coalesce(pass, '')) < 6 then raise exception 'la clave necesita al menos 6 caracteres'; end if;
  update auth.users set encrypted_password = extensions.crypt(pass, extensions.gen_salt('bf', 10)), updated_at = now() where id = uid;
  if not found then raise exception 'usuario no encontrado'; end if;
  delete from public.password_requests where user_id = uid;   -- la tabla se crea más abajo
end $$;
revoke all on function public.admin_set_password(uuid, text) from public, anon;
grant execute on function public.admin_set_password(uuid, text) to authenticated;

-- cuentas vinculadas al admin: pueden alternar entre «modo admin» y «modo normal» (el interruptor se guarda en el servidor)
create table if not exists public.admin_links (email text primary key);
create table if not exists public.admin_mode (user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.admin_links enable row level security;
alter table public.admin_mode  enable row level security;
revoke all on public.admin_links, public.admin_mode from anon, authenticated;   -- sin políticas: solo se tocan vía funciones
insert into public.admin_links(email) values ('alex@users.pokez') on conflict do nothing;

-- admin = la cuenta admin, o una cuenta vinculada con el modo admin activado
grant select on public.admin_links, public.admin_mode to anon, authenticated;
drop policy if exists admin_links_own on public.admin_links;
drop policy if exists admin_mode_own on public.admin_mode;
create policy admin_links_own on public.admin_links for select to authenticated using (email = (select auth.jwt() ->> 'email'));
create policy admin_mode_own  on public.admin_mode  for select to authenticated using (user_id = (select auth.uid()));
create or replace function public.is_admin()
returns boolean language sql stable security invoker set search_path = public as $$
  select coalesce(auth.jwt() ->> 'email', '') = 'admin@users.pokez'
      or exists (select 1 from admin_mode m join admin_links l on l.email = auth.jwt() ->> 'email' where m.user_id = (select auth.uid()));
$$;

-- {linked: puede alternar, on: modo admin activado}
create or replace function public.admin_mode_get()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'linked', exists (select 1 from admin_links where email = auth.jwt() ->> 'email'),
    'on', exists (select 1 from admin_mode m join admin_links l on l.email = auth.jwt() ->> 'email' where m.user_id = (select auth.uid())));
$$;
create or replace function public.admin_mode_set(on_ boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from admin_links where email = auth.jwt() ->> 'email') then raise exception 'esta cuenta no está vinculada al admin'; end if;
  if on_ then insert into admin_mode(user_id) values ((select auth.uid())) on conflict do nothing;
  else delete from admin_mode where user_id = (select auth.uid()); end if;
end $$;
revoke all on function public.admin_mode_get(), public.admin_mode_set(boolean) from public, anon;
grant execute on function public.admin_mode_get(), public.admin_mode_set(boolean) to authenticated;

-- peticiones de cambio de contraseña: el jugador pide, el admin aprueba o rechaza. El hash no es legible por el cliente.
create table if not exists public.password_requests (
  user_id uuid primary key references auth.users on delete cascade,
  hash text not null,
  old_hash text not null,   -- clave vigente al pedir: si cambia antes de aprobar, la petición ya no vale
  created_at timestamptz not null default now()
);
alter table public.password_requests add column if not exists forgot boolean not null default false;   -- pedida sin sesión
alter table public.password_requests add column if not exists username text;   -- para que el admin vea de quién es aunque no tenga perfil
alter table public.password_requests enable row level security;
revoke all on public.password_requests from anon, authenticated;
grant select (user_id, created_at, forgot, username) on public.password_requests to authenticated;
drop policy if exists password_requests_read on public.password_requests;
create policy password_requests_read on public.password_requests for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
do $$ begin alter publication supabase_realtime add table public.password_requests; exception when duplicate_object then null; end $$;

create or replace function public.request_password_change(old_pass text, new_pass text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if auth.uid() is null then raise exception 'inicia sesión'; end if;
  if not exists (select 1 from auth.users where id = auth.uid() and encrypted_password = crypt(old_pass, encrypted_password)) then raise exception 'la clave actual no es correcta'; end if;
  if length(coalesce(new_pass, '')) < 6 then raise exception 'la clave necesita al menos 6 caracteres'; end if;
  if new_pass = old_pass then raise exception 'la clave nueva es igual a la actual'; end if;
  insert into password_requests(user_id, hash, old_hash, username) select id, crypt(new_pass, gen_salt('bf', 10)), encrypted_password, split_part(email, '@', 1) from auth.users where id = auth.uid()
    on conflict (user_id) do update set hash = excluded.hash, old_hash = excluded.old_hash, username = excluded.username, forgot = false, created_at = now();
end $$;

-- sin sesión (clave olvidada): cualquiera puede pedirlo, así que nunca pisa una petición pendiente y el admin confirma quién es
create or replace function public.request_password_reset(username text, new_pass text)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare
  uname text := regexp_replace(lower(coalesce(username, '')), '[^a-z0-9._-]', '', 'g');   -- igual que uname2email en js/core.js
  mail text := uname || '@users.pokez';
  u record;
begin
  if mail = 'admin@users.pokez' or exists (select 1 from admin_links where email = mail) then raise exception 'esa cuenta no se puede recuperar desde aquí'; end if;
  if length(coalesce(new_pass, '')) < 6 then raise exception 'la clave necesita al menos 6 caracteres'; end if;
  select id, encrypted_password into u from auth.users where email = mail;
  if not found then raise exception 'no existe ningún entrenador con ese nombre'; end if;
  insert into password_requests(user_id, hash, old_hash, forgot, username) values (u.id, crypt(new_pass, gen_salt('bf', 10)), u.encrypted_password, true, uname)
    on conflict (user_id) do nothing;
  if not found then raise exception 'ya hay una petición pendiente, habla con el admin'; end if;
end $$;

create or replace function public.admin_resolve_password(uid uuid, ok boolean)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare h text; prev text;
begin
  if not public.is_admin() then raise exception 'solo el admin'; end if;
  delete from password_requests where user_id = uid returning hash, old_hash into h, prev;
  if h is null then raise exception 'no hay ninguna petición de ese usuario'; end if;
  if ok then
    update auth.users set encrypted_password = h, updated_at = now() where id = uid and encrypted_password = prev;
    if not found then raise exception 'la clave cambió después de la petición: recházala'; end if;
  end if;
end $$;
revoke all on function public.request_password_change(text, text), public.admin_resolve_password(uuid, boolean) from public, anon;
grant execute on function public.request_password_change(text, text), public.admin_resolve_password(uuid, boolean) to authenticated;
revoke all on function public.request_password_reset(text, text) from public;
grant execute on function public.request_password_reset(text, text) to anon, authenticated;

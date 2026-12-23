-- ============================================================
--  Tickets de la Ruleta Locke: drops conseguidos y en qué se han usado, visibles para todos.
--  Ejecutar en Supabase → SQL Editor, DESPUÉS de tickets.sql y boss_spins.sql. Seguro de re-ejecutar y sin borrar datos.
--  Límite: el drop se sortea en el navegador; el servidor solo garantiza un ticket por tirada pagada (roulette_spins).
-- ============================================================
create table if not exists public.drop_tickets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  client_id   text not null check (char_length(client_id) between 1 and 80),   -- evita duplicados al reintentar
  drop_name   text not null check (char_length(drop_name) between 1 and 60),
  obtained_at timestamptz not null default now(),
  status      text not null default 'activo' check (status in ('activo','usado','descartado','caducado','aplicado')),
  used_at     timestamptz,
  target      uuid references public.profiles(id) on delete set null,
  note        text check (char_length(note) <= 500),
  unique (user_id, client_id)
);
-- la nota lleva objetivos compuestos: tablas creadas con el límite antiguo (140)
alter table public.drop_tickets drop constraint if exists drop_tickets_note_check;
alter table public.drop_tickets add constraint drop_tickets_note_check check (char_length(note) <= 500);
-- filas de la ruleta de Wipeo (supabase/wipeada.sql): no consumen tirada pagada
alter table public.drop_tickets add column if not exists wipe boolean not null default false;
alter table public.drop_tickets enable row level security;
drop policy if exists drop_tickets_select on public.drop_tickets;
create policy drop_tickets_select on public.drop_tickets for select to authenticated using ((select auth.uid()) is not null);
-- sin políticas de escritura: solo se escribe vía las funciones de abajo
revoke all on public.drop_tickets from anon, authenticated;
grant select on public.drop_tickets to authenticated;
do $$ begin alter publication supabase_realtime add table public.drop_tickets; exception when duplicate_object then null; end $$;

-- guarda un drop. `ts` solo puede atrasar la fecha (tickets antiguos del navegador): atrasarla nunca alarga la caducidad
create or replace function public.drop_save(cid text, name text, red boolean, ts timestamptz default null, tg uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'inicia sesión'; end if;
  perform pg_advisory_xact_lock(hashtext(me::text));
  if exists (select 1 from drop_tickets where user_id = me and client_id = cid) then return; end if;
  if (select count(*) from drop_tickets where user_id = me and not wipe) >= (select count(*) from roulette_spins where user_id = me) then
    raise exception 'no tienes ninguna tirada sin ticket';
  end if;
  insert into drop_tickets(user_id, client_id, drop_name, obtained_at, status, target)
  values (me, cid, name, least(coalesce(ts, now()), now()), case when red then 'aplicado' else 'activo' end,
          case when not red then (select p.user_id from players p where p.user_id = tg and p.user_id <> me limit 1) end);
end $$;
revoke all on function public.drop_save(text, text, boolean, timestamptz, uuid) from public, anon;
grant execute on function public.drop_save(text, text, boolean, timestamptz, uuid) to authenticated;

-- usar un ticket activo, o dar por cumplido un rojo, con la nota de en qué se ha usado
create or replace function public.drop_use(tid uuid, txt text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  update drop_tickets set status = case when status = 'activo' then 'usado' else status end,
         used_at = now(), note = nullif(left(btrim(txt), 500), '')
   where id = tid and user_id = (select auth.uid()) and (status = 'activo' or (status = 'aplicado' and used_at is null));
  if not found then raise exception 'ese ticket ya no está activo'; end if;
end $$;
revoke all on function public.drop_use(uuid, text) from public, anon;
grant execute on function public.drop_use(uuid, text) to authenticated;

create or replace function public.drop_discard(tid uuid, was_expired boolean default false)
returns void language plpgsql security definer set search_path = public as $$
begin
  update drop_tickets set status = case when was_expired then 'caducado' else 'descartado' end, used_at = now()
   where id = tid and user_id = (select auth.uid()) and status = 'activo';
  if not found then raise exception 'ese ticket ya no está activo'; end if;
end $$;
revoke all on function public.drop_discard(uuid, boolean) from public, anon;
grant execute on function public.drop_discard(uuid, boolean) to authenticated;

-- objetivo de un ticket amarillo. La caducidad (según el jefe que dio el ticket) la aplica solo el cliente
create or replace function public.drop_target(tid uuid, tg uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := (select auth.uid()); t drop_tickets;
begin
  select * into t from drop_tickets where id = tid and user_id = me and status = 'activo' for update;
  if not found then raise exception 'ese ticket ya no está activo'; end if;
  if tg is not null and (tg = me or not exists (select 1 from players where user_id = tg)) then raise exception 'objetivo no válido'; end if;
  update drop_tickets set target = tg where id = tid;
end $$;
revoke all on function public.drop_target(uuid, uuid) from public, anon;
grant execute on function public.drop_target(uuid, uuid) to authenticated;

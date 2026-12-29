-- ============================================================
--  REPORTES: fallos, quejas e ideas de la web
--  Ejecutar en Supabase → SQL Editor, DESPUÉS de admin.sql.
--  Es seguro re-ejecutarlo (no borra datos).
--  Estados: abierto → arreglado (se marca por SQL) → solucionado (lo acepta el staff); o descartado.
--    update public.reports set status = 'arreglado' where id = 1;
-- ============================================================

create table if not exists public.reports (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind       text not null check (kind in ('fallo', 'queja', 'idea')),
  title      text not null check (btrim(title) <> '' and char_length(title) <= 100),
  body       text not null check (btrim(body) <> '' and char_length(body) <= 2000),
  tab        text check (char_length(tab) <= 30),   -- pestaña desde la que se envió
  status     text not null default 'abierto' check (status in ('abierto', 'arreglado', 'solucionado', 'descartado')),
  reply      text check (char_length(reply) <= 1000),
  created_at timestamptz not null default now()
);

-- staff = la cuenta admin o una vinculada (admin_links), con o sin el modo admin activado
create or replace function public.is_staff()
returns boolean language sql stable security invoker set search_path = public as $$
  select coalesce(auth.jwt() ->> 'email', '') = 'admin@users.pokez'
      or exists (select 1 from admin_links where email = auth.jwt() ->> 'email');
$$;

-- anti-spam: reportes propios sin cerrar. Definer para que la política no se consulte a sí misma;
-- volatile para que cuente también las filas de un mismo insert múltiple.
create or replace function public.reports_pending()
returns bigint language sql volatile security definer set search_path = public as $$
  select count(*) from reports where user_id = auth.uid() and status in ('abierto', 'arreglado');
$$;

revoke all on function public.is_staff(), public.reports_pending() from public, anon;
grant execute on function public.is_staff(), public.reports_pending() to authenticated;

alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;
grant select on public.reports to authenticated;
grant insert (kind, title, body, tab) on public.reports to authenticated;
grant update (status, reply) on public.reports to authenticated;

drop policy if exists reports_read   on public.reports;
drop policy if exists reports_insert on public.reports;
drop policy if exists reports_update on public.reports;
create policy reports_read on public.reports for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_staff()));
create policy reports_insert on public.reports for insert to authenticated
  with check (user_id = (select auth.uid()) and public.reports_pending() < 20);
create policy reports_update on public.reports for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

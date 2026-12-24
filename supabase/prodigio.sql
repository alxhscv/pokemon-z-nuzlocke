-- ============================================================
--  Don Prodigio: intercambios de una sola vez por sitio (regla 17)
--  Ejecutar en Supabase → SQL Editor, DESPUÉS de schema.sql y admin.sql.
--  Seguro de re-ejecutar (no borra datos).
-- ============================================================

create table if not exists public.prodigy_trades (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  spot       text not null check (char_length(spot) between 1 and 40),
  given      text not null check (char_length(given) between 1 and 40),
  received   text not null check (char_length(received) between 1 and 40),
  created_at timestamptz not null default now(),
  primary key (user_id, spot)
);

alter table public.prodigy_trades enable row level security;
drop policy if exists prodigy_trades_read   on public.prodigy_trades;
drop policy if exists prodigy_trades_insert on public.prodigy_trades;
drop policy if exists prodigy_trades_update on public.prodigy_trades;
drop policy if exists prodigy_trades_delete on public.prodigy_trades;
drop policy if exists prodigy_trades_admin  on public.prodigy_trades;
create policy prodigy_trades_read   on public.prodigy_trades for select to authenticated using (true);
create policy prodigy_trades_insert on public.prodigy_trades for insert to authenticated with check (user_id = (select auth.uid()));
create policy prodigy_trades_update on public.prodigy_trades for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy prodigy_trades_delete on public.prodigy_trades for delete to authenticated using (user_id = (select auth.uid()));
create policy prodigy_trades_admin  on public.prodigy_trades for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant select, insert, update, delete on public.prodigy_trades to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.prodigy_trades;
exception when duplicate_object then null; end $$;

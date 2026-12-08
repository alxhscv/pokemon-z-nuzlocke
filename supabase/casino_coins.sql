-- Monedas del Casino para el ranking de dinero. Re-ejecutable.
-- AVISO: el saldo lo envia el cliente (es ficticio y se puede manipular); aceptable para el grupo de amigos.
-- Requiere la tabla players (schema.sql).

create table if not exists public.casino_coins (
  user_id uuid primary key references auth.users on delete cascade,
  coins bigint not null default 0 check (coins >= 0 and coins <= 1000000000),
  updated_at timestamptz not null default now()
);
alter table public.casino_coins enable row level security;

drop policy if exists "casino_coins_select" on public.casino_coins;
create policy "casino_coins_select" on public.casino_coins for select to authenticated using (true);
-- sin politicas de insert/update/delete: solo se escribe via casino_set_coins
revoke insert, update, delete on public.casino_coins from anon, authenticated;

create or replace function public.casino_set_coins(n bigint)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := (select auth.uid());
begin
  if uid is null or not exists (select 1 from players where user_id = uid) then raise exception 'solo los jugadores'; end if;
  if n is null or n < 0 or n > 1000000000 then raise exception 'saldo fuera de rango'; end if;
  insert into casino_coins(user_id, coins, updated_at) values (uid, n, now())
  on conflict (user_id) do update set coins = excluded.coins, updated_at = now();
end $$;

revoke all on function public.casino_set_coins(bigint) from public, anon;
grant execute on function public.casino_set_coins(bigint) to authenticated;

do $$ begin alter publication supabase_realtime add table public.casino_coins; exception when duplicate_object then null; end $$;

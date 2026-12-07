-- ============================================================
--  Album de cromos: cada tirada cuesta 10 fichas (wallets.coins) y da un Pokemon al azar (1..1018 = numero de Z).
--  Ejecutar en Supabase -> SQL Editor. Re-ejecutable (no borra datos). Requiere gacha_ranking.sql (wallets) y admin.sql (is_admin).
-- ============================================================

create table if not exists public.album (
  user_id  uuid not null references public.profiles(id) on delete cascade,
  n        int  not null check (n between 1 and 1018),   -- numero de Z (campo n de data/pokemon.json), no el id nacional
  cnt      int  not null default 1,
  first_at timestamptz not null default now(),
  primary key (user_id, n)
);

alter table public.album enable row level security;

-- cada uno ve solo su album (el admin ve todos)
drop policy if exists album_read on public.album;
create policy album_read on public.album for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

-- solo lectura directa; se escribe unicamente por RPC security definer
revoke all on public.album from anon, authenticated;
grant select on public.album to authenticated;

create or replace function public.album_pull()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := (select auth.uid());
  cost constant int := 10;   -- debe coincidir con ALBUM_COST de js/config.js
  bal int; k int; fresh boolean;
begin
  if uid is null or not exists (select 1 from players where user_id = uid) then raise exception 'solo los jugadores pueden tirar'; end if;
  insert into wallets(user_id) values (uid) on conflict do nothing;
  select coins into bal from wallets where user_id = uid for update;
  if bal < cost then raise exception 'fichas insuficientes'; end if;
  update wallets set coins = coins - cost where user_id = uid returning coins into bal;
  k := floor(random() * 1018)::int + 1;
  insert into album(user_id, n) values (uid, k)
  on conflict (user_id, n) do update set cnt = album.cnt + 1
  returning (xmax = 0) into fresh;   -- xmax = 0: fila recien insertada
  return jsonb_build_object('n', k, 'is_new', fresh, 'coins', bal);
end $$;

revoke all on function public.album_pull() from public, anon;
grant execute on function public.album_pull() to authenticated;

create or replace function public.album_pull10()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := (select auth.uid());
  cost constant int := 100;   -- 10 tiradas x 10; debe coincidir con ALBUM_COST10 de js/config.js
  bal int; k int; fresh boolean; items jsonb := '[]'::jsonb;
begin
  if uid is null or not exists (select 1 from players where user_id = uid) then raise exception 'solo los jugadores pueden tirar'; end if;
  insert into wallets(user_id) values (uid) on conflict do nothing;
  select coins into bal from wallets where user_id = uid for update;
  if bal < cost then raise exception 'fichas insuficientes'; end if;
  update wallets set coins = coins - cost where user_id = uid returning coins into bal;
  for i in 1..10 loop
    k := floor(random() * 1018)::int + 1;
    insert into album(user_id, n) values (uid, k)
    on conflict (user_id, n) do update set cnt = album.cnt + 1
    returning (xmax = 0) into fresh;   -- una repeticion dentro de la tanda ya no es nueva
    items := items || jsonb_build_object('n', k, 'is_new', fresh);
  end loop;
  return jsonb_build_object('items', items, 'coins', bal);
end $$;

revoke all on function public.album_pull10() from public, anon;
grant execute on function public.album_pull10() to authenticated;

do $$ begin alter publication supabase_realtime add table public.album; exception when duplicate_object then null; end $$;

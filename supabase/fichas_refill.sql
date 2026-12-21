-- Recarga de fichas para pruebas, ya LIMITADA: solo si tienes menos de 100 fichas, cada 6 horas, y rellena hasta 100.
-- (Antes daba +100 ilimitado, lo que permitía fichas infinitas.) Para quitarlo del todo:
--   drop function public.fichas_refill();  y borrar refillFichas de js/api.js y su botón en js/casino-gacha.js
-- Re-ejecutable. Requiere supabase/album.sql (tabla wallets) ya aplicado.

create table if not exists public.fichas_refill_log (user_id uuid primary key references auth.users(id) on delete cascade, last_at timestamptz not null default now());
alter table public.fichas_refill_log enable row level security;
revoke all on public.fichas_refill_log from anon, authenticated;

create or replace function public.fichas_refill()
returns int language plpgsql security definer set search_path = public as $$
declare
  uid uuid := (select auth.uid());
  bal int; last timestamptz;
begin
  if uid is null or not exists (select 1 from players where user_id = uid) then raise exception 'solo los jugadores pueden recargar'; end if;
  perform pg_advisory_xact_lock(hashtext(uid::text));
  select coins into bal from wallets where user_id = uid;
  if coalesce(bal, 0) >= 100 then raise exception 'solo puedes recargar si tienes menos de 100 fichas'; end if;
  select last_at into last from fichas_refill_log where user_id = uid;
  if last is not null and last > now() - interval '6 hours' then raise exception 'ya recargaste hace poco: vuelve a las %', to_char(last + interval '6 hours', 'HH24:MI'); end if;
  insert into wallets(user_id, coins) values (uid, 100) on conflict (user_id) do update set coins = 100 returning coins into bal;
  insert into fichas_refill_log(user_id, last_at) values (uid, now()) on conflict (user_id) do update set last_at = now();
  return bal;
end $$;

revoke all on function public.fichas_refill() from public, anon;
grant execute on function public.fichas_refill() to authenticated;

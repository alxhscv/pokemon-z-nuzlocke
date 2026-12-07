-- TEMPORAL (solo pruebas): un jugador pulsa un boton y recibe 100 fichas.
-- Para quitarlo: drop function public.fichas_refill();  (y borrar refillFichas de js/api.js y su boton)
-- Re-ejecutable. Requiere supabase/album.sql (tabla wallets) ya aplicado.

create or replace function public.fichas_refill()
returns int language plpgsql security definer set search_path = public as $$
declare
  uid uuid := (select auth.uid());
  bal int;
begin
  if uid is null or not exists (select 1 from players where user_id = uid) then raise exception 'solo los jugadores pueden recargar'; end if;
  insert into wallets(user_id, coins) values (uid, 100)
  on conflict (user_id) do update set coins = wallets.coins + 100
  returning coins into bal;
  return bal;
end $$;

revoke all on function public.fichas_refill() from public, anon;
grant execute on function public.fichas_refill() to authenticated;

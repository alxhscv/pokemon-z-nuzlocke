-- ============================================================
--  Medalla de Regente dada por el servidor: así los Regentes también se aceptan con 2 jugadores. Ejecutar en Supabase → SQL Editor, DESPUÉS de tickets.sql.
--  Seguro de re-ejecutar y sin borrar datos. OJO: si se vuelve a ejecutar tickets.sql, ejecutar este otra vez (restaura _approve_mission sin medalla).
--  No da medallas por misiones aceptadas antes de aplicarlo.
-- ============================================================
create or replace function public._approve_mission(mid uuid, uid uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_coins int; v_medal int;
begin
  update mission_completions set status = 'approved', decided_at = now(), ticket = not exists (select 1 from missions where id = mid and title ~ '^Checkpoint [0-9]')  /* los checkpoints no dan ticket */
   where mission_id = mid and user_id = uid and status = 'pending';
  if not found then raise exception 'la petición ya no está pendiente'; end if;
  select reward_coins into v_coins from mission_rewards where mission_id = mid;
  if coalesce(v_coins, 0) > 0 then
    insert into wallets(user_id, coins) values (uid, v_coins)
    on conflict (user_id) do update set coins = wallets.coins + excluded.coins;
  end if;
  -- jefe «… · Regente N»: medalla N (bit N-1), sin tocar las que ya tenga
  select substring(title from ' · Regente ([0-9]+)$')::int into v_medal from missions where id = mid;
  if v_medal between 1 and 12 then
    update players set badges = badges | (1 << (v_medal - 1)) where user_id = uid;
  end if;
end $$;
revoke all on function public._approve_mission(uuid, uuid) from public, anon, authenticated;

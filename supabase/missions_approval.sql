-- ============================================================
--  Misiones con aprobación del admin. Ejecutar UNA vez en Supabase → SQL Editor, DESPUÉS de missions.sql y gacha_ranking.sql.
--  Seguro de re-ejecutar. El jugador PIDE la misión (estado 'pending'); el admin la acepta o rechaza.
--  Al aceptar, las monedas (mission_rewards.reward_coins) se ingresan en su cartera (wallets) y se revela el premio.
-- ============================================================
-- las completadas antes de este cambio quedan como 'approved'; las nuevas entran como 'pending'
alter table public.mission_completions add column if not exists status text not null default 'approved' check (status in ('pending','approved','rejected'));
alter table public.mission_completions alter column status set default 'pending';
alter table public.mission_completions add column if not exists decided_at timestamptz;
alter table public.mission_rewards     add column if not exists reward_coins int not null default 0 check (reward_coins between 0 and 100000);

-- las misiones «Derrota a…» sembradas con «Premio por definir» pasan a 10 monedas
update public.mission_rewards r set reward_coins = 10, reward_text = '10 monedas'
from public.missions m where m.id = r.mission_id and m.title like 'Derrota a %' and r.reward_text = 'Premio por definir';

-- el jugador solo puede crear peticiones pendientes (nunca aprobadas) y reabrir las rechazadas; el premio solo se lee si está aprobada
drop policy if exists completions_insert on public.mission_completions;
drop policy if exists completions_retry  on public.mission_completions;
create policy completions_insert on public.mission_completions for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending');
create policy completions_retry  on public.mission_completions for update to authenticated
  using (user_id = (select auth.uid()) and status = 'rejected')
  with check (user_id = (select auth.uid()) and status = 'pending');

drop policy if exists rewards_read on public.mission_rewards;
create policy rewards_read on public.mission_rewards for select to authenticated using (
  public.is_admin() or exists (select 1 from public.mission_completions c
                               where c.mission_id = mission_rewards.mission_id and c.user_id = (select auth.uid()) and c.status = 'approved'));

create or replace function public.admin_decide_mission(mid uuid, uid uuid, approve boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_coins int;
begin
  if not public.is_admin() then raise exception 'solo el admin'; end if;
  update mission_completions set status = case when approve then 'approved' else 'rejected' end, decided_at = now()
   where mission_id = mid and user_id = uid and status = 'pending';
  if not found then raise exception 'la petición ya no está pendiente'; end if;
  if approve then
    select reward_coins into v_coins from mission_rewards where mission_id = mid;
    if coalesce(v_coins, 0) > 0 then
      insert into wallets(user_id, coins) values (uid, v_coins)
      on conflict (user_id) do update set coins = wallets.coins + excluded.coins;
    end if;
  end if;
end $$;
revoke all on function public.admin_decide_mission(uuid, uuid, boolean) from public, anon;
grant execute on function public.admin_decide_mission(uuid, uuid, boolean) to authenticated;

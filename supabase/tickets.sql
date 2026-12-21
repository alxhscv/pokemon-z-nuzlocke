-- ============================================================
--  Tickets de ruleta + misiones aceptadas por 2 jugadores. Ejecutar en Supabase → SQL Editor, DESPUÉS de missions_approval.sql y casino_coins.sql.
--  Seguro de re-ejecutar. Una misión pendiente se aprueba con el admin o con 2 votos de otros jugadores; al aprobarse da 1 ticket.
--  Las aprobadas antes de este cambio NO dan ticket. Girar Randomlocke gasta 1 ticket (rl_spend).
-- ============================================================
alter table public.mission_completions add column if not exists ticket boolean not null default false;

create table if not exists public.mission_votes (
  mission_id uuid not null,
  user_id    uuid not null,
  voter_id   uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (mission_id, user_id, voter_id),
  foreign key (mission_id, user_id) references public.mission_completions(mission_id, user_id) on delete cascade
);
alter table public.mission_votes enable row level security;
drop policy if exists mission_votes_select on public.mission_votes;
create policy mission_votes_select on public.mission_votes for select to authenticated using (true);
-- sin políticas de escritura: solo se escribe vía vote_mission
revoke all on public.mission_votes from anon, authenticated;
grant select on public.mission_votes to authenticated;
do $$ begin alter publication supabase_realtime add table public.mission_votes; exception when duplicate_object then null; end $$;

create table if not exists public.roulette_spins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.roulette_spins enable row level security;
drop policy if exists roulette_spins_select on public.roulette_spins;
create policy roulette_spins_select on public.roulette_spins for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.roulette_spins from anon, authenticated;
grant select on public.roulette_spins to authenticated;

-- el ticket solo lo pone _approve_mission: el jugador no puede crearse filas con ticket ni cambiar otra columna que `status`
drop policy if exists completions_insert on public.mission_completions;
drop policy if exists completions_retry  on public.mission_completions;
create policy completions_insert on public.mission_completions for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending' and ticket = false);
create policy completions_retry  on public.mission_completions for update to authenticated
  using (user_id = (select auth.uid()) and status = 'rejected')
  with check (user_id = (select auth.uid()) and status = 'pending' and ticket = false);
revoke update on public.mission_completions from authenticated;
grant update (status) on public.mission_completions to authenticated;

-- aprueba una petición pendiente: ticket + monedas. Privada (solo la llaman las funciones de abajo)
create or replace function public._approve_mission(mid uuid, uid uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_coins int;
begin
  update mission_completions set status = 'approved', decided_at = now(), ticket = true
   where mission_id = mid and user_id = uid and status = 'pending';
  if not found then raise exception 'la petición ya no está pendiente'; end if;
  select reward_coins into v_coins from mission_rewards where mission_id = mid;
  if coalesce(v_coins, 0) > 0 then
    insert into wallets(user_id, coins) values (uid, v_coins)
    on conflict (user_id) do update set coins = wallets.coins + excluded.coins;
  end if;
end $$;
revoke all on function public._approve_mission(uuid, uuid) from public, anon, authenticated;

create or replace function public.admin_decide_mission(mid uuid, uid uuid, approve boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'solo el admin'; end if;
  if approve then perform public._approve_mission(mid, uid); return; end if;
  update mission_completions set status = 'rejected', decided_at = now()
   where mission_id = mid and user_id = uid and status = 'pending';
  if not found then raise exception 'la petición ya no está pendiente'; end if;
  delete from mission_votes where mission_id = mid and user_id = uid;
end $$;
revoke all on function public.admin_decide_mission(uuid, uuid, boolean) from public, anon;
grant execute on function public.admin_decide_mission(uuid, uuid, boolean) to authenticated;

create or replace function public.vote_mission(mid uuid, uid uuid)
returns int language plpgsql security definer set search_path = public as $$
declare me uuid := (select auth.uid()); n int;
begin
  if me is null or me = uid then raise exception 'no puedes aceptar tu propia misión'; end if;
  if not (public.is_admin() or exists (select 1 from players where user_id = me)) then raise exception 'solo jugadores'; end if;
  perform 1 from mission_completions where mission_id = mid and user_id = uid and status = 'pending' for update;
  if not found then raise exception 'la petición ya no está pendiente'; end if;
  insert into mission_votes(mission_id, user_id, voter_id) values (mid, uid, me) on conflict do nothing;
  select count(*) into n from mission_votes where mission_id = mid and user_id = uid;
  if n >= 2 then perform public._approve_mission(mid, uid); end if;
  return n;
end $$;
revoke all on function public.vote_mission(uuid, uuid) from public, anon;
grant execute on function public.vote_mission(uuid, uuid) to authenticated;

create or replace function public.rl_tickets()
returns int language sql stable security definer set search_path = public as $$
  select greatest(0, (select count(*) from mission_completions where user_id = (select auth.uid()) and ticket and status = 'approved')::int
                   - (select count(*) from roulette_spins where user_id = (select auth.uid()))::int);
$$;
revoke all on function public.rl_tickets() from public, anon;
grant execute on function public.rl_tickets() to authenticated;

create or replace function public.rl_spend()
returns int language plpgsql security definer set search_path = public as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'inicia sesión'; end if;
  perform pg_advisory_xact_lock(hashtext(me::text));
  if public.rl_tickets() < 1 then raise exception 'no tienes tickets'; end if;
  insert into roulette_spins(user_id) values (me);
  return public.rl_tickets();
end $$;
revoke all on function public.rl_spend() from public, anon;
grant execute on function public.rl_spend() to authenticated;

-- ============================================================
--  Rechazo por 2 jugadores, deshacer voto y cancelar la propia petición. Seguro de re-ejecutar.
--  Cada jugador tiene un solo voto por petición (aceptar o rechazar); puede cambiarlo o quitarlo mientras siga pendiente.
-- ============================================================
alter table public.mission_votes add column if not exists approve boolean not null default true;

drop function if exists public.vote_mission(uuid, uuid);
create or replace function public.vote_mission(mid uuid, uid uuid, ok boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := (select auth.uid()); na int; nr int; st text := 'pending';
begin
  if me is null or me = uid then raise exception 'no puedes votar tu propia misión'; end if;
  if not (public.is_admin() or exists (select 1 from players where user_id = me)) then raise exception 'solo jugadores'; end if;
  perform 1 from mission_completions where mission_id = mid and user_id = uid and status = 'pending' for update;
  if not found then raise exception 'la petición ya no está pendiente'; end if;
  insert into mission_votes(mission_id, user_id, voter_id, approve) values (mid, uid, me, ok)
  on conflict (mission_id, user_id, voter_id) do update set approve = excluded.approve;
  select count(*) filter (where approve), count(*) filter (where not approve) into na, nr from mission_votes where mission_id = mid and user_id = uid;
  if na >= 2 then perform public._approve_mission(mid, uid); st := 'approved';
  elsif nr >= 2 then
    update mission_completions set status = 'rejected', decided_at = now() where mission_id = mid and user_id = uid and status = 'pending';
    delete from mission_votes where mission_id = mid and user_id = uid; st := 'rejected';
  end if;
  return jsonb_build_object('a', na, 'r', nr, 'st', st);
end $$;
revoke all on function public.vote_mission(uuid, uuid, boolean) from public, anon;
grant execute on function public.vote_mission(uuid, uuid, boolean) to authenticated;

-- quita mi voto mientras la petición siga pendiente
create or replace function public.unvote_mission(mid uuid, uid uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform 1 from mission_completions where mission_id = mid and user_id = uid and status = 'pending';
  if not found then raise exception 'la petición ya no está pendiente'; end if;
  delete from mission_votes where mission_id = mid and user_id = uid and voter_id = (select auth.uid());
end $$;
revoke all on function public.unvote_mission(uuid, uuid) from public, anon;
grant execute on function public.unvote_mission(uuid, uuid) to authenticated;

-- el jugador cancela su propia petición pendiente (se borra, con sus votos)
create or replace function public.cancel_mission(mid uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from mission_completions where mission_id = mid and user_id = (select auth.uid()) and status = 'pending';
  if not found then raise exception 'no tienes esa petición pendiente'; end if;
end $$;
revoke all on function public.cancel_mission(uuid) from public, anon;
grant execute on function public.cancel_mission(uuid) to authenticated;

-- ============================================================
--  Desaceptar (solo admin): una misión aprobada vuelve a «pendiente», se retiran el ticket y las fichas que dio.
--  Si el ticket ya se había gastado en la ruleta, el saldo de tickets se queda en 0 (no baja de 0). Seguro de re-ejecutar.
-- ============================================================
create or replace function public.admin_unapprove_mission(mid uuid, uid uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_coins int;
begin
  if not public.is_admin() then raise exception 'solo el admin'; end if;
  update mission_completions set status = 'pending', decided_at = null, ticket = false
   where mission_id = mid and user_id = uid and status = 'approved';
  if not found then raise exception 'la misión no estaba aceptada'; end if;
  delete from mission_votes where mission_id = mid and user_id = uid;
  select reward_coins into v_coins from mission_rewards where mission_id = mid;
  if coalesce(v_coins, 0) > 0 then update wallets set coins = greatest(0, coins - v_coins) where user_id = uid; end if;
end $$;
revoke all on function public.admin_unapprove_mission(uuid, uuid) from public, anon;
grant execute on function public.admin_unapprove_mission(uuid, uuid) to authenticated;

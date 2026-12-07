-- ============================================================
--  Apuestas deportivas parimutuel con Fichas (wallets.coins). Cualquier jugador crea un evento con 2..6 opciones;
--  los demas jugadores apuestan; al resolver, el bote total se reparte entre los que acertaron en proporcion a su apuesta.
--  Ejecutar en Supabase -> SQL Editor. Re-ejecutable (no borra datos). Requiere gacha_ranking.sql (wallets) y admin.sql (is_admin).
-- ============================================================

create table if not exists public.bet_events (
  id            bigint generated always as identity primary key,
  creator_id    uuid not null references public.profiles(id) on delete cascade,
  title         text not null check (char_length(title) between 3 and 80),
  descr         text not null default '' check (char_length(descr) <= 300),
  closes_at     timestamptz not null,
  status        text not null default 'open' check (status in ('open','resolved','cancelled')),
  winner_option bigint,
  created_at    timestamptz not null default now(),
  resolved_at   timestamptz
);

create table if not exists public.bet_options (
  id       bigint generated always as identity primary key,
  event_id bigint not null references public.bet_events(id) on delete cascade,
  label    text not null check (char_length(label) between 1 and 40),
  sort     int  not null default 0
);

create table if not exists public.bets (
  id         bigint generated always as identity primary key,
  event_id   bigint not null references public.bet_events(id) on delete cascade,
  option_id  bigint not null references public.bet_options(id) on delete cascade,
  user_id    uuid   not null references public.profiles(id) on delete cascade,
  amount     int    not null check (amount > 0),
  payout     int,
  created_at timestamptz not null default now()
);

create index if not exists bet_events_created_idx on public.bet_events (created_at desc);
create index if not exists bet_events_open_idx    on public.bet_events (creator_id) where status = 'open';
create index if not exists bet_options_event_idx  on public.bet_options (event_id);
create index if not exists bets_event_idx         on public.bets (event_id);
create index if not exists bets_user_idx          on public.bets (user_id);

alter table public.bet_events  enable row level security;
alter table public.bet_options enable row level security;
alter table public.bets        enable row level security;
drop policy if exists bet_events_read  on public.bet_events;
drop policy if exists bet_options_read on public.bet_options;
drop policy if exists bets_read        on public.bets;
create policy bet_events_read  on public.bet_events  for select to authenticated using (true);
create policy bet_options_read on public.bet_options for select to authenticated using (true);
create policy bets_read        on public.bets        for select to authenticated using (true);   -- juego entre amigos: apuestas visibles
revoke all on public.bet_events, public.bet_options, public.bets from anon, authenticated;
grant select on public.bet_events, public.bet_options, public.bets to authenticated;

-- ---------- crear evento ----------
create or replace function public.bet_create(p_title text, p_descr text, p_options text[], p_closes_at timestamptz)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := (select auth.uid());
  max_open constant int := 5;   -- debe coincidir con BET_MAX_OPEN de js/api.js
  t text := btrim(coalesce(p_title, '')); d text := btrim(coalesce(p_descr, ''));
  opts text[]; nid bigint;
begin
  if uid is null or not exists (select 1 from players where user_id = uid) then raise exception 'solo los jugadores pueden crear apuestas'; end if;
  if char_length(t) not between 3 and 80 or char_length(d) > 300 then raise exception 'datos no validos'; end if;
  select array_agg(btrim(x)) into opts from unnest(coalesce(p_options, '{}')) x;
  if opts is null or array_length(opts, 1) not between 2 and 6
     or exists (select 1 from unnest(opts) o where char_length(o) not between 1 and 40)
     or (select count(distinct lower(o)) from unnest(opts) o) <> array_length(opts, 1) then raise exception 'opciones no validas'; end if;
  if p_closes_at is null or p_closes_at < now() + interval '1 minute' or p_closes_at > now() + interval '30 days' then raise exception 'fecha de cierre no valida'; end if;
  perform pg_advisory_xact_lock(hashtext('bet_create:' || uid::text));
  -- Regla: el admin esta exento del maximo de eventos abiertos (como el cliente: !S.isAdmin && open >= MAXO);
  -- el rango de closes_at (1 min .. 30 dias) aplica a todos, admin incluido.
  if not public.is_admin() and (select count(*) from bet_events where creator_id = uid and status = 'open') >= max_open then raise exception 'maximo de eventos abiertos'; end if;
  insert into bet_events(creator_id, title, descr, closes_at) values (uid, t, d, p_closes_at) returning id into nid;
  insert into bet_options(event_id, label, sort) select nid, o, ord::int from unnest(opts) with ordinality as u(o, ord);
  return jsonb_build_object('id', nid);
end $$;

-- ---------- apostar ----------
create or replace function public.bet_place(p_event bigint, p_option bigint, p_amount int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := (select auth.uid());
  max_bet constant int := 1000;   -- debe coincidir con BET_MAX de js/api.js
  e bet_events%rowtype; bal int; bid bigint;
begin
  if uid is null or not exists (select 1 from players where user_id = uid) then raise exception 'solo los jugadores pueden apostar'; end if;
  if p_amount is null or p_amount not between 1 and max_bet then raise exception 'cantidad no valida'; end if;
  select * into e from bet_events where id = p_event for update;
  if not found or e.status <> 'open' or now() >= e.closes_at then raise exception 'apuestas cerradas'; end if;
  if e.creator_id = uid then raise exception 'evento propio'; end if;
  if not exists (select 1 from bet_options where id = p_option and event_id = p_event) then raise exception 'opcion no valida'; end if;
  insert into wallets(user_id) values (uid) on conflict do nothing;
  select coins into bal from wallets where user_id = uid for update;
  if bal < p_amount then raise exception 'fichas insuficientes'; end if;
  update wallets set coins = coins - p_amount where user_id = uid returning coins into bal;
  insert into bets(event_id, option_id, user_id, amount) values (p_event, p_option, uid, p_amount) returning id into bid;
  return jsonb_build_object('coins', bal, 'bet_id', bid);
end $$;

-- ---------- cierre comun: refund = true reembolsa todo; si no, reparto parimutuel a p_option ----------
create or replace function public._bet_settle(p_event bigint, p_option bigint, refund boolean)
returns void language plpgsql security definer set search_path = public as $$
declare total bigint; pool bigint;
begin
  select coalesce(sum(amount), 0) into total from bets where event_id = p_event;
  select coalesce(sum(amount), 0) into pool from bets where event_id = p_event and option_id = p_option;
  refund := refund or pool = 0;   -- nadie acerto: se devuelve todo
  perform 1 from wallets where user_id in (select user_id from bets where event_id = p_event) order by user_id for update;   -- orden estable: sin deadlocks
  update bets set payout = case when refund then amount when option_id = p_option then floor(amount::numeric * total / pool)::int else 0 end
   where event_id = p_event;
  update wallets w set coins = coins + s.p
    from (select user_id, sum(payout) p from bets where event_id = p_event group by user_id) s
   where w.user_id = s.user_id and s.p > 0;
end $$;
revoke all on function public._bet_settle(bigint, bigint, boolean) from public, anon, authenticated;

create or replace function public.bet_resolve(p_event bigint, p_option bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := (select auth.uid()); e bet_events%rowtype;
begin
  if uid is null then raise exception 'sin sesion'; end if;
  select * into e from bet_events where id = p_event for update;
  if not found or e.status <> 'open' then raise exception 'evento no disponible'; end if;
  if not public.is_admin() then
    if e.creator_id <> uid then raise exception 'evento ajeno'; end if;
    if now() < e.closes_at then raise exception 'aun no ha cerrado'; end if;
  end if;
  if not exists (select 1 from bet_options where id = p_option and event_id = p_event) then raise exception 'opcion no valida'; end if;
  perform _bet_settle(p_event, p_option, false);
  update bet_events set status = 'resolved', winner_option = p_option, resolved_at = now() where id = p_event;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.bet_cancel(p_event bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := (select auth.uid()); e bet_events%rowtype;
begin
  if uid is null then raise exception 'sin sesion'; end if;
  select * into e from bet_events where id = p_event for update;
  if not found or e.status <> 'open' then raise exception 'evento no disponible'; end if;
  if e.creator_id <> uid and not public.is_admin() then raise exception 'evento ajeno'; end if;
  perform _bet_settle(p_event, null, true);
  update bet_events set status = 'cancelled', resolved_at = now() where id = p_event;
  return jsonb_build_object('ok', true);
end $$;

-- evento abandonado: 7 dias despues del cierre sin resolver, un apostante (o el admin) cancela y reembolsa todo
create or replace function public.bet_refund_stale(p_event bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := (select auth.uid()); e bet_events%rowtype;
begin
  if uid is null then raise exception 'sin sesion'; end if;
  select * into e from bet_events where id = p_event for update;
  if not found or e.status <> 'open' then raise exception 'evento no disponible'; end if;
  if now() <= e.closes_at + interval '7 days' then raise exception 'aun no ha caducado'; end if;
  if not public.is_admin() and not exists (select 1 from bets where event_id = p_event and user_id = uid) then raise exception 'evento ajeno'; end if;
  perform _bet_settle(p_event, null, true);
  update bet_events set status = 'cancelled', resolved_at = now() where id = p_event;
  return jsonb_build_object('ok', true);
end $$;

-- NOTA borrado de usuarios: admin_delete_user borra auth.users y todo cae en cascada (bets.user_id, bet_events.creator_id).
-- Se deja 'on delete cascade' a proposito: 'restrict' haria fallar ese borrado para cualquier usuario con apuestas.
-- Consecuencia: borrar a un usuario pierde sus fichas apostadas y borra sus eventos (con las apuestas ajenas, sin reembolso).
-- Antes de borrar a alguien con eventos abiertos, cancelalos (bet_cancel) para reembolsar.

revoke all on function public.bet_refund_stale(bigint) from public, anon;
grant execute on function public.bet_refund_stale(bigint) to authenticated;
revoke all on function public.bet_create(text, text, text[], timestamptz) from public, anon;
revoke all on function public.bet_place(bigint, bigint, int) from public, anon;
revoke all on function public.bet_resolve(bigint, bigint) from public, anon;
revoke all on function public.bet_cancel(bigint) from public, anon;
grant execute on function public.bet_create(text, text, text[], timestamptz) to authenticated;
grant execute on function public.bet_place(bigint, bigint, int) to authenticated;
grant execute on function public.bet_resolve(bigint, bigint) to authenticated;
grant execute on function public.bet_cancel(bigint) to authenticated;

do $$ begin alter publication supabase_realtime add table public.bet_events;  exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.bet_options; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.bets;        exception when duplicate_object then null; end $$;

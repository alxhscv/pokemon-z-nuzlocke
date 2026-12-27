-- ============================================================
--  Ruleta de Wipeo (botón WIPEADA). Ejecutar en Supabase → SQL Editor, DESPUÉS de drop_tickets.sql y boss_spins.sql.
--  Sustituye a wipe.sql (ya no existe): redefine wipe_spin y deja rl_tickets como en boss_spins.sql.
--  Seguro de re-ejecutar y sin borrar datos.
--  `entries` es la copia de lo borrado: la app no puede leerla. Para restaurar un wipe (como admin, en el SQL Editor):
--    insert into public.entries select e.* from public.wipes w, jsonb_populate_recordset(null::public.entries, w.entries) e
--     where w.id = '<id del wipe>' on conflict (id) do update set status = excluded.status;
--  (si además se borra esa fila de `wipes`, deja de contar)
-- ============================================================
create table if not exists public.wipes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  run_id      uuid not null references public.runs(id) on delete cascade,
  created_at  timestamptz not null default now(),
  entries     jsonb not null
);
create index if not exists wipes_user_idx on public.wipes(user_id, created_at);
alter table public.wipes enable row level security;
drop policy if exists wipes_select on public.wipes;
create policy wipes_select on public.wipes for select to authenticated using ((select auth.uid()) is not null);
-- sin escritura directa, y sin permiso de lectura sobre la columna `entries` (tampoco viaja por realtime)
-- true = girado pero aún sin aplicar (se aplica cuando la rueda para)
alter table public.wipes add column if not exists pending boolean not null default false;
revoke all on public.wipes from anon, authenticated;
grant select (id, user_id, run_id, created_at) on public.wipes to authenticated;
do $$ begin alter publication supabase_realtime add table public.wipes; exception when duplicate_object then null; end $$;

-- candidatos de «Último aliento» (copiados al girar: la app no puede leer `wipes.entries`)
alter table public.drop_tickets add column if not exists opts jsonb;

-- ya no hay tickets de Wipeo: el botón solo lleva a la ruleta y el giro solo apunta
-- 1 ticket de Wipeo como mucho: lo da el botón WIPEADA y lo gasta el giro (la clave primaria impide acumular)
create table if not exists public.wipe_tickets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.wipe_tickets enable row level security;
drop policy if exists wipe_tickets_select on public.wipe_tickets;
create policy wipe_tickets_select on public.wipe_tickets for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.wipe_tickets from anon, authenticated;
grant select on public.wipe_tickets to authenticated;

drop function if exists public.wipeada();
create function public.wipeada()
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'inicia sesión'; end if;
  if not exists (select 1 from players where user_id = me) then raise exception 'solo jugadores'; end if;
  insert into wipe_tickets(user_id) values (me) on conflict do nothing;
end $$;
revoke all on function public.wipeada() from public, anon;
grant execute on function public.wipeada() to authenticated;

-- ruleta de Wipeo: se gira sin ticket; el sorteo se hace aquí y la app solo lo apunta.
-- Repetir el mismo `cid` devuelve el mismo resultado. En la nota, {n} es el pokemon_id (la app pone el nombre).
-- Girar solo sortea; `wipe_apply` (al parar la rueda) marca muertos los que diga el resultado y `wipe_keep` libera los de «Último aliento».
-- Mientras haya un giro sin aplicar o un «Último aliento» sin elegir, devuelve ese mismo (no se vuelve a sortear). Sin Pokémon falla.
-- «Último aliento» queda sin used_at hasta elegir al que revive (drop_use).
create or replace function public.wipe_spin(cid text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := (select auth.uid()); r uuid; t drop_tickets; v_name text; v_note text; v_pool jsonb; v_list text; st text[]; n int; roll float8; since timestamptz; v_lost jsonb;
begin
  if me is null then raise exception 'inicia sesión'; end if;
  if cid is null then return null; end if;
  select run_id into r from players where user_id = me order by created_at desc limit 1;
  if r is null then raise exception 'solo jugadores'; end if;
  perform pg_advisory_xact_lock(hashtext(me::text));
  select * into t from drop_tickets d where d.user_id = me and d.client_id = cid and d.wipe;
  if not found then
    select * into t from drop_tickets d where d.user_id = me and d.wipe and (
         (d.drop_name = 'Último aliento' and d.used_at is null and d.opts->0->>'id' is not null)
         or (d.obtained_at in (select w.created_at from wipes w where w.user_id = me and w.pending)))
      order by d.obtained_at desc limit 1;
  end if;
  if not found then
    if not exists (select 1 from entries where run_id = r and user_id = me) then raise exception 'no tienes ningún Pokémon'; end if;
    delete from wipe_tickets where user_id = me;
    if not found then raise exception 'no tienes ticket de Wipeo: pulsa WIPEADA'; end if;
    -- mismos nombres y pesos que data/ruleta-locke.json (suman 110)
    roll := random() * 110;
    v_name := case when roll < 25 then 'Intenta de nuevo' when roll < 45 then 'Wiped' when roll < 60 then 'Último aliento'
                   when roll < 75 then 'Por los caídos' when roll < 90 then 'Doble o nada' when roll < 100 then 'Hard wiped' else 'Chronobreak' end;
    st := case when v_name = 'Hard wiped' then array['team', 'box']
               when v_name in ('Por los caídos', 'Intenta de nuevo', 'Último aliento') then array['team'] end;
    n := case when v_name in ('Hard wiped', 'Por los caídos') then 3 end;   -- limit null = todos
    -- «Wiped» y «Hard wiped» vuelven al último checkpoint aceptado (sin ninguno: inicio del juego, se pierde todo).
    -- Cuenta desde que se pidió (completed_at), no desde que lo aceptaron.
    if v_name in ('Wiped', 'Hard wiped') then
      select coalesce(max(c.completed_at), '-infinity') into since from mission_completions c join missions m on m.id = c.mission_id
       where c.user_id = me and c.status = 'approved' and m.title ~ '^Checkpoint [0-9]';
      select jsonb_agg(to_jsonb(e) || '{"borrar": true}') into v_lost from entries e where e.run_id = r and e.user_id = me and e.created_at > since;
    end if;
    if st is not null then
      select jsonb_agg(jsonb_build_object('id', x.id, 'pokemon_id', x.pokemon_id, 'nickname', x.nickname)) into v_pool
        from (select * from entries e where e.run_id = r and e.user_id = me and e.status = any(st)
                 and (since is null or e.created_at <= since) order by random() limit n) x;
      select string_agg('{' || x.pokemon_id || '}' || coalesce(' «' || nullif(x.nickname, '') || '»', ''), ', ') into v_list
        from jsonb_to_recordset(v_pool) as x(pokemon_id int, nickname text);
      v_note := v_name || case v_name when 'Último aliento' then ': equipo ' || v_list || ' (los no elegidos, liberados)'
                                      else ': mueren ' || v_list end;
    end if;
    if v_lost is not null then
      select string_agg('{' || x.pokemon_id || '}' || coalesce(' «' || nullif(x.nickname, '') || '»', ''), ', ') into v_list
        from jsonb_to_recordset(v_lost) as x(pokemon_id int, nickname text);
      v_note := coalesce(v_note, v_name) || ' · pierdes (posteriores al checkpoint) ' || v_list;
    end if;
    insert into drop_tickets(user_id, client_id, drop_name, status, used_at, note, wipe, opts)
    values (me, cid, v_name, 'aplicado', case when v_name <> 'Último aliento' then now() end, left(coalesce(v_note, v_name), 500), true,
            v_pool)
    returning * into t;
    -- el giro no toca los Pokémon: apunta a quién le toca morir (copia con su estado anterior) para `wipe_apply`
    insert into wipes(user_id, run_id, entries, pending)
    values (me, r, coalesce((select jsonb_agg(to_jsonb(e)) from entries e where v_name <> 'Último aliento'
                               and e.id in (select (x->>'id')::uuid from jsonb_array_elements(v_pool) x)), '[]') || coalesce(v_lost, '[]'), true);
  end if;
  return jsonb_build_object('name', t.drop_name, 'note', t.note, 'cid', t.client_id);
end $$;
revoke all on function public.wipe_spin(text) from public, anon;
grant execute on function public.wipe_spin(text) to authenticated;

-- la rueda ya paró: se borran los posteriores al checkpoint (`borrar`) y mueren los que diga el resultado
create or replace function public.wipe_apply()
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'inicia sesión'; end if;
  perform pg_advisory_xact_lock(hashtext(me::text));
  delete from entries where user_id = me and id in (
    select (x->>'id')::uuid from wipes w, jsonb_array_elements(w.entries) x where w.user_id = me and w.pending and x ? 'borrar');
  update entries set status = 'dead', updated_at = now() where user_id = me and id in (
    select (x->>'id')::uuid from wipes w, jsonb_array_elements(w.entries) x where w.user_id = me and w.pending);
  update wipes set pending = false where user_id = me and pending;
end $$;
revoke all on function public.wipe_apply() from public, anon;
grant execute on function public.wipe_apply() to authenticated;

-- «Último aliento»: revive a `keep` y libera (borra, con copia en `wipes.entries`) al resto del equipo que había al girar
create or replace function public.wipe_keep(tid uuid, keep uuid, txt text default null)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := (select auth.uid()); pool jsonb; copia jsonb; ts timestamptz;
begin
  if me is null then raise exception 'inicia sesión'; end if;
  perform pg_advisory_xact_lock(hashtext(me::text));
  select opts, obtained_at into pool, ts from drop_tickets where id = tid and user_id = me and wipe and drop_name = 'Último aliento' and used_at is null;
  if not found then raise exception 'ese ticket ya no está activo'; end if;
  if keep is null or not exists (select 1 from jsonb_array_elements(pool) x where (x->>'id')::uuid = keep) then
    raise exception 'ese Pokémon no estaba en el equipo';
  end if;
  update entries set status = 'team', updated_at = now() where id = keep and user_id = me;
  if not found then raise exception 'ese Pokémon ya no existe'; end if;
  with d as (delete from entries where user_id = me and id <> keep and status = 'team'
               and id in (select (x->>'id')::uuid from jsonb_array_elements(pool) x) returning *)
  select jsonb_agg(to_jsonb(d)) into copia from d;
  update wipes set entries = entries || coalesce(copia, '[]'), pending = false where user_id = me and created_at = ts;
  update drop_tickets set used_at = now(), note = nullif(left(btrim(txt), 500), '') where id = tid;
end $$;
revoke all on function public.wipe_keep(uuid, uuid, text) from public, anon;
grant execute on function public.wipe_keep(uuid, uuid, text) to authenticated;

-- la fecha de una petición de misión la pone el servidor, también al volver a pedir una rechazada: marca el corte del checkpoint
create or replace function public.completion_stamp()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.status = 'pending' and (tg_op = 'INSERT' or old.status = 'rejected') then new.completed_at := now(); end if;
  return new;
end $$;
drop trigger if exists completion_stamp on public.mission_completions;
create trigger completion_stamp before insert or update on public.mission_completions
  for each row execute function public.completion_stamp();

-- copia exacta de boss_spins.sql (quita la tirada extra que daba la ruleta de Wipeo antigua)
create or replace function public.rl_tickets()
returns int language sql stable security definer set search_path = public as $$
  select greatest(0, (select coalesce(sum(public.rl_spins(m.title)), 0) from mission_completions c join missions m on m.id = c.mission_id
                       where c.user_id = (select auth.uid()) and c.ticket and c.status = 'approved')::int
                   - (select count(*) from roulette_spins where user_id = (select auth.uid()))::int);
$$;
revoke all on function public.rl_tickets() from public, anon;
grant execute on function public.rl_tickets() to authenticated;

-- ============================================================
--  Botón WIPEADA y ruleta de Wipeo. Ejecutar en Supabase → SQL Editor, DESPUÉS de drop_tickets.sql y boss_spins.sql.
--  Sustituye a wipe.sql (ya no existe): redefine wipe_spin y deja rl_tickets como en boss_spins.sql.
--  Seguro de re-ejecutar y sin borrar datos.
--  `entries` es la copia de lo borrado: la app no puede leerla. Para restaurar un wipe (como admin, en el SQL Editor):
--    insert into public.entries select e.* from public.wipes w, jsonb_populate_recordset(null::public.entries, w.entries) e
--     where w.id = '<id del wipe>' on conflict (id) do nothing;
--  (si además se borra esa fila de `wipes`, se retira su ticket y deja de contar)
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
revoke all on public.wipes from anon, authenticated;
grant select (id, user_id, run_id, created_at) on public.wipes to authenticated;
do $$ begin alter publication supabase_realtime add table public.wipes; exception when duplicate_object then null; end $$;

-- candidatos de «Último aliento» (copiados al girar: la app no puede leer `wipes.entries`)
alter table public.drop_tickets add column if not exists opts jsonb;

-- botón WIPEADA: da 1 ticket de Wipeo (fila en `wipes` aún sin copia); los Pokémon se borran al girar la ruleta.
-- Con un ticket pendiente no da otro.
drop function if exists public.wipeada();   -- la versión antigua devolvía int
create or replace function public.wipeada()
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := (select auth.uid()); r uuid;
begin
  if me is null then raise exception 'inicia sesión'; end if;
  select run_id into r from players where user_id = me order by created_at desc limit 1;
  if r is null then raise exception 'solo jugadores'; end if;
  perform pg_advisory_xact_lock(hashtext(me::text));
  if exists (select 1 from wipes w where w.user_id = me and w.run_id = r and w.entries = '[]'::jsonb) then return; end if;
  if not exists (select 1 from entries where run_id = r and user_id = me) then raise exception 'no tienes ningún Pokémon que borrar'; end if;
  insert into wipes(user_id, run_id, entries) values (me, r, '[]'::jsonb);
end $$;
revoke all on function public.wipeada() from public, anon;
grant execute on function public.wipeada() to authenticated;

-- ruleta de Wipeo: cada giro gasta 1 ticket (1 por cada WIPEADA); el sorteo se hace aquí y la app solo lo apunta.
-- Repetir el mismo `cid` devuelve el mismo resultado. En la nota, {n} es el pokemon_id (la app pone el nombre).
-- Al girar se borran todos mis Pokémon de la run (copia en `wipes.entries`).
-- «Último aliento» queda sin used_at hasta elegir al que revive (drop_use).
create or replace function public.wipe_spin(cid text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := (select auth.uid()); r uuid; t drop_tickets; pend uuid; copia jsonb; v_name text; v_note text; v_pool jsonb; v_list text; st text[]; n int; roll float8;
begin
  if me is null then raise exception 'inicia sesión'; end if;
  if cid is null then return null; end if;
  select run_id into r from players where user_id = me order by created_at desc limit 1;
  if r is null then raise exception 'solo jugadores'; end if;
  perform pg_advisory_xact_lock(hashtext(me::text));
  select * into t from drop_tickets d where d.user_id = me and d.client_id = cid and d.wipe;
  if not found then
    if (select count(*) from wipes w where w.user_id = me)
       <= (select count(*) from drop_tickets d where d.user_id = me and d.wipe
            and d.obtained_at >= (select min(w.created_at) from wipes w where w.user_id = me)) then
      raise exception 'no tienes tickets de Wipeo';
    end if;
    -- mismos nombres y pesos que data/ruleta-locke.json (suman 110)
    roll := random() * 110;
    v_name := case when roll < 25 then 'Intenta de nuevo' when roll < 45 then 'Wiped' when roll < 60 then 'Último aliento'
                   when roll < 75 then 'Por los caídos' when roll < 90 then 'Doble o nada' when roll < 100 then 'Hard wiped' else 'Chronobreak' end;
    st := case when v_name = 'Hard wiped' then array['team', 'box']
               when v_name in ('Por los caídos', 'Intenta de nuevo', 'Último aliento') then array['team'] end;
    n := case when v_name in ('Hard wiped', 'Por los caídos') then 3 end;   -- limit null = todos
    if st is not null then
      select jsonb_agg(jsonb_build_object('pokemon_id', x.pokemon_id, 'nickname', x.nickname)) into v_pool
        from (select * from entries e where e.run_id = r and e.user_id = me and e.status = any(st) order by random() limit n) x;
      select string_agg('{' || x.pokemon_id || '}' || coalesce(' «' || nullif(x.nickname, '') || '»', ''), ', ') into v_list
        from jsonb_to_recordset(v_pool) as x(pokemon_id int, nickname text);
      v_note := v_name || case v_name when 'Último aliento' then ': equipo ' || v_list || ' (los no elegidos, liberados)'
                                      else ': mueren ' || v_list end;
    end if;
    insert into drop_tickets(user_id, client_id, drop_name, status, used_at, note, wipe, opts)
    values (me, cid, v_name, 'aplicado', case when v_name <> 'Último aliento' then now() end, left(coalesce(v_note, v_name), 500), true,
            case when v_name = 'Último aliento' then v_pool end)
    returning * into t;
    -- el giro borra mis Pokémon de la run (todos los estados), guardando la copia en el ticket pendiente;
    -- sin ticket pendiente (ticket del botón antiguo, que ya borró) no se borra nada
    select id into pend from wipes w where w.user_id = me and w.run_id = r and w.entries = '[]'::jsonb limit 1;
    if pend is not null then
      with d as (delete from entries where run_id = r and user_id = me returning *)
      select jsonb_agg(to_jsonb(d)) into copia from d;
      update wipes set entries = coalesce(copia, '{}'::jsonb) where id = pend;   -- {} = no quedaba nada; el ticket se cierra igual
    end if;
  end if;
  return jsonb_build_object('name', t.drop_name, 'note', t.note);
end $$;
revoke all on function public.wipe_spin(text) from public, anon;
grant execute on function public.wipe_spin(text) to authenticated;

-- copia exacta de boss_spins.sql (quita la tirada extra que daba la ruleta de Wipeo antigua)
create or replace function public.rl_tickets()
returns int language sql stable security definer set search_path = public as $$
  select greatest(0, (select coalesce(sum(public.rl_spins(m.title)), 0) from mission_completions c join missions m on m.id = c.mission_id
                       where c.user_id = (select auth.uid()) and c.ticket and c.status = 'approved')::int
                   - (select count(*) from roulette_spins where user_id = (select auth.uid()))::int);
$$;
revoke all on function public.rl_tickets() from public, anon;
grant execute on function public.rl_tickets() to authenticated;

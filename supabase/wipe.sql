-- ============================================================
--  Ruleta de Wipeo. Ejecutar en Supabase → SQL Editor, DESPUÉS de drop_tickets.sql (la versión con la columna `wipe`).
--  Seguro de re-ejecutar y sin borrar datos. OJO: si se vuelve a ejecutar tickets.sql o boss_spins.sql, ejecutar este otra vez
--  (restauran un rl_tickets sin las tiradas de «Favor al rival»).
--  El sorteo se hace aquí. Límite: el servidor no puede comprobar que haya habido un wipe; por eso 1 giro cada 30 minutos.
-- ============================================================
alter table public.drop_tickets add column if not exists wipe boolean not null default false;

-- sortea y guarda un wipe. Repetir el mismo `cid` devuelve el mismo resultado; con `cid` null solo sirve para saber si existe.
-- En la nota, {n} es el pokemon_id (la app pone el nombre). «Último aliento» queda sin used_at hasta elegir al que revive (drop_use)
drop function if exists public.wipe_save(text, text, text, uuid);
create or replace function public.wipe_spin(cid text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := (select auth.uid()); r uuid; t drop_tickets; v_name text; v_tg uuid; v_note text;
begin
  if me is null then raise exception 'inicia sesión'; end if;
  if cid is null then return null; end if;
  select run_id into r from players where user_id = me order by created_at desc limit 1;
  if r is null then raise exception 'solo jugadores'; end if;
  perform pg_advisory_xact_lock(hashtext(me::text));
  select * into t from drop_tickets d where d.user_id = me and d.client_id = cid and d.wipe;
  if not found then
    if exists (select 1 from drop_tickets d where d.user_id = me and d.wipe and d.obtained_at > now() - interval '30 minutes') then
      raise exception 'solo puedes girar la ruleta de Wipeo una vez cada 30 minutos';
    end if;
    v_name := (array['Borrón y cuenta nueva', 'Peaje', 'Sin mochila', 'Favor al rival', 'Último aliento'])[1 + floor(random() * 5)::int];
    if v_name = 'Favor al rival' then
      select p.user_id, v_name || ' → ' || pr.display_name into v_tg, v_note from players p join profiles pr on pr.id = p.user_id
       where p.run_id = r and p.user_id <> me order by random() limit 1;
    elsif v_name = 'Peaje' then
      select v_name || ': libera {' || e.pokemon_id || '}' || coalesce(' «' || nullif(e.nickname, '') || '»', '') || ' (al azar)' into v_note
        from entries e where e.run_id = r and e.user_id = me and e.status = 'box' order by random() limit 1;
    elsif v_name = 'Último aliento' then
      select v_name || ': libera ' || string_agg('{' || e.pokemon_id || '}' || coalesce(' «' || nullif(e.nickname, '') || '»', ''), ', ') into v_note
        from entries e where e.run_id = r and e.user_id = me and e.status = 'team';
    end if;
    insert into drop_tickets(user_id, client_id, drop_name, status, used_at, target, note, wipe)
    values (me, cid, v_name, 'aplicado', case when v_name <> 'Último aliento' then now() end, v_tg, left(coalesce(v_note, v_name), 500), true)
    returning * into t;
  end if;
  return jsonb_build_object('name', t.drop_name, 'target', t.target, 'note', t.note);
end $$;
revoke all on function public.wipe_spin(text) from public, anon;
grant execute on function public.wipe_spin(text) to authenticated;

-- el de boss_spins.sql más 1 tirada por cada «Favor al rival» recibido
create or replace function public.rl_tickets()
returns int language sql stable security definer set search_path = public as $$
  select greatest(0, (select coalesce(sum(public.rl_spins(m.title)), 0) from mission_completions c join missions m on m.id = c.mission_id
                       where c.user_id = (select auth.uid()) and c.ticket and c.status = 'approved')::int
                   + (select count(*) from drop_tickets where wipe and drop_name = 'Favor al rival' and target = (select auth.uid()))::int
                   - (select count(*) from roulette_spins where user_id = (select auth.uid()))::int);
$$;
revoke all on function public.rl_tickets() from public, anon;
grant execute on function public.rl_tickets() to authenticated;

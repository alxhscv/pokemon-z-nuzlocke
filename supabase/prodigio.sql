-- ============================================================
--  Don Prodigio: intercambios de una sola vez por sitio (regla 17)
--  Ejecutar en Supabase → SQL Editor, DESPUÉS de schema.sql, admin.sql,
--  equipo_extra.sql y shiny.sql. Seguro de re-ejecutar (no borra datos).
-- ============================================================

create table if not exists public.prodigy_trades (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  spot       text not null check (char_length(spot) between 1 and 40),
  created_at timestamptz not null default now(),
  primary key (user_id, spot)
);

-- Migra la versión anterior (solo texto, sin filas). Con filas antiguas los `not null` fallan y no se toca nada.
alter table public.prodigy_trades
  add column if not exists given_id    int   not null,
  add column if not exists received_id int   not null,
  add column if not exists entry_id    uuid  references public.entries(id) on delete set null,
  add column if not exists prev        jsonb not null,
  drop column if exists given,
  drop column if exists received;

-- Lectura para todos; se escribe solo por las RPC de abajo.
alter table public.prodigy_trades enable row level security;
drop policy if exists prodigy_trades_read   on public.prodigy_trades;
drop policy if exists prodigy_trades_insert on public.prodigy_trades;
drop policy if exists prodigy_trades_update on public.prodigy_trades;
drop policy if exists prodigy_trades_delete on public.prodigy_trades;
drop policy if exists prodigy_trades_admin  on public.prodigy_trades;
create policy prodigy_trades_read on public.prodigy_trades for select to authenticated using (true);

revoke all on public.prodigy_trades from anon, authenticated;
grant select on public.prodigy_trades to authenticated;

create or replace function public.prodigy_trade(p_spot text, p_entry uuid, p_pokemon int, p_nickname text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me   uuid := auth.uid();
  nick text := btrim(coalesce(p_nickname, ''));
  e    public.entries%rowtype;
begin
  if p_spot is null or p_spot not in ('r4','profano','r8','leviatan','r12','luminalia-norte','estacion','r16','sanguino',
     'estacion-luminalia','dandelio-1','dandelio-2','dandelio-3','dandelio-4') then raise exception 'sitio no válido'; end if;
  if p_pokemon is null or p_pokemon <= 0 then raise exception 'elige el Pokémon que recibes'; end if;
  if char_length(nick) not between 1 and 20 then raise exception 'el mote es obligatorio (1 a 20 caracteres)'; end if;

  select * into e from public.entries where id = p_entry and user_id = me for update;
  if not found then raise exception 'ese Pokémon no es tuyo o ya no existe'; end if;
  if e.status = 'dead' then raise exception 'no puedes intercambiar un Pokémon muerto'; end if;
  if not public.is_member(e.run_id) then raise exception 'ya no estás en la partida'; end if;

  begin
    insert into public.prodigy_trades (user_id, spot, given_id, received_id, entry_id, prev)
    values (me, p_spot, e.pokemon_id, p_pokemon, e.id, jsonb_build_object(
      'pokemon_id', e.pokemon_id, 'nickname', e.nickname, 'item', e.item,
      'ability', e.ability, 'nature', e.nature, 'shiny', e.shiny));
  exception when unique_violation then
    raise exception 'ya usado: ya has hecho el intercambio de este sitio';
  end;

  update public.entries
     set pokemon_id = p_pokemon, nickname = nick, item = null, ability = null, nature = null,
         shiny = false, updated_at = now()
   where id = e.id;
end $$;

-- true = Pokémon restaurado; false = registro borrado sin restaurar nada. Si el Pokémon recibido ya no existe
-- o está muerto (wipeo) el dueño puede borrar el registro y libera el sitio. Si sigue vivo pero cambió (evolución,
-- otro intercambio) no se toca nada, porque el registro guarda la única copia del anterior; solo el admin puede.
create or replace function public.prodigy_undo(p_user uuid, p_spot text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  t public.prodigy_trades%rowtype;
  restored boolean;
begin
  if p_user is distinct from auth.uid() and not public.is_admin() then raise exception 'solo puedes deshacer tus intercambios'; end if;

  delete from public.prodigy_trades where user_id = p_user and spot = p_spot returning * into t;
  if not found then raise exception 'ese intercambio no existe'; end if;

  update public.entries
     set pokemon_id = (t.prev->>'pokemon_id')::int, nickname = t.prev->>'nickname', item = t.prev->>'item',
         ability = t.prev->>'ability', nature = t.prev->>'nature', shiny = (t.prev->>'shiny')::boolean,
         updated_at = now()
   where id = t.entry_id and user_id = p_user and pokemon_id = t.received_id;
  restored := found;
  if not restored and not public.is_admin()
     and exists (select 1 from public.entries where id = t.entry_id and status <> 'dead') then   -- la excepción deshace el delete
    raise exception 'no se puede deshacer: ese Pokémon ha cambiado (avisa al admin)';
  end if;
  return restored;
end $$;

revoke execute on function public.prodigy_trade(text, uuid, int, text), public.prodigy_undo(uuid, text) from public, anon;
grant execute on function public.prodigy_trade(text, uuid, int, text), public.prodigy_undo(uuid, text) to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.prodigy_trades;
exception when duplicate_object then null; end $$;

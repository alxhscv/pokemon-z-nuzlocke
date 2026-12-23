-- ============================================================
--  Tiradas de la ruleta de boss (norma 22). Ejecutar en Supabase → SQL Editor, DESPUÉS de tickets.sql y missions_bosses.sql.
--  Seguro de re-ejecutar y sin borrar datos. OJO: si se vuelve a ejecutar tickets.sql, ejecutar este otra vez (restaura el rl_tickets antiguo).
-- ============================================================

-- jefes opcionales que no estaban en Misiones. Sus títulos no empiezan por «Derrota a » (con espacio) para que
-- re-ejecutar missions_bosses.sql no los borre.
with src(title, descr) as (values
  ('Derrota al espadachín Espino', 'Jefe opcional · 1 tirada'),
  ('Derrota al Rey de los Acertijos', 'Jefe opcional · 1 tirada'),
  ('Derrota al combate mirror', 'Jefe opcional · 3 tiradas')
), ins as (
  insert into public.missions (title, description)
  select title, descr from src where not exists (select 1 from public.missions m where m.title = src.title)
  returning id
)
insert into public.mission_rewards (mission_id, reward_text, reward_item, reward_coins)
select id, '10 monedas', 'great-ball', 10 from ins
on conflict (mission_id) do nothing;

-- tiradas que da cada misión según su título
create or replace function public.rl_spins(title text)
returns int language sql immutable set search_path = public as $$
  select case
    when title = 'Derrota al combate mirror' then 3
    when title = 'Derrota a Loto · Papa (combate 1)' then 2
    when title ~ 'Regente [0-9]+' then 1
    when title in (
      'Derrota a Merlot · Capitán',
      'Derrota a Lanto · Monsieur (combate 1)',
      'Derrota a Lanto · Monsieur (combate 2)',
      'Derrota a Genos · Alquimista Azoth',
      'Derrota a Áster Zephir · Rey',
      'Derrota a Crisanto · Capitán (combate 5)',
      'Derrota a AZ · Hombre Errante',
      'Derrota a Primula y Tornasola · Antiguas Reinas',
      'Derrota a Mirra · Heraldo del Oro (combate 4)',
      'Derrota a Malvo · Rey Sombrío (combate 1)',
      'Derrota a Malvo · Rey Sombrío (combate 2)',
      'Derrota a Alca · Entrenadora (combate final)',
      'Derrota al espadachín Espino',
      'Derrota al Rey de los Acertijos'
    ) then 1
    else 0
  end;
$$;
revoke all on function public.rl_spins(text) from public, anon, authenticated;

create or replace function public.rl_tickets()
returns int language sql stable security definer set search_path = public as $$
  select greatest(0, (select coalesce(sum(public.rl_spins(m.title)), 0) from mission_completions c join missions m on m.id = c.mission_id
                       where c.user_id = (select auth.uid()) and c.ticket and c.status = 'approved')::int
                   - (select count(*) from roulette_spins where user_id = (select auth.uid()))::int);
$$;
revoke all on function public.rl_tickets() from public, anon;
grant execute on function public.rl_tickets() to authenticated;

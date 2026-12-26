-- ============================================================
--  Checkpoints (5), según el documento UPDATE. Son misiones: se piden y los aceptan 2 jugadores o el admin. Sin premio.
--  Ejecutar DESPUÉS de medallas_voto.sql (que evita que den ticket de ruleta) y de missions_bosses.sql
--  (si se re-ejecuta missions_bosses.sql, ejecutar este otra vez para recolocarlos). Seguro de re-ejecutar.
-- ============================================================
with cp(title, descr, anchor, lado) as (values
  ('Checkpoint 1', 'Inicio del juego.', 'Derrota a Crisanto · Rival (combate 1)', -1),
  ('Checkpoint 2', 'Al vencer a F3, el tercer Regente. Si wipeas, vuelves aquí.', 'Derrota a F3 · Regente 3', 1),
  ('Checkpoint 3', 'Al entrar en el Acto 2. Toca liga entre jugadores. Si wipeas, vuelves aquí.', 'Derrota a Áster y Angeline · Reyes', 1),
  ('Checkpoint 4', 'Al vencer a Cendera, la décima Regente. Si wipeas, vuelves aquí.', 'Derrota a Cendera · Regente 10', 1),
  ('Checkpoint 5', 'Al haber vencido a Arrayan, Siempreviva y Mirra, Heraldo del Oro. Si wipeas, vuelves aquí.', 'Derrota a Mirra · Heraldo del Oro (combate 4)', 1)
), pos as (
  select cp.title, cp.descr, m.created_at + cp.lado * interval '1 microsecond' as at from cp join public.missions m on m.title = cp.anchor
), upd as (
  update public.missions m set description = p.descr, created_at = p.at from pos p where m.title = p.title returning m.title
)
insert into public.missions(title, description, created_at)
select title, descr, at from pos where title not in (select title from upd);

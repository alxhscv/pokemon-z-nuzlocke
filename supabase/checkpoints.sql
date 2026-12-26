-- ============================================================
--  Checkpoints de fin de arco (3). Son misiones: se piden y los aceptan 2 jugadores o el admin. Sin premio.
--  Ejecutar DESPUÉS de medallas_voto.sql (que evita que den ticket de ruleta) y de missions_bosses.sql
--  (si se re-ejecuta missions_bosses.sql, ejecutar este otra vez para recolocarlos). Seguro de re-ejecutar.
-- ============================================================
with cp(title, descr, after_boss) as (values
  ('Checkpoint 1', 'Empieza el Acto 2, tras vencer a Áster y Angeline. Toca liga entre jugadores. Si wipeas, vuelves aquí.', 'Derrota a Áster y Angeline · Reyes'),
  ('Checkpoint 2', 'Empieza el Acto 3, tras la Batalla de Kalos Este. Toca liga entre jugadores. Si wipeas, vuelves aquí.', 'Derrota a Primula y Tornasola · Antiguas Reinas'),
  ('Checkpoint 3', 'Fin del Acto 3, tras el combate final contra Alca. Toca torneo final entre jugadores.', 'Derrota a Alca · Entrenadora (combate final)')
), pos as (
  select cp.title, cp.descr, m.created_at + interval '1 microsecond' as at from cp join public.missions m on m.title = cp.after_boss
), upd as (
  update public.missions m set description = p.descr, created_at = p.at from pos p where m.title = p.title returning m.title
)
insert into public.missions(title, description, created_at)
select title, descr, at from pos where title not in (select title from upd);

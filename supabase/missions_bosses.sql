-- ============================================================
--  Misiones de jefes de Pokémon Z: UNA POR COMBATE, en el orden del PDF «Orden combates importantes» (los que no salen en él, al final).
--  GENERADO por scripts/build_jefes.py (no editar a mano). Ejecutar en Supabase → SQL Editor, DESPUÉS de missions.sql y missions_approval.sql.
--  Seguro de re-ejecutar y sin borrar lo que ya existe: elimina solo las «Derrota a…» que ya no están en la lista y nadie ha completado,
--  inserta las que falten y recoloca todas (también las ya completadas) con created_at, que es lo que ordena la web.
--  Cada una da 10 monedas (se ajusta desde Misiones como admin).
-- ============================================================
with src(ord, title, descr, rtext, ritem, rcoins) as (
  select row_number() over (), * from (values
  ('Derrota a Crisanto · Rival (combate 1)', 'Rival · Nv. 5', '10 monedas', 'premier-ball', 10),
  ('Derrota a Melia · Rival (combate 1)', 'Rival · Nv. 7', '10 monedas', 'premier-ball', 10),
  ('Derrota a Canola · Regente 1', 'Regente · Nv. 15', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Núbila · Alquimista Azoth (combate 1)', 'Alquimista Azoth · Nv. 19', '10 monedas', 'great-ball', 10),
  ('Derrota a Crisanto · Rival (combate 2)', 'Rival · Nv. 20', '10 monedas', 'premier-ball', 10),
  ('Derrota a Melia · Rival (combate 2)', 'Rival · Nv. 22', '10 monedas', 'premier-ball', 10),
  ('Derrota a Hisopo · Regente 2', 'Regente · Nv. 24', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Malvo · Rey Sombrío (combate 1)', 'Rey Sombrío · Nv. 24', '10 monedas', 'great-ball', 10),
  ('Derrota a Mirra · Clérigo (combate 1)', 'Clérigo · Nv. 26', '10 monedas', 'great-ball', 10),
  ('Derrota a Merlot · Capitán', 'Capitán · Nv. 29', '10 monedas', 'great-ball', 10),
  ('Derrota a Wolfram · Alquimista Azoth (combate 1)', 'Alquimista Azoth · Nv. 33', '10 monedas', 'great-ball', 10),
  ('Derrota a F3 · Regente 3', 'Regente · Nv. 34', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Crisanto · Rival (combate 3)', 'Rival · Nv. 36', '10 monedas', 'premier-ball', 10),
  ('Derrota a Núbila · Alquimista Azoth (combate 2)', 'Alquimista Azoth · Nv. 38', '10 monedas', 'great-ball', 10),
  ('Derrota a Lanto · Monsieur (combate 1)', 'Monsieur · Nv. 39', '10 monedas', 'great-ball', 10),
  ('Derrota a Mirra · Clérigo (combate 2)', 'Clérigo · Nv. 41', '10 monedas', 'great-ball', 10),
  ('Derrota a Zafra · Regente 4', 'Regente · Nv. 41', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Melia · Rival (combate 3)', 'Rival · Nv. 42', '10 monedas', 'premier-ball', 10),
  ('Derrota a Alca · Entrenadora (combate 1)', 'Entrenadora · Nv. 100', '10 monedas', 'great-ball', 10),
  ('Derrota a Loto · Regente 5', 'Regente · Nv. 46', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Crisanto · Rival (combate 4)', 'Rival · Nv. 48', '10 monedas', 'premier-ball', 10),
  ('Derrota a Genos · Alquimista Azoth', 'Alquimista Azoth · Nv. 51', '10 monedas', 'great-ball', 10),
  ('Derrota a Wolfram · Alquimista Azoth (combate 2)', 'Alquimista Azoth · Nv. 52', '10 monedas', 'great-ball', 10),
  ('Derrota a Belladona · Regente 6', 'Regente · Nv. 54', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Melia · Rival (combate 4)', 'Rival · Nv. 55', '10 monedas', 'premier-ball', 10),
  ('Derrota a Lanto · Monsieur (combate 2)', 'Monsieur · Nv. 57', '10 monedas', 'great-ball', 10),
  ('Derrota a Tileo · Alto Caballero', 'Alto Caballero · Nv. 58', '10 monedas', 'great-ball', 10),
  ('Derrota a Drácena · Alta Dama', 'Alta Dama · Nv. 58', '10 monedas', 'great-ball', 10),
  ('Derrota a Narciso · Alto Caballero', 'Alto Caballero · Nv. 58', '10 monedas', 'great-ball', 10),
  ('Derrota a Malva · Alta Dama', 'Alta Dama · Nv. 58', '10 monedas', 'great-ball', 10),
  ('Derrota a Áster Zephir · Rey', 'Rey · Nv. 51', '10 monedas', 'great-ball', 10),
  ('Derrota a Áster y Angeline · Reyes', 'Reyes · Nv. 60', '10 monedas', 'great-ball', 10),
  ('Derrota a Cintia · Entrenadora Prodigiosa', 'Entrenadora Prodigiosa · Nv. 60', '10 monedas', 'great-ball', 10),
  ('Derrota a Hibis · Regente 7', 'Regente · Nv. 67', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Crisanto · Capitán (combate 5)', 'Capitán · Nv. 71', '10 monedas', 'premier-ball', 10),
  ('Derrota a Anturia · Regente 8', 'Regente · Nv. 72', '10 monedas', 'ultra-ball', 10),
  ('Derrota a AZ · Hombre Errante', 'Hombre Errante · Nv. 75', '10 monedas', 'great-ball', 10),
  ('Derrota a Melia · Molinera (combate 5)', 'Molinera · Nv. 75', '10 monedas', 'premier-ball', 10),
  ('Derrota a Rupico · Regente 9', 'Regente · Nv. 78', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Cendera · Regente 10', 'Regente · Nv. 82', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Alca · Entrenadora (combate 2)', 'Entrenadora · Nv. 83', '10 monedas', 'great-ball', 10),
  ('Derrota a Primula y Tornasola · Antiguas Reinas', 'Antiguas Reinas · Nv. 85', '10 monedas', 'great-ball', 10),
  ('Derrota a Siempreviva · Regente 11', 'Regente · Nv. 90', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Angeline · Entrenadora', 'Entrenadora · Nv. 90', '10 monedas', 'great-ball', 10),
  ('Derrota a Arrayan · Regente 12', 'Regente · Nv. 90', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Lysson · Jefe Flare', 'Jefe Flare · Nv. 90', '10 monedas', 'great-ball', 10),
  ('Derrota a Mirra · Clérigo (combate 3)', 'Clérigo · Nv. 76', '10 monedas', 'great-ball', 10),
  ('Derrota a Mirra · Heraldo del Oro (combate 4)', 'Heraldo del Oro · Nv. 90', '10 monedas', 'great-ball', 10),
  ('Derrota a Malvo · Rey Sombrío (combate 2)', 'Rey Sombrío · Nv. 95', '10 monedas', 'great-ball', 10),
  ('Derrota a Rosmarino · Campanero', 'Campanero · Nv. 100', '10 monedas', 'great-ball', 10),
  ('Derrota a Tornasola · Reina Eterna', 'Reina Eterna · Nv. 100', '10 monedas', 'master-ball', 10),
  ('Derrota a Aure · Rey Eterno', 'Rey Eterno · Nv. 100', '10 monedas', 'master-ball', 10),
  ('Derrota a Primula · Reina Eterna', 'Reina Eterna · Nv. 100', '10 monedas', 'master-ball', 10),
  ('Derrota a Malvo · Rey Eterno (combate 3)', 'Rey Eterno · Nv. 95', '10 monedas', 'master-ball', 10),
  ('Derrota a Malvo del linaje Rojo', 'Malvo · Nv. 100', '10 monedas', 'master-ball', 10),
  ('Derrota a Alca · Entrenadora (combate 3)', 'Entrenadora · Nv. 100', '10 monedas', 'master-ball', 10),
  ('Derrota a El Arma Definitiva (Alca)', 'Alca · Nv. 100', '10 monedas', 'master-ball', 10),
  ('Derrota a Alca · Entrenadora (combate 4)', 'Entrenadora · Nv. 100', '10 monedas', 'master-ball', 10),
  ('Derrota a Olivier · Profesora (combate 1)', 'Profesora · Nv. 77', '10 monedas', 'great-ball', 10),
  ('Derrota a Ginia · Pintora', 'Pintora · Nv. 79', '10 monedas', 'great-ball', 10),
  ('Derrota a Olivier · Profesora (combate 2)', 'Profesora · Nv. 80', '10 monedas', 'great-ball', 10),
  ('Derrota a Loto · Papa (combate 1)', 'Papa · Nv. 72', '10 monedas', 'great-ball', 10),
  ('Derrota a Olivier · Profesora (combate 3)', 'Profesora · Nv. 87', '10 monedas', 'great-ball', 10),
  ('Derrota a Canola · Regente 1 (revancha)', 'Regente · Nv. 100', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Hisopo · Regente 2 (revancha)', 'Regente · Nv. 100', '10 monedas', 'ultra-ball', 10),
  ('Derrota a F3 · Regente 3 (revancha)', 'Regente · Nv. 100', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Zafra · Regente 4 (revancha)', 'Regente · Nv. 100', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Loto · Regente 5 (revancha)', 'Regente · Nv. 100', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Belladona · Regente 6 (revancha)', 'Regente · Nv. 100', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Hibis · Regente 7 (revancha)', 'Regente · Nv. 100', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Anturia · Regente 8 (revancha)', 'Regente · Nv. 100', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Rupico · Regente 9 (revancha)', 'Regente · Nv. 100', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Cendera · Regente 10 (revancha)', 'Regente · Nv. 100', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Siempreviva · Regente 11 (revancha)', 'Regente · Nv. 100', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Arrayan · Regente 12 (revancha)', 'Regente · Nv. 100', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Volus · Portador (combate 1)', 'Portador · Nv. 100', '10 monedas', 'master-ball', 10),
  ('Derrota a Volus · Portador (combate 2)', 'Portador · Nv. 100', '10 monedas', 'master-ball', 10),
  ('Derrota a Cornelio · Maestro Monje', 'Maestro Monje · Nv. 94', '10 monedas', 'great-ball', 10),
  ('Derrota a Urano · Veterano', 'Veterano · Nv. 85', '10 monedas', 'great-ball', 10),
  ('Derrota a Crisanto · Entrenador (combate 6)', 'Entrenador · Nv. 100', '10 monedas', 'premier-ball', 10),
  ('Derrota a Melia · Entrenadora (combate 6)', 'Entrenadora · Nv. 100', '10 monedas', 'premier-ball', 10),
  ('Derrota a EricLostie · Cuentacuentos', 'Cuentacuentos · Nv. 100', '10 monedas', 'master-ball', 10)
  ) v(title, descr, rtext, ritem, rcoins)
), del as (
  delete from public.missions m where m.title like 'Derrota a %'
    and not exists (select 1 from src where src.title = m.title)
    and not exists (select 1 from public.mission_completions c where c.mission_id = m.id)
), upd as (
  update public.missions m set created_at = now() - interval '1 day' + src.ord * interval '1 second'
  from src where m.title = src.title
), ins as (
  insert into public.missions (title, description, created_at)
  select title, descr, now() - interval '1 day' + ord * interval '1 second' from src
  where not exists (select 1 from public.missions m where m.title = src.title)
  returning id, title
)
insert into public.mission_rewards (mission_id, reward_text, reward_item, reward_coins)
select ins.id, src.rtext, src.ritem, src.rcoins from ins join src using (title)
on conflict (mission_id) do nothing;

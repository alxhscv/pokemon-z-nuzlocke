-- ============================================================
--  Misiones de jefes y minijefes de Pokémon Z (Rivales, Regentes, Villanos, Final, Alto Mando, postgame y Extras).
--  Ejecutar en Supabase → SQL Editor, DESPUÉS de missions.sql y missions_approval.sql. Seguro de re-ejecutar: no duplica por título.
--  Datos de js/combates.js (Fakedex). Cada una da 10 monedas (se ajusta desde Misiones como admin).
-- ============================================================
with src(ord, title, descr, rtext, ritem, rcoins) as (
  select row_number() over (), * from (values
  ('Derrota a Crisanto · Rival', 'Rival. Equipo: Froakie / Chespin / Fennekin y evoluciones; final: Gallade, Wigglytuff, Gogoat, Goodra + inicial', '10 monedas', 'premier-ball', 10),
  ('Derrota a Melia · Rival', 'Rival. Equipo: Flabébé → Floette, Musharna, Eevee + inicial; final: Golurk, Vaporeon, Lucario…', '10 monedas', 'premier-ball', 10),
  ('Derrota a Canola · Regente 1', 'Regente. Equipo: Croagunk, Meditite, Kricketune', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Hisopo · Regente 2', 'Regente. Equipo: Lampent, Misdreavus, Cofagrigus', '10 monedas', 'ultra-ball', 10),
  ('Derrota a F3 · Regente 3', 'Regente. Equipo: Porygon, Porygon2, Porygon-Z, Pincurchin', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Zafra · Regente 4', 'Regente. Equipo: Dachsbun, Alcremie, Vanilluxe, Gourmaus', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Loto · Regente 5', 'Regente. Equipo: Honchkrow, Clawitzer, Whiscash, Wailord', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Belladona · Regente 6', 'Regente. Equipo: Glimmora, Crobat, Scolipede, Tentacruel, Serdupla', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Hibis · Regente 7', 'Regente. Equipo: Sigilyph, Claydol, Starmie, Malamar, Fobeto', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Anturia · Regente 8', 'Regente. Equipo: Ninetales, Chi-Yu, Rapidash, Scovillain, Gothitelle', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Rupico · Regente 9', 'Regente. Equipo: Gigalith, Omastar, Arcanine, Diancie, Constellar', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Cendera · Regente 10', 'Regente. Equipo: Aurorus, Empoleon, Weavile, Baxcalibur, Glastrier, Freyjynx', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Siempreviva · Regente 11', 'Regente. Equipo: Krookodile, Muk, Mandibuzz, Spiritomb, Darkrai, Luvourne', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Arrayan · Regente 12', 'Regente. Equipo: Galvantula, Yanmega, Scolipede, Volcarona, Crustle, Flygon', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Lysson · Jefe Flare', 'Jefe Flare. Equipo: Mienshao, Honchkrow, Zebstrika, Pyroar, Gyarados', '10 monedas', 'great-ball', 10),
  ('Derrota a Volus · Portador', 'Portador. Equipo: Spiritomb, Arcanine, Lucario, Roserade, Togekiss, Garchomp, Giratina', '10 monedas', 'great-ball', 10),
  ('Derrota a Ástor Zephir · Rey', 'Rey. Equipo: Gyarados, Royaleon, Florges', '10 monedas', 'great-ball', 10),
  ('Derrota a Núbila · Wolfram · Genos · Alquimistas Azoth', 'Alquimistas Azoth. Equipo: Bronzor, Ariados, Drapion… (Wolfram y Núbila repiten)', '10 monedas', 'great-ball', 10),
  ('Derrota a Malvo · Rey Sombrío / Eterno', 'Rey Sombrío / Eterno. Equipo: Aggron, Kommo-o, Scizor, Corviknight, Dragonite, Archaludon', '10 monedas', 'great-ball', 10),
  ('Derrota a Mirra · Clériga → Heraldo del Oro', 'Clériga → Heraldo del Oro. Equipo: Salamence, Alakazam, Absol (+ Rotom, Milotic, Raikou)', '10 monedas', 'great-ball', 10),
  ('Derrota a Alca · Entrenadora', 'Entrenadora. Equipo: Darmanitan, Dragalge, Urshifu, Hydreigon, Spectrier, Grimmsnarl', '10 monedas', 'master-ball', 10),
  ('Derrota a El Arma Definitiva (Alca, fase final)', 'Alca, fase final. Equipo: Xerneas, Yveltal, Zygarde, Auretosk', '10 monedas', 'master-ball', 10),
  ('Derrota a Malvo del linaje Rojo', 'Malvo. Equipo: Pikachu, Lapras, Snorlax, Venusaur, Blastoise, Charizard', '10 monedas', 'master-ball', 10),
  ('Derrota a Tileo · Alto Caballero', 'Alto Caballero. Equipo: Turtonator, Sylveon, Cloyster, Bastiodon', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Drácena · Alta Dama', 'Alta Dama. Equipo: Togekiss, Gliscor, Garganacl, Snorlax', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Narciso · Alto Caballero', 'Alto Caballero. Equipo: Zoroark, Clefable, Typhlosion, Gengar', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Malva · Alta Dama', 'Alta Dama. Equipo: Zanghoul, Drapion, Alakazam, Haxorus', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Cintia · Entrenadora Prodigiosa', 'Entrenadora Prodigiosa. Equipo: Spiritomb, Roserade, Lucario, Togekiss, Garchomp', '10 monedas', 'ultra-ball', 10),
  ('Derrota a Tornasola · Reina Eterna', 'Reina Eterna. Equipo: Landorus, Nidoqueen, Ursaluna, Garchomp, Torterra, Marolier', '10 monedas', 'master-ball', 10),
  ('Derrota a Aure · Rey Eterno', 'Rey Eterno. Equipo: Sunflora, Meowscarada, Electrode, Ludicolo, Sceptile, Sudrasil', '10 monedas', 'master-ball', 10),
  ('Derrota a Primula · Reina Eterna', 'Reina Eterna. Equipo: Stoutland, Royaleon, Bewear, Drampa, Ditto, Zanghoul', '10 monedas', 'master-ball', 10),
  ('Derrota a Malvo · Rey Eterno', 'Rey Eterno. Equipo: Aggron, Corviknight, Archaludon', '10 monedas', 'master-ball', 10),
  ('Derrota a Merlot · Capitán', 'Capitán. Equipo: Gogoat, Kingler, Cherrilier', '10 monedas', 'great-ball', 10),
  ('Derrota a Cornelio · Maestro Monje', 'Maestro Monje. Equipo: Hariyama, Blaziken, Lucario', '10 monedas', 'great-ball', 10),
  ('Derrota a AZ · Hombre Errante', 'Hombre Errante. Equipo: Mamoswine, Relicanth, Torkoal, Sigilyph, Golurk, Melmetal', '10 monedas', 'great-ball', 10),
  ('Derrota a Rosmarino · Campanero', 'Campanero. Equipo: Druddigon, Bronzong, Archeops, Latios, Crabominable, Entei', '10 monedas', 'great-ball', 10),
  ('Derrota a EricLostie · Cuentacuentos (el autor)', 'Cuentacuentos (el autor). Equipo: Steelix, Delcatty, Alakazam, Crobat, Milotic, Volcarona', '10 monedas', 'great-ball', 10)
  ) v(title, descr, rtext, ritem, rcoins)
), ins as (
  insert into public.missions (title, description, created_at)
  select title, descr, now() - interval '1 day' + ord * interval '1 second' from src
  where not exists (select 1 from public.missions m where m.title = src.title)
  returning id, title
)
insert into public.mission_rewards (mission_id, reward_text, reward_item, reward_coins)
select ins.id, src.rtext, src.ritem, src.rcoins from ins join src using (title)
on conflict (mission_id) do nothing;

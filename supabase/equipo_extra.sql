-- Objeto, habilidad y naturaleza de cada Pokémon propio (texto libre, opcional). Seguro de re-ejecutar.
alter table public.entries
  add column if not exists item text,
  add column if not exists ability text,
  add column if not exists nature text;

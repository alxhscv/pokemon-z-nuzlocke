-- Pokémon shiny propios: marca en cada captura. Seguro de re-ejecutar.
alter table public.entries add column if not exists shiny boolean not null default false;

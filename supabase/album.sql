-- ============================================================
--  Album de cromos: cada tirada cuesta 10 fichas (wallets.coins) y da un Pokemon al azar (1..1018 = numero de Z, 1019..1043 = especies que Z no tiene, 1044..1274 = formas).
--  Ejecutar en Supabase -> SQL Editor. Re-ejecutable (no borra datos). Requiere gacha_ranking.sql (wallets) y admin.sql (is_admin).
-- ============================================================
--  v2: cromos shiny (shiny_cnt), pity de legendarios (gacha_pity) y mercado entre jugadores (market).

create table if not exists public.album (
  user_id  uuid not null references public.profiles(id) on delete cascade,
  n        int  not null check (n between 1 and 1274),   -- numero de Z (campo n de data/pokemon.json), no el id nacional
  cnt      int  not null default 1,
  first_at timestamptz not null default now(),
  primary key (user_id, n)
);

alter table public.album add column if not exists shiny_cnt int not null default 0;   -- cnt = copias normales, shiny_cnt = copias shiny

alter table public.album enable row level security;

-- cada uno ve solo su album (el admin ve todos)
drop policy if exists album_read on public.album;
create policy album_read on public.album for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

-- solo lectura directa; se escribe unicamente por RPC security definer
revoke all on public.album from anon, authenticated;
grant select on public.album to authenticated;

-- ---------- pity ----------
create table if not exists public.gacha_pity (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  pity    int not null default 0
);
alter table public.gacha_pity enable row level security;
drop policy if exists gacha_pity_read on public.gacha_pity;
create policy gacha_pity_read on public.gacha_pity for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());
revoke all on public.gacha_pity from anon, authenticated;
grant select on public.gacha_pity to authenticated;

-- ---------- funciones internas (solo las llaman otras funciones security definer) ----------
-- suma 1 copia (normal o shiny); devuelve true si esa variante no existia antes
create or replace function public._album_add(uid uuid, k int, sh boolean)
returns boolean language plpgsql security definer set search_path = public as $$
declare c int; s int; prev int; ins int;
begin
  select cnt, shiny_cnt into c, s from album where user_id = uid and n = k for update;
  if not found then
    insert into album(user_id, n, cnt, shiny_cnt) values (uid, k, case when sh then 0 else 1 end, case when sh then 1 else 0 end)
    on conflict (user_id, n) do nothing;
    get diagnostics ins = row_count;
    if ins = 1 then return true; end if;
    select cnt, shiny_cnt into c, s from album where user_id = uid and n = k for update;
  end if;
  prev := case when sh then s else c end;
  update album set cnt = cnt + case when sh then 0 else 1 end, shiny_cnt = shiny_cnt + case when sh then 1 else 0 end
   where user_id = uid and n = k;
  return prev = 0;
end $$;

-- una tirada: aplica pity y shiny y guarda el cromo. Sin cobro (lo hace quien la llama)
create or replace function public._do_pull(uid uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  -- Numeros de Z por tier; generado por scripts/gen-tiers-sql.mjs desde TIERS (js/casino-gacha-logic.js). Comun = todo lo demas.
  t_rar constant int[] := array[4,8,12,16,20,24,28,32,36,40,44,48,52,56,60,64,68,72,76,80,84,88,92,96,100,104,108,112,116,120,124,128,132,136,140,148,152,156,164,168,172,176,180,184,188,192,200,204,208,212,216,220,224,228,232,236,240,252,256,264,268,272,276,280,284,288,292,296,300,304,308,312,316,320,324,328,332,336,340,344,348,352,356,360,364,368,372,388,396,400,404,408,412,416,420,424,428,432,436,440,444,452,456,460,464,472,476,496,504,508,512,516,520,524,528,532,536,540,544,548,552,556,560,564,568,572,576,580,584,588,592,596,600,604,608,612,616,620,624,628,632,636,656,660,664,668,672,676,680,684,688,692,696,700,704,708,712,728,732,736,740,744,748,752,756,760,764,768,772,776,780,796,800,804,816,820,824,828,832,836,840,844,848,852,856,860,864,868,872,876,880,884,892,896,900,903,906,908,915,919,924,928,930,933,935,936,940,945,946,950,958,964,969,978,983,986,991,993,996,1002,1008,1012,1016,1019,1021,1039,1054,1055,1059,1060,1061,1063,1064,1065,1066,1068,1069,1070,1071,1072,1076,1077,1078,1079,1080,1081,1083,1084,1085,1086,1090,1091,1092,1093,1094,1097,1099,1100,1101,1107,1108,1109,1114,1117,1118,1120,1123,1124,1131,1132,1158,1159,1168,1169,1170,1171,1172,1180,1184,1185,1186,1187,1188,1190,1192,1193,1196,1198,1210,1211,1216,1217,1218,1223,1225,1226,1229,1230,1231,1253,1261,1264,1265,1266,1273,1274];
  t_epi constant int[] := array[3,6,9,130,131,143,149,154,157,160,196,197,248,254,257,260,373,376,389,392,395,445,448,468,497,500,503,635,652,655,658,706,724,727,730,784,812,815,818,887,911,914,917,952,1023,1024,1025,1026,1027,1028,1029,1030,1031,1032,1033,1034,1035,1036,1037,1038,1040,1041,1042,1043,1044,1045,1046,1047,1048,1049,1050,1051,1052,1053,1056,1057,1058,1062,1067,1073,1074,1075,1082,1087,1088,1089,1095,1096,1098,1102,1103,1104,1105,1106,1110,1111,1112,1113,1115,1116,1119,1121,1122,1125,1126,1127,1128,1129,1130,1133,1134,1135,1136,1137,1138,1139,1140,1141,1142,1143,1144,1145,1146,1147,1148,1149,1150,1151,1152,1153,1157,1160,1161,1162,1163,1164,1165,1166,1167,1175,1177,1179,1181,1182,1183,1189,1191,1194,1195,1197,1203,1204,1205,1206,1207,1208,1209,1212,1213,1214,1215,1219,1221,1224,1227,1228,1232,1233,1234,1235,1236,1237,1238,1239,1240,1241,1242,1243,1244,1245,1246,1247,1248,1249,1250,1251,1252,1254,1255,1259,1260,1267,1268,1269,1270,1271,1272];
  t_leg constant int[] := array[144,145,146,150,243,244,245,249,250,377,378,379,380,381,382,383,384,480,481,482,483,484,485,486,487,488,638,639,640,641,642,643,644,645,646,716,717,718,785,786,787,788,789,790,791,792,888,889,890,898,1173,1174,1176,1199,1200,1220,1256,1257,1258,1262,1263];
  t_mit constant int[] := array[151,251,385,386,489,490,491,492,493,494,647,648,649,719,720,721,801,802,807,808,809,893,1017,1154,1155,1156,1178,1201,1202,1222];
  t_com int[];
  -- Pesos por tirada (%): Comun 60, Raro 25, Epico 10, Legendario 4, Mitico 1; deben coincidir con TIER_ODDS de js/config.js
  w_mit constant numeric := 1;   -- Mitico: r < 1
  w_leg constant numeric := 5;   -- Legendario: r < 5
  w_epi constant numeric := 15;  -- Epico: r < 15
  w_rar constant numeric := 40;  -- Raro: r < 40; si no, Comun
  pity_leg constant numeric := 80;   -- garantia: % Legendario (resto Mitico); debe coincidir con PITY_SPLIT de js/config.js
  pity_max constant int := 30;      -- debe coincidir con PITY de js/config.js
  shiny_odds constant int := 64;   -- 1 entre N; debe coincidir con SHINY_ODDS de js/config.js
  p int; k int; r numeric; pool int[]; is_leg boolean; forced boolean; sh boolean; fresh boolean; np int;
begin
  insert into gacha_pity(user_id) values (uid) on conflict do nothing;
  select pity into p from gacha_pity where user_id = uid for update;
  r := random() * 100;
  pool := case when r < w_mit then t_mit when r < w_leg then t_leg when r < w_epi then t_epi when r < w_rar then t_rar else null end;
  if pool is null then
    select array_agg(g) into t_com from generate_series(1, 1274) g
     where g <> all(t_rar) and g <> all(t_epi) and g <> all(t_leg) and g <> all(t_mit);
    pool := t_com;
  end if;
  is_leg := (pool = t_leg or pool = t_mit);
  forced := (p >= pity_max) and not is_leg;   -- tras pity_max tiradas sin Legendario+, la siguiente lo es
  if forced then pool := case when random() * 100 < pity_leg then t_leg else t_mit end; is_leg := true; end if;
  k := pool[1 + floor(random() * array_length(pool, 1))::int];
  np := case when is_leg then 0 else p + 1 end;
  update gacha_pity set pity = np where user_id = uid;
  sh := random() < 1.0 / shiny_odds;
  fresh := _album_add(uid, k, sh);
  return jsonb_build_object('n', k, 'shiny', sh, 'is_new', fresh, 'forced', forced, 'pity', np);
end $$;

revoke all on function public._album_add(uuid, int, boolean) from public, anon, authenticated;
revoke all on function public._do_pull(uuid) from public, anon, authenticated;

-- ---------- tiradas ----------
create or replace function public.album_pull()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := (select auth.uid());
  cost constant int := 10;   -- debe coincidir con ALBUM_COST de js/config.js
  bal int; r jsonb;
begin
  if uid is null or not exists (select 1 from players where user_id = uid) then raise exception 'solo los jugadores pueden tirar'; end if;
  insert into wallets(user_id) values (uid) on conflict do nothing;
  select coins into bal from wallets where user_id = uid for update;
  if bal < cost then raise exception 'fichas insuficientes'; end if;
  update wallets set coins = coins - cost where user_id = uid returning coins into bal;
  r := _do_pull(uid);
  return r || jsonb_build_object('coins', bal);
end $$;

revoke all on function public.album_pull() from public, anon;
grant execute on function public.album_pull() to authenticated;

create or replace function public.album_pull10()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := (select auth.uid());
  cost constant int := 100;   -- 10 tiradas x 10; debe coincidir con ALBUM_COST10 de js/config.js
  bal int; r jsonb; items jsonb := '[]'::jsonb;
begin
  if uid is null or not exists (select 1 from players where user_id = uid) then raise exception 'solo los jugadores pueden tirar'; end if;
  insert into wallets(user_id) values (uid) on conflict do nothing;
  select coins into bal from wallets where user_id = uid for update;
  if bal < cost then raise exception 'fichas insuficientes'; end if;
  update wallets set coins = coins - cost where user_id = uid returning coins into bal;
  for i in 1..10 loop
    r := _do_pull(uid);
    items := items || (r - 'pity');
  end loop;
  return jsonb_build_object('items', items, 'pity', (r->>'pity')::int, 'coins', bal);
end $$;

revoke all on function public.album_pull10() from public, anon;
grant execute on function public.album_pull10() to authenticated;

-- ---------- mercado ----------
create table if not exists public.market (
  id         bigint generated always as identity primary key,
  seller_id  uuid not null references public.profiles(id) on delete cascade,
  n          int  not null check (n between 1 and 1274),
  shiny      boolean not null,
  price      int  not null check (price between 1 and 100000),   -- debe coincidir con MARKET_MAX_PRICE de js/config.js
  status     text not null default 'active' check (status in ('active','sold','cancelled')),
  buyer_id   uuid,
  created_at timestamptz not null default now(),
  closed_at  timestamptz
);
-- tablas ya existentes: ampliar el check de n a 1274 (busca el constraint por definicion, no por nombre; no toca filas)
do $$ declare c record; begin
  for c in select conrelid::regclass t, conname from pg_constraint
           where contype = 'c' and conrelid in ('public.album'::regclass, 'public.market'::regclass)
             and pg_get_constraintdef(oid) like '%n >= 1%' and pg_get_constraintdef(oid) like '%n <= %'
  loop execute format('alter table %s drop constraint %I', c.t, c.conname); end loop;
  alter table public.album  add constraint album_n_check  check (n between 1 and 1274);
  alter table public.market add constraint market_n_check check (n between 1 and 1274);
end $$;

create index if not exists market_active_idx on public.market (created_at desc) where status = 'active';
create index if not exists market_seller_idx on public.market (seller_id) where status = 'active';

alter table public.market enable row level security;
drop policy if exists market_read on public.market;
create policy market_read on public.market for select to authenticated using (status = 'active' or seller_id = (select auth.uid()) or buyer_id = (select auth.uid()) or public.is_admin());
revoke all on public.market from anon, authenticated;
grant select on public.market to authenticated;

-- pone en venta 1 copia repetida (queda en deposito dentro del anuncio)
create or replace function public.market_list(p_n int, p_shiny boolean, p_price int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := (select auth.uid());
  max_listings constant int := 20;   -- debe coincidir con MARKET_MAX_LISTINGS de js/config.js
  c int; s int; have int; nid bigint;
begin
  if uid is null or not exists (select 1 from players where user_id = uid) then raise exception 'solo los jugadores pueden vender'; end if;
  if p_n is null or p_n not between 1 and 1274 or p_shiny is null or p_price is null or p_price not between 1 and 100000 then raise exception 'datos no validos'; end if;
  perform pg_advisory_xact_lock(hashtext('market_list:' || uid::text));
  if (select count(*) from market where seller_id = uid and status = 'active') >= max_listings then raise exception 'maximo de anuncios'; end if;
  select cnt, shiny_cnt into c, s from album where user_id = uid and n = p_n for update;
  have := case when p_shiny then coalesce(s, 0) else coalesce(c, 0) end;
  if have < 2 then raise exception 'sin copia repetida'; end if;
  update album set cnt = cnt - case when p_shiny then 0 else 1 end, shiny_cnt = shiny_cnt - case when p_shiny then 1 else 0 end
   where user_id = uid and n = p_n;
  insert into market(seller_id, n, shiny, price) values (uid, p_n, p_shiny, p_price) returning id into nid;
  return jsonb_build_object('id', nid);
end $$;

-- retira un anuncio propio y devuelve la copia
create or replace function public.market_cancel(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := (select auth.uid()); m market%rowtype;
begin
  if uid is null or not exists (select 1 from players where user_id = uid) then raise exception 'solo los jugadores pueden vender'; end if;
  select * into m from market where id = p_id for update;
  if not found or m.status <> 'active' then raise exception 'anuncio no disponible'; end if;
  if m.seller_id <> uid then raise exception 'anuncio ajeno'; end if;
  perform _album_add(uid, m.n, m.shiny);
  update market set status = 'cancelled', closed_at = now() where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- compra: mueve fichas comprador -> vendedor y la copia al comprador
create or replace function public.market_buy(p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := (select auth.uid()); m market%rowtype; bal int; fresh boolean;
begin
  if uid is null or not exists (select 1 from players where user_id = uid) then raise exception 'solo los jugadores pueden comprar'; end if;
  select * into m from market where id = p_id for update;
  if not found or m.status <> 'active' then raise exception 'anuncio no disponible'; end if;
  if m.seller_id = uid then raise exception 'anuncio propio'; end if;
  insert into wallets(user_id) values (uid) on conflict do nothing;
  insert into wallets(user_id) values (m.seller_id) on conflict do nothing;
  perform 1 from wallets where user_id in (uid, m.seller_id) order by user_id for update;   -- orden estable: sin deadlocks
  select coins into bal from wallets where user_id = uid;
  if bal < m.price then raise exception 'fichas insuficientes'; end if;
  update wallets set coins = coins - m.price where user_id = uid returning coins into bal;
  update wallets set coins = coins + m.price where user_id = m.seller_id;
  fresh := _album_add(uid, m.n, m.shiny);
  update market set status = 'sold', buyer_id = uid, closed_at = now() where id = p_id;
  return jsonb_build_object('coins', bal, 'n', m.n, 'shiny', m.shiny, 'is_new', fresh);
end $$;

-- venta rapida: vende p_qty copias repetidas al sistema a precio fijo (siempre queda 1 copia)
create or replace function public.market_quicksell(p_n int, p_shiny boolean, p_qty int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := (select auth.uid());
  -- duplicado de _do_pull (Legendario+); si cambia hay que actualizar ambos
  leg constant int[] := array[144,145,146,150,151,243,244,245,249,250,251,377,378,379,380,381,382,383,384,385,386,480,481,482,483,484,485,486,487,488,489,490,491,492,493,494,638,639,640,641,642,643,644,645,646,647,648,649,716,717,718,719,720,721,785,786,787,788,789,790,791,792,801,802,807,808,809,888,889,890,893,898,1017,1154,1155,1156,1173,1174,1176,1178,1199,1200,1201,1202,1220,1222,1256,1257,1258,1262,1263];
  c int; s int; have int; unit int; gained int; bal int;
begin
  if uid is null or not exists (select 1 from players where user_id = uid) then raise exception 'solo los jugadores pueden vender'; end if;
  if p_n is null or p_n not between 1 and 1274 or p_shiny is null or p_qty is null or p_qty not between 1 and 99 then raise exception 'datos no validos'; end if;
  select cnt, shiny_cnt into c, s from album where user_id = uid and n = p_n for update;
  have := case when p_shiny then coalesce(s, 0) else coalesce(c, 0) end;
  if p_qty > have - 1 then raise exception 'sin copia repetida'; end if;
  -- precios por copia (< coste de tirada 10 en normales no legendarios); deben coincidir con QUICKSELL de js/config.js
  unit := case when p_shiny then (case when p_n = any(leg) then 60 else 30 end) else (case when p_n = any(leg) then 5 else 2 end) end;
  gained := unit * p_qty;
  update album set cnt = cnt - case when p_shiny then 0 else p_qty end, shiny_cnt = shiny_cnt - case when p_shiny then p_qty else 0 end
   where user_id = uid and n = p_n;
  insert into wallets(user_id) values (uid) on conflict do nothing;
  update wallets set coins = coins + gained where user_id = uid returning coins into bal;
  return jsonb_build_object('coins', bal, 'gained', gained, 'sold', p_qty);
end $$;

revoke all on function public.market_quicksell(int, boolean, int) from public, anon;
grant execute on function public.market_quicksell(int, boolean, int) to authenticated;

revoke all on function public.market_list(int, boolean, int) from public, anon;
revoke all on function public.market_cancel(bigint) from public, anon;
revoke all on function public.market_buy(bigint) from public, anon;
grant execute on function public.market_list(int, boolean, int) to authenticated;
grant execute on function public.market_cancel(bigint) to authenticated;
grant execute on function public.market_buy(bigint) to authenticated;

do $$ begin alter publication supabase_realtime add table public.album; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.market; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.gacha_pity; exception when duplicate_object then null; end $$;

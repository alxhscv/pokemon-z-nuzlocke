// Regenera la funcion _do_pull de supabase/album.sql desde TIERS (js/casino-gacha-logic.js) y TIER_ODDS/PITY_SPLIT (js/config.js).
// Uso: node scripts/gen-tiers-sql.mjs   (tras cambiar tiers o pesos; luego aplicar el SQL a mano en Supabase)
import fs from "node:fs";
import { tierOf } from "../js/casino-gacha-logic.js";
import { TIER_ODDS, PITY_SPLIT, PITY, SHINY_ODDS } from "../js/config.js";

// mega/primal/gmax Epico; regional Raro; otra = tier de la base si es Legendario/Mitico, si no Raro
export const formTier = (f) => f.form === "mega" || f.form === "primal" || f.form === "gmax" ? 2 : f.form === "otra" && tierOf(f.base) >= 3 ? tierOf(f.base) : 1;
const formas = () => JSON.parse(fs.readFileSync(new URL("../data/album-formas.json", import.meta.url), "utf8"));
export function build() {
  const mons = JSON.parse(fs.readFileSync(new URL("../data/pokemon.json", import.meta.url), "utf8"));
  const by = [[], [], [], [], []];
  const extraUrl = new URL("../data/album-extra.json", import.meta.url);   // cromos 1019..1043 (especies que Z no tiene)
  if (fs.existsSync(extraUrl)) mons.push(...JSON.parse(fs.readFileSync(extraUrl, "utf8")));
  for (const m of mons) by[tierOf(m.id)].push(m.n);   // tierOf usa id nacional; el SQL usa n de Z
  for (const f of formas()) by[formTier(f)].push(f.n);
  for (const a of by) a.sort((x, y) => x - y);
  return by;
}
export function sqlBlock(by) {
  const arr = (a) => `array[${a.join(",")}]`;
  const cum = TIER_ODDS.map((_, i) => TIER_ODDS.slice(i + 1).reduce((s, x) => s + x, 0)); // cum[i] = % de tiers > i
  return `create or replace function public._do_pull(uid uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  -- Numeros de Z por tier; generado por scripts/gen-tiers-sql.mjs desde TIERS (js/casino-gacha-logic.js). Comun = todo lo demas.
  t_rar constant int[] := ${arr(by[1])};
  t_epi constant int[] := ${arr(by[2])};
  t_leg constant int[] := ${arr(by[3])};
  t_mit constant int[] := ${arr(by[4])};
  t_com int[];
  -- Pesos por tirada (%): Comun ${TIER_ODDS[0]}, Raro ${TIER_ODDS[1]}, Epico ${TIER_ODDS[2]}, Legendario ${TIER_ODDS[3]}, Mitico ${TIER_ODDS[4]}; deben coincidir con TIER_ODDS de js/config.js
  w_mit constant numeric := ${cum[3]};   -- Mitico: r < ${cum[3]}
  w_leg constant numeric := ${cum[2]};   -- Legendario: r < ${cum[2]}
  w_epi constant numeric := ${cum[1]};  -- Epico: r < ${cum[1]}
  w_rar constant numeric := ${cum[0]};  -- Raro: r < ${cum[0]}; si no, Comun
  pity_leg constant numeric := ${PITY_SPLIT[0]};   -- garantia: % Legendario (resto Mitico); debe coincidir con PITY_SPLIT de js/config.js
  pity_max constant int := ${PITY};      -- debe coincidir con PITY de js/config.js
  shiny_odds constant int := ${SHINY_ODDS};   -- 1 entre N; debe coincidir con SHINY_ODDS de js/config.js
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
end $$;`;
}
if (process.argv[1]?.endsWith("gen-tiers-sql.mjs")) {
  const f = new URL("../supabase/album.sql", import.meta.url), src = fs.readFileSync(f, "utf8");
  const a = src.indexOf("create or replace function public._do_pull"), b = src.indexOf("end $$;", a) + 7;
  const blk = sqlBlock(build());
  let out = src.slice(0, a) + blk + src.slice(b);
  const by = build(), leg = [...by[3], ...by[4]].sort((x, y) => x - y);   // mismo leg que _do_pull (pity)
  out = out.replace(/(market_quicksell[\s\S]*?leg constant int\[\] := )array\[[\d,]*\];/, `$1array[${leg.join(",")}];`);
  fs.writeFileSync(f, out);
  // lista estatica de ids de forma por tier en casino-gacha-logic.js
  const g = new URL("../js/casino-gacha-logic.js", import.meta.url), L = fs.readFileSync(g, "utf8");
  const ids = [[], [], [], [], []]; for (const x of formas()) ids[formTier(x)].push(x.id);
  fs.writeFileSync(g, L.replace(/(<generado:formas>[^\n]*\n)[\s\S]*?(\/\/ <\/generado:formas>)/, `$1export const FORM_IDS = ${JSON.stringify(ids)};\n$2`));
  console.log("album.sql y casino-gacha-logic.js actualizados; leg =", leg.length, "tiers", by.map((a) => a.length).join("/"));
}

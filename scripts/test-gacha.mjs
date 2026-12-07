import assert from "node:assert/strict";
import fs from "node:fs";
import { TIERS, tierOf } from "../js/casino-gacha-logic.js";
import { TIER_ODDS, PITY_SPLIT } from "../js/config.js";
import { build, formTier } from "./gen-tiers-sql.mjs";
assert.equal(TIERS.length, 5);
assert.equal(tierOf(150), 3); assert.equal(tierOf(151), 4); assert.equal(tierOf(149), 2);
assert.equal(tierOf(1), 0); assert.equal(tierOf(4), 1);   // 4 no está en ninguna lista y 4%4===0
for (let id = 1; id <= 1025; id++) assert.ok(TIERS[tierOf(id)]);
// pesos
assert.equal(TIER_ODDS.length, 5); assert.equal(TIER_ODDS.reduce((a, b) => a + b, 0), 100);
assert.equal(PITY_SPLIT.reduce((a, b) => a + b, 0), 100);
for (let i = 1; i < 5; i++) assert.ok(TIER_ODDS[i] < TIER_ODDS[i - 1]);   // mas rara = menos probable
// arrays generados vs tierOf, y el SQL de album.sql los contiene
const mons = JSON.parse(fs.readFileSync(new URL("../data/pokemon.json", import.meta.url), "utf8"));
const extra = JSON.parse(fs.readFileSync(new URL("../data/album-extra.json", import.meta.url), "utf8"));
assert.deepEqual(extra.map((m) => m.n), Array.from({ length: 25 }, (_, i) => 1019 + i));
const formas = JSON.parse(fs.readFileSync(new URL("../data/album-formas.json", import.meta.url), "utf8"));
assert.deepEqual(formas.map((m) => m.n), Array.from({ length: 231 }, (_, i) => 1044 + i));
mons.push(...extra, ...formas);   // album = 1274 cromos
const by = build(), sql = fs.readFileSync(new URL("../supabase/album.sql", import.meta.url), "utf8");
assert.equal(by.flat().length, mons.length); assert.equal(new Set(by.flat()).size, mons.length);
by.forEach((a, t) => a.forEach((n) => assert.equal(tierOf(mons.find((m) => m.n === n).id), t)));   // ids de forma incluidos
for (const f of formas) assert.equal(tierOf(f.id), formTier(f));
assert.equal(tierOf(10033), 2); assert.ok(formas.every((f) => f.form !== "regional" || tierOf(f.id) === 1));
for (const [t, name] of [[1, "t_rar"], [2, "t_epi"], [3, "t_leg"], [4, "t_mit"]]) assert.ok(sql.includes(`${name} constant int[] := array[${by[t].join(",")}];`), name);
assert.equal(mons.length, 1274); assert.equal(by[3].length + by[4].length, 91);
const legSql = sql.match(/market_quicksell[\s\S]*?leg constant int\[\] := array\[([\d,]*)\]/)[1];
assert.equal(legSql, [...by[3], ...by[4]].sort((x, y) => x - y).join(","));   // quicksell y pity coinciden
for (const m of extra) assert.equal(tierOf(m.id), m.id >= 984 && m.id !== 1012 && ![948,949,960,961].includes(m.id) ? 2 : m.id % 4 ? 0 : 1);
console.log("ok", by.map((a) => a.length).join("/"));

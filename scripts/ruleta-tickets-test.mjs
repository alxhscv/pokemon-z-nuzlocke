// Caducidad, sorteo y campos de los tickets de la Ruleta Locke. Uso: node scripts/ruleta-tickets-test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expired, spinPool, spinsOf } from "../js/ruleta-locke-rules.js";

const missions = [{ id: "r1", title: "Derrota a Canola · Regente 1" }, { id: "r2", title: "Derrota a Hisopo · Regente 2" }, { id: "b", title: "Derrota a Merlot · Capitán" }, { id: "f", title: "Derrota a Alca · Entrenadora (combate final)" }];
const t = { ts: Date.parse("2026-01-02T00:00:00Z"), target: "v" };
const c = (mission_id, user_id = "u", over) => ({ mission_id, user_id, status: "approved", decided_at: "2026-01-03T00:00:00+00:00", ...over });
const x = (col, list, tk = t) => expired(tk, col, missions, list, "u");

assert.equal(x("azul", [c("r1")]), false, "el regente inmediatamente próximo no caduca");
assert.equal(x("azul", [c("r1"), c("r2")]), true);
assert.equal(x("azul", [c("r1"), c("b")]), false);
assert.equal(x("azul", [c("r1"), c("r2", "u", { decided_at: "2026-01-01T00:00:00Z" })]), false, "aceptada antes del ticket");
assert.equal(x("azul", [c("r1"), c("r2", "u", { status: "pending", decided_at: null })]), false);
assert.equal(x("amarillo", [c("r1", "v"), c("r2", "v")]), true);
assert.equal(x("amarillo", [c("r1"), c("r2")]), false, "cuenta el objetivo, no yo");
assert.equal(x("amarillo", [c("r1", "v"), c("r2", "v")], { ts: t.ts }), false, "sin objetivo no caduca");
assert.equal(x("rojo", [c("r1"), c("r2")]), false);
assert.equal(expired(t, "azul", undefined, undefined, "u"), false, "sin datos no caduca");

const { drops } = JSON.parse(readFileSync(new URL("../data/ruleta-locke.json", import.meta.url))).cats[0];
for (const d of drops) assert.ok(["azul", "amarillo", "rojo"].includes(d.t) && d.exp === undefined, d.n);
assert.equal(drops.filter((d) => d.pk).length, 8);
assert.ok(drops.every((d) => !d.pk || d.t === "amarillo"));

const segs = drops.map((d) => ({ d })), reds = (left, list) => spinPool(segs, left, missions, list, "u").some((s) => s.d.t === "rojo");
assert.equal(reds(0, [c("f")]), false, "última tirada con Alca final: sin rojos");
assert.equal(reds(1, [c("f")]), true, "quedan tiradas anteriores");
assert.equal(reds(0, [c("b"), c("f", "v")]), true);
// spinsOf (cliente) y rl_spins (SQL) dan lo mismo para todos los títulos
const sql = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const body = /function public\.rl_spins[\s\S]*?\$\$([\s\S]*?)\$\$/.exec(sql("../supabase/boss_spins.sql"))[1];
const exact = new Map([...body.matchAll(/when title = '([^']+)' then (\d+)/g)].map((m) => [m[1], +m[2]]));
const [, re, reN] = /when title ~ '([^']+)' then (\d+)/.exec(body);
const [, inList, inN] = /when title in \(([\s\S]*?)\) then (\d+)/.exec(body);
const listed = [...inList.matchAll(/'([^']+)'/g)].map((m) => m[1]);
const rlSpins = (title) => exact.get(title) ?? (new RegExp(re).test(title) ? +reN : listed.includes(title) ? +inN : 0);
const titles = [...JSON.parse(sql("../data/jefes.json")).map((b) => b.k), ...exact.keys(), ...listed];
for (const title of titles) assert.equal(spinsOf(title), rlSpins(title), title);
// drop_tickets.sql: RLS, solo lectura directa y mismo criterio de «Regente» y estados que el cliente
const dt = sql("../supabase/drop_tickets.sql");
assert.match(dt, /enable row level security/);
assert.doesNotMatch(dt, /create policy[^;]*for (insert|update|delete|all)\b|grant (insert|update|delete|all)\b/i);
assert.match(dt, /title ~ 'Regente \[0-9\]'/);
for (const fn of ["drop_save", "drop_use", "drop_discard", "drop_target"]) assert.match(dt, new RegExp(`revoke all on function public\\.${fn}\\(`), fn);
console.log("tickets OK");

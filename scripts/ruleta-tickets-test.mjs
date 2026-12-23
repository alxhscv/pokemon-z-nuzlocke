// Caducidad, sorteo y campos de los tickets de la Ruleta Locke. Uso: node scripts/ruleta-tickets-test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { REGENTES, expired, expiresAt, monPool, sample, specError, spinPool, spinsOf, useNote, wipeTickets } from "../js/ruleta-locke-rules.js";

const jefes = JSON.parse(readFileSync(new URL("../data/jefes.json", import.meta.url))).map((b) => b.k);
const regs = REGENTES.map((n, i) => `Derrota a ${n} · Regente ${i + 1}`);
const OTHER = "Derrota a Loto · Papa (combate 1)";
const missions = [...new Set([...jefes, ...regs, OTHER])].map((title) => ({ id: title, title }));
const c = (title, user_id = "u", day = 1, over) => ({ mission_id: title, user_id, status: "approved", ticket: true, decided_at: `2026-01-${String(day).padStart(2, "0")}T00:00:00+00:00`, ...over });
const t = { id: "t", ts: Date.parse("2026-01-20T00:00:00Z"), target: "v" };
const at = (list, mine = [t]) => expiresAt(t, missions, list, "u", mine);
const x = (col, list, tk = t) => expired(tk, col, missions, list, "u", [tk]);

// cada fila de la tabla: jefe que da el ticket → regente que lo caduca
const TABLE = [
  [["Canola · Regente 1"], "F3"],
  [["Hisopo · Regente 2", "Merlot · Capitán"], "Zafra"],
  [["F3 · Regente 3", "Lanto · Monsieur (combate 1)"], "Loto"],
  [["Zafra · Regente 4"], "Belladona"],
  [["Loto · Regente 5", "Genos · Alquimista Azoth"], "Hibis"],
  [["Belladona · Regente 6", "Áster Zephir · Rey"], "Anturia"],
  [["Hibis · Regente 7", "Crisanto · Capitán (combate 5)"], "Rupico"],
  [["Anturia · Regente 8", "AZ · Hombre Errante"], "Cendera"],
  [["Rupico · Regente 9"], "Siempreviva"],
  [["Cendera · Regente 10", "Primula y Tornasola · Antiguas Reinas"], "Arrayan"],
  [["Siempreviva · Regente 11", "Arrayan · Regente 12", "Canola · Regente 1 (revancha)"], null],
];
for (const [bosses, until] of TABLE) for (const boss of bosses) {
  const title = `Derrota a ${boss}`, n = at([c(title)]);
  assert.ok(missions.some((m) => m.title === title), title);
  assert.equal(REGENTES[n - 1] ?? null, until, boss);
  if (!until) { assert.equal(x("azul", [c(title), c(regs[11])]), false, boss); continue; }
  assert.equal(x("azul", [c(title), c(regs[n - 2])]), false, boss);
  assert.equal(x("azul", [c(title), c(regs[n - 1])]), true, boss);
}
// otros jefes: el regente más alto que tenía al aceptarse esa misión
assert.equal(at([c(regs[3], "u", 1, { ticket: false }), c(OTHER, "u", 2), c(regs[6], "u", 3, { ticket: false })]), 6);
// reparto de tiradas: de la más antigua a la más nueva, repetidas según spinsOf
const two = [c(regs[4], "u", 3), c(OTHER, "u", 2)], early = (id, ts) => ({ id, ts });
assert.equal(at(two, [t, early("a", 1)]), 2);
assert.equal(at(two, [t, early("a", 1), early("b", 2)]), 7);
assert.equal(at(two, null), 7, "sin historial: regente más alto al conseguirlo");
assert.equal(at([c(regs[4], "u", 25)], null), 2, "los posteriores al ticket no cuentan");

const canola = c(regs[0]), f3 = (who) => c(regs[2], who, 2, { ticket: false });
assert.equal(x("azul", [canola, f3("u")]), true);
assert.equal(x("azul", [canola, c(regs[2], "u", 2, { status: "pending", decided_at: null })]), false);
assert.equal(x("azul", [canola, c(`${regs[2]} (revancha)`, "u", 2, { ticket: false })]), false);
assert.equal(x("amarillo", [canola, f3("v")]), true);
assert.equal(x("amarillo", [canola, f3("u")]), false, "cuenta el objetivo, no yo");
assert.equal(x("amarillo", [canola, f3("v")], { id: "t", ts: t.ts }), false, "sin objetivo no caduca");
assert.equal(x("rojo", [canola, f3("u")]), false);
assert.equal(expired(t, "azul", undefined, undefined, "u"), false, "sin datos no caduca");

const [{ drops }, { drops: wipes }] = JSON.parse(readFileSync(new URL("../data/ruleta-locke.json", import.meta.url))).cats;
// pesos por rareza sin cambios al añadir drops, y nombres únicos entre las dos ruletas
for (const [r, total] of [[3, 7.7], [4, 1.9]]) assert.ok(Math.abs(drops.filter((d) => d.r === r).reduce((s, d) => s + d.w, 0) - total) < 0.01, `rareza ${r}`);
assert.equal(new Set([...drops, ...wipes].map((d) => d.n)).size, drops.length + wipes.length);
for (const d of wipes) assert.ok(d.w > 0 && d.t === "rojo" && (!d.pide || specError(d) === null), d.n);
for (const d of drops) assert.ok(["azul", "amarillo", "rojo"].includes(d.t) && d.exp === undefined, d.n);
assert.equal(drops.filter((d) => d.pk).length, 8);
assert.ok(drops.every((d) => !d.pk || d.t === "amarillo"));

// campos que pide cada drop al usarlo
for (const d of drops) assert.equal(specError(d), null, d.n);
assert.ok(specError({ pide: [{ k: "mon", de: "rival", st: ["team"] }] }), "Pokémon del rival sin rival");
const mons = ["team", "box", "dead"].map((status) => ({ id: status, user_id: "u", status }));
assert.deepEqual(monPool({ de: "yo", st: ["team", "box"] }, mons, "u").map((e) => e.id), ["team", "box"]);
assert.equal(monPool({ de: "rival", st: ["team"] }, mons, "u", "v").length, 0);
assert.equal(new Set(sample(mons, 3)).size, 3);
assert.deepEqual(sample([], 1), []);
assert.equal(useNote("Baneo", "Marc", ["Lucario «Luke»"], ""), "Baneo → Marc: Lucario «Luke»");

const FINAL = "Derrota a Alca · Entrenadora (combate final)";
const segs = drops.map((d) => ({ d })), reds = (left, list) => spinPool(segs, left, missions, list, "u").some((s) => s.d.t === "rojo");
assert.equal(reds(0, [c(FINAL)]), false, "última tirada con Alca final: sin rojos");
assert.equal(reds(1, [c(FINAL)]), true, "quedan tiradas anteriores");
assert.equal(reds(0, [c(regs[0]), c(FINAL, "v")]), true);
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
// drop_tickets.sql: RLS y solo lectura directa
const dt = sql("../supabase/drop_tickets.sql");
assert.match(dt, /enable row level security/);
assert.doesNotMatch(dt, /create policy[^;]*for (insert|update|delete|all)\b|grant (insert|update|delete|all)\b/i);
for (const fn of ["drop_save", "drop_use", "drop_discard", "drop_target"]) assert.match(dt, new RegExp(`revoke all on function public\\.${fn}\\(`), fn);
// wipeada.sql: cada giro gasta un ticket ganado al borrar la caja; la copia no se puede leer y no hay escritura directa
const wd = sql("../supabase/wipeada.sql");
// el servidor sortea con los mismos nombres y pesos que el catálogo
const cuts = [...wd.matchAll(/when roll < (\d+) then '([^']+)'/g)].map((m) => [m[2], +m[1]]);
cuts.push([/else '([^']+)' end;/.exec(wd)[1], +/roll := random\(\) \* (\d+);/.exec(wd)[1]]);
assert.deepEqual(Object.fromEntries(cuts.map(([n, top], i) => [n, top - (cuts[i - 1]?.[1] ?? 0)])), Object.fromEntries(wipes.map((d) => [d.n, d.w])));
assert.equal(wipes.length, 7);
assert.match(dt, /where user_id = me and not wipe\)/);
const rlt = (s) => /create or replace function public\.rl_tickets[\s\S]*?\$\$;/.exec(s.replace(/\r/g, ""))[0];
assert.equal(rlt(wd), rlt(sql("../supabase/boss_spins.sql")));
assert.match(wd, /enable row level security/);
assert.match(wd, /grant select \(id, user_id, run_id, created_at\) on public\.wipes/);
assert.doesNotMatch(wd, /create policy[^;]*for (insert|update|delete|all)\b|grant (insert|update|delete|all)\b/i);
assert.doesNotMatch(wd, /interval '30 minutes'/);
assert.match(wd, /where id = pend;/);
assert.match(wd, /delete from entries where run_id = r and user_id = me returning/, "solo borra lo mío");
for (const fn of ["wipeada", "wipe_spin"]) assert.match(wd, new RegExp(`revoke all on function public\\.${fn}\\(`), fn);
const w = (day) => ({ user_id: "u", created_at: `2026-02-0${day}T00:00:00Z` }), spun = (day) => ({ wipe: true, uid: "u", ts: Date.parse(w(day).created_at) });
assert.equal(wipeTickets([], [spun(1)], "u"), 0);
assert.equal(wipeTickets([w(3)], [], "u"), 1);
assert.equal(wipeTickets([w(3)], [spun(4)], "u"), 0);
assert.equal(wipeTickets([w(3)], [spun(1)], "u"), 1, "un giro anterior al sistema de tickets no gasta");
assert.equal(wipeTickets([w(3), w(5)], [spun(4)], "u"), 1);
console.log("tickets OK");

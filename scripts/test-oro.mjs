import assert from "node:assert/strict";
import { parseGold, pushPoint, sanitize, change, minsAgo, MAX_POINTS, perGram, perKg, inRange, RANGES, parseHist, downsample, sliceRange, withLive, fmtAxis, fmtTip } from "../js/oro-logic.js";

const now = Date.parse("2026-01-01T00:00:00Z");
assert.deepEqual(parseGold({ price: 3628.1, updatedAt: "2025-12-31T23:59:00Z" }, now), { t: now - 6e4, p: 3628.1 });
assert.equal(parseGold({ price: 1 }, now).t, now);                       // sin fecha → ahora
assert.equal(parseGold({ price: 1, updatedAt: "2030-01-01T00:00:00Z" }, now).t, now); // futura
for (const bad of [null, undefined, "x", {}, { price: "abc" }, { price: -5 }, { price: 0 }, { price: NaN }, { price: null }, { price: 1e9 }]) assert.equal(parseGold(bad, now), null);

let b = [];
for (let i = 1; i <= MAX_POINTS + 50; i++) b = pushPoint(b, { t: i, p: i });
assert.equal(b.length, MAX_POINTS);
assert.equal(b[0].t, 51);
assert.equal(pushPoint(b, { t: 5, p: 9 }).length, MAX_POINTS);           // anterior: ignorado
assert.equal(pushPoint(b, { t: b.at(-1).t, p: 9 }).at(-1).p, b.at(-1).p); // mismo t: ignorado
assert.equal(pushPoint(null, { t: 1, p: 1 }).length, 1);

assert.deepEqual(sanitize("x"), []);
assert.deepEqual(sanitize([{ t: 2, p: 2 }, { t: 1, p: 1 }, { t: "a", p: 1 }, null, { t: 3, p: -1 }]), [{ t: 1, p: 1 }, { t: 2, p: 2 }]);

assert.deepEqual(change([]), { abs: 0, pct: 0, dir: 0 });
assert.deepEqual(change([{ t: 1, p: 100 }]), { abs: 0, pct: 0, dir: 0 });
const c = change([{ t: 1, p: 100 }, { t: 2, p: 90 }, { t: 3, p: 110 }]);
assert.equal(c.abs, 10); assert.equal(c.pct, 10); assert.equal(c.dir, 1);
assert.equal(change([{ t: 1, p: 100 }, { t: 2, p: 95 }]).dir, -1);

assert.equal(minsAgo(0, 5 * 6e4 + 100), 5);
assert.equal(minsAgo(10, 0), 0);
assert.ok(Math.abs(perGram(3391.97) - 109.05) < 0.01);
assert.ok(Math.abs(perKg(3391.97) - 109054) < 5);
const rb = [{ t: 0, p: 1 }, { t: 50, p: 2 }, { t: 100, p: 3 }];
assert.equal(inRange(rb, 0, 100).length, 3);
assert.equal(inRange(rb, 60, 100).length, 2);
assert.deepEqual(inRange(rb, 1, 1000), [{ t: 100, p: 3 }]);   // nada en rango: último punto
assert.deepEqual(inRange([], 5), []);

// histórico por rangos
assert.deepEqual(parseHist({ prices: [[3, 30], [1, 10], [1, 11], [2, 20], ["x", 1], [4, -1], null, [5]] }), [{ t: 1, p: 10 }, { t: 2, p: 20 }, { t: 3, p: 30 }]);
for (const bad of [null, {}, { prices: "x" }, { prices: [] }, { prices: [[1, 1]] }]) assert.equal(parseHist(bad), null);
const big = Array.from({ length: 1000 }, (_, i) => ({ t: i, p: i + 1 }));
const ds = downsample(big, 300);
assert.equal(ds.length, 300); assert.equal(ds[0].t, 0); assert.equal(ds.at(-1).t, 999);
assert.ok(ds.every((x, i) => !i || x.t > ds[i - 1].t));
assert.equal(downsample(big.slice(0, 10), 300).length, 10);
assert.deepEqual(sliceRange(big, 10).map((x) => x.t), Array.from({ length: 11 }, (_, i) => 989 + i));
assert.equal(sliceRange(big, 0).length, 1000);
assert.deepEqual(sliceRange([], 5), []);
assert.equal(withLive(rb, { t: 200, p: 9 }).length, 4);
assert.equal(withLive(rb, { t: 100, p: 9 }).length, 3);
assert.equal(withLive([], { t: 1, p: 1 }).length, 0);
const ch = change(sliceRange(big, 100));                                  // 900→1000
assert.equal(ch.dir, 1); assert.ok(Math.abs(ch.pct - (100 / 900) * 100) < 1e-9);
assert.deepEqual(RANGES.map((r) => r.id), ["1D", "5D", "1M", "6M", "1A", "live"]);
const t0 = Date.parse("2026-03-05T14:07:00Z");
assert.match(fmtAxis(t0, "1D"), /^\d{2}:\d{2}$/);
assert.match(fmtAxis(t0, "5D"), /\d/); assert.match(fmtAxis(t0, "6M"), /^\p{L}+\.?$/u); assert.match(fmtAxis(t0, "1A"), /26/);
assert.match(fmtTip(t0, "1M"), /\d{2}:\d{2}/); assert.match(fmtTip(t0, "1A"), /2026/);
console.log("test-oro historico OK");

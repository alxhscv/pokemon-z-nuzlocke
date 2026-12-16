import assert from "node:assert/strict";
import { parseGold, pushPoint, sanitize, change, minsAgo, MAX_POINTS, perGram, perKg, inRange } from "../js/oro-logic.js";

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
console.log("test-oro OK");

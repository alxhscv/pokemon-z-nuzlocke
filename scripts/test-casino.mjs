// Pruebas de las reglas puras de Tragaperras, Ruleta, Dados y Minas. Uso: node scripts/test-casino.mjs
import assert from "node:assert/strict";
import { exactRTP } from "../js/casino-slots-rules.js";
import { payout, cover, ORDER } from "../js/casino-ruleta.js";
import { chance, multiplier } from "../js/casino-dados.js";
import { mult, placeMines } from "../js/casino-minas.js";

const { rtp } = exactRTP(); assert.ok(rtp > 0.92 && rtp < 0.98, "RTP tragaperras " + rtp);
assert.equal(ORDER.length, 37); assert.equal(new Set(ORDER).size, 37);
const b = (o) => new Map(Object.entries(o));
assert.equal(payout(b({ "n:17": 10 }), 17), 360); assert.equal(payout(b({ "s:8-9": 10 }), 9), 180);
assert.equal(payout(b({ red: 10, d2: 10, c2: 10 }), 17), 60);   // 17 es negro: gana docena y columna
assert.equal(payout(b({ red: 10 }), 0), 0); assert.equal(payout(b({ d1: 10, c1: 10 }), 1), 60);
// esperanza de cada apuesta sobre los 37 números = 36/37 de la apuesta
for (const k of ["n:5", "s:1-2", "red", "odd", "low", "d3", "c3"]) { let t = 0; for (let n = 0; n < 37; n++) t += payout(b({ [k]: 37 }), n); assert.equal(t, 36 * 37, k); }
assert.equal(cover("c3").nums.length, 12);
assert.ok(Math.abs(chance("over", 7) - 15 / 36) < 1e-9); assert.equal(multiplier("over", 7), 2.32);
assert.ok(Math.abs(chance("over", 7) + chance("under", 7) - 30 / 36) < 1e-9);
assert.equal(mult(3, 0), 1); assert.ok(mult(3, 1) > 1 && mult(3, 22) > mult(3, 21));
const m = placeMines(5); assert.equal(m.size, 5); assert.ok([...m].every((i) => i >= 0 && i < 25));
console.log("casino OK, RTP slots", rtp.toFixed(4));

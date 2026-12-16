import assert from "node:assert/strict";
import { roll, cryptoRoll, cryptoRng } from "../js/destino-logic.js";

assert.equal(roll(() => 0), true);
assert.equal(roll(() => 0.0099), true);
assert.equal(roll(() => 0.01), false);
assert.equal(roll(() => 0.999999), false);
for (let i = 0; i < 1000; i++) { const r = cryptoRng(); assert.ok(r >= 0 && r < 1); }
let hits = 0; const N = 200000;
for (let i = 0; i < N; i++) if (roll()) hits++;
// rechazo: v >= LIM se descarta y se vuelve a tirar; v%100===0 cierra
const real = crypto.getRandomValues; const seq = [4294967295, 4294967200, 300, 7];
crypto.getRandomValues = (a) => { a[0] = seq.shift(); return a; };
assert.equal(cryptoRoll(), true); assert.equal(seq.length, 1);   // 4294967295 y 4294967200 (>= 4294967200) descartados; 300 cierra
assert.equal(cryptoRoll(), false);
crypto.getRandomValues = real;
assert.ok(Math.abs(hits / N - 0.01) < 0.003, `frecuencia ${hits / N}`);
console.log("test-destino OK");

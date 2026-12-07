import assert from "node:assert/strict";
import { GACHA_CFG, TIERS, N, LEG, rollTier, pull, pickId } from "../js/casino-gacha-logic.js";
const lcg = (s) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);   // rng inyectable y repetible
// probabilidades: 40000 tiradas dentro de ±1,2 puntos de cada tier
const cnt = Array(N).fill(0), M = 40000, rng = lcg(12345); for (let i = 0; i < M; i++) cnt[rollTier(rng)]++;
TIERS.forEach((t, i) => assert.ok(Math.abs(cnt[i] / M * 100 - t.p) < 1.2, `prob tier ${i}`));
assert.equal(TIERS.reduce((x, t) => x + t.p, 0), 100);
// bordes
assert.equal(rollTier(() => 0.999999), N - 1); assert.equal(rollTier(() => 0, 2), 2);
// pity de 50: con rng=0 todo sale Común hasta la 51ª, que es Legendario+ y reinicia el contador
assert.equal(GACHA_CFG.pity, 50);
const a = pull(51, 0, () => 0);
assert.ok(a.tiers.slice(0, 50).every((t) => t === 0)); assert.ok(a.tiers[50] >= LEG); assert.equal(a.pity, 0);
assert.equal(pull(1, 49, () => 0).tiers[0], 0);            // con 49 fallos aún no hay garantía
assert.ok(pull(1, 50, () => 0).tiers[0] >= LEG);           // con 50 sí
assert.equal(pull(1, 7, () => 0).pity, 8);                 // un fallo suma 1
// x10 garantiza Raro o superior
assert.ok(pull(10, 0, () => 0).tiers.some((t) => t >= 1));
// pickId devuelve ids del pool de su tier
for (let t = 0; t < N; t++) assert.ok(Number.isInteger(pickId(t, lcg(t + 1))));
assert.ok(TIERS[4].ids.includes(pickId(4, () => 0)));
console.log("ok");

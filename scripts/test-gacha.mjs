import assert from "node:assert/strict";
import { TIERS, tierOf } from "../js/casino-gacha-logic.js";
assert.equal(TIERS.length, 5);
assert.equal(tierOf(150), 3); assert.equal(tierOf(151), 4); assert.equal(tierOf(149), 2);
assert.equal(tierOf(1), 0); assert.equal(tierOf(4), 1);   // 4 no está en ninguna lista y 4%4===0
for (let id = 1; id <= 1018; id++) assert.ok(TIERS[tierOf(id)]);
console.log("ok");

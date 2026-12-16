import assert from "node:assert/strict";
import { TIPOS, mult } from "../js/tipos.js";

assert.equal(TIPOS.length, 18);
assert.equal(mult("agua", ["fuego"]), 2);
assert.equal(mult("electrico", ["tierra"]), 0);
for (const d of ["dragon", "planta", "tierra", "volador"]) assert.equal(mult("hielo", [d]), 2, d);
assert.equal(mult("agua", ["fuego", "roca"]), 4);
assert.equal(mult("fuego", ["agua", "roca"]), 0.25);
assert.equal(mult("hielo", ["dragon", "volador"]), 4);
assert.equal(mult("normal", ["fantasma", "roca"]), 0);
console.log("test-tipos OK");

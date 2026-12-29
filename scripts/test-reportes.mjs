// node scripts/test-reportes.mjs
import assert from "node:assert/strict";
import { estadoVisible } from "../js/reportes-estado.js";

assert.deepEqual(estadoVisible("arreglado", false), { st: "abierto", label: "Abierto" });
assert.equal(estadoVisible("arreglado", true).st, "arreglado");
for (const st of ["abierto", "solucionado", "descartado"])
  for (const staff of [true, false]) assert.equal(estadoVisible(st, staff).st, st);
console.log("reportes: OK");

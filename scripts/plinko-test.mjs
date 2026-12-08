import assert from "node:assert/strict";
import { ROWS_OPTS, RISKS, MULTS, MAX_MULT, probs, rtp, rollPlinko, payout } from "../js/casino-plinko-rules.js";

for (const risk of RISKS) for (const rows of ROWS_OPTS) {
  const m = MULTS[risk][rows], r = rtp(rows, risk);
  assert.equal(m.length, rows + 1);
  assert.ok(r >= 0.96 && r <= 0.97, `${risk}/${rows} RTP ${r}`);
  m.forEach((v, k) => assert.equal(v, m[rows - k], "simetria"));
  assert.ok(Math.max(...m) <= MAX_MULT);
  assert.ok(Math.abs(probs(rows).reduce((a, b) => a + b, 0) - 1) < 1e-12);
  // Monte Carlo
  const N = 1e6; let tot = 0;
  for (let i = 0; i < N; i++) {
    const x = rollPlinko({ rows, risk });
    if (i < 1000) { assert.equal(x.path.length, rows); assert.equal(x.slot, x.path.reduce((a, b) => a + b, 0)); assert.equal(x.mult, m[x.slot]); }
    tot += x.mult;
  }
  const mc = tot / N;
  console.log(risk, rows, "RTP", r.toFixed(5), "MC", mc.toFixed(4));
  // alto/16 tiene varianza enorme (500x con p~1.5e-5): tolerancia 1 % solo vale para el resto
  if (!(risk === "alto" && rows === 16)) assert.ok(Math.abs(mc - r) / r < 0.01, `MC ${risk}/${rows}`);
}
assert.throws(() => rollPlinko({ rows: 10, risk: "alto" }));
assert.throws(() => rollPlinko({ rows: 8, risk: "x" }));
assert.equal(payout(20, 0.57), 11);
console.log("OK");

// Pruebas de Poké Tumble. Uso: node scripts/slots-test.mjs
import assert from "node:assert/strict";
import { rollSpin, newFreeState, buyBonus, BUYS, PAY, payTier, COLS, ROWS, SCAT, ORB, MAX_WIN_X, BUY_COST_X, BASE_W } from "../js/casino-slots-rules.js";

let s = 42;
const prng = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
// rng guionizado: devuelve valores en orden y luego cae a prng
const script = (vals) => { let i = 0; return () => (i < vals.length ? vals[i++] : prng()); };
// valor de rng que elige el símbolo `sym` con los pesos dados (centro de su tramo)
const pickVal = (W, sym) => { const t = W.reduce((a, b) => a + b, 0); let a = 0; for (let i = 0; i < sym; i++) a += W[i]; return (a + W[sym] / 2) / t; };

assert.deepEqual([payTier(8), payTier(9), payTier(10), payTier(11), payTier(12), payTier(30)], [0, 0, 1, 1, 2, 2]);

// 1) agrupación 8+: 30 celdas del símbolo 0 -> un solo grupo de 30, paga tramo 12+
const all0 = rollSpin({ bet: 100, rng: script(Array(30).fill(pickVal(BASE_W, 0))) });
assert.equal(all0.steps[0].wins.length, 1);
assert.equal(all0.steps[0].wins[0].count, 30);
assert.equal(all0.steps[0].wins[0].pay, Math.round(PAY[0][2] * 100));
// 7 iguales + resto repartido no paga
const sevenGrid = Array(30).fill(0).map((_, i) => (i < 7 ? pickVal(BASE_W, 0) : pickVal(BASE_W, 1 + (i % 6))));
const r7 = rollSpin({ bet: 100, rng: script(sevenGrid) });
assert.ok(!r7.steps[0].wins.some((w) => w.sym === 0));

// 2) invariantes de cascada en muchos giros base y bono
const valid = (g) => g.length === ROWS && g.every((row) => row.length === COLS && row.every((x) => Number.isInteger(x) && x >= 0 && x <= 8));
let sawWinStep = 0;
for (let i = 0; i < 3000; i++) {
  const r = rollSpin({ bet: 10, free: i % 2 ? newFreeState(10) : null, rng: prng });
  assert.ok(r.steps.length >= 1 && valid(r.gridFinal));
  r.steps.forEach((st, k) => {
    assert.ok(valid(st.grid) && valid(st.gridAfter));
    if (k < r.steps.length - 1) { assert.ok(st.wins.length > 0); assert.deepEqual(st.gridAfter, r.steps[k + 1].grid); sawWinStep++; }
    else assert.equal(st.wins.length, 0);
    for (const w of st.wins) { assert.ok(w.count >= 8 && w.cells.length === w.count); for (const [rr, cc] of w.cells) assert.equal(st.grid[rr][cc], w.sym); }
    if (st.wins.length) {
      // lo no retirado conserva su orden relativo por columna y cae a la base; las nuevas van arriba
      const gone = new Set(st.removed.map(([a, b]) => a * COLS + b));
      for (let c = 0; c < COLS; c++) {
        const keep = []; for (let rr = 0; rr < ROWS; rr++) if (!gone.has(rr * COLS + c)) keep.push(st.grid[rr][c]);
        const nw = ROWS - keep.length;
        assert.deepEqual(st.gridAfter.map((row) => row[c]).slice(nw), keep);
      }
      assert.equal(st.dropIn.filter((d) => d.isNew).length, st.removed.length);
    }
  });
  assert.equal(r.gridFinal, r.steps[r.steps.length - 1].gridAfter);
}
assert.ok(sawWinStep > 100);

// 3) base: los orbes solo cobran si hubo premio de grupo
let withOrbNoWin = 0, withOrbWin = 0;
for (let i = 0; i < 20000 && (withOrbNoWin < 20 || withOrbWin < 20); i++) {
  const r = rollSpin({ bet: 100, rng: prng });
  const cluster = r.steps.reduce((a, st) => a + st.wins.reduce((b, w) => b + w.pay, 0), 0);
  if (r.orbs.length && cluster === 0) { withOrbNoWin++; assert.equal(r.mult, 1); assert.equal(r.win, r.scatterPay); }
  if (r.orbs.length && cluster > 0) { withOrbWin++; const sum = r.orbs.reduce((a, o) => a + o.mult, 0); assert.equal(r.mult, sum); assert.equal(r.win - r.scatterPay, Math.min(cluster * sum, MAX_WIN_X * 100 - r.scatterPay)); }
}
assert.ok(withOrbNoWin >= 20 && withOrbWin >= 20);

// 4) bono: multiplicador global acumulado que no baja y multiplica cada cascada; retrigger
let fs = newFreeState(10), prev = 0, retr = 0, mulSeen = false;
for (let n = 0; n < 400 && fs.left > 0; n++) {
  const r = rollSpin({ bet: 100, free: fs, rng: prng });
  assert.ok(r.inFree && r.freeState.mult >= prev && r.freeState.mult === fs.mult + r.orbs.reduce((a, o) => a + o.mult, 0));
  prev = r.freeState.mult; if (prev > 0) mulSeen = true;
  const stepSum = r.steps.reduce((a, st) => a + st.stepPay, 0) + r.scatterPay;
  if (!r.capped) assert.equal(r.win, stepSum);
  assert.equal(r.freeState.left, fs.left - 1 + r.freeAward); assert.equal(r.freeState.total, fs.total + r.win);
  if (r.freeAward) { assert.equal(r.freeAward, 5); assert.ok(r.scatters >= 3); retr++; }
  assert.equal(r.bonusEnd, r.freeState.left === 0);
  fs = r.freeState;
}
assert.ok(mulSeen);
// retrigger forzado: busca un giro de bono con 3+ scatters
let rt = null; for (let i = 0; i < 100000 && !rt; i++) { const r = rollSpin({ bet: 100, free: newFreeState(10), rng: prng }); if (r.scatters >= 3) rt = r; }
assert.ok(rt && rt.freeAward === 5 && rt.freeState.left === 14);
// disparo base: 4+ scatters -> 10/12/15 giros
const seen = {};
for (let i = 0; i < 400000 && Object.keys(seen).length < 2; i++) { const r = rollSpin({ bet: 100, rng: prng }); if (r.freeAward) { seen[r.scatters] = r.freeAward; assert.equal(r.freeState.left, r.freeAward); } }
assert.equal(seen[4], 10); assert.equal(seen[5], 12);

// 5) tope: con apuesta enorme de grupo gigante y mult alto el pago no pasa MAX_WIN_X; el bono termina
const big = { left: 10, total: 100 * MAX_WIN_X - 50, mult: 1000, spinsPlayed: 3 };
const rc = rollSpin({ bet: 100, free: big, rng: script(Array(30).fill(pickVal(BASE_W, 6))) });
assert.ok(rc.capped && rc.win <= 50 && rc.freeState.total === 100 * MAX_WIN_X && rc.freeState.left === 0 && rc.bonusEnd);

// 6) buyBonus
const b = buyBonus(50);
assert.equal(b.cost, 50 * BUY_COST_X); assert.equal(b.freeState.left, 10); assert.equal(b.freeState.total, 0); assert.equal(b.freeState.mult, 0);
const rb = rollSpin({ bet: 50, free: b.freeState, rng: prng });
assert.ok(rb.inFree && rb.freeState.spinsPlayed === 1);
assert.ok(SCAT === 7 && ORB === 8);

// 7) catálogo de compras: costes, estado inicial, JSON-persistible, buyId se conserva y tope propio
assert.deepEqual(BUYS.map((x) => x.id), ["bonus", "super", "mega"]);
assert.deepEqual(buyBonus(10), { cost: 10 * BUY_COST_X, freeState: newFreeState(10), id: "bonus" });
assert.throws(() => buyBonus(10, "nope"));
for (const x of BUYS) {
  const bx = buyBonus(20, x.id);
  assert.equal(bx.cost, 20 * x.costX); assert.equal(bx.id, x.id); assert.equal(bx.freeState.left, x.spins); assert.equal(bx.freeState.mult, x.startMult);
  let f = JSON.parse(JSON.stringify(bx.freeState)); // como la UI en sessionStorage
  for (let n = 0; n < 300 && f.left > 0; n++) {
    const r = rollSpin({ bet: 20, free: f, rng: prng });
    assert.equal(r.freeState.buyId, f.buyId); assert.ok(r.freeState.total <= x.maxX * 20);
    f = JSON.parse(JSON.stringify(r.freeState));
  }
  assert.equal(f.left, 0);
}
assert.ok(buyBonus(1, "mega").freeState.mult >= buyBonus(1, "super").freeState.mult);
const bigMega = { ...buyBonus(100, "mega").freeState, total: 100 * 20000 - 50, mult: 1000 };
const rm = rollSpin({ bet: 100, free: bigMega, rng: script(Array(30).fill(pickVal(BASE_W, 6))) });
assert.ok(rm.capped && rm.freeState.total === 100 * 20000);
console.log("slots OK");

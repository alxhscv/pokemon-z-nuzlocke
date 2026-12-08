// Monte Carlo de Poké Tumble: node scripts/slots-sim.mjs [giros=2000000] [compras=200000]
import { rollSpin, buyBonus, BUYS, MAX_WIN_X } from "../js/casino-slots-rules.js";
// xorshift32 rápido y reproducible
let s = 123456789;
const rng = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
const N = +process.argv[2] || 2000000, B = +process.argv[3] || 200000, bet = 100;
const playBonus = (fs, st) => {
  while (fs.left > 0) { const r = rollSpin({ bet, free: fs, rng }); st.freeSpins++; st.casc += r.steps.length; if (r.capped) st.caps++; fs = r.freeState; }
  return fs;
};
let base = 0, bonus = 0, hits = 0, bonuses = 0, maxSpin = 0, maxBonus = 0, casc = 0;
const st = { freeSpins: 0, casc: 0, caps: 0 };
for (let i = 0; i < N; i++) {
  let r = rollSpin({ bet, rng });
  base += r.win; casc += r.steps.length; if (r.win > 0) hits++; maxSpin = Math.max(maxSpin, r.win);
  if (r.freeState) { bonuses++; const fs = playBonus(r.freeState, st); bonus += fs.total; maxBonus = Math.max(maxBonus, fs.total); }
}
const buys = {};
for (const { id, costX } of BUYS) {
  let w = 0, mx = 0, c0 = st.caps;
  for (let i = 0; i < B; i++) { const fs = playBonus(buyBonus(bet, id).freeState, st); w += fs.total; mx = Math.max(mx, fs.total); }
  buys[id] = { costX, RTP: ((w / (B * bet * costX)) * 100).toFixed(2) + " %", media_x: (w / B / bet).toFixed(1), max_x: mx / bet, topados: st.caps - c0 };
}
const f = (x) => (x * 100).toFixed(2) + " %";
console.log({
  giros: N, RTP_total: f((base + bonus) / (N * bet)), RTP_base: f(base / (N * bet)), RTP_bono: f(bonus / (N * bet)),
  hitRate_base: f(hits / N), bono_cada: (N / bonuses).toFixed(0) + " giros", bonos: bonuses,
  media_bono_x: (bonus / bonuses / bet).toFixed(1),
  cascadas_por_giro_base: (casc / N - 1).toFixed(2), maxGiro_x: maxSpin / bet, maxBono_x: maxBonus / bet, tope_x: MAX_WIN_X, topados: st.caps,
  compras: buys,
});

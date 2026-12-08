// Poké Tumble (estilo Gates of Olympus / Sweet Bonanza): reglas puras, sin DOM. Rejilla 6x5, pagos por grupo (scatter pays).
//
// API (todo exportado):
//   COLS=6, ROWS=5, MIN_GROUP=8; SYMS[id] ids 0..6 normales (0-3 bajos, 4-6 altos), SCAT=7 "Poké Ball", ORB=8 "Caramelo multiplicador"
//   PAY[sym] = [x8-9, x10-11, x12+] en x apuesta TOTAL (solo símbolos 0..6); payTier(n) -> 0|1|2
//   SCAT_PAY[n] (4,5,6+) = x apuesta; FREE_AWARD[n] = giros por n scatters al disparar (4:10, 5:12, 6+:15); RETRIGGER_N=3, RETRIGGER_SPINS=5
//   BASE_W / FREE_W = pesos por símbolo [0..8] (la celda se saca al azar con estos pesos); ORB_VALS_BASE / ORB_VALS_FREE = [[mult, peso]...]
//   BUY_COST_X=100 (precio del bonus en x apuesta), BUY_SPINS=10, MAX_WIN_X=5000 (tope por giro base y por bono)
//   newFreeState(n) -> { left, total, mult, spinsPlayed }  total en monedas; mult = suma de orbes del bono (0 hasta el primer orbe;
//        el multiplicador efectivo es max(1, mult)); nunca se reinicia durante el bono
//   BUYS = [{id,name,costX,spins,startMult,orbBoost,minScatterNote}] (bonus|super|mega); freeState de compra (salvo bonus) lleva buyId (string)
//   buyBonus(bet, id="bonus") -> { cost: bet*costX, freeState, id }   entra directo al bono; luego se juega con rollSpin({free})
//   rollSpin({ bet, free=null, rng }) -> {
//     steps: [{ grid, wins:[{sym,cells:[[r,c]],count,pay}], orbs:[{r,c,mult}], scatters:[[r,c]], stepPay,
//               removed:[[r,c]], gridAfter, dropIn:[{r,c,sym,from,isNew,mult?}] }],
//        grid = antes del paso (grid[fila][col], ids); removed = ganadoras + orbes + scatters recogidos (solo si el paso tiene premio);
//        gridAfter = tras caer y rellenar (30 celdas siempre); dropIn = celdas que cambian de sitio o nuevas (from = fila origen,
//        negativa si es nueva, isNew=true; mult = valor si es orbe); stepPay = premio del paso (en bono ya x multiplicador global,
//        en base sin orbes) ; el último paso nunca tiene wins (salvo tope)
//     gridFinal, orbs:[{r,c,mult,step}] (todos los recogidos), scatters (total en la cadena), mult (multiplicador aplicado al giro:
//     base = suma de orbes si hubo premio, si no 1; bono = multiplicador global al final), win (monedas, ya con tope),
//     scatterPay, freeAward, freeState (siguiente; null si no hay bono; con left=0 y bonusEnd si acaba), bonusEnd, inFree, capped }
//   Premios: base = (suma de grupos de toda la cadena) x suma de orbes (solo si algún grupo pagó) + scatterPay. Bono: cada paso
//   paga x multiplicador global (los orbes de ese paso se suman antes de pagarlo). scatterPay nunca se multiplica.
export const SYMS = [
  { id: "zidra", name: "Baya Zidra" }, { id: "meloc", name: "Baya Meloc" }, { id: "safre", name: "Baya Safre" }, { id: "frambu", name: "Baya Frambu" },
  { id: "aranja", name: "Baya Aranja" }, { id: "pomaro", name: "Baya Pomaro" }, { id: "latano", name: "Baya Latano" },
  { id: "ball", name: "Poké Ball (scatter)" }, { id: "orb", name: "Caramelo raro (multiplicador)" },
];
export const COLS = 6, ROWS = 5, MIN_GROUP = 8, SCAT = 7, ORB = 8;
export const PAY = { 0: [.05, .15, .5], 1: [.06, .2, .6], 2: [.08, .25, .8], 3: [.1, .3, 1], 4: [.2, .6, 2], 5: [.4, 1.2, 5], 6: [1, 3, 12] };
export const SCAT_PAY = { 4: 3, 5: 5, 6: 100 };
export const FREE_AWARD = { 4: 10, 5: 12, 6: 15 };
export const RETRIGGER_N = 3, RETRIGGER_SPINS = 5;
export const BUY_COST_X = 100, BUY_SPINS = 10, MAX_WIN_X = 5000;
//             baya gota hoja llama pika gengar dragon ball orbe
export const BASE_W = [8, 8, 8, 8, 7, 6, 5, 0.71, 0.5];
export const FREE_W = [8, 8, 8, 8, 7, 6, 5, 0.8, 3.4];
export const ORB_VALS_BASE = [[2, 40], [3, 25], [4, 15], [5, 10], [6, 7], [8, 5], [10, 4], [12, 3], [15, 2], [20, 1.2], [25, .6], [50, .15], [100, .03]];
export const ORB_VALS_FREE = [[2, 30], [3, 22], [4, 15], [5, 11], [6, 8], [8, 6], [10, 5], [12, 4], [15, 3], [20, 2], [25, 1], [50, .3], [100, .08]];

export const payTier = (n) => (n >= 12 ? 2 : n >= 10 ? 1 : 0);
export const newFreeState = (n) => ({ left: n, total: 0, mult: 0, spinsPlayed: 0 });
// Catálogo de compras. startMult = freeState.mult inicial; orbBoost = factor sobre el peso de orbes de FREE_W (>1 resta rendimiento: los orbes ocupan celdas);
// payBoost = factor sobre los pagos de grupo del bono; maxX = tope del bono en x apuesta (Mega lo sube: su media ya es ~950x).
export const BUYS = [
  { id: "bonus", name: "Bonus", costX: BUY_COST_X, spins: BUY_SPINS, startMult: 0, orbBoost: 1, payBoost: 1, maxX: MAX_WIN_X, minScatterNote: "Entra directo con 10 giros (como 4 scatters)" },
  { id: "super", name: "Super bonus", costX: 300, spins: 10, startMult: 5, orbBoost: 1, payBoost: 2.85, maxX: MAX_WIN_X, minScatterNote: "10 giros, multiplicador inicial x5 y más caramelos" },
  { id: "mega", name: "Mega bonus", costX: 1000, spins: 10, startMult: 15, orbBoost: 1, payBoost: 8.5, maxX: 20000, minScatterNote: "10 giros, multiplicador inicial x15 y muchos caramelos" },
];
// freeState de compra lleva `buyId` (string): la UI debe guardarlo con el resto del freeState (ya viaja en el JSON).
export function buyBonus(bet, id = "bonus") {
  const b = BUYS.find((x) => x.id === id);
  if (!b) throw new Error("buyBonus: id desconocido " + id);
  const freeState = newFreeState(b.spins); freeState.mult = b.startMult; if (id !== "bonus") freeState.buyId = id;
  return { cost: bet * b.costX, freeState, id };
}

const cryptoRng = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
function pick(weights, rng) {
  let t = 0; for (const w of weights) t += w;
  let x = rng() * t;
  for (let i = 0; i < weights.length; i++) { if ((x -= weights[i]) < 0) return i; }
  return 0;
}
const pickOrb = (table, rng) => table[pick(table.map((v) => v[1]), rng)][0];

// un giro completo (base o gratis); la cadena entera se decide aquí, antes de animar
export function rollSpin({ bet, free = null, rng = cryptoRng } = {}) {
  const inFree = !!(free && free.left > 0);
  const bb = inFree && free.buyId ? BUYS.find((x) => x.id === free.buyId) : null; // boost de orbes de la compra (se mantiene si hay retrigger)
  const W = inFree ? (bb && bb.orbBoost !== 1 ? FREE_W.map((w, i) => (i === ORB ? w * bb.orbBoost : w)) : FREE_W) : BASE_W, OT = inFree ? ORB_VALS_FREE : ORB_VALS_BASE;
  const cell = () => { const s = pick(W, rng); return { s, v: s === ORB ? pickOrb(OT, rng) : 0 }; };
  let g = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, cell)); // {s, v}
  let gMult = inFree ? free.mult : 0;
  const steps = [], orbs = [];
  let clusterSum = 0, scatN = 0, orbSum = 0, winSum = 0;
  const pb = bb ? bb.payBoost : 1, cap = (bb ? bb.maxX : MAX_WIN_X) * bet;
  for (let guard = 0; guard < 200; guard++) {
    const idx = steps.length, wins = [], stepOrbs = [], stepScat = [];
    const by = new Map();
    g.forEach((row, r) => row.forEach(({ s, v }, c) => {
      if (s === ORB) { stepOrbs.push({ r, c, mult: v }); orbs.push({ r, c, mult: v, step: idx }); }
      else if (s === SCAT) stepScat.push([r, c]);
      else { if (!by.has(s)) by.set(s, []); by.get(s).push([r, c]); }
    }));
    for (const [sym, cells] of by) if (cells.length >= MIN_GROUP) wins.push({ sym, cells, count: cells.length, pay: Math.round(PAY[sym][payTier(cells.length)] * bet * pb) });
    orbSum += stepOrbs.reduce((a, o) => a + o.mult, 0); scatN += stepScat.length;
    if (inFree) gMult += stepOrbs.reduce((a, o) => a + o.mult, 0);
    const raw = wins.reduce((a, w) => a + w.pay, 0);
    const stepPay = inFree ? raw * Math.max(1, gMult) : raw;
    clusterSum += raw; winSum += stepPay;
    const step = { grid: g.map((row) => row.map((x) => x.s)), wins, orbs: stepOrbs, scatters: stepScat, stepPay, removed: [], gridAfter: null, dropIn: [] };
    steps.push(step);
    if (!wins.length) break;
    // quitar ganadoras + orbes + scatters; caen las de arriba y entran nuevas por arriba
    const gone = new Set();
    for (const w of wins) for (const [r, c] of w.cells) gone.add(r * COLS + c);
    for (const o of stepOrbs) gone.add(o.r * COLS + o.c);
    for (const [r, c] of stepScat) gone.add(r * COLS + c);
    step.removed = [...gone].map((k) => [Math.floor(k / COLS), k % COLS]);
    const ng = Array.from({ length: ROWS }, () => Array(COLS));
    for (let c = 0; c < COLS; c++) {
      const keep = []; // de abajo a arriba
      for (let r = ROWS - 1; r >= 0; r--) if (!gone.has(r * COLS + c)) keep.push({ x: g[r][c], from: r });
      for (let r = ROWS - 1, i = 0; r >= 0; r--, i++) {
        const k = keep[i], isNew = !k, x = k ? k.x : cell(), from = k ? k.from : -(i - keep.length + 1);
        ng[r][c] = x;
        if (isNew || from !== r) step.dropIn.push({ r, c, sym: x.s, from, isNew, ...(x.s === ORB ? { mult: x.v } : {}) });
      }
    }
    step.gridAfter = ng.map((row) => row.map((x) => x.s));
    g = ng;
  }
  const last = steps[steps.length - 1];
  if (!last.gridAfter) last.gridAfter = last.grid.map((row) => row.slice());
  // base: orbes cobran solo si hubo premio de grupo
  const mult = inFree ? Math.max(1, gMult) : (clusterSum > 0 && orbSum > 0 ? orbSum : 1);
  let win = inFree ? winSum : clusterSum * mult;
  const scatterPay = scatN >= 4 ? Math.round(SCAT_PAY[Math.min(6, scatN)] * bet) : 0;
  win += scatterPay;
  let capped = false;
  let fs = inFree ? { ...free, left: free.left - 1, spinsPlayed: free.spinsPlayed + 1, mult: gMult } : null;
  if (inFree) { if (fs.total + win >= cap) { win = Math.max(0, cap - fs.total); capped = true; } } else if (win > cap) { win = cap; capped = true; }
  let freeAward = 0;
  if (inFree) { if (scatN >= RETRIGGER_N) freeAward = RETRIGGER_SPINS; }
  else if (scatN >= 4) freeAward = FREE_AWARD[Math.min(6, scatN)];
  if (inFree) { fs.left += freeAward; fs.total += win; if (capped) fs.left = 0; }
  else if (freeAward) fs = newFreeState(freeAward);
  const bonusEnd = inFree && fs.left <= 0;
  return { steps, gridFinal: last.gridAfter, orbs, scatters: scatN, mult, win, scatterPay, freeAward, freeState: fs, bonusEnd, inFree, capped };
}

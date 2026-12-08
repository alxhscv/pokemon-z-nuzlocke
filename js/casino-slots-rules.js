// Tragaperras: reglas puras (sin DOM). 5 carretes x 3 filas, 10 líneas, comodín y scatter.
export const SYMS = [
  { id: "hoja", name: "Hoja" }, { id: "gota", name: "Gota" }, { id: "llama", name: "Llama" }, { id: "rayo", name: "Rayo" },
  { id: "siete", name: "Siete" }, { id: "pika", name: "Pikachu" }, { id: "wild", name: "Poké Ball (comodín)" }, { id: "star", name: "Estrella (scatter)" },
];
export const WILD = 6, SCAT = 7, LINES_N = 10;
// filas (0 arriba) por carrete de cada línea de pago
export const LINES = [[1,1,1,1,1],[0,0,0,0,0],[2,2,2,2,2],[0,1,2,1,0],[2,1,0,1,2],[0,0,1,2,2],[2,2,1,0,0],[1,0,0,0,1],[1,2,2,2,1],[0,1,1,1,0]];
// multiplicador de la apuesta POR LÍNEA para 3, 4 y 5 iguales
export const PAY = { 0: [5, 20, 75], 1: [6, 26, 100], 2: [8, 36, 150], 3: [13, 65, 260], 4: [26, 130, 520], 5: [40, 200, 1000], 6: [40, 200, 1000] };
export const SCAT_PAY = { 3: 3, 4: 12, 5: 60 };   // multiplicador de la apuesta TOTAL, en cualquier posición
// cintas: cuántas veces aparece cada símbolo en la cinta (todas iguales salvo el comodín, ausente en carretes 1 y 5)
export const COUNTS = [5, 5, 4, 3, 2, 2, 1, 1];
export const STRIP_LEN = COUNTS.reduce((a, b) => a + b, 0);
// orden fijo pero "revuelto" (semilla constante) para que los símbolos iguales no queden juntos
function buildStrip(reel) {
  const bag = [];
  COUNTS.forEach((n, s) => { if (s === WILD && (reel === 0 || reel === 4)) n = 0; for (let i = 0; i < n; i++) bag.push(s); });
  let seed = 7 + reel * 13;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
  return bag;
}
export const STRIPS = [0, 1, 2, 3, 4].map(buildStrip);
// grid[fila][carrete] a partir de la posición de parada (fila superior) de cada carrete
export const gridAt = (stops) => [0, 1, 2].map((r) => stops.map((s, c) => STRIPS[c][(s + r) % STRIPS[c].length]));
// evalúa un tablero: devuelve { win (monedas), lines:[{line,sym,count,cells,pay}], scatter:{n,cells,pay} }
export function evaluate(grid, bet) {
  const per = bet / LINES_N, lines = [];
  LINES.forEach((rows, li) => {
    const seq = rows.map((r, c) => grid[r][c]);
    let base = seq.find((s) => s !== WILD);
    if (base === undefined) base = WILD;
    if (base === SCAT) return;
    let n = 0; while (n < 5 && (seq[n] === base || seq[n] === WILD)) n++;
    if (n >= 3 && PAY[base]) lines.push({ line: li, sym: base, count: n, cells: rows.slice(0, n).map((r, c) => [r, c]), pay: Math.round(PAY[base][n - 3] * per) });
  });
  const sc = []; grid.forEach((row, r) => row.forEach((s, c) => { if (s === SCAT) sc.push([r, c]); }));
  const scatter = sc.length >= 3 ? { n: sc.length, cells: sc, pay: Math.round(SCAT_PAY[Math.min(5, sc.length)] * bet) } : null;
  const win = lines.reduce((a, l) => a + l.pay, 0) + (scatter ? scatter.pay : 0);
  return { win, lines, scatter };
}
// RTP exacto: recorre todas las posiciones de parada (apuesta 100 para que el redondeo sea despreciable)
export function exactRTP() {
  const L = STRIPS.map((s) => s.length); let tot = 0, n = 0, hit = 0;
  for (let a = 0; a < L[0]; a++) for (let b = 0; b < L[1]; b++) for (let c = 0; c < L[2]; c++) for (let d = 0; d < L[3]; d++) for (let e = 0; e < L[4]; e++) {
    const w = evaluate(gridAt([a, b, c, d, e]), 1000).win; tot += w; n++; if (w) hit++;
  }
  return { rtp: tot / n / 1000, hitRate: hit / n };
}

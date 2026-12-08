// Plinko: reglas puras (sin DOM). Bola por `rows` filas de clavijas, 50/50 izq/der -> binomial.
// La UI impone apuesta minima 20 (como Dados/Minas) para que el floor de payout no distorsione el RTP.
export const ROWS_OPTS = [8, 12, 16];
export const RISKS = ["bajo", "medio", "alto"];
// MULTS[risk][rows] -> rows+1 casillas simetricas; RTP exacto 96.2-96.8 % (ver scripts/plinko-test.mjs)
export const MULTS = {
  bajo: {
    8: [5.6, 2.51, 1.27, 0.75, 0.57, 0.75, 1.27, 2.51, 5.6],
    12: [8.4, 4.52, 2.58, 1.57, 1.03, 0.75, 0.63, 0.75, 1.03, 1.57, 2.58, 4.52, 8.4],
    16: [16, 8.88, 5.14, 3.1, 1.97, 1.32, 0.94, 0.72, 0.62, 0.72, 0.94, 1.32, 1.97, 3.1, 5.14, 8.88, 16],
  },
  medio: {
    8: [13, 3.72, 1.29, 0.57, 0.37, 0.57, 1.29, 3.72, 13],
    12: [33, 10.3, 3.85, 1.72, 0.93, 0.61, 0.52, 0.61, 0.93, 1.72, 3.85, 10.3, 33],
    16: [110, 32.4, 11.2, 4.57, 2.19, 1.24, 0.82, 0.64, 0.59, 0.64, 0.82, 1.24, 2.19, 4.57, 11.2, 32.4, 110],
  },
  alto: {
    8: [29, 4.03, 0.99, 0.42, 0.32, 0.42, 0.99, 4.03, 29],
    12: [170, 20, 4.1, 1.38, 0.71, 0.53, 0.49, 0.53, 0.71, 1.38, 4.1, 20, 170],
    16: [500, 57.7, 11.4, 3.56, 1.64, 1.02, 0.8, 0.73, 0.72, 0.73, 0.8, 1.02, 1.64, 3.56, 11.4, 57.7, 500],
  },
};
export const MAX_MULT = 500;

// rng() -> float [0,1). Por defecto crypto (rechazo para evitar sesgo), sin DOM.
const cryptoRng = () => {
  const a = new Uint32Array(2);
  crypto.getRandomValues(a);
  return (a[0] * 2 ** 21 + (a[1] >>> 11)) / 2 ** 53;
};

function check(rows, risk) {
  if (!ROWS_OPTS.includes(rows)) throw new Error("plinko: rows no permitido");
  if (!RISKS.includes(risk)) throw new Error("plinko: riesgo no permitido");
}

// P(k) = C(n,k)/2^n
export function probs(rows) {
  if (!ROWS_OPTS.includes(rows)) throw new Error("plinko: rows no permitido");
  const p = [];
  let c = 1;
  for (let k = 0; k <= rows; k++) { p.push(c / 2 ** rows); c = (c * (rows - k)) / (k + 1); }
  return p;
}

export function rtp(rows, risk) {
  check(rows, risk);
  const m = MULTS[risk][rows];
  return probs(rows).reduce((s, p, k) => s + p * m[k], 0);
}

export function rollPlinko({ rows, risk, rng = cryptoRng } = {}) {
  check(rows, risk);
  const path = [];
  for (let i = 0; i < rows; i++) path.push(rng() < 0.5 ? 0 : 1);
  const slot = path.reduce((a, b) => a + b, 0);
  return { path, slot, mult: MULTS[risk][rows][slot] };
}

export const payout = (bet, mult) => Math.floor(bet * mult);

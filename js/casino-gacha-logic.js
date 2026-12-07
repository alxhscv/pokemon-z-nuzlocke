// Gacha: configuración y lógica pura (sin DOM ni imports) para poder probarla en Node (scripts/test-gacha.mjs).
// ---------- CONFIG (todo lo ajustable vive aquí) ----------
// p = probabilidad en % (suma 100) · charge = ms de carga antes de revelar (la revelación añade el resto) · ids = pool fijo
// Común y Raro no llevan ids: se reparten por tramos entre los Pokémon que no están en los pools especiales.
export const GACHA_CFG = {
  cost1: 100, cost10: 900, pity: 50, histMax: 30,
  tiers: [
    { name: "Común", p: 60, color: "#9aa5b1", charge: 900 },
    { name: "Raro", p: 25, color: "#3b9cff", charge: 1300 },
    { name: "Épico", p: 10, color: "#b05cff", charge: 1800,   // pseudolegendarios + iniciales finales + algunos icónicos
      ids: [149, 248, 373, 376, 445, 635, 706, 784, 887, 998, 3, 6, 9, 154, 157, 160, 254, 257, 260, 392, 395, 389, 497, 500, 503, 652, 655, 658, 724, 727, 730, 812, 815, 818, 908, 911, 914, 130, 143, 131, 448, 468, 197, 196] },
    { name: "Legendario", p: 4, color: "#ffb400", charge: 2400, // legendarios reales
      ids: [144, 145, 146, 150, 243, 244, 245, 249, 250, 377, 378, 379, 380, 381, 382, 383, 384, 480, 481, 482, 483, 484, 485, 486, 487, 488, 638, 639, 640, 641, 642, 643, 644, 645, 646, 716, 717, 718, 785, 786, 787, 788, 789, 790, 791, 792, 888, 889, 890, 898] },
    { name: "Mítico", p: 1, color: "#ff4fd8", charge: 3000,     // singulares y míticos
      ids: [151, 251, 385, 386, 489, 490, 491, 492, 493, 494, 647, 648, 649, 719, 720, 721, 801, 802, 807, 808, 809, 893, 1025] },
  ],
};
const TIERS = GACHA_CFG.tiers, N = TIERS.length, LEG = 3; // LEG = primer tier que reinicia el pity
export { TIERS, N, LEG };

// ---------- lógica pura (sin DOM) ----------
// from = tier mínimo: renormaliza las probabilidades sobre los tiers >= from (pity y garantía del x10)
export function rollTier(rng = Math.random, from = 0) {
  let tot = 0; for (let i = from; i < N; i++) tot += TIERS[i].p;
  let x = rng() * tot;
  for (let i = from; i < N; i++) { x -= TIERS[i].p; if (x < 0) return i; }
  return N - 1;
}
// n tiradas desde un contador de pity; devuelve los tiers y el pity resultante
export function pull(n, pity, rng = Math.random) {
  const tiers = [];
  for (let i = 0; i < n; i++) {
    const t = pity >= GACHA_CFG.pity ? rollTier(rng, LEG) : rollTier(rng);
    pity = t >= LEG ? 0 : pity + 1; tiers.push(t);
  }
  if (n >= 10 && Math.max(...tiers) < 1) {            // x10: al menos un Raro o superior
    const t = rollTier(rng, 1); tiers[n - 1] = t; if (t >= LEG) pity = 0;
  }
  return { tiers, pity };
}
let pools = null;
function buildPools(all) {
  const ids = all?.length ? all : Array.from({ length: 1018 }, (_, i) => i + 1), have = new Set(ids);
  const fixed = TIERS.map((t) => (t.ids || []).filter((i) => have.has(i))), used = new Set(fixed.flat());
  const rest = ids.filter((i) => !used.has(i));
  return fixed.map((f, i) => (f.length ? f : rest.filter((_, k) => (k % 4 === 0) === (i === 1))));
}
// all = ids de Pokémon disponibles (solo se usa la primera vez; si falta, 1…1018)
export function pickId(tier, rng = Math.random, all) {
  pools = pools || buildPools(all);
  const p = pools[tier]; return p[Math.floor(rng() * p.length)];
}

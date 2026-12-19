// Tabla de tipos (gen 6+). Claves = slugs de data/pokemon.json y movimientos.json.
export const TIPOS = ["normal", "fuego", "agua", "electrico", "planta", "hielo", "lucha", "veneno", "tierra", "volador", "psiquico", "bicho", "roca", "fantasma", "dragon", "siniestro", "acero", "hada"];
// atacante → { x2: [...], x05: [...], x0: [...] }
const C = {
  normal: { x05: ["roca", "acero"], x0: ["fantasma"] },
  fuego: { x2: ["planta", "hielo", "bicho", "acero"], x05: ["fuego", "agua", "roca", "dragon"] },
  agua: { x2: ["fuego", "tierra", "roca"], x05: ["agua", "planta", "dragon"] },
  electrico: { x2: ["agua", "volador"], x05: ["electrico", "planta", "dragon"], x0: ["tierra"] },
  planta: { x2: ["agua", "tierra", "roca"], x05: ["fuego", "planta", "veneno", "volador", "bicho", "dragon", "acero"] },
  hielo: { x2: ["planta", "tierra", "volador", "dragon"], x05: ["fuego", "agua", "hielo", "acero"] },
  lucha: { x2: ["normal", "hielo", "roca", "siniestro", "acero"], x05: ["veneno", "volador", "psiquico", "bicho", "hada"], x0: ["fantasma"] },
  veneno: { x2: ["planta", "hada"], x05: ["veneno", "tierra", "roca", "fantasma"], x0: ["acero"] },
  tierra: { x2: ["fuego", "electrico", "veneno", "roca", "acero"], x05: ["planta", "bicho"], x0: ["volador"] },
  volador: { x2: ["planta", "lucha", "bicho"], x05: ["electrico", "roca", "acero"] },
  psiquico: { x2: ["lucha", "veneno"], x05: ["psiquico", "acero"], x0: ["siniestro"] },
  bicho: { x2: ["planta", "psiquico", "siniestro"], x05: ["fuego", "lucha", "veneno", "volador", "fantasma", "acero", "hada"] },
  roca: { x2: ["fuego", "hielo", "volador", "bicho"], x05: ["lucha", "tierra", "acero"] },
  fantasma: { x2: ["psiquico", "fantasma"], x05: ["siniestro"], x0: ["normal"] },
  dragon: { x2: ["dragon"], x05: ["acero"], x0: ["hada"] },
  siniestro: { x2: ["psiquico", "fantasma"], x05: ["lucha", "siniestro", "hada"] },
  acero: { x2: ["hielo", "roca", "hada"], x05: ["fuego", "agua", "electrico", "acero"] },
  hada: { x2: ["lucha", "dragon", "siniestro"], x05: ["fuego", "veneno", "acero"] },
};
const one = (atk, def) => { const c = C[atk]; return !c ? 1 : c.x0?.includes(def) ? 0 : c.x2?.includes(def) ? 2 : c.x05?.includes(def) ? 0.5 : 1; };
// multiplicador de un ataque de tipo `atk` contra un Pokémon con los tipos `defs`
export const mult = (atk, defs) => (defs || []).reduce((m, d) => m * one(atk, d), 1);
// mejor multiplicador que logran unos tipos atacantes (STAB) contra los tipos `defs`
export const best = (atks, defs) => Math.max(0, ...(atks || []).map((a) => mult(a, defs)));
export const fmt = (m) => m === 0 ? "×0" : m === 0.25 ? "×¼" : m === 0.5 ? "×½" : "×" + m;

// Habilidades defensivas: mods = {tipoAtacante: mult} sobre la tabla; filtro = mult solo si el resultado es superefectivo
export const HABILIDADES = [
  { id: "levitacion", nombre: "Levitación", mods: { tierra: 0 } },
  { id: "absorbe-agua", nombre: "Absorbe Agua", mods: { agua: 0 } },
  { id: "pararrayos", nombre: "Pararrayos", mods: { electrico: 0 } },
  { id: "absorbe-elec", nombre: "Absorbe Elec", mods: { electrico: 0 } },
  { id: "electromotor", nombre: "Electromotor", mods: { electrico: 0 } },
  { id: "herbivoro", nombre: "Herbívoro", mods: { planta: 0 } },
  { id: "absorbe-fuego", nombre: "Absorbe Fuego", mods: { fuego: 0 } },
  { id: "piel-seca", nombre: "Piel Seca", mods: { agua: 0, fuego: 1.25 } },
  { id: "grueso", nombre: "Grueso", mods: { fuego: 0.5, hielo: 0.5 } },
  { id: "filtro", nombre: "Filtro", mods: {}, filtro: 0.75 },
  { id: "roca-solida", nombre: "Roca Sólida", mods: {}, filtro: 0.75 },
  { id: "neurofiltro", nombre: "Neurofiltro", mods: {}, filtro: 0.75 },
];
// multiplicador final: tera sustituye los tipos; hab = id de HABILIDADES
export function multEx(atk, defs, { hab, tera } = {}) {
  let m = mult(atk, TIPOS.includes(tera) ? [tera] : defs);
  const h = HABILIDADES.find((x) => x.id === hab);
  if (h) { m *= h.mods[atk] ?? 1; if (h.filtro && m > 1) m *= h.filtro; }
  return m;
}

// Resumen de un equipo (lista de arrays de tipos): por cada tipo atacante, cuántos miembros son débiles / resisten / inmunes
export function cover(team) {
  return TIPOS.map((t) => {
    const ms = team.map((d) => mult(t, d));
    return { t, weak: ms.filter((m) => m > 1).length, resist: ms.filter((m) => m > 0 && m < 1).length, immune: ms.filter((m) => m === 0).length };
  });
}
// tipos que ningún miembro del equipo golpea súper eficaz con sus propios tipos (STAB)
export const blind = (team) => TIPOS.filter((d) => !team.some((tp) => tp.some((a) => one(a, d) > 1)));

// ----- cálculo de daño (gen 6+, naturaleza neutra, 31 IV) -----
export const statHp = (b, lv, ev = 0) => Math.floor(((2 * b + 31 + ev / 4) * lv) / 100) + lv + 10;
export const statOf = (b, lv, ev = 0) => Math.floor(((2 * b + 31 + ev / 4) * lv) / 100) + 5;
// devuelve {min, max, eff, stab} (daño sin crítico ni objetos/habilidades; 16 tiradas 85 %–100 %)
export function damage({ lv, power, atk, def, stab, eff, crit = false }) {
  const base = Math.floor(Math.floor((Math.floor((2 * lv) / 5) + 2) * power * atk / def) / 50) + 2;
  const f = (r) => Math.max(eff ? 1 : 0, Math.floor(Math.floor(base * (crit ? 1.5 : 1) * r / 100) * (stab ? 1.5 : 1) * eff));
  return { min: f(85), max: f(100) };
}

if (typeof process !== "undefined" && process.argv[1]?.endsWith("tipos.js")) {   // autotest: node js/tipos.js
  const a = (c, m) => { if (!c) throw new Error(m); };
  a(mult("agua", ["fuego", "roca"]) === 4, "agua vs fuego/roca"); a(mult("electrico", ["tierra"]) === 0, "inmune");
  a(mult("hada", ["dragon", "siniestro"]) === 4, "hada"); a(cover([["fuego"]]).find((x) => x.t === "agua").weak === 1, "cover");
  const d = damage({ lv: 50, power: 90, atk: 100, def: 100, stab: true, eff: 2 }); a(d.min < d.max && d.max > 0, "damage");
  a(multEx("tierra", ["fuego"], { hab: "levitacion" }) === 0, "levitacion");
  a(multEx("fuego", ["normal"], { hab: "piel-seca" }) === 1.25 && multEx("agua", ["fuego"], { hab: "piel-seca" }) === 0, "piel seca");
  a(multEx("agua", ["fuego"], { hab: "filtro" }) === 1.5 && multEx("agua", ["fuego", "roca"], { hab: "filtro" }) === 3, "filtro");
  a(multEx("hada", ["dragon", "volador"], { tera: "hada" }) === 1 && multEx("hada", ["normal"], { tera: "dragon" }) === 2, "tera");
  a(multEx("hada", ["dragon"], { tera: "xx" }) === 2, "tera invalido");
  a(new Set(HABILIDADES.map((h) => h.id)).size === HABILIDADES.length, "ids");
  console.log("tipos.js OK", d);
}

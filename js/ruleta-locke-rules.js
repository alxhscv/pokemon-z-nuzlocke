// Caducidad de tickets y sorteo de la Ruleta Locke, norma 22 (puro, con prueba en scripts/ruleta-tickets-test.mjs).
const approvedAfter = (missions, completions, uid, re, ts) => {
  const ids = new Set(missions.filter((m) => re.test(m.title)).map((m) => m.id));
  return completions.filter((c) => c.user_id === uid && c.status === "approved" && ids.has(c.mission_id) && Date.parse(c.decided_at) > ts).length;
};

// azul: caduca con 2 regentes propios aceptados tras el ticket; amarillo: con 2 del objetivo. Sin objetivo o sin datos, no caduca.
export function expired(ticket, col, missions = [], completions = [], uid) {
  const who = col === "azul" ? uid : col === "amarillo" ? ticket.target : null;
  return !!who && approvedAfter(missions, completions, who, /Regente \d/, ticket.ts) >= 2;
}

// la tirada del boss final (la última que queda, si Alca final ya está aceptada) no puede dar tickets rojos
export function spinPool(segs, left, missions = [], completions = [], uid) {
  const final = left === 0 && approvedAfter(missions, completions, uid, /Alca .*\(combate final\)/, -Infinity) > 0;
  return final ? segs.filter((s) => s.d.t !== "rojo") : segs;
}

// tiradas de ruleta que da una misión según su título
// shortcut: copia de rl_spins() de supabase/boss_spins.sql; cambiar las dos a la vez (lo comprueba la prueba)
const ONE_SPIN = new Set([
  "Derrota a Merlot · Capitán",
  "Derrota a Lanto · Monsieur (combate 1)",
  "Derrota a Lanto · Monsieur (combate 2)",
  "Derrota a Genos · Alquimista Azoth",
  "Derrota a Áster Zephir · Rey",
  "Derrota a Crisanto · Capitán (combate 5)",
  "Derrota a AZ · Hombre Errante",
  "Derrota a Primula y Tornasola · Antiguas Reinas",
  "Derrota a Mirra · Heraldo del Oro (combate 4)",
  "Derrota a Malvo · Rey Sombrío (combate 1)",
  "Derrota a Malvo · Rey Sombrío (combate 2)",
  "Derrota a Alca · Entrenadora (combate final)",
  "Derrota al espadachín Espino",
  "Derrota al Rey de los Acertijos",
]);
export function spinsOf(title) {
  if (title === "Derrota al combate mirror") return 3;
  if (title === "Derrota a Loto · Papa (combate 1)") return 2;
  return /Regente [0-9]+/.test(title) || ONE_SPIN.has(title) ? 1 : 0;
}

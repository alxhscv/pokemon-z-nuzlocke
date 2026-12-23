// Caducidad de tickets y sorteo de la Ruleta Locke, norma 22 (puro, con prueba en scripts/ruleta-tickets-test.mjs).
const approvedAfter = (missions, completions, uid, re, ts) => {
  const ids = new Set(missions.filter((m) => re.test(m.title)).map((m) => m.id));
  return completions.filter((c) => c.user_id === uid && c.status === "approved" && ids.has(c.mission_id) && Date.parse(c.decided_at) > ts).length;
};

// La caducidad depende del jefe que dio el ticket: si es de nivel N (nº de regente), caduca al vencer al regente N+2.
export const REGENTES = ["Canola", "Hisopo", "F3", "Zafra", "Loto", "Belladona", "Hibis", "Anturia", "Rupico", "Cendera", "Siempreviva", "Arrayan"];
const LEVEL = {
  "Derrota a Merlot · Capitán": 2,
  "Derrota a Lanto · Monsieur (combate 1)": 3,
  "Derrota a Genos · Alquimista Azoth": 5,
  "Derrota a Áster Zephir · Rey": 6,
  "Derrota a Crisanto · Capitán (combate 5)": 7,
  "Derrota a AZ · Hombre Errante": 8,
  "Derrota a Primula y Tornasola · Antiguas Reinas": 10,
};
const regNum = (title) => +(/ · Regente (\d+)$/.exec(title)?.[1] || 0);   // las revanchas no cuentan
// regente más alto que `who` tenía aceptado en el momento `until`
export function beaten(missions, completions, who, until = Infinity) {
  const num = new Map(missions.map((m) => [m.id, regNum(m.title)]));
  return Math.max(0, ...completions.filter((c) => c.user_id === who && c.status === "approved" && Date.parse(c.decided_at) <= until).map((c) => num.get(c.mission_id) || 0));
}

// nº del regente que caduca el ticket (más de 12 = no caduca; null = faltan datos). `mine`: todos los tickets del dueño.
// Las tiradas se gastan de la más antigua a la más nueva: al ticket k-ésimo le toca la k-ésima tirada aceptada.
// shortcut: una tirada pagada sin ticket guardado desplaza el reparto; si importa, guardar la misión en drop_tickets.
// `mine` no incluye filas de wipe.
export function expiresAt(ticket, missions, completions, owner, mine) {
  if (!missions || !completions) return null;
  const title = new Map(missions.map((m) => [m.id, m.title]));
  const spins = completions.filter((c) => c.user_id === owner && c.status === "approved" && c.ticket !== false)
    .flatMap((c) => Array(spinsOf(title.get(c.mission_id) || "")).fill(c))
    .sort((a, b) => Date.parse(a.decided_at) - Date.parse(b.decided_at));
  const c = mine && spins[[...mine].sort((a, b) => a.ts - b.ts).findIndex((t) => t.id === ticket.id)];
  const name = c && title.get(c.mission_id);
  if (name?.endsWith("(revancha)")) return Infinity;
  const level = (name && (regNum(name) || LEVEL[name])) || beaten(missions, completions, owner, c ? Date.parse(c.decided_at) : ticket.ts);
  return level + 2;
}

// azul mira al dueño; amarillo, a su objetivo (sin objetivo no caduca); rojo nunca
export function expired(ticket, col, missions, completions, owner, mine) {
  const who = col === "azul" ? owner : col === "amarillo" ? ticket.target : null;
  const n = who && expiresAt(ticket, missions, completions, owner, mine);
  return !!n && n <= REGENTES.length && beaten(missions, completions, who) >= n;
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

// icono de ticket (dibujo propio; el emoji 🎟 se veía mal)
export const TICKET = `<svg class="tk-ico" viewBox="0 0 32 22" aria-hidden="true"><path d="M3 1h26a2 2 0 012 2v4.5a3.5 3.5 0 000 7V19a2 2 0 01-2 2H3a2 2 0 01-2-2v-4.500a3.500 3.500 0 000-7V3a2 2 0 012-2z" fill="#ffd24a" stroke="#1b1b1b" stroke-width="2"/><path d="M10 3v16" stroke="#1b1b1b" stroke-width="1.6" stroke-dasharray="2.5 2.5"/><path d="M20 5.5l1.7 3.5 3.8.5-2.8 2.7.7 3.800-3.4-1.800-3.4 1.800.7-3.800-2.8-2.700 3.800-.5z" fill="#fff" stroke="#1b1b1b" stroke-width="1.2" stroke-linejoin="round"/></svg>`;

// ---------- campos que pide cada drop al usarlo (`pide` en ruleta-locke.json) ----------
// error del spec de un drop, o null si es válido
export function specError(drop) {
  if (!Array.isArray(drop.pide) || !drop.pide.length) return "sin «pide»";
  let rival = false, mon = false;
  for (const f of drop.pide) {
    if (!["ruta", "rival", "mon", "mov", "obj", "tipo", "texto", "drop", "copia", "superviviente"].includes(f.k)) return `campo desconocido: ${f.k}`;
    if (f.k === "rival") { if (rival) return "rival repetido"; rival = true; }
    if (f.k === "mon") {
      if (!["rival", "yo", "todos"].includes(f.de) || (f.de === "rival" && !rival) || (f.de === "todos" && !f.azar)) return "mon sin dueño";
      if (!f.st?.length || f.st.some((x) => !["team", "box", "dead"].includes(x))) return "estado no válido";
      mon = true;
    }
    if ((f.k === "mov" || f.delMon) && !mon) return `${f.k} sin Pokémon antes`;
    if (f.k === "texto" && !f.l) return "texto sin etiqueta";
  }
  return null;
}
// tickets de Wipeo de `uid`: 1 por WIPEADA menos los giros hechos desde la primera (igual que wipe_spin en wipeada.sql)
export const wipeTickets = (wipes, drops, uid) => {
  const at = wipes.filter((w) => w.user_id === uid).map((w) => Date.parse(w.created_at)), first = Math.min(...at);
  return Math.max(0, at.length - drops.filter((t) => t.wipe && t.uid === uid && t.ts >= first).length);
};
export const monPool = (f, entries, me, rival) => entries.filter((e) => e.user_id === (f.de === "yo" ? me : rival) && f.st.includes(e.status));
// n elementos distintos al azar
export function sample(list, n = 1) {
  const a = [...list];
  return Array.from({ length: Math.min(n, a.length) }, () => a.splice(crypto.getRandomValues(new Uint32Array(1))[0] % a.length, 1)[0]);
}
export const useNote = (name, rival, parts, free) => `${name}${rival ? ` → ${rival}` : ""}${parts.length ? `: ${parts.join(" · ")}` : ""}${free ? ` — ${free}` : ""}`.slice(0, 500);

import { S, db } from "./core.js";
import { ALBUM_COST, ALBUM_COST10, PITY, SHINY_ODDS, MARKET_MAX_PRICE, MARKET_MAX_LISTINGS } from "./config.js";
export { ALBUM_COST, ALBUM_COST10, PITY, SHINY_ODDS, MARKET_MAX_PRICE, MARKET_MAX_LISTINGS };
export { computeRanking } from "./ranking-calc.js";

// las funciones lanzan Error si fallan; no recargan: lo decide la vista
const rpc = async (fn, args) => { const { data, error } = await db.rpc(fn, args); if (error) throw new Error(error.message); return data; };

// TEMPORAL (pruebas): +100 fichas; borrar junto con supabase/fichas_refill.sql
export async function refillFichas() {
  const { data, error } = await db.rpc("fichas_refill");
  if (error) {
    if (/PGRST202|Could not find the function/.test(`${error.code || ""} ${error.message || ""}`)) throw new Error("Falta ejecutar supabase/fichas_refill.sql en Supabase");
    throw new Error(error.message);
  }
  return data;
}

// monedas del Casino para el ranking (saldo ficticio enviado por el cliente)
export async function pushCoins(n) {
  const { error } = await db.rpc("casino_set_coins", { n: Math.round(n) });
  if (error) throw new Error(/PGRST202|Could not find the function/.test(`${error.code || ""} ${error.message || ""}`) ? "Falta ejecutar supabase/casino_coins.sql en Supabase" : error.message);
}
export async function fetchCoins() {
  const { data, error } = await db.from("casino_coins").select("user_id,coins");
  if (error) throw new Error(error.message);
  return data;
}

// llama a una RPC y traduce el error del servidor a un mensaje en español
async function call(fn, args) {
  const { data, error } = await db.rpc(fn, args);
  if (error) {
    const m = `${error.code || ""} ${error.message || ""}`;
    if (/PGRST202|Could not find the function/.test(m)) throw new Error(`Falta ejecutar supabase/${/^bet_/.test(fn) ? "apuestas" : /^trial_/.test(fn) ? "juicios" : "album"}.sql en Supabase`);
    for (const [re, msg] of TRIAL_ERRORS) if (re.test(m)) throw new Error(msg);
    if (/apuestas cerradas/.test(m)) throw new Error("Las apuestas están cerradas");
    if (/evento propio/.test(m)) throw new Error("No puedes apostar en tu propio evento");
    if (/aun no ha cerrado/.test(m)) throw new Error("El evento aún no ha cerrado");
    if (/aun no ha caducado/.test(m)) throw new Error("El evento aún no ha caducado (7 días tras el cierre)");
    if (/evento ajeno/.test(m)) throw new Error("Solo pueden hacerlo el creador, un apostante o el admin");
    if (/evento no disponible/.test(m)) throw new Error("El evento ya no está abierto");
    if (/maximo de eventos abiertos/.test(m)) throw new Error(`Máximo ${BET_MAX_OPEN} eventos abiertos`);
    if (/insuficientes/.test(m)) throw new Error("Fichas insuficientes");
    if (/anuncio no disponible/.test(m)) throw new Error("Ya no está disponible");
    if (/anuncio propio/.test(m)) throw new Error("No puedes comprar tu propio anuncio");
    if (/sin copia repetida/.test(m)) throw new Error("Necesitas una copia repetida para vender");
    if (/maximo de anuncios/.test(m)) throw new Error(`Máximo ${MARKET_MAX_LISTINGS} anuncios activos`);
    throw new Error(error.message);
  }
  return data;
}
const item = (x) => ({ n: x.n, shiny: x.shiny, isNew: x.is_new, forced: x.forced });
export async function pullAlbum() { const d = await call("album_pull"); return { ...item(d), pity: d.pity, coins: d.coins }; }
export async function pullAlbum10() { const d = await call("album_pull10"); return { items: d.items.map(item), pity: d.pity, coins: d.coins }; }
export const marketList = (n, shiny, price) => call("market_list", { p_n: n, p_shiny: shiny, p_price: price });
export const marketQuicksell = (n, shiny, qty) => call("market_quicksell", { p_n: n, p_shiny: shiny, p_qty: qty });
export const marketCancel= (id) => call("market_cancel", { p_id: id });
export async function marketBuy(id) { const d = await call("market_buy", { p_id: id }); return { coins: d.coins, n: d.n, shiny: d.shiny, isNew: d.is_new }; }
export const BET_MAX = 1000, BET_MAX_OPEN = 5;   // deben coincidir con apuestas.sql
export const betCreate = (title, descr, options, closesAt) => call("bet_create", { p_title: title, p_descr: descr || "", p_options: options, p_closes_at: closesAt instanceof Date ? closesAt.toISOString() : closesAt });
export const betPlace = (eventId, optionId, amount) => call("bet_place", { p_event: eventId, p_option: optionId, p_amount: amount });   // → { coins, bet_id }
export const betResolve = (eventId, optionId) => call("bet_resolve", { p_event: eventId, p_option: optionId });
export const betCancel = (eventId) => call("bet_cancel", { p_event: eventId });
export const betRefundStale = (eventId) => call("bet_refund_stale", { p_event: eventId });   // 7 días tras el cierre sin resolver
// ---- Juicios (juicios.sql) ----
export const CHARACTERS = ["phoenix", "maya", "edgeworth", "mia", "franziska", "larry", "godot", "judge", "pearl", "gumshoe", "athena", "apollo", "trucy", "klavier", "vonkarma", "ema", "kay", "iris", "winston", "lotta"];   // = _trial_characters()
export const TRIAL_ROLES = ["juez", "fiscal", "defensa", "testigo", "publico"];
export const TRIAL_KINDS = ["chat", "objection", "holdit", "takethat", "evidence"];   // los que se pueden enviar con trialSay
export const TRIAL_VERDICTS = ["culpable", "inocente", "nulo"];
export const TRIAL_MAX_OBJECTIONS = 3, TRIAL_MAX_PENALTIES = 5, TRIAL_MAX_TRUST = 5, TRIAL_VOTES_NEEDED = 2;
export const TRIAL_CASE_MAX = 800, TRIAL_VERDICT_MAX = 300, TRIAL_MSG_MAX = 280;
const TRIAL_ERRORS = [
  [/solo los jugadores pueden participar/, "Solo los jugadores pueden participar en juicios"],
  [/ya tienes una propuesta pendiente/, "Ya tienes una propuesta pendiente"],
  [/maximo de juicios pendientes/, "Máximo 3 juicios pendientes por jugador"],
  [/juicio propio/, "No puedes votar tu propio juicio"],
  [/ya has votado/, "Ya has votado"],
  [/juicio no aprobado/, "El juicio aún no está aprobado"],
  [/juicio no abierto/, "El juicio no está abierto"],
  [/juicio no disponible/, "El juicio ya no está disponible"],
  [/juicio ajeno/, "Solo el creador o el admin pueden abrirlo"],
  [/ya hay un juicio abierto|trials_one_open/, "Ya hay un juicio abierto"],
  [/personaje ocupado/, "Ese personaje ya está en uso"],
  [/rol ocupado/, "Ese rol ya está ocupado"],
  [/ya tienes rol/, "Ya tienes un rol en este juicio"],
  [/con penalizaciones/, "Con penalizaciones no puedes salir"],
  [/sin rol/, "Necesitas un rol para hacerlo"],
  [/silenciado/, "Estás silenciado hasta el fin del juicio"],
  [/demasiado rapido/, "Más despacio: 1 mensaje por segundo"],
  [/maximo de objeciones/, `Máximo ${3} objeciones por juicio`],
  [/rol no permitido/, "Tu rol no permite esto"],
  [/prueba no valida/, "Elige una prueba de este juicio"],
  [/maximo de pruebas/, "Máximo de pruebas alcanzado"],
  [/objecion ya resuelta/, "Esa objeción ya está resuelta"],
  [/objecion no valida/, "Objeción no válida"],
  [/aun no caducado/, "El juicio aún no ha caducado (6 h desde que se abrió)"],
  [/solo el juez/, "Solo el juez (o el admin) puede hacerlo"],
  [/solo el admin/, "Solo el admin"],
  [/datos no validos/, "Datos no válidos"],
];
export const trialPropose = (title, caseText, defendant, charge) => call("trial_propose", { p_title: title, p_case: caseText || "", p_defendant: defendant, p_charge: charge || "" });   // → { id }
export const trialVote = (trialId, approve) => call("trial_vote", { p_trial: trialId, p_approve: approve });   // → { status }
export const trialAdminForce = (trialId, status) => call("trial_admin_force", { p_trial: trialId, p_status: status });
export const trialOpen = (trialId) => call("trial_open", { p_trial: trialId });
export const trialClaimRole = (trialId, role, character) => call("trial_claim_role", { p_trial: trialId, p_role: role, p_character: character });
export const trialReleaseRole = (trialId) => call("trial_release_role", { p_trial: trialId });
export const trialSay = (trialId, kind, body, evidenceId = null) => call("trial_say", { p_trial: trialId, p_kind: kind, p_body: body, p_evidence: evidenceId });   // → { id }
export const trialRuleObjection = (trialId, messageId, sustained) => call("trial_rule_objection", { p_trial: trialId, p_message: messageId, p_sustained: sustained });
export const trialAddEvidence = (trialId, title, descr) => call("trial_add_evidence", { p_trial: trialId, p_title: title, p_descr: descr || "" });   // → { id }
export const trialClose = (trialId, verdict, text) => call("trial_close", { p_trial: trialId, p_verdict: verdict, p_text: text || "" });
export const trialCloseStale = (trialId) => call("trial_close_stale", { p_trial: trialId });   // nulo si pasaron 6 h desde opened_at; requiere rol
export async function trialMessages(trialId, afterId = 0, limit = 200) {   // ascendente por id; sin afterId devuelve los últimos `limit`
  let q = db.from("trial_messages").select().eq("trial_id", trialId);
  q = afterId ? q.gt("id", afterId).order("id").limit(limit) : q.order("id", { ascending: false }).limit(limit);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return afterId ? data : data.reverse();
}
// onEvent({ table, type: INSERT|UPDATE|DELETE, row, old }); devuelve la función para desuscribirse
export function subscribeTrial(trialId, onEvent) {
  const ch = db.channel(`trial-${trialId}-${Math.random().toString(36).slice(2, 8)}`);
  for (const table of ["trial_messages", "trial_roles", "trial_evidence", "trials"]) {
    ch.on("postgres_changes", { event: "*", schema: "public", table, filter: table === "trials" ? `id=eq.${trialId}` : `trial_id=eq.${trialId}` }, (p) => onEvent({ table, type: p.eventType, row: p.new, old: p.old }));
  }
  ch.subscribe();
  return () => { ch.unsubscribe(); };
}
export const adminGiveCoins = (uid, amount) => rpc("admin_give_coins", { uid, amount });
export const adminRecordBattle = (winnerUid, loserUid, note) => rpc("admin_record_battle", { winner: winnerUid, loser: loserUid, note: note || null });
export const adminDeleteBattle = (id) => rpc("admin_delete_battle", { bid: id });
export async function saveMotto(motto) {
  const m = (motto || "").trim().slice(0, 40) || null;
  const { error } = await db.from("profiles").update({ motto: m }).eq("id", S.user.id);
  if (error) throw new Error(error.message);
}

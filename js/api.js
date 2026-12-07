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

// llama a una RPC y traduce el error del servidor a un mensaje en español
async function call(fn, args) {
  const { data, error } = await db.rpc(fn, args);
  if (error) {
    const m = `${error.code || ""} ${error.message || ""}`;
    if (/PGRST202|Could not find the function/.test(m)) throw new Error(`Falta ejecutar supabase/${/^bet_/.test(fn) ? "apuestas" : "album"}.sql en Supabase`);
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
export const adminGiveCoins = (uid, amount) => rpc("admin_give_coins", { uid, amount });
export const adminRecordBattle = (winnerUid, loserUid, note) => rpc("admin_record_battle", { winner: winnerUid, loser: loserUid, note: note || null });
export const adminDeleteBattle = (id) => rpc("admin_delete_battle", { bid: id });
export async function saveMotto(motto) {
  const m = (motto || "").trim().slice(0, 40) || null;
  const { error } = await db.from("profiles").update({ motto: m }).eq("id", S.user.id);
  if (error) throw new Error(error.message);
}

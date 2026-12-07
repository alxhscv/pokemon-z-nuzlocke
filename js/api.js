import { S, db } from "./core.js";
import { ALBUM_COST, ALBUM_COST10 } from "./config.js";
export { ALBUM_COST, ALBUM_COST10 };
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

export async function pullAlbum() {
  const { data, error } = await db.rpc("album_pull");
  if (error) {
    const m = `${error.code || ""} ${error.message || ""}`;
    if (/insuficientes/.test(m)) throw new Error("Fichas insuficientes");
    if (/PGRST202|Could not find the function/.test(m)) throw new Error("Falta ejecutar supabase/album.sql en Supabase");
    throw new Error(error.message);
  }
  return { n: data.n, isNew: data.is_new, coins: data.coins };
}
export async function pullAlbum10() {
  const { data, error } = await db.rpc("album_pull10");
  if (error) {
    const m = `${error.code || ""} ${error.message || ""}`;
    if (/insuficientes/.test(m)) throw new Error("Fichas insuficientes");
    if (/PGRST202|Could not find the function/.test(m)) throw new Error("Falta ejecutar supabase/album.sql en Supabase");
    throw new Error(error.message);
  }
  return { items: data.items.map((x) => ({ n: x.n, isNew: x.is_new })), coins: data.coins };
}
export const adminGiveCoins = (uid, amount) => rpc("admin_give_coins", { uid, amount });
export const adminRecordBattle = (winnerUid, loserUid, note) => rpc("admin_record_battle", { winner: winnerUid, loser: loserUid, note: note || null });
export const adminDeleteBattle = (id) => rpc("admin_delete_battle", { bid: id });
export async function saveMotto(motto) {
  const m = (motto || "").trim().slice(0, 40) || null;
  const { error } = await db.from("profiles").update({ motto: m }).eq("id", S.user.id);
  if (error) throw new Error(error.message);
}

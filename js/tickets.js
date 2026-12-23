// Tickets de ruleta (tabla drop_tickets, supabase/drop_tickets.sql): carga, subida de lo pendiente y pintado de historial y perfil.
import { S, db, esc } from "./core.js";
import { expired, expiresAt } from "./ruleta-locke-rules.js";

export const COL = { azul: "Para ti", amarillo: "Contra un rival", rojo: "Castigo" };
export const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
export const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
export const okR = (x) => x && Number.isInteger(x.r) && x.r >= 0 && x.r <= 4 && typeof x.n === "string";   // descarta restos de versiones anteriores
// icono pixel-art (sprites de objetos en img/ruleta); si falta, el emoji
export const imgUrl = (n) => /^[a-z0-9-]+$/.test(n || "") ? new URL(`../img/ruleta/${n}.png`, import.meta.url).href : "";
export const ico = (x) => imgUrl(x.img) ? `<img class="rl-px" src="${imgUrl(x.img)}" alt="" width="32" height="32" loading="lazy">` : esc(x.i);

let catP = null;
const byDrop = new Map();   // nombre → drop del catálogo
export const loadCat = () => catP ||= fetch(new URL("../data/ruleta-locke.json?v=8", import.meta.url)).then((r) => r.json())
  .then((j) => { j.cats[0].drops.forEach((d) => byDrop.set(d.n, d)); return j.cats[0]; }).catch((e) => { catP = null; throw e; });
// color, caducidad y «pk» salen del catálogo (por nombre), no de lo guardado
export const kind = (t) => { const d = byDrop.get(t.n); return { col: COL[d?.t] ? d.t : "azul", pk: d?.pk }; };
// todos los tickets del dueño (con los míos sin subir); sin historial del servidor, null
const ownedBy = (uid) => {
  if (!S.drops) return null;
  const mine = S.drops.filter((t) => t.uid === uid);
  return uid === S.user?.id ? [...mine, ...localTickets(uid).filter((t) => !mine.some((x) => x.cid === String(t.id)))] : mine;
};
export const expiry = (t, owner) => expiresAt(t, S.mis?.missions, S.mis?.completions, owner, ownedBy(owner));
export const isExp = (t, owner) => expired(t, kind(t).col, S.mis?.missions, S.mis?.completions, owner, ownedBy(owner));

// tickets que aún no están en el servidor (en la demo, sin sesión, son todos)
export const localKey = (uid) => "rlTickets:" + uid;
const RESET = Date.parse("2026-12-23T16:43:00Z");   // limpieza de tickets de todos: lo anterior ya no vale
export function localTickets(uid) {
  const list = load(localKey(uid), []).filter(okR);
  return S.user ? list.filter((t) => !(t.ts < RESET)) : list;   // la demo (sin sesión) usa fechas inventadas
}
// sube lo pendiente y borra del navegador solo lo que el servidor acepta; false si `extra` no se pudo guardar
export async function flushDrops(extra) {
  if (!S.user || !(await loadCat().catch(() => null))) return !extra;
  const u = S.user.id, key = localKey(u), list = localTickets(u);
  if (extra && !list.some((x) => x.id === extra.id)) list.unshift(extra);
  let ok = true;
  for (const t of list) {   // primero lo más nuevo: lo recién pagado no se queda sin hueco
    if (S.user?.id !== u) return false;
    const { error } = await db.rpc("drop_save", { cid: String(t.id), name: t.n, red: kind(t).col === "rojo", ts: new Date(t.ts || Date.now()).toISOString(), tg: t.target || null });
    if (error) { console.warn(error); if (t.id === extra?.id) ok = false; }
    else save(key, load(key, []).filter((x) => x.id !== t.id));
  }
  return ok;
}

// S.drops: undefined = cargando, null = no disponible; S.mis: misiones y aceptaciones de todos (de ellas depende la caducidad)
export async function loadDrops() {
  if (!S.user) return;
  const u = S.user.id;
  await loadCat().catch(() => {});
  await flushDrops();
  const [d, m, c] = await Promise.all([
    db.from("drop_tickets").select().order("obtained_at", { ascending: false }).limit(1000),
    db.from("missions").select("id,title"),
    db.from("mission_completions").select("mission_id,user_id,status,decided_at,ticket"),
  ]);
  if (S.user?.id !== u) return;
  if (!m.error && !c.error) S.mis = { missions: m.data, completions: c.data };
  if (d.error) { S.drops ??= null; return; }
  S.drops = d.data.map((x) => {
    const cat = byDrop.get(x.drop_name);
    return { id: x.id, cid: x.client_id, uid: x.user_id, n: x.drop_name, i: cat?.i || "🎫", img: cat?.img, d: cat?.d || "", ts: Date.parse(x.obtained_at), status: x.status, used: x.used_at && Date.parse(x.used_at), target: x.target, note: x.note };
  });
}

export const playerName = (uid) => S.players.find((p) => p.user_id === uid)?.profiles?.display_name || "???";
const fecha = (ts) => new Date(ts).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" });
const STATE = { activo: "Activo", usado: "Usado", descartado: "Descartado", caducado: "Caducado", aplicado: "Aplicado" };
const WHEN = { usado: "Usado", descartado: "Descartado", caducado: "Retirado", aplicado: "Cumplido" };
export function dropRow(t, who) {
  const col = kind(t).col, state = t.status === "activo" && isExp(t, t.uid) ? "caducado" : t.status;
  return `<li class="rl-it rl-tkt ${col}"><span class="rl-ic">${ico(t)}</span><span class="rl-tx"><b>${esc(t.n)}</b>
    <small class="rl-tag">${who ? `${esc(who)} · ` : ""}Ticket ${col} · ${STATE[state] || esc(state)}</small>
    <small>Conseguido: ${fecha(t.ts)}${t.used ? ` · ${WHEN[t.status]}: ${fecha(t.used)}` : ""}${t.target ? ` · Objetivo: ${esc(playerName(t.target))}` : ""}</small>
    <small>${esc(t.d)}</small>${t.note ? `<small class="tk-note">📝 ${esc(t.note)}</small>` : ""}</span></li>`;
}
// bloque del perfil (Payos): tickets activos y últimos 5 drops
export function profileDrops(uid) {
  if (!S.drops) return "";
  const mine = S.drops.filter((t) => t.uid === uid);
  const active = mine.filter((t) => t.status === "activo" && (kind(t).pk || !isExp(t, uid)));
  const sect = (title, list, empty) => `<h4>${title}</h4>${list.length ? `<ul class="rl-list tk-list">${list.map((t) => dropRow(t)).join("")}</ul>` : `<p class="muted">${empty}</p>`}`;
  return sect(`🎫 Tickets activos <span class="count">${active.length}</span>`, active, "No tiene tickets activos.") + sect("🎡 Últimos drops", mine.slice(0, 5), "Aún no le ha salido nada.");
}

// nota al usar un ticket: texto (puede ir vacío) o null si se cancela
export function askNote(name) {
  const d = document.createElement("dialog");
  d.className = "tk-dlg";
  d.innerHTML = `<form><label for="tkNote"><b>${esc(name)}</b><br>¿En qué lo has usado?</label>
    <input id="tkNote" maxlength="140" autocomplete="off" placeholder="P. ej. reviví a mi Lucario (opcional)">
    <menu><button type="button" class="btn ghost">Cancelar</button><button type="submit" class="btn primary">Confirmar</button></menu></form>`;
  document.body.appendChild(d);
  return new Promise((res) => {
    const done = (v) => { d.onclose = null; d.close(); d.remove(); res(v); };
    d.querySelector("form").onsubmit = (e) => { e.preventDefault(); done(d.querySelector("input").value.trim()); };
    d.querySelector(".ghost").onclick = () => done(null);
    d.onclose = () => done(null);   // Esc
    d.showModal();
  });
}

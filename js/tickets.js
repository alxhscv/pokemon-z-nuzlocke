// Tickets de ruleta (tabla drop_tickets, supabase/drop_tickets.sql): carga, subida de lo pendiente y pintado de historial y perfil.
import { S, byId, db, esc, toast } from "./core.js";
import { ROUTES } from "./config.js";
import { items, loadInfo, loadSpecies } from "./info.js";
import { expired, expiresAt, monPool, sample, useNote } from "./ruleta-locke-rules.js";

export const COL = { azul: "Para ti", amarillo: "Contra un rival", rojo: "Castigo" };
export const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
export const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
export const okR = (x) => x && Number.isInteger(x.r) && x.r >= 0 && x.r <= 4 && typeof x.n === "string";   // descarta restos de versiones anteriores
// icono pixel-art (sprites de objetos en img/ruleta); si falta, el emoji
export const imgUrl = (n) => /^[a-z0-9-]+$/.test(n || "") ? new URL(`../img/ruleta/${n}.png`, import.meta.url).href : "";
export const ico = (x) => imgUrl(x.img) ? `<img class="rl-px" src="${imgUrl(x.img)}" alt="" width="32" height="32" loading="lazy">` : esc(x.i);

let catP = null;
const byDrop = new Map();   // nombre → drop del catálogo
export const loadCat = () => catP ||= fetch(new URL("../data/ruleta-locke.json?v=11", import.meta.url)).then((r) => r.json())
  .then((j) => {
    const [main, wipeo] = j.cats;
    wipeo.drops.forEach((d) => { d.wipe = true; });
    [...main.drops, ...wipeo.drops].forEach((d) => byDrop.set(d.n, d));
    return { ...main, wipeo };
  }).catch((e) => { catP = null; throw e; });
// color, caducidad y «pk» salen del catálogo (por nombre), no de lo guardado
export const kind = (t) => { const d = byDrop.get(t.n); return { col: COL[d?.t] ? d.t : "azul", pk: d?.pk }; };
// todos los tickets del dueño (con los míos sin subir); sin historial del servidor, null
const ownedBy = (uid) => {
  if (!S.drops) return null;
  const mine = S.drops.filter((t) => t.uid === uid && !t.wipe);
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
  const [d, m, c, w, wt] = await Promise.all([
    db.from("drop_tickets").select().order("obtained_at", { ascending: false }).limit(1000),
    db.from("missions").select("id,title"),
    db.from("mission_completions").select("mission_id,user_id,status,decided_at,ticket"),
    db.from("wipes").select("user_id,created_at"),   // falla si falta supabase/wipeada.sql
    db.from("wipe_tickets").select("user_id"),   // solo devuelve el mío
  ]);
  if (S.user?.id !== u) return;
  if (!m.error && !c.error) S.mis = { missions: m.data, completions: c.data };
  if (!w.error) S.wipes = w.data; else S.wipes ??= null;
  if (!wt.error) S.wipeTk = wt.data.length > 0;
  if (d.error) { S.drops ??= null; return; }
  S.drops = d.data.map((x) => {
    const cat = byDrop.get(x.drop_name);
    return { id: x.id, cid: x.client_id, uid: x.user_id, n: x.drop_name, i: cat?.i || "🎫", img: cat?.img, d: cat?.d || "", ts: Date.parse(x.obtained_at), status: x.status, used: x.used_at && Date.parse(x.used_at), target: x.target, note: x.wipe ? wipeText(x.note) : x.note, wipe: !!x.wipe, opts: x.opts };
  });
}

export const wipedText = (uid) => { const n = S.wipes.filter((w) => w.user_id === uid).length; return `Te han wipeado ${n} ${n === 1 ? "vez" : "veces"}`; };

export const playerName = (uid) => S.players.find((p) => p.user_id === uid)?.profiles?.display_name || "???";
const fecha = (ts) => new Date(ts).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" });
const STATE = { activo: "Activo", usado: "Usado", descartado: "Descartado", caducado: "Caducado", aplicado: "Aplicado" };
const WHEN = { usado: "Usado", descartado: "Descartado", caducado: "Retirado", aplicado: "Cumplido" };
export function dropRow(t, who) {
  const col = kind(t).col, state = t.status === "activo" && isExp(t, t.uid) ? "caducado" : t.status;
  return `<li class="rl-it rl-tkt ${col}"><span class="rl-ic">${ico(t)}</span><span class="rl-tx"><b>${esc(t.n)}</b>
    <small class="rl-tag">${who ? `${esc(who)} · ` : ""}${t.wipe ? "💀 Wipeo" : `Ticket ${col}`} · ${STATE[state] || esc(state)}</small>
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

const monName = (e) => { const es = byId.get(e.pokemon_id)?.es || "???"; return e.nickname ? `${es} «${e.nickname}»` : es; };

// las notas de wipe las escribe el servidor con {pokemon_id} en vez del nombre de la especie
export const wipeText = (s) => (s || "").replace(/\{(\d+)\}/g, (_, id) => byId.get(+id)?.es || "???");

// Venganza: elegir un ticket amarillo que un rival haya usado sobre mí y repetirlo contra él
async function askRevenge(t, me, rivals) {
  const list = (S.drops || []).filter((x) => x.status === "usado" && x.target === me && x.uid !== me && x.n !== t.n && kind(x).col === "amarillo" && rivals.some((r) => r.id === x.uid && !r.off));
  if (!list.length) { toast("Nadie ha usado un ticket amarillo sobre ti (o ya no puedes elegirle). El ticket se queda guardado."); return null; }
  const d = document.createElement("dialog");
  d.className = "tk-dlg";
  d.innerHTML = `<form><b>${esc(t.n)}</b><label>Ticket que le devuelves<select required><option value="">Elige…</option>${list.map((x, i) => `<option value="${i}">${esc(`${x.n} · de ${playerName(x.uid)} (${fecha(x.used)})`)}</option>`).join("")}</select></label>
    <menu><button type="button" class="btn ghost">Cancelar</button><button type="submit" class="btn primary">Seguir</button></menu></form>`;
  document.body.appendChild(d);
  const x = await new Promise((res) => {
    const done = (v) => { d.onclose = null; d.close(); d.remove(); res(v); };
    d.querySelector("form").onsubmit = (ev) => { ev.preventDefault(); done(list[d.querySelector("select").value]); };
    d.querySelector(".ghost").onclick = () => done(null);
    d.onclose = () => done(null);   // Esc
    d.showModal();
  });
  if (!x) return null;
  const res = await askUse({ n: x.n }, { me, rivals: rivals.filter((r) => r.id === x.uid), target: x.uid });
  return res && { ...res, note: `${t.n} · ${res.note}`.slice(0, 500) };
}

// diálogo al usar un ticket: pide lo que diga `pide` y sortea (solo al confirmar) lo que sea al azar.
// Devuelve { note, rival, rolled } o null si se cancela. No toca los Pokémon de nadie: solo se anota.
export async function askUse(t, { me, rivals, target }) {
  const spec = byDrop.get(t.n)?.pide || [], has = (k) => spec.some((f) => f.k === k);
  if (has("copia")) return askRevenge(t, me, rivals);
  let dex, MOV = {}, TIPOS = [], TIPO = {};
  if (has("mov")) [dex, MOV] = await Promise.all([loadSpecies(), import("./jefes.js").then((m) => m.movs())]);
  if (has("obj") && !items().length) await loadInfo();
  if (has("tipo")) [{ TIPOS }, { TIPO }] = await Promise.all([import("./tipos.js"), import("./mons.js")]);

  const opt = (v, text, extra = "") => `<option value="${esc(v)}"${extra}>${esc(text)}</option>`;
  const pairs = (list) => list.map((x) => opt(x, x));
  const d = document.createElement("dialog");
  d.className = "tk-dlg";
  d.innerHTML = `<form><b>${esc(t.n)}</b><br><small>${esc(t.d || byDrop.get(t.n)?.d)}</small>
    ${spec.map((f, i) => `<div data-f="${i}"></div>`).join("")}
    <label>Notas (opcional)<input name="libre" maxlength="140" autocomplete="off"></label>
    <menu><button type="button" class="btn ghost">Cancelar</button><button type="submit" class="btn primary">Confirmar</button></menu></form>`;
  const box = (i) => d.querySelector(`[data-f="${i}"]`);
  const sels = (k) => { const i = spec.findIndex((f) => f.k === k); return i < 0 ? [] : [...box(i).querySelectorAll("select")]; };
  const rivalId = () => sels("rival")[0]?.value || "";
  const chosenMon = () => S.entries.find((e) => e.id === sels("mon")[0]?.value);
  const pool = (f) => monPool(f, S.entries, me, rivalId());
  const msg = (text) => `<p class="muted">${esc(text)}</p>`;
  const select = (label, options, f, empty = "No hay nada que elegir: explícalo en las notas.") => options.length
    ? `<label>${esc(label)}<select${f.opt ? "" : " required"}>${opt("", f.opt ? "(ninguno)" : "Elige…")}${options.join("")}</select></label>` : msg(`${label}: ${empty}`);

  function paint(i) {
    const f = spec[i], el = box(i);
    if (f.k === "rival") el.innerHTML = select("Jugador", rivals.map((r) => opt(r.id, r.name, (r.off ? " disabled" : "") + (r.id === target && !r.off ? " selected" : ""))), f, "no hay otros jugadores, explícalo en las notas.");
    else if (f.k === "ruta") el.innerHTML = select("Ruta", pairs(ROUTES), f);
    else if (f.k === "obj") el.innerHTML = select(f.l || "Objeto", pairs(items().sort((a, b) => a.localeCompare(b, "es"))), f);
    else if (f.k === "tipo") el.innerHTML = select("Tipo", TIPOS.map((x) => opt(x, (TIPO[x] || x).replace(/^./, (c) => c.toUpperCase()))), f);
    else if (f.k === "drop") el.innerHTML = select(f.l, pairs([...byDrop.values()].filter((x) => x.n !== t.n && !x.wipe && (f.max === undefined ? x.t !== "rojo" : x.r <= f.max)).map((x) => x.n)), f);
    else if (f.k === "superviviente") el.innerHTML = select("Pokémon que revives", (t.opts || []).map((o, j) => opt(j, monName(o))), f, "no había nadie en el equipo, explícalo en las notas.");
    else if (f.k === "texto") el.innerHTML = `<label>${esc(f.l)}<input required maxlength="140" autocomplete="off"></label>`;
    else if (f.k === "mov") {
      const e = chosenMon(), s = dex?.s[e?.pokemon_id];
      const moves = s ? [...new Set([...s.lv.map((x) => x[1]), ...s.tm, ...s.eg, ...s.tu])].filter((k) => MOV[k]).sort((a, b) => MOV[a].n.localeCompare(MOV[b].n, "es")).map((k) => opt(k, MOV[k].n)) : [];
      el.innerHTML = select("Movimiento", moves, f, e ? "sin lista de movimientos, escríbelo en las notas." : "elige antes el Pokémon o explícalo en las notas.");
    } else {
      const who = f.de === "yo" ? "tuyos" : "de ese jugador", where = f.st.map((x) => ({ team: "equipo", box: "caja", dead: "cementerio" })[x]).join("/");
      if (f.de === "todos") { el.innerHTML = msg(`Pokémon: al confirmar se sortea uno (${where}) de cada jugador (${S.players.length}).`); return; }
      if (f.de === "rival" && !rivalId()) { el.innerHTML = msg("Pokémon: elige antes el jugador."); return; }
      const list = pool(f), none = `no hay Pokémon ${who} en ${where}, explícalo en las notas.`;
      if (f.azar) el.innerHTML = msg(list.length ? `Pokémon: se sorteará al confirmar entre ${list.length} (${where}).` : `Pokémon: ${none}`);
      else {
        const options = list.map((e) => opt(e.id, `${monName(e)}${e.status === "team" ? "" : e.status === "box" ? " (caja)" : " (cementerio)"}`, ` data-n="${esc(monName(e))}"`));
        const n = Math.max(1, Math.min(f.n || 1, list.length));
        el.innerHTML = Array.from({ length: n }, (_, j) => select(n > 1 ? `Pokémon ${j + 1}` : f.opt ? "Pokémon (opcional)" : "Pokémon", options, f, none)).join("")
          + (list.length && list.length < (f.n || 1) ? msg(`Solo hay ${list.length} de ${f.n}.`) : "");
      }
    }
  }
  spec.forEach((f, i) => paint(i));

  d.querySelector("form").onchange = (ev) => {
    const i = +ev.target.closest("[data-f]")?.dataset.f, k = spec[i]?.k;
    if (k === "rival" || k === "mon") spec.forEach((f, j) => { if (f.k === "mov" || (k === "rival" && f.k === "mon")) paint(j); });
    if (k !== "mon") return;
    const list = [...box(i).querySelectorAll("select")];   // sin repetir Pokémon
    list.forEach((s, j) => s.setCustomValidity(s.value && list.slice(0, j).some((x) => x.value === s.value) ? "Ya lo has elegido." : ""));
    const item = chosenMon()?.item, obj = spec.findIndex((f) => f.delMon);   // Confiscación: propone el objeto que tiene apuntado
    if (obj >= 0) box(obj).querySelector("select").value = item && items().includes(item) ? item : "";   // sin arrastrar el objeto del anterior
  };
  document.body.appendChild(d);
  return new Promise((res) => {
    const done = (v) => { d.onclose = null; d.close(); d.remove(); res(v); };
    d.querySelector("form").onsubmit = (ev) => {
      ev.preventDefault();
      let rival = "";
      const parts = [], rolled = [];
      spec.forEach((f, i) => {
        if (f.k === "rival") { rival = rivalId(); return; }
        if (f.k === "mon" && f.de === "todos") {
          for (const p of S.players) {
            const [e] = sample(monPool(f, S.entries, me, p.user_id)), line = `${playerName(p.user_id)}: ${e ? monName(e) : "PC vacío"}`;
            parts.push(line); rolled.push(line);
          }
          return;
        }
        if (f.k === "mon" && f.azar) { const [e] = sample(pool(f)); if (e) { parts.push(`${monName(e)} (al azar)`); rolled.push(monName(e)); } return; }
        const v = [...box(i).querySelectorAll("select, input")].filter((x) => x.value.trim())
          .map((x) => x.tagName === "INPUT" ? x.value.trim() : x.selectedOptions[0].dataset.n || x.selectedOptions[0].text);
        if (v.length) parts.push((f.pre || "") + v.join(", "));
      });
      const free = d.querySelector('[name="libre"]').value.trim();
      const live = spec.findIndex((f) => f.k === "superviviente");   // «Último aliento»: a quién revive
      const keep = live < 0 ? undefined : t.opts?.[box(live).querySelector("select")?.value]?.id;
      done({ keep, rival, rolled: rolled.join(", "), note: useNote(t.n, rivals.find((r) => r.id === rival)?.name, parts, free) });
    };
    d.querySelector(".ghost").onclick = () => done(null);
    d.onclose = () => done(null);   // Esc
    d.showModal();
  });
}

// resultado del sorteo de un ticket
export function showRolled(name, rolled) {
  const d = document.createElement("dialog");
  d.className = "tk-dlg";
  d.innerHTML = `<form method="dialog"><b>${esc(name)}</b><p role="status">Ha salido al azar: <b>${esc(rolled)}</b></p><menu><button class="btn primary">Entendido</button></menu></form>`;
  d.onclose = () => d.remove();
  document.body.appendChild(d);
  d.showModal();
}

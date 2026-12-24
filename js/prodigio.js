import { PRODIGY_SPOTS } from "./config.js";
import { $, S, byId, byName, db, esc, playerIcon, sprite, toast } from "./core.js";
import { TIPO } from "./mons.js";
import { reload } from "./data.js";

// ---- Don Prodigio: un intercambio por jugador y sitio; la base cambia el Pokémon (rpc prodigy_trade / prodigy_undo) ----
let filter = "all", html = "", spot = null, busy = false;

const profOf = (uid) => S.players.find((p) => p.user_id === uid)?.profiles || {};
const nameOf = (uid) => profOf(uid).display_name || "???";
const species = (id) => byId.get(+id)?.es || "???";
const rowsOf = (id) => (S.prodigy || []).filter((r) => r.spot === id);
const alive = () => S.entries.filter((e) => e.user_id === S.user.id && e.status !== "dead");
const img = (id, size) => `<img src="${sprite(id)}" alt="" width="${size}" height="${size}" loading="lazy" onerror="this.style.visibility='hidden'">`;
const mon = (id, nick) => `<span class="dp-mon">${img(id, 48)}<span>${nick ? `<b>${esc(nick)}</b><small>${esc(species(id))}</small>` : `<b>${esc(species(id))}</b>`}</span></span>`;

function tradeRow(r) {
  const got = S.entries.find((e) => e.id === r.entry_id && e.pokemon_id === r.received_id);
  const undo = S.isAdmin || r.user_id === S.user.id
    ? `<button type="button" class="btn ghost sm" data-undo="${esc(r.user_id)}" aria-label="Deshacer el intercambio de ${esc(nameOf(r.user_id))}">Deshacer</button>` : "";
  return `<li${r.user_id === S.user.id ? ' class="mine"' : ""}>
    <div class="dp-who">${playerIcon(profOf(r.user_id))}<b>${esc(nameOf(r.user_id))}</b>${undo}</div>
    <div class="dp-swap">${mon(r.given_id, r.prev?.nickname)}<span class="dp-arrow" role="img" aria-label="cambiado por">→</span>${mon(r.received_id, got?.nickname)}</div></li>`;
}

function card(s, i, done, rows, canTrade) {
  const dand = s.id.startsWith("dandelio");
  const badge = S.isAdmin ? `${rows.length}/${S.players.length}` : done ? "✓ Hecho" : "Pendiente";
  let action = "";
  if (!S.isAdmin && !done) {
    action = `<button type="button" class="btn primary dp-go" data-trade="${esc(s.id)}"${canTrade ? "" : " disabled"}>Registrar intercambio</button>` +
      (canTrade ? "" : `<p class="muted">No tienes ningún Pokémon vivo que ofrecer.</p>`);
  }
  return `<li class="card dp-spot${done ? " done" : ""}${dand ? " dand" : ""}" data-spot="${esc(s.id)}">
    <header><span class="dp-num" aria-hidden="true">${i + 1}</span><h3>${esc(s.zone)}</h3><span class="dp-state">${badge}</span></header>
    ${dand ? `<span class="dp-tag">Dandelio</span>` : ""}
    <p class="muted">${esc(s.how)}</p>
    ${rows.length ? `<ul class="dp-uses">${rows.map(tradeRow).join("")}</ul>` : `<p class="muted dp-none">Nadie lo ha usado todavía.</p>`}
    ${action}</li>`;
}

// se llama en cada recarga en vivo: solo pinta la lista, el diálogo no se toca
export function renderProdigio() {
  const root = $("prodigyList");
  if (!root || !S.user) return;
  if (!root.onclick) init(root);

  const players = S.players.length;
  const spots = PRODIGY_SPOTS.map((s, i) => {
    const rows = rowsOf(s.id).sort((a, b) => (b.user_id === S.user.id) - (a.user_id === S.user.id));
    const done = S.isAdmin ? players > 0 && rows.length >= players : rows.some((r) => r.user_id === S.user.id);
    return { s, i, rows, done };
  });
  const n = S.isAdmin ? spots.reduce((t, x) => t + x.rows.length, 0) : spots.filter((x) => x.done).length;
  const max = PRODIGY_SPOTS.length * (S.isAdmin ? players : 1);
  const label = S.isAdmin ? "Intercambios del grupo" : "Tus intercambios";
  const chip = (k, l) => `<button type="button" class="chip${filter === k ? " on" : ""}" data-pf="${k}" aria-pressed="${filter === k}">${l}</button>`;
  const shown = spots.filter((x) => filter === "all" || (filter === "done") === x.done);
  const canTrade = !S.isAdmin && alive().length > 0;

  const next = `<div class="routes-bar"><div class="rprogress"><span>${label} <b>${n}/${max}</b></span><div class="bar" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${n}"><i style="width:${max ? (n / max) * 100 : 0}%"></i></div></div>
    <div class="rfilters" role="group" aria-label="Filtros">${chip("all", "Todos")}${chip("pending", "Pendientes")}${chip("done", "Hechos")}</div></div>
    <ol class="dp-grid">${shown.map((x) => card(x.s, x.i, x.done, x.rows, canTrade)).join("") || `<li class="muted">No hay ninguno con este filtro.</li>`}</ol>`;
  // sin cambios no se repinta (no se pierde el foco); auth.js vacía la lista al salir
  if (next !== html || !root.firstElementChild) root.innerHTML = html = next;
}

function init(root) {
  root.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.pf) { filter = b.dataset.pf; renderProdigio(); root.querySelector(`[data-pf="${filter}"]`).focus(); }
    else if (b.dataset.trade) openTrade(b.dataset.trade);
    else if (b.dataset.undo) undo(b, b.dataset.undo, b.closest("[data-spot]").dataset.spot);
  };
  new MutationObserver(() => { if (!root.firstElementChild) $("prodigyDialog").close(); }).observe(root, { childList: true });
  $("dpNames").innerHTML = [...byId.values()].map((p) => `<option value="${esc(p.es)}"></option>`).join("");
  $("prodigyForm").oninput = update;
  $("prodigyForm").onsubmit = save;
  $("dpCancel").onclick = () => $("prodigyDialog").close();
}

function openTrade(id) {
  const s = PRODIGY_SPOTS.find((x) => x.id === id);
  spot = id;
  $("prodigyForm").reset();
  $("dpWhere").textContent = `${s.zone}. ${s.how}`;
  $("dpMine").innerHTML = alive().map((e) => `<label class="dp-pick"><input type="radio" name="dpEntry" value="${esc(e.id)}" />
    ${img(e.pokemon_id, 56)}<b>${esc(e.nickname || species(e.pokemon_id))}</b><small>${e.level ? `Nv. ${esc(e.level)}` : "Nv. ?"}</small></label>`).join("");
  update();
  $("prodigyDialog").showModal();
}

function choice() {
  const entry = alive().find((e) => e.id === $("prodigyForm").querySelector("[name=dpEntry]:checked")?.value);
  return { entry, id: byName.get($("dpRecv").value.trim().toLowerCase()), nick: $("dpNick").value.trim() };
}

function update() {
  const { entry, id, nick } = choice(), p = byId.get(id);
  $("dpPreview").innerHTML = p
    ? `${img(id, 56)}<span>${esc(p.es)}</span><span class="tchips">${(p.t || []).map((t) => `<span class="tchip t-${esc(t)}">${esc(TIPO[t] || t)}</span>`).join("")}</span>`
    : `<span>Elige una especie de la lista</span>`;
  $("dpSummary").textContent = entry && p
    ? `${entry.nickname || species(entry.pokemon_id)} se va → llega ${nick || p.es}` : "Completa los tres pasos.";
  $("dpOk").disabled = busy || !(entry && p && nick);
}

async function save(e) {
  e.preventDefault();
  const { entry, id, nick } = choice();
  if (busy) return;
  if (!entry) { $("prodigyDialog").close(); return toast("Ese Pokémon ya no está disponible. Vuelve a abrir el intercambio.", true); }
  if (!id || !nick) return;
  busy = true; update();
  const { error } = await db.rpc("prodigy_trade", { p_spot: spot, p_entry: entry.id, p_pokemon: id, p_nickname: nick });
  busy = false;
  if (error) { update(); return toast(error.message, true); }
  $("prodigyDialog").close();
  toast(`¡Intercambio hecho! Llega ${nick}.`, false, true);
  await reload();
}

async function undo(btn, uid, id) {
  if (!confirm(`¿Deshacer el intercambio de ${nameOf(uid)}? Se intentará recuperar el Pokémon anterior.`)) return;
  btn.disabled = true;
  const { data, error } = await db.rpc("prodigy_undo", { p_user: uid, p_spot: id });
  if (error) { btn.disabled = false; return toast(error.message, true); }
  toast(data ? "Intercambio deshecho: vuelve el Pokémon anterior." : "Registro borrado, pero el Pokémon anterior no se ha podido restaurar.", !data, data);
  await reload();
}

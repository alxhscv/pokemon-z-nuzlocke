// Casino > Apuestas deportivas: mercado parimutuel con Fichas reales (S.wallets). El backend vive en api.js / supabase.
import { $, S, esc, toast } from "./core.js";
import { ask } from "./dex.js";
import { reload } from "./data.js";
import { betCreate, betPlace, betResolve, betCancel, BET_MAX, BET_MAX_OPEN } from "./api.js";
import * as API from "./api.js";   // betRefundStale puede no existir aún: se usa vía API.
import { tone, noise } from "./casino-audio.js";

/* ---------- utilidades ---------- */
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const nf = (x) => Number(x).toLocaleString("es");
const odd = (x) => x.toLocaleString("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const uid = () => S.user?.id;
const who = (id) => S.players?.find((p) => p.user_id === id)?.profiles?.display_name || "Jugador";
const COIN = `<img class="ap-coin" src="https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items/nugget.png" alt="" width="20" height="20" onerror="this.style.visibility='hidden'">`;
const fdate = (iso) => new Date(iso).toLocaleString("es", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const MAXB = typeof BET_MAX === "number" ? BET_MAX : 1000, MAXO = typeof BET_MAX_OPEN === "number" ? BET_MAX_OPEN : 5;

const sfx = {   // mismos timbres que casino-bj.js; tone/noise respetan el botón Sonido
  chip: () => { tone({ f: 2000, to: 1500, dur: .06, type: "triangle", vol: .1 }); noise({ dur: .04, vol: .15, hz: 4500 }); },
  place: () => { sfx.chip(); tone({ f: 660, to: 990, dur: .18, type: "triangle", vol: .1, at: .06 }); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone({ f, dur: .22, type: "triangle", vol: .13, at: i * .09 })),
  lose: () => tone({ f: 330, to: 140, dur: .5, type: "sawtooth", vol: .08 }),
  err: () => tone({ f: 220, to: 160, dur: .2, type: "square", vol: .06 }),
  made: () => [784, 988, 1319].forEach((f, i) => tone({ f, dur: .25, type: "sine", vol: .1, at: i * .08 })),
};

/* ---------- estado ---------- */
const FILTERS = [["open", "Abiertos"], ["closed", "Esperando resultado"], ["resolved", "Resueltos"], ["cancelled", "Cancelados"], ["all", "Todos"]];
const newForm = () => ({ title: "", descr: "", opts: ["", ""], closes: localStr(Date.now() + 3600e3) });
const fresh = () => ({ view: "list", filter: "open", sel: null, amt: 0, busy: false, form: null, prevOdds: new Map(), seen: new Map(), refs: [], prevBal: null, timer: 0 });
let st = fresh();
let root = null;

function localStr(ms) { const d = new Date(ms); return new Date(ms - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); }
const phase = (ev) => (ev.status === "open" ? (Date.parse(ev.closes_at) > Date.now() ? "open" : "closed") : ev.status);
const PH_LABEL = { open: "Abierto", closed: "Esperando resultado", resolved: "Resuelto", cancelled: "Cancelado" };

function model() {
  const O = new Map(), B = new Map();
  for (const o of S.betOptions || []) (O.get(o.event_id) || O.set(o.event_id, []).get(o.event_id)).push(o);
  for (const b of S.bets || []) (B.get(b.event_id) || B.set(b.event_id, []).get(b.event_id)).push(b);
  for (const l of O.values()) l.sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  return { O, B };
}
function pools(ev, m) {
  const opts = m.O.get(ev.id) || [], bets = m.B.get(ev.id) || [], per = new Map(opts.map((o) => [o.id, 0]));
  let total = 0;
  for (const b of bets) { per.set(b.option_id, (per.get(b.option_id) || 0) + b.amount); total += b.amount; }
  return { opts, bets, per, total };
}
const canBet = (ev) => phase(ev) === "open" && !S.isAdmin && ev.creator_id !== uid();
const canResolve = (ev) => ev.status === "open" && (S.isAdmin || (ev.creator_id === uid() && phase(ev) === "closed"));
const STALE = 7 * 864e5;
const canRefund = (ev) => typeof API.betRefundStale === "function" && ev.status === "open" && Date.parse(ev.closes_at) + STALE < Date.now() && (S.isAdmin || (S.bets || []).some((b) => b.event_id === ev.id && b.user_id === uid()));
const canCancel = (ev) => ev.status === "open" && (S.isAdmin || ev.creator_id === uid());
const balance = () => S.wallets?.[uid()] ?? 0;
// reparto parimutuel: tu parte del bote total tras sumar tu apuesta a la opción
const potential = (total, pool, a) => (a > 0 ? a * (total + a) / (pool + a) : 0);
function cd(ms) {
  if (ms <= 0) return "Cerrado";
  const s = Math.floor(ms / 1e3), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), mi = Math.floor(s % 3600 / 60), p = (n) => String(n).padStart(2, "0");
  return d ? `${d} d ${h} h` : `${p(h)}:${p(mi)}:${p(s % 60)}`;
}

/* ---------- vistas ---------- */
function headHTML(m) {
  const bal = balance(), recent = (S.bets || []).slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 12);
  const lab = new Map((S.betOptions || []).map((o) => [o.id, o.label]));
  const items = recent.map((b) => `<span class="ap-tk"><b>${esc(who(b.user_id))}</b> apostó <em>${nf(b.amount)}</em> a «${esc(lab.get(b.option_id) || "?")}»</span>`).join("");
  const mine = (S.bets || []).filter((b) => b.user_id === uid()).length;
  return `<div class="ap-top"><div class="ap-purse" aria-live="polite"><small>Tus fichas</small><b id="apBal" data-v="${bal}">${COIN}${nf(bal)}</b></div>
    <div class="ap-nav" role="group" aria-label="Secciones de apuestas">${[["list", "Eventos"], ["mine", `Mis apuestas (${mine})`], ["create", "Crear evento"]].map(([k, l]) => `<button type="button" data-view="${k}" data-fk="v-${k}" aria-pressed="${st.view === k}">${l}</button>`).join("")}</div></div>
    <div class="ap-live" role="region" aria-label="Apuestas en directo"><span class="ap-livetag"><i aria-hidden="true"></i>EN DIRECTO</span>
      <div class="ap-tkwrap">${items ? `<div class="ap-track">${items}<span aria-hidden="true" class="ap-dup">${items}</span></div>` : `<span class="ap-tk ap-mute">Aún no hay apuestas. Sé el primero.</span>`}</div></div>`;
}

function optBlock(ev, p, o, mineBy) {
  const P = p.per.get(o.id) || 0, share = p.total ? P / p.total * 100 : 0, interactive = canBet(ev), selOn = st.sel && st.sel.opt === o.id;
  const win = ev.status === "resolved" && ev.winner_option === o.id, mine = mineBy.get(o.id) || 0;
  const odds = P > 0 ? `x${odd(p.total / P)}` : "x—";
  const inner = `<span class="ap-ol">${win ? `<span class="ap-crown" aria-label="Ganadora">★</span> ` : ""}${esc(o.label)}${mine ? `<small class="ap-mine">Tu apuesta: ${nf(mine)}</small>` : ""}</span>
    <span class="ap-ob" aria-hidden="true"><i style="width:${share.toFixed(1)}%"></i></span>
    <span class="ap-on"><b class="ap-odds" data-oid="${esc(o.id)}" data-v="${P > 0 ? p.total / P : 0}">${odds}</b><small>${Math.round(share)} % · ${nf(P)} fichas</small></span>`;
  const cls = `ap-opt${win ? " ap-win" : ""}${ev.status === "resolved" && !win ? " ap-lost" : ""}`;
  return interactive
    ? `<li><button type="button" class="${cls}" data-opt="${esc(o.id)}" data-ev="${esc(ev.id)}" data-fk="o-${esc(o.id)}" aria-pressed="${!!selOn}">${inner}</button></li>`
    : `<li><div class="${cls}">${inner}</div></li>`;
}

function resultBlock(ev, p) {
  const me = p.bets.filter((b) => b.user_id === uid());
  const stake = me.reduce((s, b) => s + b.amount, 0), got = me.reduce((s, b) => s + (b.payout || 0), 0);
  let h = "";
  if (ev.status === "cancelled") h = `<p class="ap-res ap-ref">Evento cancelado: todas las apuestas se devuelven.</p>`;
  else if (ev.status === "resolved") {
    const win = p.bets.filter((b) => b.option_id === ev.winner_option), by = new Map();
    win.forEach((b) => by.set(b.user_id, (by.get(b.user_id) || 0) + (b.payout || 0)));
    const list = [...by].sort((a, b) => b[1] - a[1]), shown = list.slice(0, 5);
    h = `<div class="ap-winners"><b>Ganadores</b>${list.length ? `<ul>${shown.map(([u, v]) => `<li>${esc(who(u))} <em>+${nf(v)}</em></li>`).join("")}</ul>${list.length > 5 ? `<small>y ${list.length - 5} más</small>` : ""}` : `<small> Nadie acertó en la opción ganadora.</small>`}</div>`;
  }
  if (me.length && ev.status !== "open") {
    const net = got - stake;
    const cls = ev.status === "cancelled" ? "ap-ref" : net > 0 ? "ap-up" : net < 0 ? "ap-down" : "ap-ref";
    const txt = ev.status === "cancelled" ? `Te devuelven ${nf(stake)} fichas.` : net > 0 ? `Tu resultado: ganaste ${nf(net)} fichas.` : net < 0 ? `Tu resultado: perdiste ${nf(-net)} fichas.` : "Tu resultado: apuesta devuelta.";
    h += `<p class="ap-res ${cls}">${txt}</p>`;
  }
  return h;
}

function cardHTML(ev, m) {
  const p = pools(ev, m), ph = phase(ev), mineBy = new Map();
  p.bets.filter((b) => b.user_id === uid()).forEach((b) => mineBy.set(b.option_id, (mineBy.get(b.option_id) || 0) + b.amount));
  const closeTxt = ph === "open" ? `<span class="ap-cd" data-cd="${esc(ev.closes_at)}">${cd(Date.parse(ev.closes_at) - Date.now())}</span>` : `<span class="ap-cd">${ev.status === "open" ? "Cerrado" : fdate(ev.resolved_at || ev.closes_at)}</span>`;
  const acts = [];
  if (canResolve(ev)) acts.push(`<div class="ap-resolve"><b>${S.isAdmin && ph === "open" ? "Resolver (admin)" : "¿Quién ganó?"}</b><div>${p.opts.map((o) => `<button type="button" class="ap-btn" data-res="${esc(o.id)}" data-ev="${esc(ev.id)}" data-fk="r-${esc(o.id)}">${esc(o.label)}</button>`).join("")}</div></div>`);
  if (canRefund(ev)) acts.push(`<button type="button" class="ap-btn" data-refund="${esc(ev.id)}" data-fk="rf-${esc(ev.id)}">Reclamar reembolso</button>`);
  if (canCancel(ev)) acts.push(`<button type="button" class="ap-btn ap-ghost" data-cancel="${esc(ev.id)}" data-fk="c-${esc(ev.id)}">Cancelar evento</button>`);
  const note = ev.creator_id === uid() && ph === "open" ? `<p class="ap-note">Es tu evento: no puedes apostar en él.</p>` : ph === "closed" && !canResolve(ev) ? `<p class="ap-note">Cerrado. Esperando a que ${esc(who(ev.creator_id))} publique el resultado.</p>` : S.isAdmin && ph === "open" ? `<p class="ap-note">El admin no puede apostar.</p>` : "";
  return `<article class="ap-card ap-${ph}" data-ph="${ph}" data-card="${esc(ev.id)}" aria-labelledby="apT${esc(ev.id)}">
    <header><span class="ap-badge">${PH_LABEL[ph]}</span>${closeTxt}</header>
    <h3 id="apT${esc(ev.id)}">${esc(ev.title)}</h3>
    ${ev.descr ? `<p class="ap-descr">${esc(ev.descr)}</p>` : ""}
    <p class="ap-meta">por <b>${esc(who(ev.creator_id))}</b> · bote <b>${COIN}${nf(p.total)}</b></p>
    <ul class="ap-opts" aria-label="Opciones">${p.opts.map((o) => optBlock(ev, p, o, mineBy)).join("")}</ul>
    ${resultBlock(ev, p)}${note}${acts.length ? `<div class="ap-acts">${acts.join("")}</div>` : ""}</article>`;
}

function listHTML(m) {
  const evs = S.betEvents || [], by = (k) => (k === "all" ? evs : evs.filter((e) => phase(e) === k));
  const out = by(st.filter).slice().sort((a, b) => st.filter === "open" || st.filter === "closed" ? Date.parse(a.closes_at) - Date.parse(b.closes_at) : String(b.created_at).localeCompare(String(a.created_at)));
  const chips = `<div class="ap-filters" role="group" aria-label="Filtrar eventos">${FILTERS.map(([k, l]) => `<button type="button" data-filter="${k}" data-fk="f-${k}" aria-pressed="${st.filter === k}">${l} <small>${by(k).length}</small></button>`).join("")}</div>`;
  return `${chips}<div class="ap-cards">${out.length ? out.map((e) => cardHTML(e, m)).join("") : `<p class="ap-empty">No hay eventos en esta categoría.${st.filter === "open" ? " Crea el primero en «Crear evento»." : ""}</p>`}</div>`;
}

function mineHTML(m) {
  const mine = (S.bets || []).filter((b) => b.user_id === uid()).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const evs = new Map((S.betEvents || []).map((e) => [e.id, e])), lab = new Map((S.betOptions || []).map((o) => [o.id, o.label]));
  let staked = 0, won = 0, settled = 0;
  const rows = mine.map((b) => {
    const ev = evs.get(b.event_id), ph = ev ? phase(ev) : "open", p = b.payout || 0;
    let tag, cls;
    if (ph === "cancelled") { tag = "Devuelta"; cls = "ap-ref"; settled += b.amount; won += b.amount; }
    else if (ph === "resolved") { settled += b.amount; won += p; if (p > b.amount) { tag = `Ganada +${nf(p - b.amount)}`; cls = "ap-up"; } else if (p > 0) { tag = "Devuelta"; cls = "ap-ref"; } else { tag = `Perdida −${nf(b.amount)}`; cls = "ap-down"; } }
    else { tag = ph === "closed" ? "Esperando resultado" : "Pendiente"; cls = "ap-pend"; }
    staked += b.amount;
    return `<li class="ap-row"><div><b>${esc(ev?.title || "Evento eliminado")}</b><small>«${esc(lab.get(b.option_id) || "?")}» · ${esc(fdate(b.created_at))}</small></div><span>${COIN}${nf(b.amount)}</span><span class="ap-tag ${cls}">${esc(tag)}</span></li>`;
  });
  const net = won - settled;
  return `<div class="ap-sum"><div><small>Apostado</small><b>${nf(staked)}</b></div><div><small>Cobrado</small><b>${nf(won)}</b></div><div class="${net > 0 ? "ap-up" : net < 0 ? "ap-down" : ""}"><small>Balance cerrado</small><b>${net > 0 ? "+" : ""}${nf(net)}</b></div></div>
    ${rows.length ? `<ul class="ap-rows">${rows.join("")}</ul>` : `<p class="ap-empty">Todavía no has apostado. Elige un evento abierto y rellena tu cupón.</p>`}`;
}

function formHTML() {
  const f = st.form ||= newForm();
  return `<form class="ap-form" id="apForm" novalidate>
    <h3>Crear evento</h3>
    <label>Título<input type="text" id="apfTitle" maxlength="80" autocomplete="off" placeholder="¿Quién gana el próximo combate?" value="${esc(f.title)}" data-fk="f-title"></label>
    <label>Descripción <small>(opcional)</small><textarea id="apfDescr" rows="2" maxlength="300" placeholder="Reglas, contexto, cómo se decide el resultado…" data-fk="f-descr">${esc(f.descr)}</textarea></label>
    <fieldset><legend>Opciones (2 a 6)</legend>
      ${f.opts.map((o, i) => `<div class="ap-orow"><input type="text" maxlength="40" autocomplete="off" aria-label="Opción ${i + 1}" placeholder="Opción ${i + 1}" value="${esc(o)}" data-oi="${i}" data-fk="f-o${i}">${f.opts.length > 2 ? `<button type="button" class="ap-btn ap-ghost" data-orm="${i}" aria-label="Quitar opción ${i + 1}">✕</button>` : ""}</div>`).join("")}
      ${f.opts.length < 6 ? `<button type="button" class="ap-btn ap-ghost" data-oadd data-fk="f-add">+ Añadir opción</button>` : ""}
    </fieldset>
    <label>Cierre de apuestas<input type="datetime-local" id="apfClose" value="${esc(f.closes)}" data-fk="f-close"></label>
    <div class="ap-short" role="group" aria-label="Atajos de cierre">${[["10 min", 10], ["1 hora", 60], ["1 día", 1440]].map(([l, mi]) => `<button type="button" class="ap-btn ap-ghost" data-in="${mi}">${l}</button>`).join("")}</div>
    <p class="ap-err" id="apErr" role="alert"></p>
    <p class="ap-note">Máximo ${MAXO} eventos abiertos a la vez. Tú resuelves cuando pase el cierre; no puedes apostar en tu propio evento.</p>
    <button type="submit" class="ap-btn ap-go" data-fk="f-send">Publicar evento</button></form>`;
}

function selection() {
  if (!st.sel) return null;
  const ev = (S.betEvents || []).find((e) => e.id === st.sel.ev), opt = (S.betOptions || []).find((o) => o.id === st.sel.opt);
  if (!ev || !opt || !canBet(ev)) { st.sel = null; return null; }
  const p = pools(ev, model());
  return { ev, opt, p, pool: p.per.get(opt.id) || 0 };
}
function couponHTML() {
  const s = selection(), bal = balance(), max = Math.min(MAXB, bal);
  if (S.isAdmin) return `<div class="ap-ticket"><h3>Cupón</h3><p class="ap-note">El admin puede resolver o cancelar, pero no apostar.</p></div>`;
  if (!s) return `<div class="ap-ticket ap-idle"><h3>Cupón</h3><p class="ap-note">Pulsa una opción de un evento abierto para añadirla al boleto.</p></div>`;
  const a = Math.max(0, Math.min(st.amt, max)), pot = potential(s.p.total, s.pool, a);
  return `<div class="ap-ticket"><h3>Cupón de apuesta</h3>
    <p class="ap-tev">${esc(s.ev.title)}</p><p class="ap-tpick"><small>Tu elección</small><b>${esc(s.opt.label)}</b></p>
    <label class="ap-amt">Importe (1–${nf(MAXB)})<input type="number" id="apAmt" min="1" max="${max}" step="1" inputmode="numeric" value="${a || ""}" data-fk="amt"></label>
    <div class="ap-chips" role="group" aria-label="Fichas rápidas">${[10, 50, 100].map((v) => `<button type="button" class="ap-chip" data-q="${v}" data-fk="q${v}">+${v}</button>`).join("")}<button type="button" class="ap-chip" data-q="max" data-fk="qmax">MAX</button><button type="button" class="ap-chip ap-ghost" data-q="clr" data-fk="qclr">Borrar</button></div>
    <dl class="ap-calc"><div><dt>Cuota actual</dt><dd id="apOdd">${s.pool ? "x" + odd((s.p.total + a) / (s.pool + a)) : a ? "x" + odd((s.p.total + a) / a) : "x—"}</dd></div>
      <div class="ap-pot"><dt>Ganancia potencial</dt><dd id="apPot">${COIN}${nf(Math.floor(pot))}</dd></div></dl>
    <p class="ap-note">La cuota real se fija al cerrar: reparto del bote entre los acertantes.</p>
    <button type="button" class="ap-btn ap-go" data-place data-fk="place" ${st.busy || a < 1 ? "disabled" : ""}>${st.busy ? "Apostando…" : bal < 1 ? "Sin fichas" : "Apostar"}</button></div>`;
}

/* ---------- render ---------- */
function renderAll() {
  if (!root) return;
  const act = document.activeElement, fk = root.contains(act) ? act?.dataset?.fk : null;
  const m = model(), list = st.view === "list";
  $("apHead").innerHTML = headHTML(m);
  $("apMain").innerHTML = st.view === "list" ? listHTML(m) : st.view === "mine" ? mineHTML(m) : formHTML();
  $("apSide").innerHTML = list ? couponHTML() : "";
  root.querySelector(".ap-grid").classList.toggle("ap-wide", !list);
  restore(fk);
  animateOdds();
  const b = $("apBal");
  if (b && st.prevBal !== null && st.prevBal !== balance() && !reduced()) { b.classList.add(balance() > st.prevBal ? "up" : "down"); }
  st.prevBal = balance();
  watchResults();
}
function renderSide() {
  const act = document.activeElement, fk = root.contains(act) ? act?.dataset?.fk : null;
  $("apSide").innerHTML = st.view === "list" ? couponHTML() : "";
  restore(fk);
}
function restore(fk) { if (fk) root.querySelector(`[data-fk="${CSS.escape(fk)}"]:not([disabled])`)?.focus({ preventScroll: true }); }

// la cuota cuenta hasta su nuevo valor y destella en verde/rojo según suba o baje
function animateOdds() {
  root.querySelectorAll(".ap-odds[data-oid]").forEach((el) => {
    const k = el.dataset.oid, to = +el.dataset.v, from = st.prevOdds.get(k);
    st.prevOdds.set(k, to);
    if (from === undefined || from === to || !to || reduced()) return;
    el.classList.add(to < from ? "ap-dn" : "ap-upx");   // cuota más baja = más dinero en esa opción
    const t0 = performance.now(), f = from || to;
    const step = (t) => {
      if (!el.isConnected) return;
      const k2 = Math.min(1, (t - t0) / 600), v = f + (to - f) * (1 - (1 - k2) ** 3);
      el.textContent = "x" + odd(v);
      if (k2 < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

// avisa (una vez) cuando un evento donde apostaste pasa a resuelto o cancelado
function watchResults() {
  const m = model(), live = $("apLive");
  for (const ev of S.betEvents || []) {
    const ph = phase(ev), was = st.seen.get(ev.id);
    st.seen.set(ev.id, ph);
    if (!was || was === ph || (ph !== "resolved" && ph !== "cancelled")) continue;
    const mine = (m.B.get(ev.id) || []).filter((b) => b.user_id === uid());
    if (!mine.length) continue;
    const net = mine.reduce((s, b) => s + (b.payout || 0) - b.amount, 0);
    const msg = ph === "cancelled" ? `«${ev.title}» cancelado: apuesta devuelta.` : net > 0 ? `¡Ganaste ${nf(net)} fichas en «${ev.title}»!` : net < 0 ? `Perdiste ${nf(-net)} fichas en «${ev.title}».` : `«${ev.title}»: apuesta devuelta.`;
    toast(msg, net < 0, net > 0); if (live) live.textContent = msg;
    net > 0 ? sfx.win() : net < 0 ? sfx.lose() : sfx.chip();
  }
}

/* ---------- acciones ---------- */
async function place() {
  const s = selection(); if (!s || st.busy) return;
  const a = Math.floor(st.amt);
  if (!(a >= 1) || a > MAXB) { sfx.err(); return toast(`La apuesta debe estar entre 1 y ${MAXB} fichas.`, true); }
  if (a > balance()) { sfx.err(); return toast("No tienes fichas suficientes.", true); }
  if (!(await ask(`¿Apostar ${a} fichas a «${s.opt.label}» en «${s.ev.title}»? Si fallas, no se devuelven.`, "Apostar"))) return;
  st.busy = true; S.betting = true; renderSide();   // betting: data.js no pisa fichas/apuestas con una lectura anterior a la apuesta
  try {
    const r = await betPlace(s.ev.id, s.opt.id, a);
    if (r && r.coins != null && uid()) S.wallets = { ...S.wallets, [uid()]: r.coins };
    sfx.place(); toast(`Apuesta de ${nf(a)} fichas registrada.`, false, true);
  } catch (e) { sfx.err(); toast(e.message || "No se pudo apostar.", true); }
  finally { S.betting = false; st.busy = false; }
  await reload().catch(() => {});
  renderAll();
}

async function settle(kind, ev, optId) {
  const e = (S.betEvents || []).find((x) => String(x.id) === ev), lab = (S.betOptions || []).find((o) => String(o.id) === optId)?.label;
  if (!e) return;
  const q = kind === "res" ? `¿Confirmas que «${lab}» es la opción ganadora de «${e.title}»? Se repartirá el bote y no se puede deshacer.` : `¿Cancelar «${e.title}»? Se devolverán todas las apuestas.`;
  if (!(await ask(q, kind === "res" ? "Resolver" : "Cancelar evento"))) return;
  try {
    if (kind === "res") await betResolve(e.id, (S.betOptions || []).find((o) => String(o.id) === optId).id); else await betCancel(e.id);
    sfx.made(); toast(kind === "res" ? "Evento resuelto." : "Evento cancelado.", false, true);
    await reload().catch(() => {});
  } catch (x) { sfx.err(); toast(x.message || "No se pudo completar la acción.", true); }
  renderAll();
}

async function refund(id) {
  const e = (S.betEvents || []).find((x) => String(x.id) === id); if (!e) return;
  if (!(await ask(`«${e.title}» lleva más de 7 días sin resolverse. ¿Reclamar el reembolso de todas las apuestas?`, "Reclamar reembolso"))) return;
  try { await API.betRefundStale(e.id); sfx.made(); toast("Reembolso realizado.", false, true); await reload().catch(() => {}); }
  catch (x) { sfx.err(); toast(x.message || "No se pudo reclamar el reembolso.", true); }
  renderAll();
}

function validate(f) {
  const t = f.title.trim(), o = f.opts.map((x) => x.trim()), c = Date.parse(f.closes);
  if (t.length < 3) return "El título necesita al menos 3 caracteres.";
  if (o.some((x) => !x)) return "Rellena todas las opciones o quita las que sobren.";
  if (new Set(o.map((x) => x.toLowerCase())).size !== o.length) return "Las opciones no pueden repetirse.";
  if (!Number.isFinite(c)) return "Indica la fecha y hora de cierre.";
  if (c < Date.now() + 60e3) return "El cierre debe ser al menos dentro de 1 minuto.";
  if (c > Date.now() + 30 * 864e5) return "El cierre no puede superar los 30 días.";
  const open = (S.betEvents || []).filter((e) => e.creator_id === uid() && e.status === "open").length;
  if (open >= MAXO) return `Ya tienes ${MAXO} eventos abiertos. Resuelve o cancela alguno.`;
  return "";
}
async function submitForm() {
  const f = st.form, err = validate(f);
  $("apErr").textContent = err;
  if (err) { sfx.err(); return; }
  if (!(await ask(`¿Publicar «${f.title.trim()}» con ${f.opts.length} opciones?`, "Publicar"))) return;
  try {
    await betCreate(f.title.trim(), f.descr.trim(), f.opts.map((x) => x.trim()), new Date(f.closes).toISOString());
    sfx.made(); toast("Evento publicado.", false, true);
    st.form = null; st.view = "list"; st.filter = "open";
    await reload().catch(() => {});
  } catch (e) { sfx.err(); toast(e.message || "No se pudo crear el evento.", true); }
  renderAll();
}

function onClick(e) {
  const t = (s) => e.target.closest(s);
  let b;
  if ((b = t("[data-view]"))) { st.view = b.dataset.view; renderAll(); }
  else if ((b = t("[data-filter]"))) { st.filter = b.dataset.filter; renderAll(); }
  else if ((b = t("[data-opt]"))) {
    const same = st.sel && String(st.sel.opt) === b.dataset.opt;
    const o = (S.betOptions || []).find((x) => String(x.id) === b.dataset.opt);
    if (!o) return toast("Esa opción ya no existe.", true);
    st.sel = same ? null : { ev: o.event_id, opt: o.id }; if (!st.amt) st.amt = 10;
    sfx.chip(); renderAll();
  }
  else if ((b = t("[data-q]"))) {
    const v = b.dataset.q, max = Math.min(MAXB, balance());
    st.amt = v === "clr" ? 0 : v === "max" ? max : Math.min(max, (st.amt || 0) + +v);
    sfx.chip(); renderSide();
  }
  else if (t("[data-place]")) place();
  else if ((b = t("[data-res]"))) settle("res", b.dataset.ev, b.dataset.res);
  else if ((b = t("[data-refund]"))) refund(b.dataset.refund);
  else if ((b = t("[data-cancel]"))) settle("cancel", b.dataset.cancel);
  else if (t("[data-oadd]")) { st.form.opts.push(""); renderAll(); root.querySelector(`[data-oi="${st.form.opts.length - 1}"]`)?.focus(); }
  else if ((b = t("[data-orm]"))) { st.form.opts.splice(+b.dataset.orm, 1); renderAll(); }
  else if ((b = t("[data-in]"))) { st.form.closes = localStr(Date.now() + +b.dataset.in * 6e4); $("apfClose").value = st.form.closes; sfx.chip(); }
}
function onInput(e) {
  const el = e.target;
  if (el.id === "apAmt") {
    const max = Math.min(MAXB, balance()); let v = Math.floor(+el.value) || 0;
    if (v > max) { v = max; el.value = v; }
    st.amt = v;
    const s = selection(); if (!s) return;
    $("apPot").innerHTML = `${COIN}${nf(Math.floor(potential(s.p.total, s.pool, v)))}`;
    $("apOdd").textContent = v ? "x" + odd((s.p.total + v) / (s.pool + v)) : "x—";
    root.querySelector("[data-place]").disabled = v < 1 || st.busy;
  } else if (st.form) {
    if (el.id === "apfTitle") st.form.title = el.value;
    else if (el.id === "apfDescr") st.form.descr = el.value;
    else if (el.id === "apfClose") st.form.closes = el.value;
    else if (el.dataset.oi != null) st.form.opts[+el.dataset.oi] = el.value;
  }
}

/* ---------- ciclo de vida ---------- */
const refsNow = () => [S.betEvents, S.betOptions, S.bets, S.wallets, S.players];
function tick() {
  if (!root) return;
  if (root.offsetParent === null) return pause();   // subpestaña/Casino oculto: sin timer ni listener hasta volver a montar
  if (document.hidden) return;
  const r = refsNow();
  if (r.some((x, i) => x !== st.refs[i])) { st.refs = r; if (st.view !== "create") renderAll(); else { $("apHead").innerHTML = headHTML(model()); watchResults(); } return; }
  let again = false;
  root.querySelectorAll("[data-card]").forEach((c) => { const ev = (S.betEvents || []).find((x) => String(x.id) === c.dataset.card); if (ev && phase(ev) !== c.dataset.ph) again = true; });
  if (again && st.view !== "create") return renderAll();
  root.querySelectorAll("[data-cd]").forEach((el) => {
    const ms = Date.parse(el.dataset.cd) - Date.now();
    el.textContent = cd(ms); el.classList.toggle("ap-urgent", ms < 6e4);
  });
}

function pause() { clearInterval(st.timer); st.timer = 0; document.removeEventListener("pz-bets", renderApuestas); }
function resume() { if (st.timer) return; st.timer = setInterval(tick, 1000); document.addEventListener("pz-bets", renderApuestas); }
const onSubmit = (e) => { e.preventDefault(); submitForm(); };

// pinta si hace falta (se llama al abrir la subpestaña y, opcionalmente, desde data.js tras cada reload)
export function renderApuestas() { if (root && root.offsetParent !== null) { resume(); st.refs = refsNow(); renderAll(); } }

// cierre de sesión: vacía todo para que otra cuenta no vea datos de la anterior
export function resetApuestas() {
  pause();
  if (root) { root.removeEventListener("click", onClick); root.removeEventListener("input", onInput); root.removeEventListener("submit", onSubmit); root.innerHTML = ""; }
  root = null; st = fresh();
}

export function mountApuestas(el) {
  if (root) return renderApuestas();
  root = el; el.classList.add("ap");
  el.innerHTML = `<div id="apHead"></div><div class="ap-grid"><div id="apMain"></div><aside id="apSide" aria-label="Cupón de apuesta"></aside></div><p class="visually-hidden" id="apLive" aria-live="polite"></p>
    <p class="ap-foot">Fichas reales del grupo. Juega con cabeza: esto es un juego entre amigos.</p>`;
  el.addEventListener("click", onClick);
  el.addEventListener("input", onInput);
  el.addEventListener("submit", onSubmit);
  renderApuestas();
}

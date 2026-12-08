// Pestaña Juicios (estilo Ace Attorney): lobby de propuestas + sala de tribunal en vivo. Backend en api.js (trial*).
import { $, S, esc, toast } from "./core.js";
import { ask } from "./dex.js";
import { reload } from "./data.js";
import * as API from "./api.js";   // import en espacio de nombres: la pestaña carga aunque falte alguna función del backend
import * as FX from "./juicios-fx.js";
import { sprite, silhouette, evIcon } from "./juicios-art.js";

const MAXC = API.TRIAL_MSG_MAX ?? 280, MAXCASE = API.TRIAL_CASE_MAX ?? 800, MAXV = API.TRIAL_VERDICT_MAX ?? 300, STALE_MS = 6 * 3600e3, NEED = 2, ROLES = ["juez", "fiscal", "defensa", "testigo", "publico"], SINGLE = new Set(["juez", "fiscal", "defensa"]);
const RL = { juez: "Juez", fiscal: "Fiscalía", defensa: "Defensa", testigo: "Testigo", publico: "Público" };
const VL = { culpable: "Culpable", inocente: "Inocente", nulo: "Juicio nulo" };
const uid = () => S.user?.id;
const who = (id) => S.players?.find((p) => p.user_id === id)?.profiles?.display_name || "Jugador";
const fdate = (iso) => (iso ? new Date(iso).toLocaleString("es", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
const vnorm = (v) => (/culp|guilty/i.test(v || "") && !/no |inocen|not/i.test(v || "") ? "culpable" : /inocen|innocent|not/i.test(v || "") ? "inocente" : "nulo");
const arr = (r) => (Array.isArray(r) ? r : Array.isArray(r?.data) ? r.data : []);
const trials = () => S.trials || [], votes = () => S.trialVotes || [], roles = () => S.trialRoles || [], evid = () => S.trialEvidence || [];
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

/* ---------- personajes: claves de API.CHARACTERS si existen; datos visuales del JSON ---------- */
let CH = {};
const chReady = fetch(new URL("../data/juicios-personajes.json", import.meta.url)).then((r) => r.json()).then((j) => { CH = j; }).catch((e) => { console.error(e); });
const charKeys = () => { const c = API.CHARACTERS; const k = Array.isArray(c) ? c.map((x) => (typeof x === "string" ? x : x?.key)).filter(Boolean) : c && typeof c === "object" ? Object.keys(c) : []; return k.length ? k : Object.keys(CH); };
const charInfo = (k) => { const c = API.CHARACTERS?.[k]; return { name: k || "?", color: "#667", emoji: "⚖️", role: "", quote: "", ...(CH[k] || {}), ...(c && typeof c === "object" ? c : {}) }; };
const portrait = (k, cls = "") => { const c = charInfo(k); return `<span class="jz-por ${cls}" style="--c:${esc(c.color)}" aria-hidden="true">${sprite(k, c)}</span>`; };

/* ---------- estado ---------- */
const fresh = () => ({ id: null, msgs: [], seen: new Set(), unsub: null, timer: 0, refs: [], last: 0, tick: 0, cancelType: null, rows: new Map(), status: null, pickRole: "", pickChar: "", speaker: null, loaded: false, busy: false, vseen: false, talking: false, focus: false, slam: null, sweat: "", trust: null, ft: 0, pin: false });
let st = fresh(), root = null;
const cur = () => trials().find((t) => Number(t.id) === st.id);
const myRole = (id = st.id) => roles().find((r) => Number(r.trial_id) === id && r.user_id === uid());
const hasJudge = (id) => roles().some((r) => Number(r.trial_id) === Number(id) && r.role === "juez");
function closeBtns(t) {
  const mine = !!myRole(Number(t.id)), old = Date.now() - Date.parse(t.opened_at) > STALE_MS;
  return (t.creator_id === uid() && !hasJudge(t.id) ? `<button class="jz-btn no" data-closenj="${esc(t.id)}">Cerrar juicio (sin juez)</button>` : "") + (mine && old ? `<button class="jz-btn no" data-closestale="${esc(t.id)}">Cerrar por inactividad</button>` : "");
}
const openTrial = () => trials().find((t) => t.status === "open");

async function call(fn, ...a) {
  if (typeof API[fn] !== "function") { toast("El tribunal aún no está disponible (falta el backend).", true); return null; }
  try { const r = await API[fn](...a); if (r && r.error) throw r.error; return r ?? true; }
  catch (e) { toast(e?.message || "No se pudo completar la acción", true); return null; }
}
async function act(fn, ...a) { const r = await call(fn, ...a); if (r) { await reload(); render(); } return r; }

/* ---------- LOBBY ---------- */
const votesOf = (id) => votes().filter((v) => v.trial_id === id);
const no = (id) => String(id).padStart(3, "0");
const stamp = (id, cls = "") => `<span class="jz-stamp ${cls}">CASO Nº ${esc(no(id))}</span>`;
function bar(id) {
  const v = votesOf(id), ap = v.filter((x) => x.approve).length, rj = v.length - ap;
  return `<div class="jz-vbar" role="img" aria-label="${ap} de ${NEED} aprobaciones, ${rj} rechazos"><span class="ok" style="width:${Math.min(100, ap / NEED * 100)}%"></span></div><small>${ap}/${NEED} aprobaciones${rj ? ` · ${rj}/${NEED} rechazos` : ""}</small>`;
}
function caseHTML(t) { return `<h4 class="jz-ct">${esc(t.title)}</h4><dl class="jz-meta"><div><dt>Acusado</dt><dd>${esc(t.defendant)}</dd></div><div><dt>Cargo</dt><dd>${esc(t.charge)}</dd></div><div><dt>Propone</dt><dd>${esc(who(t.creator_id))}</dd></div></dl><p class="jz-case">${esc(t.case_text)}</p>`; }
function lobbyHTML() {
  const all = trials(), op = openTrial(), mine = uid();
  const prop = all.filter((t) => t.status === "proposed"), appr = all.filter((t) => t.status === "approved"), done = all.filter((t) => t.status === "closed" || t.status === "rejected");
  const sorted = (l) => l.slice().sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  let h = op ? `<section class="jz-live" aria-label="Juicio en curso"><span class="jz-ribbon">⚖ CASO EN CURSO</span>${stamp(op.id)}${caseHTML(op)}<p class="jz-meta2">${roles().filter((r) => Number(r.trial_id) === Number(op.id)).length} participantes en sala</p><div class="jz-row"><button class="jz-btn big" data-enter="${esc(op.id)}">⚖ Entrar al tribunal</button>${closeBtns(op)}</div></section>`
    : `<section class="jz-live idle"><p>El tribunal está vacío. Propón un caso o abre uno aprobado.</p></section>`;
  h += `<h3 class="jz-h">Propuestas</h3><div class="jz-notes">` + (prop.length ? sorted(prop).map((t) => {
    const mv = votesOf(t.id).find((v) => v.user_id === mine), own = t.creator_id === mine;
    return `<article class="jz-note"><i class="jz-pin" aria-hidden="true"></i>${caseHTML(t)}${bar(t.id)}<div class="jz-row">` +
      (own ? `<small>Es tu propuesta: la votan los demás.</small>` : mv ? `<span class="jz-stamp ${mv.approve ? "ok" : "no"} fixed">${mv.approve ? "APROBADO" : "RECHAZADO"}</span><small>Tu voto</small>` : S.isAdmin ? "" : `<button class="jz-btn stamp ok" data-vote="${esc(t.id)}" data-ap="1">APROBAR</button><button class="jz-btn stamp no" data-vote="${esc(t.id)}" data-ap="0">RECHAZAR</button>`) +
      (S.isAdmin ? `<button class="jz-btn stamp ok" data-force="approved" data-id="${esc(t.id)}">Forzar aprobar</button><button class="jz-btn stamp no" data-force="rejected" data-id="${esc(t.id)}">Forzar rechazar</button>` : "") + `</div></article>`;
  }).join("") : `<p class="jz-empty">Sin propuestas pendientes.</p>`) + `</div>`;
  h += `<h3 class="jz-h">Cola de aprobados</h3><div class="jz-notes">` + (appr.length ? sorted(appr).map((t) => {
    const can = t.creator_id === mine || S.isAdmin;
    return `<article class="jz-card folder"><span class="jz-tab">${stamp(t.id)}</span>${caseHTML(t)}<div class="jz-row">${can ? `<button class="jz-btn big" data-open="${esc(t.id)}" ${op ? 'disabled aria-describedby="jzWhy"' : ""}>Abrir juicio</button>${op ? `<small id="jzWhy">Ya hay un juicio abierto: espera a que termine.</small>` : ""}` : `<small>Lo abre ${esc(who(t.creator_id))} o el admin.</small>`}</div></article>`;
  }).join("") : `<p class="jz-empty">Nada en cola.</p>`) + `</div>`;
  h += `<h3 class="jz-h">Archivo de casos</h3><div class="jz-notes">` + (done.length ? sorted(done).map((t) => `<article class="jz-card folder done"><span class="jz-tab">${stamp(t.id)}</span><h4 class="jz-ct">${esc(t.title)}</h4><p class="jz-meta2">${esc(t.defendant)} · ${esc(t.charge)}</p>` +
    (t.status === "rejected" ? `<span class="jz-badge rej">Rechazado</span>` : `<span class="jz-badge v-${vnorm(t.verdict)}">${esc(VL[vnorm(t.verdict)])}</span>${t.verdict_text ? `<p class="jz-case">${esc(t.verdict_text)}</p>` : ""}<small>${esc(fdate(t.closed_at))}</small><div class="jz-row"><button class="jz-btn" data-enter="${esc(t.id)}">Ver acta</button></div>`) + `</article>`).join("") : `<p class="jz-empty">Aún no hay juicios cerrados.</p>`) + `</div>`;
  return h;
}
const FORM = `<form id="jzPropose" class="jz-form" hidden novalidate aria-label="Nuevo caso">
  <div class="jz-fhead"><b>NUEVO CASO</b><span>EXPEDIENTE SIN NÚMERO</span></div>
  <label>Título<input id="jzfT" maxlength="80" autocomplete="off" required></label>
  <label>Caso<textarea id="jzfC" rows="4" maxlength="${MAXCASE}" required></textarea></label>
  <label>Acusado<input id="jzfD" maxlength="60" autocomplete="off" required></label>
  <label>Cargo<input id="jzfG" maxlength="120" autocomplete="off" required></label>
  <p class="jz-err" id="jzfE" role="alert"></p>
  <div class="jz-row"><button class="jz-btn big" type="submit">Enviar propuesta</button><button class="jz-btn" type="button" data-act="cancel">Cancelar</button></div></form>`;
const SHELL = `<div id="jzLobby"><header class="jz-title"><h2 class="jz-logo"><span aria-hidden="true">⚖</span> JUICIOS</h2><p>Tribunal Pokémon Z · un juicio a la vez · protestos, pruebas y sentencia</p><button class="jz-btn big" data-act="propose">+ Nuevo caso</button></header>${FORM}<div id="jzList"></div></div><div id="jzCourt" hidden></div>`;
async function submitForm() {
  const v = (id) => $(id).value.trim(), e = $("jzfE");
  const [t, c, d, g] = [v("jzfT"), v("jzfC"), v("jzfD"), v("jzfG")];
  e.textContent = t.length < 4 ? "El título necesita al menos 4 caracteres." : c.length < 20 ? "Cuenta el caso con al menos 20 caracteres." : !d ? "Indica quién es el acusado." : !g ? "Indica el cargo." : "";
  if (e.textContent) return;
  if (await act("trialPropose", t, c, d, g)) { $("jzPropose").reset(); $("jzPropose").hidden = true; toast("Propuesta enviada. Necesita 2 aprobaciones.", false, true); }
}

/* ---------- SALA ---------- */
const COURT = (t) => `<div class="jz-cab"><div class="jz-bar"><button class="jz-btn" data-act="leave">← Lobby</button><div class="jz-bt">${stamp(t.id, "sm")}<h3>${esc(t.title)}</h3><small>${esc(t.defendant)} · ${esc(t.charge)}</small></div></div>
 <div class="jz-hud" id="jzTrust"></div>
 <div class="jz-room" id="jzScene"></div>
 <div class="jz-dlg" id="jzDlg" aria-hidden="true"><span class="jz-plate" id="jzName"></span><p id="jzText"></p><i class="jz-next">▼</i></div></div>
 <details class="jz-casebox"><summary>Ver el caso</summary><p>${esc(t.case_text)}</p></details>
 <div class="jz-main"><section class="jz-chat" aria-label="Registro del juicio"><h4 class="jz-sh">REGISTRO DEL TRIBUNAL</h4><div id="jzLog" class="jz-log" role="log" aria-live="polite" tabindex="0"></div><button class="jz-btn jz-new" id="jzNew" hidden data-act="down">↓ Mensajes nuevos</button>
   <form id="jzSay" class="jz-say" autocomplete="off"><textarea id="jzTa" rows="2" maxlength="${MAXC}" placeholder="Habla ante el tribunal… (Enter envía, Mayús+Enter salto)" aria-label="Mensaje"></textarea><small id="jzCnt">0/${MAXC}</small>
   <div class="jz-row" id="jzActs"></div></form></section>
  <aside class="jz-side"><div id="jzRole"></div><section class="jz-rec" aria-label="Actas del tribunal"><h4 class="jz-sh">ACTAS DEL TRIBUNAL</h4><div id="jzEv" class="jz-cards"></div>
   <details class="jz-addev"><summary>Añadir prueba</summary><form id="jzEvF"><input id="jzEvT" maxlength="60" placeholder="Título" aria-label="Título de la prueba"><textarea id="jzEvD" rows="2" maxlength="300" placeholder="Descripción" aria-label="Descripción"></textarea><button class="jz-btn" type="submit">Añadir</button></form></details></section></aside></div>`;

// un ocupante de la sala: sprite detrás, frente del mueble delante con sello y placa
function pos(cls, r, label, seal) {
  const c = r ? charInfo(r.character) : null, me = r && st.speaker === r.user_id;
  const state = (me && st.talking ? " talk" : "") + (me && st.slam ? " slam" : "") + (r && st.sweat === r.role ? " sweat" : "");
  return `<div class="jz-pos ${cls}"><div class="jz-occ${state}${r ? "" : " empty"}">${r ? sprite(r.character, c) : silhouette(1)}</div><div class="jz-front">${seal}<span class="jz-nm">${r ? esc(c.name) + `<small>${esc(who(r.user_id))}</small>` : `${esc(label)}: vacante`}</span></div></div>`;
}
function renderScene() {
  const rs = roles().filter((r) => Number(r.trial_id) === st.id), by = (k) => rs.filter((r) => r.role === k);
  const pubs = by("publico"), gal = Array.from({ length: 11 }, (_, i) => (pubs[i] ? `<div class="jz-g" title="${esc(charInfo(pubs[i].character).name)}">${sprite(pubs[i].character, charInfo(pubs[i].character))}</div>` : `<div class="jz-g sil">${silhouette(i)}</div>`)).join("");
  const sp = st.focus && st.speaker ? rs.find((r) => r.user_id === st.speaker) : null;
  const focus = sp ? `<div class="jz-focus r-${esc(sp.role)}${st.slam ? " slam" : ""}"><div class="jz-fbg"></div><div class="jz-occ${st.talking ? " talk" : ""}${st.slam ? " slam" : ""}">${sprite(sp.character, charInfo(sp.character))}</div><div class="jz-fdesk"></div></div>` : "";
  $("jzScene").innerHTML = `<div class="jz-wall"></div><div class="jz-banner l"></div><div class="jz-banner r"></div><div class="jz-crest" aria-hidden="true">⚖</div>
   ${pos("bench", by("juez")[0], "Juez", `<span class="jz-gvl" aria-hidden="true"></span><span class="jz-seal gold">JUEZ</span>`)}
   ${pos("fis", by("fiscal")[0], "Fiscal", `<span class="jz-seal red">FISCALÍA</span>`)}
   ${pos("stand", by("testigo")[0], "Testigo", `<span class="jz-seal wood">TESTIGO</span>`)}
   ${pos("def", by("defensa")[0], "Defensa", `<span class="jz-seal blue">DEFENSA</span>`)}
   ${by("testigo").length > 1 ? `<span class="jz-more">+${by("testigo").length - 1} testigo(s)</span>` : ""}
   <div class="jz-floor" aria-hidden="true"></div><div class="jz-gal" role="group" aria-label="Galería: ${pubs.length} en el público">${gal}</div>${focus}`;
  const t = cur(), tr = Math.max(0, Math.min(5, +t?.judge_trust || 0)), pen = (k) => Math.min(5, by(k).reduce((n, r) => n + (+r.penalties || 0), 0));
  const hit = st.trust != null && tr < st.trust; st.trust = tr;
  const pips = (n) => `<b class="pips" role="img" aria-label="${n} de 5">${"<i class=\"on\"></i>".repeat(n)}${"<i></i>".repeat(5 - n)}</b>`;
  const h = $("jzTrust"); h.classList.toggle("hit", hit); if (hit) { clearTimeout(st.ht); st.ht = setTimeout(() => $("jzTrust")?.classList.remove("hit"), 1800); }
  h.innerHTML = `<div class="jz-cred"><b>CREDIBILIDAD</b><div class="jz-gauge" role="img" aria-label="Credibilidad del juez: ${tr} de 5"><span style="width:${tr * 20}%"></span></div><em>${tr}/5</em></div><div class="jz-penal fis"><i class="jz-ico" aria-hidden="true">⚖</i><span>FISCALÍA</span>${pips(pen("fiscal"))}</div><div class="jz-penal def"><i class="jz-ico" aria-hidden="true">⚖</i><span>DEFENSA</span>${pips(pen("defensa"))}</div>`;
}
function renderRole() {
  const t = cur(), me = myRole(), rs = roles().filter((r) => Number(r.trial_id) === st.id), closed = t?.status !== "open";
  const a = document.activeElement, box = $("jzRole");
  // no pisar el formulario del veredicto si tiene foco o texto
  if (!closed && me?.role === "juez" && box.querySelector("#jzVF") && (box.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || $("jzVT")?.value)) return renderActs();
  let h = `<h4 class="jz-sh">TU PAPEL</h4>`;
  if (me) { const c = charInfo(me.character); h += `<div class="jz-me">${portrait(me.character)}<div><b>${esc(c.name)}</b><br><small>${esc(RL[me.role] || me.role)}</small><br><small>«${esc(c.quote)}»</small></div></div>${closed ? "" : `<button class="jz-btn" data-act="release">Soltar rol</button>`}`; }
  else if (closed) h += `<p class="jz-empty">Sesión cerrada.</p>`;
  if (!closed && t) { const cb = closeBtns(t); if (cb) h += `<div class="jz-row">${cb}</div>`; }
  if (!me && !closed) {
    const takenChar = new Map(rs.map((r) => [r.character, r.user_id]));
    const sug = st.pickChar ? charInfo(st.pickChar).role : "";
    h += `<div class="jz-roles" role="group" aria-label="Rol">${ROLES.map((k) => { const busy = SINGLE.has(k) && rs.some((r) => r.role === k); return `<button type="button" class="jz-chip" data-role="${k}" aria-pressed="${st.pickRole === k}" ${busy ? "disabled" : ""}>${RL[k]}${busy ? " (ocupado)" : ""}${sug === k ? " ★" : ""}</button>`; }).join("")}</div>
     <div class="jz-chars" role="group" aria-label="Personaje">${charKeys().map((k) => { const c = charInfo(k), tk = takenChar.has(k); return `<button type="button" class="jz-pick" data-char="${esc(k)}" aria-pressed="${st.pickChar === k}" ${tk ? "disabled" : ""} title="${esc(c.name)}${tk ? " (elegido)" : ""}">${portrait(k)}<span>${esc(c.name)}</span></button>`; }).join("")}</div>
     <button class="jz-btn big" data-act="claim" ${st.pickRole && st.pickChar ? "" : "disabled"}>Tomar asiento</button>`;
  }
  if (!closed && me?.role === "juez") h += `<details class="jz-verd"><summary>🔨 Dictar veredicto</summary><form id="jzVF"><select id="jzVV" aria-label="Veredicto"><option value="culpable">Culpable</option><option value="inocente">Inocente</option><option value="nulo">Juicio nulo</option></select><textarea id="jzVT" rows="3" maxlength="${MAXV}" placeholder="Fundamentos de la sentencia" aria-label="Texto del veredicto"></textarea><button class="jz-btn big no" type="submit">Dictar sentencia</button></form></details>`;
  box.innerHTML = h;
  renderActs();
}
function renderActs() {
  const me = myRole(), t = cur(), on = t?.status === "open" && me;
  $("jzSay").classList.toggle("off", !on);
  $("jzTa").disabled = !on;
  const lawyer = on && (me.role === "fiscal" || me.role === "defensa"), sel = $("jzEvSel");
  if (sel && document.activeElement === sel) return;
  const pv = sel?.value || "", ev = evid().filter((e) => Number(e.trial_id) === st.id);
  $("jzActs").innerHTML = `<button class="jz-btn big" type="submit" ${on ? "" : "disabled"}>Hablar</button>` + (lawyer ? `<button type="button" class="jz-btn obj" data-say="objection">¡PROTESTO!</button><button type="button" class="jz-btn hold" data-say="holdit">¡UN MOMENTO!</button><select id="jzEvSel" aria-label="Prueba para ¡TOMA ESO!"><option value="">Prueba…</option>${ev.map((e) => `<option value="${esc(e.id)}" ${String(e.id) === pv ? "selected" : ""}>${esc(e.title)}</option>`).join("")}</select><button type="button" class="jz-btn take" data-say="takethat">¡TOMA ESO!</button>` : "") + (!me && t?.status === "open" ? `<small>Elige rol y personaje para hablar.</small>` : "");
}
function renderEv() {
  const list = evid().filter((e) => Number(e.trial_id) === st.id), on = cur()?.status === "open" && myRole();
  $("jzEv").innerHTML = list.length ? list.map((e) => `<article class="jz-evc"><span class="ico" aria-hidden="true">${evIcon(e.id)}</span><div><b>${esc(e.title)}</b><small>${esc(e.descr)}</small></div>${on ? `<button class="jz-btn presentar" data-present="${esc(e.id)}">¡Presentar!</button>` : ""}</article>`).join("") : `<p class="jz-empty">Sin pruebas todavía.</p>`;
  $("jzEvF").parentElement.hidden = !on;
}
// tarjeta de prueba lanzada hacia la escena
function flyCard(btn) {
  const c = btn.closest(".jz-evc"), room = $("jzScene");
  if (!c || !room || matchMedia("(prefers-reduced-motion: reduce)").matches || !c.animate) return;
  const a = c.getBoundingClientRect(), b = room.getBoundingClientRect(), n = c.cloneNode(true);
  n.classList.add("jz-fly"); n.querySelector("button")?.remove();
  Object.assign(n.style, { position: "fixed", left: a.left + "px", top: a.top + "px", width: a.width + "px", margin: 0, zIndex: 9998, pointerEvents: "none" });
  document.body.appendChild(n);
  const dx = b.left + b.width / 2 - a.width / 2 - a.left, dy = b.top + b.height * .4 - a.height / 2 - a.top;
  n.animate([{ transform: "none" }, { transform: `translate(${dx}px,${dy}px) rotate(540deg) scale(1.4)`, offset: .75 }, { transform: `translate(${dx}px,${dy}px) rotate(560deg) scale(1.7)`, opacity: 0 }], { duration: 750, easing: "cubic-bezier(.2,.8,.3,1)" }).onfinish = () => n.remove();
}

function rowFor(m) {
  const r = roles().find((x) => Number(x.trial_id) === Number(m.trial_id) && x.user_id === m.user_id), c = r ? charInfo(r.character) : null;
  const row = el("div", "jz-msg k-" + m.kind);
  if (m.kind === "system") { row.appendChild(el("span", "jz-sys", m.body)); return row; }
  const av = el("span", "jz-av"); av.setAttribute("aria-hidden", "true"); if (c) av.innerHTML = sprite(r.character, c);
  const bd = el("div", "jz-bd"), head = el("div", "jz-mh"); head.append(el("b", "", c ? c.name : who(m.user_id)), el("small", "", (c ? who(m.user_id) + " · " : "") + (r ? RL[r.role] : "") + " " + fdate(m.created_at)));
  if (c) row.style.setProperty("--c", c.color);
  let body = m.body;
  if (m.kind === "evidence") { const e = evid().find((x) => Number(x.id) === Number(m.evidence_id)); body = "📁 Presenta: " + (e ? e.title + " — " + e.descr : m.body); }
  const tag = { objection: "¡PROTESTO!", holdit: "¡UN MOMENTO!", takethat: "¡TOMA ESO!" }[m.kind];
  bd.append(head);
  if (tag) bd.appendChild(el("span", "jz-kt", tag));
  bd.appendChild(el("p", "", body));
  if (m.kind === "objection" && m.ruling) bd.appendChild(el("span", "jz-kt " + m.ruling, m.ruling === "sustained" ? "Sostenida" : "Denegada"));
  else if (m.kind === "objection" && myRole()?.role === "juez" && cur()?.status === "open") {
    const b = el("div", "jz-row");
    for (const [s, l] of [[true, "Sostenida"], [false, "Denegada"]]) { const x = el("button", "jz-btn " + (s ? "ok" : "no"), l); x.type = "button"; x.dataset.rule = m.id; x.dataset.s = s ? "1" : "0"; b.appendChild(x); }
    bd.appendChild(b);
  }
  row.append(av, bd);
  return row;
}
function setRuling(m) {
  const o = st.msgs.find((x) => x.id === m.id); if (!o || o.ruling === m.ruling) return;
  o.ruling = m.ruling; const rw = st.rows.get(o.id); if (rw) { const n = rowFor(o); rw.replaceWith(n); st.rows.set(o.id, n); }
}
function onEv(ev) {
  const r = ev?.row || ev?.old;
  if (st.id == null || !r) return;
  if (ev.table === "trial_messages") { if (ev.type === "INSERT") addMsg(ev.row, true); else if (ev.type === "UPDATE") setRuling(ev.row); }
  else reload().then(render);
}
function addMsg(m, live) {
  if (!m || m.id == null || st.seen.has(m.id) || Number(m.trial_id) !== st.id) return;
  st.seen.add(m.id); st.msgs.push(m);
  const log = $("jzLog"); if (!log) return;
  const near = log.scrollHeight - log.scrollTop - log.clientHeight < 90;
  const rw = rowFor(m); st.rows.set(m.id, rw); log.appendChild(rw);
  if (near || m.user_id === uid()) log.scrollTop = log.scrollHeight; else $("jzNew").hidden = false;
  if (!live) return;
  if (m.kind === "system") { reload().then(render); return; }
  speak(m, Date.now() - Date.parse(m.created_at) < 20000);
}
// el personaje «dice» el mensaje en la caja de diálogo (primer plano, boca animada); fx = con splash de objeción
function speak(m, fx) {
  const r = roles().find((x) => Number(x.trial_id) === st.id && x.user_id === m.user_id), c = r ? charInfo(r.character) : null, name = c ? c.name : who(m.user_id);
  st.cancelType?.(); clearTimeout(st.ft);
  const kind = FX.SPLASH[m.kind] ? m.kind : null;
  Object.assign(st, { speaker: m.user_id, talking: true, focus: true, slam: fx && kind ? kind : null, sweat: fx && kind && r ? { fiscal: "defensa", defensa: "fiscal" }[r.role] || "" : "" });
  renderScene();
  $("jzName").textContent = name; $("jzDlg").classList.remove("done");
  const e = m.kind === "evidence" ? evid().find((x) => Number(x.id) === Number(m.evidence_id)) : null;
  st.cancelType = FX.typewriter($("jzText"), e ? "Presento: " + e.title : m.body, () => {
    st.talking = false; $("jzDlg")?.classList.add("done"); document.querySelectorAll(".jz-occ.talk").forEach((n) => n.classList.remove("talk"));
    if (!st.pin) st.ft = setTimeout(() => { Object.assign(st, { focus: false, slam: null, sweat: "" }); if (st.id != null && $("jzScene")) renderScene(); }, 3200);
  });
  if (fx && kind) { FX.splash(kind, name, sprite(r?.character, c || {}, "slam")); if (m.kind === "objection") reload().then(render); }
}
async function poll() {
  if (st.id == null) return;
  const last = st.msgs.reduce((a, m) => Math.max(a, +m.id || 0), 0);
  const id = st.id;
  try {
    arr(await API.trialMessages(id, last, 100)).sort((a, b) => a.id - b.id).forEach((m) => id === st.id && addMsg(m, st.loaded));
    if (id === st.id && st.msgs.some((m) => m.kind === "objection" && !m.ruling)) arr(await API.trialMessages(id, 0, 100)).forEach((m) => id === st.id && m.ruling && setRuling(m));   // respaldo del UPDATE realtime
  } catch (e) { /* backend aún sin desplegar */ }
}
function openCourt(t) {
  $("jzLobby").hidden = true; const c = $("jzCourt"); c.hidden = false; c.innerHTML = COURT(t);
  renderScene(); renderRole(); renderEv();
  $("jzText").textContent = "El tribunal está en sesión."; $("jzName").textContent = "TRIBUNAL"; $("jzDlg").classList.add("done");
}
let entering = false;
async function enter(id) {
  id = Number(id);
  if (entering) return;
  entering = true;
  try {
    await chReady;
    st = { ...fresh(), id, timer: st.timer, refs: st.refs }; st.status = cur()?.status;
    const t = cur(); if (!t) { st.id = null; return; }
    openCourt(t);
    await poll(); if (st.id !== id) return;
    st.loaded = true;
    if (t.status === "open" && typeof API.subscribeTrial === "function") { try { const u = API.subscribeTrial(id, onEv); if (st.id === id) st.unsub = u; else u(); } catch (e) { console.error(e); } }
    $("jzLog").scrollTop = 1e9;
  } finally { entering = false; }
}
function leave() {
  try { st.unsub?.(); } catch (e) {}
  st.cancelType?.(); clearTimeout(st.ft); clearTimeout(st.ht); FX.stopFx();
  st = { ...fresh(), timer: st.timer, refs: st.refs };
  const c = $("jzCourt"); if (c) { c.hidden = true; c.innerHTML = ""; }
  const l = $("jzLobby"); if (l) l.hidden = false; render();
}

async function say(kind) {
  const sid = Number($("jzEvSel")?.value) || null;
  if (kind === "takethat" && !sid) return toast("Elige la prueba con la que respondes.", true);
  const ta = $("jzTa"), me = myRole(), now = Date.now();
  if (!me) return toast("Elige primero rol y personaje.", true);
  let body = ta.value.trim().slice(0, MAXC);
  if (kind === "chat" && !body) return;
  if (now - st.last < 1200) return toast("Despacio, letrado: un mensaje por segundo.", true);
  if (!body) body = { objection: "¡Protesto, Su Señoría!", holdit: "¡Un momento!", takethat: "¡Toma eso!" }[kind];
  st.last = now;
  if (await call("trialSay", st.id, kind, body, kind === "takethat" ? sid : null)) { ta.value = ""; $("jzCnt").textContent = "0/" + MAXC; poll(); }
}

/* ---------- eventos ---------- */
async function onClick(e) {
  const t = (s) => e.target.closest(s), g = (s, a) => t(s)?.getAttribute(a);
  if (t("[data-enter]")) return enter(Number(g("[data-enter]", "data-enter")));
  if (t("[data-vote]")) return act("trialVote", Number(g("[data-vote]", "data-vote")), g("[data-vote]", "data-ap") === "1");
  if (t("[data-force]")) return act("trialAdminForce", Number(g("[data-force]", "data-id")), g("[data-force]", "data-force"));
  if (t("[data-open]")) { const id = Number(g("[data-open]", "data-open")); if (await act("trialOpen", id)) enter(id); return; }
  if (t("[data-closenj]")) { const id = Number(g("[data-closenj]", "data-closenj")); if (await ask("¿Cerrar el juicio sin juez como nulo?", "Cerrar")) await act("trialClose", id, "nulo", "Juicio cerrado sin juez"); return; }
  if (t("[data-closestale]")) return act("trialCloseStale", Number(g("[data-closestale]", "data-closestale")));
  const a = t("[data-act]")?.dataset.act;
  if (a === "propose") { const f = $("jzPropose"); f.hidden = !f.hidden; if (!f.hidden) $("jzfT").focus(); }
  else if (a === "cancel") $("jzPropose").hidden = true;
  else if (a === "leave") leave();
  else if (a === "down") { const l = $("jzLog"); l.scrollTop = l.scrollHeight; $("jzNew").hidden = true; }
  else if (a === "release") act("trialReleaseRole", st.id);
  else if (a === "claim") { if (await act("trialClaimRole", st.id, st.pickRole, st.pickChar)) { st.pickRole = st.pickChar = ""; renderRole(); } }
  else if (t("[data-role]")) { st.pickRole = g("[data-role]", "data-role"); renderRole(); }
  else if (t("[data-char]")) { st.pickChar = g("[data-char]", "data-char"); const s = charInfo(st.pickChar).role; if (!st.pickRole && s && !(SINGLE.has(s) && roles().some((r) => r.trial_id === st.id && r.role === s))) st.pickRole = s; renderRole(); }
  else if (t("[data-say]")) say(g("[data-say]", "data-say"));
  else if (t("[data-present]")) { if (!myRole()) return toast("Elige rol y personaje primero.", true); const ev = evid().find((x) => Number(x.id) === Number(g("[data-present]", "data-present"))); if (ev) flyCard(t("[data-present]")); if (ev && (await call("trialSay", st.id, "evidence", ev.title, Number(ev.id)))) poll(); }
  else if (t("[data-rule]")) { const b = t("[data-rule]"), mid = Number(b.dataset.rule), s = b.dataset.s === "1"; if (await act("trialRuleObjection", st.id, mid, s)) setRuling({ id: mid, ruling: s ? "sustained" : "overruled" }); }
}
async function onSubmit(e) {
  e.preventDefault();
  if (e.target.id === "jzPropose") return submitForm();
  if (e.target.id === "jzSay") return say("chat");
  if (e.target.id === "jzEvF") { const ti = $("jzEvT").value.trim(), d = $("jzEvD").value.trim(); if (!ti || !d) return toast("La prueba necesita título y descripción.", true); if (await act("trialAddEvidence", st.id, ti, d)) { $("jzEvT").value = $("jzEvD").value = ""; } }
  if (e.target.id === "jzVF") {
    const v = $("jzVV").value, tx = $("jzVT").value.trim();
    if (tx.length < 5) return toast("Escribe los fundamentos (mín. 5 caracteres).", true);
    if (!(await ask(`¿Dictar sentencia: ${VL[v]}? No se puede deshacer.`, "Dictar"))) return;
    if (await call("trialClose", st.id, v, tx.slice(0, MAXV))) { st.status = "closed"; await reload(); FX.verdict(v, () => { render(); }, tx); render(); }
  }
}
function onInput(e) { if (e.target.id === "jzTa") $("jzCnt").textContent = `${e.target.value.length}/${MAXC}`; }
function onKey(e) { if (e.target.id === "jzTa" && e.key === "Enter" && !e.shiftKey) { e.preventDefault(); say("chat"); } }

/* ---------- ciclo de vida ---------- */
const refsNow = () => [S.trials, S.trialVotes, S.trialRoles, S.trialEvidence, S.players];
function render() {
  if (!root) return;
  if (st.id == null) { $("jzList").innerHTML = lobbyHTML(); return; }
  if (!cur()) return leave();
  renderScene(); renderRole(); renderEv();
  const s = cur().status;
  if (s === "closed" && st.status === "open") { st.status = s; const t = cur(); st.cancelType?.(); FX.verdict(vnorm(t.verdict), null, t.verdict_text || ""); $("jzText").textContent = (VL[vnorm(t.verdict)] || "") + ". " + (t.verdict_text || ""); try { st.unsub?.(); } catch (e) {} st.unsub = null; }
  st.status = s;
}
function tick() {
  if (!root) return;
  if (!S.user) return resetJuicios();
  if (root.offsetParent === null) return pause();
  if (document.hidden) return;
  const r = refsNow();
  if (r.some((x, i) => x !== st.refs[i])) { st.refs = r; render(); }
  if (st.id != null && ++st.tick % 5 === 0) poll();   // respaldo por si el canal en vivo se cae
}
const pause = () => { clearInterval(st.timer); st.timer = 0; };
function resume() { if (!st.timer) st.timer = setInterval(tick, 1000); }
export function renderJuicios() { if (root && root.offsetParent !== null) { resume(); st.refs = refsNow(); render(); } }
// al salir de la pestaña: sin canal, timers ni efectos (la sala se reabre desde el lobby)
export function stopJuicios() { if (!root) return; if (st.id != null) leave(); pause(); FX.stopFx(); }
// cierre de sesión
export function resetJuicios() {
  try { st.unsub?.(); } catch (e) {}
  pause(); FX.stopFx(); st.cancelType?.();
  if (root) { root.removeEventListener("click", onClick); root.removeEventListener("submit", onSubmit); root.removeEventListener("input", onInput); root.removeEventListener("keydown", onKey); root.innerHTML = ""; }
  root = null; st = fresh();
}
export function mountJuicios(host) {
  if (root) return renderJuicios();
  root = host; host.classList.add("jz");
  host.innerHTML = SHELL;
  host.addEventListener("click", onClick); host.addEventListener("submit", onSubmit); host.addEventListener("input", onInput); host.addEventListener("keydown", onKey);
  renderJuicios();
}

// Solo para preview/juicios-demo.html: monta la MISMA presentación con datos simulados, sin red ni login.
export async function mountDemo(host, m) {
  Object.assign(S, { user: { id: m.me }, players: m.players, trials: m.trials, trialVotes: m.votes || [], trialRoles: m.roles || [], trialEvidence: m.evidence || [], isAdmin: !!m.admin });
  root = host; host.classList.add("jz"); host.innerHTML = SHELL;
  await chReady;
  if (!m.court) { render(); return; }
  st = { ...fresh(), id: m.court, pin: true }; openCourt(cur());
  (m.msgs || []).forEach((x) => addMsg(x, false));
  if (m.speak) { speak(m.speak, false); st.cancelType(); }
  if (m.focus === false) { st.focus = false; renderScene(); }
}
export const demoFx = { splash: (kind, uidSpeaker) => { const r = roles().find((x) => x.user_id === uidSpeaker); FX.splash(kind, r ? charInfo(r.character).name : "", sprite(r?.character, r ? charInfo(r.character) : {}, "slam")); }, verdict: FX.verdict };

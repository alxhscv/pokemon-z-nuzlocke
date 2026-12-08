// Pestaña Juicios (estilo Ace Attorney): lobby de propuestas + sala de tribunal en vivo. Backend en api.js (trial*).
import { $, S, esc, toast } from "./core.js";
import { ask } from "./dex.js";
import { reload } from "./data.js";
import * as API from "./api.js";   // import en espacio de nombres: la pestaña carga aunque falte alguna función del backend
import * as FX from "./juicios-fx.js";
import { sprite, silhouette, evIcon, scales, probeSprites, probeBg } from "./juicios-art.js";

const MAXC = API.TRIAL_MSG_MAX ?? 280, MAXCASE = API.TRIAL_CASE_MAX ?? 800, MAXV = API.TRIAL_VERDICT_MAX ?? 300, STALE_MS = 6 * 3600e3, NEED = 2, ROLES = ["juez", "fiscal", "defensa", "testigo", "publico"], SINGLE = new Set(["juez", "fiscal", "defensa"]);
const RL = { juez: "Juez", fiscal: "Fiscalía", defensa: "Defensa", testigo: "Testigo", publico: "Público" };
const VL = { culpable: "Culpable", inocente: "No culpable", nulo: "Juicio nulo" };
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
let st = fresh(), root = null, gen = 0, artGen = 0;   // gen: cambia al salir de la pestaña/sala y anula enter() pendientes
const ST = new Proxy({}, { get: (_, k) => st[k], set: (_, k, v) => { st[k] = v; return true; } });   // la sala real; `st` se reasigna, el proxy siempre apunta al vigente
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
  const seal = (i) => (i < ap ? `<i class="jz-seal ok" title="Aprobado">✓</i>` : i < Math.min(NEED, rj) ? `<i class="jz-seal no" title="Rechazado">✕</i>` : `<i class="jz-seal" title="Voto pendiente"></i>`);
  return `<div class="jz-vbar" role="img" aria-label="${ap} de ${NEED} aprobaciones, ${rj} rechazos"><span class="jz-seals">${Array.from({ length: NEED }, (_, i) => seal(i)).join("")}</span><span class="jz-vtrack"><span class="ok" style="width:${Math.min(100, ap / NEED * 100)}%"></span></span></div><small>${ap}/${NEED} aprobaciones${rj ? ` · ${rj}/${NEED} rechazos` : ""}</small>`;
}
function caseHTML(t) { return `<h4 class="jz-ct">${esc(t.title)}</h4><dl class="jz-meta"><div><dt>Acusado</dt><dd>${esc(t.defendant)}</dd></div><div><dt>Cargo</dt><dd>${esc(t.charge)}</dd></div><div><dt>Propone</dt><dd>${esc(who(t.creator_id))}</dd></div></dl><p class="jz-case">${esc(t.case_text)}</p>`; }
function lobbyHTML() {
  const all = trials(), op = openTrial(), mine = uid();
  const prop = all.filter((t) => t.status === "proposed"), appr = all.filter((t) => t.status === "approved"), done = all.filter((t) => t.status === "closed" || t.status === "rejected");
  const sorted = (l) => l.slice().sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  let h = op ? `<section class="jz-live" aria-label="Juicio en curso"><span class="jz-ribbon">⚖ CASO EN CURSO</span>${stamp(op.id)}${caseHTML(op)}<p class="jz-meta2">${roles().filter((r) => Number(r.trial_id) === Number(op.id)).length} participantes en sala</p><div class="jz-row"><button class="jz-btn big" data-enter="${esc(op.id)}">⚖ Entrar al tribunal</button>${closeBtns(op)}</div></section>`
    : `<section class="jz-live idle"><p>El tribunal está vacío. Propón un caso o abre uno aprobado.</p></section>`;
  h += `<h3 class="jz-h">Propuestas${prop.length ? ` (${prop.length})` : ""}</h3><div class="jz-notes">` + (prop.length ? sorted(prop).map((t) => {
    const mv = votesOf(t.id).find((v) => v.user_id === mine), own = t.creator_id === mine;
    return `<article class="jz-note${mv ? (mv.approve ? " voted ok" : " voted no") : ""}"><i class="jz-pin" aria-hidden="true"></i><div class="jz-nh">${stamp(t.id, "sm")}<span class="jz-pend">PENDIENTE</span></div>${caseHTML(t)}${bar(t.id)}<div class="jz-row">` +
      (own ? `<small>Es tu propuesta: la votan los demás.</small>` : mv ? `<span class="jz-stamp ${mv.approve ? "ok" : "no"} fixed">${mv.approve ? "APROBADO" : "RECHAZADO"}</span><b class="jz-mine">TU VOTO</b>` : S.isAdmin ? "" : `<button class="jz-btn stamp ok" data-vote="${esc(t.id)}" data-ap="1">APROBAR</button><button class="jz-btn stamp no" data-vote="${esc(t.id)}" data-ap="0">RECHAZAR</button>`) +
      (S.isAdmin ? `<button class="jz-btn stamp ok" data-force="approved" data-id="${esc(t.id)}">Forzar aprobar</button><button class="jz-btn stamp no" data-force="rejected" data-id="${esc(t.id)}">Forzar rechazar</button>` : "") + `</div></article>`;
  }).join("") : `<div class="jz-empty jz-void"><span class="jz-void-ic" aria-hidden="true">${scales}</span><b>Ningún expediente sobre la mesa del juez</b><span>El tribunal espera su próximo caso.</span><button class="jz-btn big" data-act="propose">Abrir un nuevo caso</button></div>`) + `</div>`;
  h += `<h3 class="jz-h">Cola de aprobados</h3><div class="jz-notes">` + (appr.length ? sorted(appr).map((t) => {
    const can = t.creator_id === mine || S.isAdmin;
    return `<article class="jz-card folder"><span class="jz-tab">${stamp(t.id)}</span>${caseHTML(t)}<div class="jz-row">${can ? `<button class="jz-btn big" data-open="${esc(t.id)}" ${op ? 'disabled aria-describedby="jzWhy${t.id}"' : ""}>Abrir juicio</button>${op ? `<small id="jzWhy${t.id}">Ya hay un juicio abierto: espera a que termine.</small>` : ""}` : `<small>Lo abre ${esc(who(t.creator_id))} o el admin.</small>`}</div></article>`;
  }).join("") : `<p class="jz-empty">Nada en cola.</p>`) + `</div>`;
  h += `<h3 class="jz-h">Archivo de casos</h3><div class="jz-notes">` + (done.length ? sorted(done).map((t) => `<article class="jz-card folder done"><span class="jz-tab">${stamp(t.id)}</span><h4 class="jz-ct">${esc(t.title)}</h4><p class="jz-meta2">${esc(t.defendant)} · ${esc(t.charge)}</p>` +
    (t.status === "rejected" ? `<span class="jz-badge rej">Rechazado</span>` : `<span class="jz-badge v-${vnorm(t.verdict)}">${esc(VL[vnorm(t.verdict)])}</span>${t.verdict_text ? `<p class="jz-case">${esc(t.verdict_text)}</p>` : ""}<small>${esc(fdate(t.closed_at))}</small><div class="jz-row"><button class="jz-btn" data-enter="${esc(t.id)}">Ver acta</button></div>`) + `</article>`).join("") : `<p class="jz-empty">Aún no hay juicios cerrados.</p>`) + `</div>`;
  return h;
}
const FF = [["T", "Título del caso", 80, 4, "Ej.: El caso del Pikachu desaparecido", "Mínimo 4 caracteres."], ["C", "Descripción del caso", MAXCASE, 20, "Cuenta qué pasó, cuándo y dónde.", "Mínimo 20 caracteres."], ["D", "Acusado", 60, 1, "Nombre del acusado", "Obligatorio."], ["G", "Cargo", 120, 1, "De qué se le acusa", "Obligatorio."]];
const ffield = ([k, l, max, , ph, hint]) => `<div class="jz-fld" id="jzw${k}"><label for="jzf${k}">${l} <i aria-hidden="true">*</i></label>${k === "C" ? `<textarea id="jzf${k}" rows="5"` : `<input id="jzf${k}" autocomplete="off"`} maxlength="${max}" placeholder="${ph}" required aria-describedby="jzh${k} jze${k}">${k === "C" ? "</textarea>" : ""}<div class="jz-fmeta"><small id="jzh${k}">${hint}</small><small class="jz-fc" id="jzc${k}" aria-hidden="true">0/${max}</small></div><p class="jz-ferr" id="jze${k}" role="alert"></p></div>`;
const fld = (k) => ffield(FF.find((f) => f[0] === k));
const SEC = (n, t, inner) => `<section class="jz-sec" aria-labelledby="jzs${n}"><h4 class="jz-sech" id="jzs${n}"><b aria-hidden="true">${n}</b>${t}</h4>${inner}</section>`;
const FORM = `<form id="jzPropose" class="jz-form" hidden novalidate aria-labelledby="jzFT">
  <div class="jz-fhead"><b id="jzFT">NUEVO CASO</b><span>EXPEDIENTE SIN NÚMERO</span></div>
  <ol class="jz-steps" id="jzSteps" aria-hidden="true"><li>Caso</li><li>Acusado</li><li>Cargo</li></ol>
  <p class="jz-fnote">Rellena el expediente. Tu propuesta necesita ${NEED} aprobaciones del tribunal antes de abrirse.</p>
  <div class="jz-fgrid"><div class="jz-fsecs">${SEC(1, "El caso", fld("T") + fld("C"))}${SEC(2, "El acusado", fld("D"))}${SEC(3, "El cargo", fld("G"))}</div>
  <aside class="jz-prev" aria-hidden="true"><small class="jz-prevl">VISTA PREVIA DEL EXPEDIENTE</small><div class="jz-folder"><span class="jz-tab"><span class="jz-stamp">CASO Nº ---</span></span>
   <h4 class="jz-ct ph" id="jzpT">Título del caso</h4>
   <div class="jz-mug"><span class="jz-mugph">${silhouette(0)}</span><div><small>ACUSADO</small><b class="ph" id="jzpD">Nombre del acusado</b><small>CARGO</small><b class="ph" id="jzpG">Cargo pendiente</b></div></div>
   <p class="jz-case ph" id="jzpC">La descripción aparecerá aquí…</p><small class="jz-prevby" id="jzpB"></small>
   <span class="jz-seal-big" id="jzpS">PENDIENTE</span></div></aside></div>
  <p class="jz-err" id="jzfE" role="alert"></p>
  <div class="jz-row jz-fact"><button class="jz-btn big jz-present" type="submit" id="jzfS">PRESENTAR CASO</button><button class="jz-btn" type="button" data-act="cancel">Cancelar</button></div></form>`;
const SHELL = `<div id="jzLobby"><header class="jz-title"><small class="jz-rtag">ACTAS DEL TRIBUNAL · COURT RECORDS</small><button class="jz-btn big jz-corte" data-act="sim" aria-haspopup="dialog">⚖ LA CORTE</button><h2 class="jz-logo"><span aria-hidden="true">⚖</span> JUICIOS</h2><p>Tribunal Pokémon Z · un juicio a la vez · protestos, pruebas y sentencia</p><button class="jz-btn big" data-act="propose">+ Nuevo caso</button></header>${FORM}<div id="jzList"></div></div><div id="jzCourt" hidden></div>`;
const PHS = { jzpT: "Título del caso", jzpD: "Nombre del acusado", jzpG: "Cargo pendiente", jzpC: "La descripción aparecerá aquí…" };
// vista previa en vivo del expediente + pasos completados (todo con textContent)
function prev() {
  const v = Object.fromEntries(FF.map(([k]) => [k, $("jzf" + k).value.trim()])), ok = FF.map(([k, , , min]) => v[k].length >= min);
  [["jzpT", "T"], ["jzpD", "D"], ["jzpG", "G"], ["jzpC", "C"]].forEach(([id, k]) => { const n = $(id); n.textContent = v[k] || PHS[id]; n.classList.toggle("ph", !v[k]); });
  $("jzpB").textContent = "Propone: " + who(uid());
  const d = [ok[0] && ok[1], ok[2], ok[3]]; $("jzSteps").querySelectorAll("li").forEach((li, i) => li.classList.toggle("done", d[i]));
  $("jzPropose").classList.toggle("ready", ok.every(Boolean));
}
function clearForm() {
  const f = $("jzPropose"); f.reset(); f.hidden = true;
  FF.forEach(([k, , max]) => { $("jzw" + k).classList.remove("bad"); $("jzf" + k).removeAttribute("aria-invalid"); $("jze" + k).textContent = ""; $("jzc" + k).textContent = `0/${max}`; });
  $("jzfE").textContent = ""; f.classList.remove("stamped", "ready"); prev();
}
async function submitForm() {
  const f = $("jzPropose"), btn = $("jzfS"); if (btn.disabled) return;
  const vals = FF.map(([k]) => $("jzf" + k).value.trim());
  let first = null;
  FF.forEach(([k, , , min], i) => {
    const bad = vals[i].length < min, w = $("jzw" + k);
    w.classList.toggle("bad", bad); $("jzf" + k).setAttribute("aria-invalid", bad); $("jze" + k).textContent = bad ? (min > 1 ? `Faltan ${min - vals[i].length} caracteres como mínimo (${min}).` : "Este campo es obligatorio.") : "";
    if (bad && !first) first = k;
  });
  $("jzfE").textContent = first ? "Revisa los campos marcados." : "";
  if (first) return $("jzf" + first).focus();
  btn.disabled = true; f.setAttribute("aria-busy", "true"); btn.textContent = "Presentando…";
  f.classList.add("stamped"); $("jzpS").textContent = "PRESENTADO"; FX.gavel(1);   // sello sobre el expediente (con prefers-reduced-motion queda fijo, sin animación)
  let okSent = false;
  try {
    [okSent] = await Promise.all([act("trialPropose", ...vals), new Promise((r) => setTimeout(r, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 750))]);
    if (okSent) { clearForm(); toast("Propuesta enviada. Necesita 2 aprobaciones.", false, true); }
  } finally { btn.disabled = false; f.removeAttribute("aria-busy"); btn.textContent = "PRESENTAR CASO"; if (!okSent) { f.classList.remove("stamped"); $("jzpS").textContent = "PENDIENTE"; } }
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
  <aside class="jz-side"><div id="jzRole"></div><section class="jz-rec" aria-label="Actas de la Corte"><h4 class="jz-sh">ACTAS DE LA CORTE</h4><div id="jzEv" class="jz-cards"></div>
   <details class="jz-addev"><summary>Añadir a las actas</summary><form id="jzEvF"><input id="jzEvT" maxlength="60" placeholder="Título" aria-label="Título de la prueba"><textarea id="jzEvD" rows="2" maxlength="300" placeholder="Descripción" aria-label="Descripción"></textarea><button class="jz-btn" type="submit">Añadir</button></form></details></section></aside></div>`;

// un ocupante de la sala: sprite detrás, frente del mueble delante con sello y placa
function pos(cls, r, label, seal, st = ST) {
  const c = r ? charInfo(r.character) : null, me = r && st.speaker === r.user_id;
  const state = (me && st.talking ? " talk" : "") + (me && st.slam ? " slam" : "") + (r && st.sweat === r.role ? " sweat" : "") + (r && st.slam && r.role === "juez" ? " shock" : "");
  return `<div class="jz-pos ${cls}"><div class="jz-occ${state}${r ? "" : " empty"}"${r ? ` data-u="${esc(r.user_id)}"` : ""}>${r ? sprite(r.character, c) : silhouette(1)}</div><div class="jz-front">${seal}<span class="jz-nm">${r ? esc(c.name) + `<small>${esc(r.pname || who(r.user_id))}</small>` : `${esc(label)}: vacante`}</span></div></div>`;
}
// o = {st, rs, sc, hud, t}: la simulación pinta la misma sala con datos locales; sin o, la sala real
function renderScene(o) {
  const st = o?.st || ST, rs = o?.rs || roles().filter((r) => Number(r.trial_id) === st.id), by = (k) => rs.filter((r) => r.role === k);
  const pubs = by("publico"), gal = Array.from({ length: 11 }, (_, i) => (pubs[i] ? `<div class="jz-g" title="${esc(charInfo(pubs[i].character).name)}">${sprite(pubs[i].character, charInfo(pubs[i].character))}</div>` : `<div class="jz-g sil">${silhouette(i)}</div>`)).join("");
  const sp = st.focus && st.speaker ? rs.find((r) => r.user_id === st.speaker) : null;
  const focus = sp ? `<div class="jz-focus r-${esc(sp.role)}${st.slam ? " slam" : ""}"><div class="jz-fbg"></div><div class="jz-occ${st.talking ? " talk" : ""}${st.slam ? " slam" : ""}">${sprite(sp.character, charInfo(sp.character))}</div><div class="jz-fdesk"></div></div>` : "";
  const sc = o?.sc || $("jzScene"); sc.classList.toggle("has-court", !!courtBg); sc.style.backgroundImage = courtBg ? `url("${courtBg}")` : "";
  // solo repinta si cambia lo visible (roles, orador, foco, efecto, arte): así no se reinician las animaciones mientras alguien habla
  const sig = JSON.stringify([rs.map((r) => [r.role, r.character, r.user_id, r.pname]), !!courtBg, artGen, st.speaker, st.focus, st.slam, st.sweat, st.seq]);
  if (sc._sig !== sig) { sc._sig = sig;
  sc.innerHTML = `<div class="jz-wall"></div><div class="jz-banner l"></div><div class="jz-banner r"></div><div class="jz-crest" aria-hidden="true">${scales}</div>
   ${pos("bench", by("juez")[0], "Juez", `<span class="jz-gvl" aria-hidden="true"></span><span class="jz-seal gold">JUEZ</span>`, st)}
   ${pos("fis", by("fiscal")[0], "Fiscal", `<span class="jz-seal red">FISCALÍA</span>`, st)}
   ${pos("stand", by("testigo")[0], "Testigo", `<span class="jz-seal wood">TESTIGO</span>`, st)}
   ${pos("def", by("defensa")[0], "Defensa", `<span class="jz-seal blue">DEFENSA</span>`, st)}
   ${by("testigo").length > 1 ? `<span class="jz-more">+${by("testigo").length - 1} testigo(s)</span>` : ""}
   <div class="jz-floor" aria-hidden="true"></div><div class="jz-gal" role="group" aria-label="Galería: ${pubs.length} en el público">${gal}</div>${focus}`; }
  sc.querySelectorAll(".jz-occ").forEach((n) => n.classList.toggle("talk", !!st.talking && (n.dataset.u ? n.dataset.u === st.speaker : !!n.closest(".jz-focus"))));
  const t = o?.t || cur(), tr = Math.max(0, Math.min(5, +t?.judge_trust || 0)), pen = (k) => Math.min(5, by(k).reduce((n, r) => n + (+r.penalties || 0), 0));
  const hit = st.trust != null && tr < st.trust; st.trust = tr;
  const pips = (n) => `<b class="pips" role="img" aria-label="${n} de 5">${"<i class=\"on\">♥</i>".repeat(n)}${"<i>♥</i>".repeat(5 - n)}</b>`;
  const h = o?.hud || $("jzTrust"); h.classList.toggle("hit", hit); if (hit) { clearTimeout(st.ht); st.ht = setTimeout(() => h.classList.remove("hit"), 1800); }
  h.innerHTML = `<div class="jz-cred"><b>PENALIZACIÓN</b><div class="jz-gauge" role="img" aria-label="Penalización: queda ${tr} de 5 de paciencia del juez"><span style="width:${tr * 20}%"></span></div><em>${tr}/5</em></div><div class="jz-penal fis"><i class="jz-ico" aria-hidden="true">⚖</i><span>FISCALÍA</span>${pips(pen("fiscal"))}</div><div class="jz-penal def"><i class="jz-ico" aria-hidden="true">⚖</i><span>DEFENSA</span>${pips(pen("defensa"))}</div>`;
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
  if (!closed && me?.role === "juez") h += `<details class="jz-verd"><summary>🔨 Dictar veredicto</summary><form id="jzVF"><select id="jzVV" aria-label="Veredicto"><option value="culpable">Culpable</option><option value="inocente">No culpable</option><option value="nulo">Juicio nulo</option></select><textarea id="jzVT" rows="3" maxlength="${MAXV}" placeholder="Fundamentos de la sentencia" aria-label="Texto del veredicto"></textarea><button class="jz-btn big no" type="submit">Dictar sentencia</button></form></details>`;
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
  $("jzActs").innerHTML = `<button class="jz-btn big" type="submit" ${on ? "" : "disabled"}>Hablar</button>` + (lawyer ? `<button type="button" class="jz-btn obj" data-say="objection">¡PROTESTO!</button><button type="button" class="jz-btn hold" data-say="holdit">¡ESPERA!</button><select id="jzEvSel" aria-label="Prueba para ¡TOMA ESTO!"><option value="">Prueba…</option>${ev.map((e) => `<option value="${esc(e.id)}" ${String(e.id) === pv ? "selected" : ""}>${esc(e.title)}</option>`).join("")}</select><button type="button" class="jz-btn take" data-say="takethat">¡TOMA ESTO!</button>` : "") + (!me && t?.status === "open" ? `<small>Elige rol y personaje para hablar.</small>` : "");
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
  const tag = { objection: "¡PROTESTO!", holdit: "¡ESPERA!", takethat: "¡TOMA ESTO!" }[m.kind];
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
  Object.assign(st, { seq: (st.seq || 0) + 1, speaker: m.user_id, talking: true, focus: true, slam: fx && kind ? kind : null, sweat: fx && kind && r ? { fiscal: "defensa", defensa: "fiscal" }[r.role] || "" : "" });
  renderScene();
  $("jzName").textContent = name; $("jzName").dataset.r = r?.role || ""; $("jzDlg").classList.remove("done");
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
  const g = gen;
  try {
    await chReady; if (g !== gen) return;
    st = { ...fresh(), id, timer: st.timer, refs: st.refs }; st.status = cur()?.status;
    const t = cur(); if (!t) { st.id = null; return; }
    openCourt(t);
    await poll(); if (st.id !== id || g !== gen) return;
    st.loaded = true;
    if (t.status === "open" && typeof API.subscribeTrial === "function") { try { const u = API.subscribeTrial(id, onEv); if (st.id === id) st.unsub = u; else u(); } catch (e) { console.error(e); } }
    $("jzLog").scrollTop = 1e9;
  } finally { entering = false; }
}
function leave() {
  gen++;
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
  if (!body) body = { objection: "¡Protesto, Su Señoría!", holdit: "¡Espera!", takethat: "¡Toma esto!" }[kind];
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
  if (a === "propose") { const f = $("jzPropose"); f.hidden = !f.hidden; if (!f.hidden) { prev(); $("jzfT").focus({ preventScroll: true }); f.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); } }
  else if (a === "sim") openSim(t("[data-act]"));
  else if (a === "cancel") clearForm();
  else if (a === "leave") leave();
  else if (a === "down") { const l = $("jzLog"); l.scrollTop = l.scrollHeight; $("jzNew").hidden = true; }
  else if (a === "release") act("trialReleaseRole", st.id);
  else if (a === "claim") { if (await act("trialClaimRole", st.id, st.pickRole, st.pickChar)) { st.pickRole = st.pickChar = ""; renderRole(); } }
  else if (t("[data-role]")) { st.pickRole = g("[data-role]", "data-role"); renderRole(); }
  else if (t("[data-char]")) { st.pickChar = g("[data-char]", "data-char"); const s = charInfo(st.pickChar).role; if (!st.pickRole && s && !(SINGLE.has(s) && roles().some((r) => Number(r.trial_id) === st.id && r.role === s))) st.pickRole = s; renderRole(); }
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
function onInput(e) {
  const m = /^jzf([TCDG])$/.exec(e.target.id);
  if (m) { prev(); $("jzc" + m[1]).textContent = `${e.target.value.length}/${e.target.maxLength}`; if (e.target.value.trim()) { $("jzw" + m[1]).classList.remove("bad"); $("jze" + m[1]).textContent = ""; e.target.removeAttribute("aria-invalid"); } return; }
  if (e.target.id === "jzTa") $("jzCnt").textContent = `${e.target.value.length}/${MAXC}`; }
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
export function stopJuicios() { gen++; closeSim(); if (!root) return; if (st.id != null) leave(); pause(); FX.stopFx(); }
// cierre de sesión
export function resetJuicios() {
  gen++; closeSim();
  try { st.unsub?.(); } catch (e) {}
  pause(); FX.stopFx(); st.cancelType?.();
  if (root) { root.removeEventListener("click", onClick); root.removeEventListener("submit", onSubmit); root.removeEventListener("input", onInput); root.removeEventListener("keydown", onKey); root.innerHTML = ""; }
  root = null; st = fresh();
}
// puertas de la corte al abrir la pestaña (el CSS las oculta con prefers-reduced-motion)
let gateBg = null, courtBg = null;
function gate() { root.querySelector(".jz-gate")?.remove(); const g = el("div", "jz-gate", null); if (gateBg) { g.classList.add("img"); g.style.backgroundImage = `url("${gateBg}")`; } g.setAttribute("aria-hidden", "true"); g.appendChild(el("b", "", "TRIBUNAL EN SESIÓN")); root.appendChild(g); setTimeout(() => g.remove(), 1600); }
export function mountJuicios(host) {
  if (root) { gate(); probeArt(); return renderJuicios(); }
  root = host; host.classList.add("jz");
  host.innerHTML = SHELL;
  host.addEventListener("click", onClick); host.addEventListener("submit", onSubmit); host.addEventListener("input", onInput); host.addEventListener("keydown", onKey);
  gate(); renderJuicios();
  // arte externo opcional (img/juicios/, ver LEEME.md): se sondea una vez y, si hay algo, se repinta
  probeArt();
}
function probeArt() {
  Promise.all([chReady.then(() => probeSprites(Object.keys(CH))), probeBg("court"), probeBg("gate")]).then(([spr, court, g]) => {
    if (!root) return;
    gateBg = g; courtBg = court; artGen++;
    if (spr || court) {
      renderJuicios();
      // filas del registro ya pintadas con SVG: repintar con el arte externo
      st.msgs.forEach((m) => { const rw = st.rows.get(m.id); if (rw) { const n = rowFor(m); rw.replaceWith(n); st.rows.set(m.id, n); } });
    }
  });
}

/* ---------- LA CORTE: simulación a pantalla completa con datos locales (sin Supabase, RPC ni realtime) ---------- */
const SIM_ROLES = [["juez", "judge", "Juez"], ["fiscal", "edgeworth", "Fiscal"], ["defensa", "phoenix", "Defensa"], ["testigo", "larry", "Testigo"], ["publico", "maya", "Público"], ["publico", "pearl", "Público"]];
const SIM_EV = { title: "Pelo de Meowth", descr: "Hallado junto a la puerta trasera." };
// r = quién habla; fx = splash; sweat = quién suda; pen = [rol, +penalización]; trust = paciencia del juez; v = veredicto
const SIM_SCRIPT = [
  { cap: "Entrada de puertas", door: true, name: "TRIBUNAL", text: "Las puertas de la corte se abren. Comienza el juicio por el Pikachu desaparecido." },
  { cap: "El juez abre sesión", r: "juez", text: "Se abre la sesión. Fiscalía, exponga los cargos contra Team Rocket.", gavel: 2 },
  { cap: "La fiscalía acusa", r: "fiscal", text: "Su Señoría, el trío estaba en la puerta trasera del Centro Pokémon. Es obvio quién robó el Pikachu." },
  { cap: "La defensa protesta", r: "defensa", fx: "objection", sweat: "fiscal", text: "¡Protesto, Su Señoría! Eso es una suposición sin ninguna prueba." },
  { cap: "El juez acepta", r: "juez", text: "Protesto aceptado. La fiscalía pierde un punto de credibilidad.", pen: ["fiscal", 1], trust: 3, gavel: 1 },
  { cap: "El testigo suda", r: "testigo", sweat: "testigo", text: "Y-yo solo oí un maullido, colega... ¡No vi nada, lo juro!" },
  { cap: "¡TOMA ESTO! con prueba", r: "defensa", fx: "takethat", sweat: "testigo", ev: true, text: "¡Toma esto! Este pelo de Meowth no es de mi cliente: estaba allí antes del crimen." },
  { cap: "Veredicto", r: "juez", v: "inocente", text: "Visto el caso, este tribunal declara al acusado: no culpable.", fin: "Sin pruebas suficientes, el acusado queda en libertad." },
];
let sim = null;
const simFresh = () => {
  const rs = SIM_ROLES.map(([role, character, pname], i) => ({ trial_id: 0, user_id: "sim" + i, role, character, pname, penalties: 0 }));
  return { i: -1, auto: !matchMedia("(prefers-reduced-motion: reduce)").matches, tk: 0, tm: 0, cancel: null, rs, t: { judge_trust: 5 }, st: { speaker: null, talking: false, focus: false, slam: null, sweat: "", trust: null } };
};
function simStep(i) {
  const x = sim; if (!x) return;
  const sp = SIM_SCRIPT[i], ov = x.ov, tk = ++x.tk;
  x.cancel?.(); clearTimeout(x.tm); clearTimeout(x.tm2); FX.stopFx(); x.i = i;
  const r = sp.r ? x.rs.find((q) => q.role === sp.r) : null, c = r ? charInfo(r.character) : null;
  if (sp.pen) x.rs.find((q) => q.role === sp.pen[0]).penalties += sp.pen[1];
  if (sp.trust != null) x.t.judge_trust = sp.trust;
  const sw = sp.sweat ? x.rs.find((q) => q.role === sp.sweat) : null;
  Object.assign(x.st, { seq: tk, speaker: r?.user_id || null, talking: !!r, focus: !!r, slam: sp.fx || null, sweat: sw ? sw.role : "" });
  renderScene({ st: x.st, rs: x.rs, sc: ov.querySelector(".jz-room"), hud: ov.querySelector(".jz-hud"), t: x.t });
  if (sp.ev) { const d = el("div", "jz-simev"); d.innerHTML = `<span class="ico" aria-hidden="true">${evIcon(1)}</span>`; const b = el("div"); b.append(el("b", "", SIM_EV.title), el("small", "", SIM_EV.descr)); d.appendChild(b); ov.querySelector(".jz-room").appendChild(d); }
  if (sp.door) { const g = el("div", "jz-gate"); g.setAttribute("aria-hidden", "true"); if (gateBg) { g.classList.add("img"); g.style.backgroundImage = `url("${gateBg}")`; } g.appendChild(el("b", "", "TRIBUNAL EN SESIÓN")); ov.querySelector(".jz-cab").appendChild(g); setTimeout(() => g.remove(), 1600); }
  const nm = c ? c.name : sp.name, plate = ov.querySelector(".jz-plate"), dlg = ov.querySelector(".jz-dlg");
  plate.textContent = nm; plate.dataset.r = r?.role || ""; dlg.classList.remove("done");
  ov.querySelector(".jz-simcap").textContent = `Paso ${i + 1}/${SIM_SCRIPT.length} · ${sp.cap} — ${nm}: ${sp.text}`;
  ov.querySelector("[data-sim=next]").textContent = i + 1 >= SIM_SCRIPT.length ? "Repetir" : "Siguiente";
  if (sp.gavel) FX.gavel(sp.gavel);
  if (sp.fx) FX.splash(sp.fx, nm, sprite(r.character, c, "slam"));
  const end = () => { if (x.auto) x.tm = setTimeout(() => sim === x && x.tk === tk && simStep((i + 1) % SIM_SCRIPT.length), (sp.v ? 9000 : sp.fx ? 3000 : 2200)); };
  x.cancel = FX.typewriter(ov.querySelector(".jz-dlg p"), sp.text, () => {
    if (x.tk !== tk || sim !== x) return;
    x.st.talking = false; dlg.classList.add("done"); ov.querySelectorAll(".jz-occ.talk").forEach((n) => n.classList.remove("talk")); end();
  });
  if (sp.v) later_verdict(x, tk, sp);
}
// el veredicto arranca tras la última frase (con calma: tras el texto o a los 1,2 s)
function later_verdict(x, tk, sp) { x.tm2 = setTimeout(() => sim === x && x.tk === tk && FX.verdict(sp.v, null, sp.fin), 1400); }
const simNext = () => sim && simStep((sim.i + 1) % SIM_SCRIPT.length);
function openSim(opener) {
  if (sim) return;
  const ov = el("div", "jz jz-sim"); ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-labelledby", "jzSimT");
  ov.innerHTML = `<div class="jz-simtop"><h3 id="jzSimT">⚖ LA CORTE · SIMULACIÓN</h3><small>Datos de ejemplo: no se guarda nada</small></div>
   <div class="jz-cab"><div class="jz-hud"></div><div class="jz-room"></div><div class="jz-dlg" aria-hidden="true"><span class="jz-plate"></span><p></p><i class="jz-next">▼</i></div></div>
   <p class="jz-simcap" role="status" aria-live="polite"></p>
   <div class="jz-row jz-simctl"><button class="jz-btn big" data-sim="next">Siguiente</button><button class="jz-btn" data-sim="auto" aria-pressed="false">Auto</button><button class="jz-btn" data-sim="reset">Reiniciar</button><button class="jz-btn no" data-sim="close">Cerrar</button></div>
   <small class="jz-simhint">Espacio o → = siguiente · Esc = cerrar</small>`;
  sim = Object.assign(simFresh(), { ov, opener, prevOv: document.body.style.overflow });
  document.body.style.overflow = "hidden"; document.body.appendChild(ov);
  const auto = ov.querySelector("[data-sim=auto]"); auto.setAttribute("aria-pressed", sim.auto);
  ov.addEventListener("click", (e) => {
    const b = e.target.closest("[data-sim]")?.dataset.sim; if (!b) return;
    if (b === "next") simNext();
    else if (b === "reset") { sim.rs = simFresh().rs; sim.t.judge_trust = 5; sim.st.trust = null; simStep(0); }
    else if (b === "auto") { sim.auto = !sim.auto; auto.setAttribute("aria-pressed", sim.auto); clearTimeout(sim.tm); if (sim.auto && ov.querySelector(".jz-dlg.done")) simStep((sim.i + 1) % SIM_SCRIPT.length); }
    else closeSim();
  });
  document.addEventListener("keydown", simKey, true);
  chReady.then(() => probeSprites(Object.keys(CH))).then(() => { if (sim?.ov === ov) { simStep(0); ov.querySelector("[data-sim=next]").focus(); } });
}
function simKey(e) {
  if (!sim) return;
  if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return closeSim(); }
  if (e.key === "Tab") {   // foco atrapado dentro del diálogo
    const f = [...sim.ov.querySelectorAll("button:not(:disabled)")], a = document.activeElement;
    if (!sim.ov.contains(a)) { e.preventDefault(); f[0].focus(); }
    else if (e.shiftKey && a === f[0]) { e.preventDefault(); f.at(-1).focus(); }
    else if (!e.shiftKey && a === f.at(-1)) { e.preventDefault(); f[0].focus(); }
  } else if ((e.key === " " || e.key === "ArrowRight") && document.activeElement?.tagName !== "BUTTON") { e.preventDefault(); simNext(); }
}
function closeSim() {
  if (!sim) return;
  const x = sim; sim = null; x.tk++;
  x.cancel?.(); clearTimeout(x.tm); clearTimeout(x.tm2); clearTimeout(x.st.ht); FX.stopFx();
  document.removeEventListener("keydown", simKey, true);
  document.body.style.overflow = x.prevOv; x.ov.remove(); x.opener?.isConnected && x.opener.focus();
}
export { openSim };

// Solo para preview/juicios-demo.html: monta la MISMA presentación con datos simulados, sin red ni login.
export async function mountDemo(host, m) {
  Object.assign(S, { user: { id: m.me }, players: m.players, trials: m.trials, trialVotes: m.votes || [], trialRoles: m.roles || [], trialEvidence: m.evidence || [], isAdmin: !!m.admin });
  root = host; host.classList.add("jz"); host.innerHTML = SHELL;
  host.addEventListener("submit", onSubmit); host.addEventListener("input", onInput);   // demo: solo validación del formulario
  await chReady; await probeSprites(Object.keys(CH)); courtBg = await probeBg("court");
  if (!m.court) { render(); return; }
  st = { ...fresh(), id: m.court, pin: true }; openCourt(cur());
  (m.msgs || []).forEach((x) => addMsg(x, false));
  if (m.speak) { speak(m.speak, false); st.cancelType(); }
  if (m.focus === false) { st.focus = false; renderScene(); }
}
export const demoFx = { splash: (kind, uidSpeaker) => { const r = roles().find((x) => x.user_id === uidSpeaker); FX.splash(kind, r ? charInfo(r.character).name : "", sprite(r?.character, r ? charInfo(r.character) : {}, "slam")); }, verdict: FX.verdict };

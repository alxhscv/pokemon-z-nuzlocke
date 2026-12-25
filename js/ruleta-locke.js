// Pestaña «Ruleta Locke»: una sola ruleta (Randomlocke) donde cada drop tiene su trozo (todos iguales y mezclados, para poder leerlos); la probabilidad la decide el peso, no el tamaño.
// Cada resultado se guarda como ticket (azul, amarillo o rojo); «Mis tickets» y últimas tiradas van en un cajón aparte. Girar gasta 1 ticket (Supabase: rl_tickets / rl_spend).
import { esc, db, S as APP, toast } from "./core.js";
import { tone, noise, bell, shinyFanfare, isMuted, setMuted } from "./casino-audio.js";
import { TIERS } from "./casino-gacha-logic.js";
import { REGENTES, TICKET, beaten, spinPool } from "./ruleta-locke-rules.js";
import { COL, askUse, dropRow, expiry, flushDrops, ico, imgUrl, isExp as expiredFor, kind, load, loadCat, loadDrops, localKey, localTickets, okR, playerName, save, showRolled, wipeText } from "./tickets.js";
import { ask } from "./dex.js";

const LS = { hist: "rlHist" };
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const TAU = Math.PI * 2;
// azar criptográfico en [0,1)
const rnd = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
const pickW = (arr, wf) => { let t = arr.reduce((s, x) => s + wf(x), 0) * rnd(); for (const x of arr) { t -= wf(x); if (t < 0) return x; } return arr[arr.length - 1]; };
const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (h, k) => { const [r, g, b] = hex2rgb(h); return `rgb(${[r, g, b].map((v) => Math.min(255, Math.round(v * k))).join(",")})`; };   // k<1 oscurece, k>1 aclara
const pc = (x) => x.toFixed(2).replace(".", ",") + " %";

// mezcla los drops y evita, si se puede, que dos de la misma rareza queden pegados
function shuffle(drops) {
  let best = null;
  for (let t = 0; t < 300; t++) {
    const a = drops.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    const bad = a.filter((d, i) => d.r === a[(i + 1) % a.length].r).length;
    if (!best || bad < best.bad) best = { a, bad };
    if (!bad) break;
  }
  return best.a;
}

let S = null;   // estado de la vista montada
let goWipe = false;   // tras WIPEADA: abrir la sub-pestaña Wipeo (aunque aún esté cargando)
export function showWipe() { goWipe = true; openWanted(); }
function openWanted() {
  const b = goWipe && S?.root.querySelector('[data-view="wipe"]');
  if (b) { goWipe = false; b.click(); }
}

const uid = () => APP.user?.id || "demo";   // sin sesión solo existe la demo (todo en localStorage)
const tkKey = () => localKey(uid());
const tkId = () => `${Date.now()}-${rnd()}`;
const isRed = (t) => kind(t).col === "rojo";
const open = (t) => !t.status || t.status === "activo" || (t.status === "aplicado" && !t.used);   // un rojo sigue a la vista hasta «Cumplido»
// mis tickets vivos: los del servidor más los que aún no se han podido subir
function tickets() {
  const local = localTickets(uid());
  if (!APP.user) return local.filter(open);
  return [...local.map((t) => ({ ...t, pend: true })), ...(APP.drops || []).filter((t) => t.uid === uid() && open(t))];
}
// historial de todos (en la demo, lo local)
const allDrops = () => APP.user ? APP.drops : localTickets("demo").map((t) => ({ ...t, uid: "demo", status: t.status || (isRed(t) ? "aplicado" : "activo") }));
// selector de objetivo de los tickets amarillos
const isExp = (t) => expiredFor(t, uid());
// n = nº del regente que lo caduca (expiry)
function until(col, n) {
  if (col === "rojo") return "Aplicado automáticamente.";
  if (!n) return "";   // misiones sin cargar
  if (n > REGENTES.length) return "No caduca.";
  return `Caduca cuando ${col === "azul" ? "venzas" : "tu objetivo venza"} a ${REGENTES[n - 1]}.`;
}
// quien ya venció al regente que lo caduca no se puede elegir (salvo «pk», que sigue valiendo caducado)
const passed = (t, p) => { const n = expiry(t, uid()); return !kind(t).pk && !!n && n <= REGENTES.length && beaten(APP.mis.missions, APP.mis.completions, p.user_id) >= n ? n : 0; };
function option(t, p) {
  const n = passed(t, p), past = !!n;
  return `<option value="${esc(p.user_id)}"${p.user_id === t.target ? " selected" : ""}${past ? " disabled" : ""}>${esc(p.profiles?.display_name || "Jugador")}${past ? ` (ya pasó ${REGENTES[n - 1]})` : ""}</option>`;
}
const target = (t, locked) => `<select${locked ? " disabled" : ""} data-tg="${esc(t.id)}" aria-label="Objetivo de ${esc(t.n)}"><option value="">Elige objetivo…</option>${APP.players.filter((p) => p.user_id !== uid()).map((p) => option(t, p)).join("")}</select>`;

// demo = { missions, completions } de mentira (preview/ruleta-demo.html); en la app se cargan las de la pestaña Misiones
export async function mountRuletaLocke(root, demo) {
  if (!root) return;
  if (demo) APP.mis = demo;
  if (S && S.root === root) { refreshTickets(); refreshDrops(); return; }   // al volver a la pestaña, saldo y caducidades al día
  S = { tk: null, root, cat: null, order: [], tot: 0, hi: -1, dr: null, hist: load(LS.hist, []).filter(okR), seg: [], rot: 0, spinning: false, raf: 0 };
  root.innerHTML = `<div class="rl"><p class="muted">Cargando la ruleta…</p></div>`;
  try { S.cat = await loadCat(); }
  catch (e) { root.innerHTML = `<div class="rl"><p class="muted">No se pudo cargar data/ruleta-locke.json.</p></div>`; S = null; return; }
  S.mode = "wheel";
  S.orders = { wheel: shuffle(S.cat.drops), wipe: shuffle(S.cat.wipeo.drops) };
  S.imgs = {}; await Promise.all([...S.cat.drops, ...S.cat.wipeo.drops].map((d) => new Promise((ok) => { const u = imgUrl(d.img); if (!u) return ok(); const im = new Image(); im.onload = () => { S.imgs[d.n] = im; ok(); }; im.onerror = ok; im.src = u; })));
  build();
}

const share = (d) => d.w / S.tot * 100;
const curCat = () => S.mode === "wipe" ? S.cat.wipeo : S.cat;
// la rueda, el catálogo y el botón central son los mismos para las dos ruletas
function setMode(mode) {
  const wipeMode = mode === "wipe";
  S.mode = mode; S.order = S.orders[mode]; S.tot = curCat().drops.reduce((t, d) => t + d.w, 0); S.hi = -1;
  const drops = curCat().drops.slice().sort((a, b) => a.r - b.r);
  q("rlCatN").textContent = `(${drops.length})`;
  q("rlCatL").innerHTML = drops.map((d) => `<li class="rl-cd" data-n="${esc(d.n)}" style="--c:${TIERS[d.r].color}"><span class="rl-ic">${ico(d)}</span><span class="rl-tx"><b>${esc(d.n)}</b><small>${esc(d.d)}</small></span><em>${pc(share(d))}</em></li>`).join("");
  q("rlSpin").querySelector("img").hidden = wipeMode; q("rlSkull").hidden = !wipeMode; q("rlWipeMsg").hidden = !wipeMode;
  draw(); tkUi();
}

function build() {
  const { root } = S;
  root.innerHTML = `<div class="rl">
    <div class="rl-bar">
      <span class="rl-title">🎡 Ruleta Randomlocke · Pokémon Z</span>
      <span class="rl-bar-r">
        <button type="button" class="btn rl-mini" id="rlBAct" aria-expanded="false" aria-controls="rlDr" title="Mis tickets">🎫 Mis tickets <b id="rlActN">0</b></button>
        <button type="button" class="btn rl-mini" id="rlBHist" aria-expanded="false" aria-controls="rlDr" title="Últimas tiradas">🕘 Tiradas</button>
        <button type="button" class="btn rl-mini rl-tg" id="rlMute" aria-pressed="false"></button>
        <span class="rl-tickets" id="rlTk" title="Tickets: tiradas por los jefes con ruleta (norma 22)"></span>
      </span>
    </div>
    <aside class="rl-dr" id="rlDr" hidden aria-label="Panel de tickets y tiradas">
      <div class="rl-hh"><h3 id="rlDrT"></h3><span><button type="button" class="btn" id="rlClear">Borrar</button> <button type="button" class="btn" id="rlDrX" aria-label="Cerrar panel">✖</button></span></div>
      <ul id="rlAct" class="rl-list"></ul><ul id="rlHist" class="rl-list"></ul>
    </aside>
    <div class="rl-sub" role="group" aria-label="Vista"><button type="button" class="btn rl-mini rl-tg" data-view="wheel" aria-pressed="true">🎡 Ruleta</button><button type="button" class="btn rl-mini rl-tg" data-view="wipe" aria-pressed="false">💀 Wipeo</button><button type="button" class="btn rl-mini rl-tg" data-view="tk" aria-pressed="false">📜 Historial de tickets</button></div>
    <div class="rl-main" id="rlMain">
    <section class="rl-stage" aria-label="Ruleta">
      <div class="rl-wheelbox" id="rlBox">
        <div class="rl-rim" aria-hidden="true">${Array.from({ length: 48 }, (_, i) => `<span style="--i:${i}"></span>`).join("")}</div>
        <canvas id="rlWheel" class="rl-wheel" width="1500" height="1500" aria-hidden="true"></canvas>
        <div class="rl-ptr" id="rlPtr" aria-hidden="true"></div>
        <button type="button" class="rl-hub" id="rlSpin" aria-label="Girar la ruleta (gasta 1 ticket)"><img src="${new URL("../img/logo-128.png", import.meta.url).href}" alt="" draggable="false"><span id="rlSkull" hidden aria-hidden="true" style="font-size:clamp(1.8rem,8vw,4.5rem);line-height:1">💀</span><span class="rl-tap" aria-hidden="true">¡PULSA!</span></button>
      </div>
      <p id="rlWipeMsg" class="muted" hidden></p>
      <p id="rlLive" class="rl-sr" role="status" aria-live="polite"></p>
    </section>
    <section class="rl-box rl-all" aria-label="Todos los drops posibles">
      <h3>📖 Todos los drops posibles <small class="muted"><span id="rlCatN"></span> · el porcentaje es la probabilidad de cada uno</small></h3>
      <ul class="rl-cat-list" id="rlCatL"></ul>
    </section>
    </div>
    <section class="rl-box" id="rlTkView" hidden aria-label="Historial de tickets">
      <h3>📜 Historial de tickets <small class="muted">· drops y usos de todos, lo más nuevo primero</small></h3>
      <ul id="rlTkHist" class="rl-list tk-list"></ul>
    </section>
    <div id="rlOv" class="rl-ov" hidden></div>
  </div>`;
  const $ = (id) => root.querySelector("#" + id);
  $("rlMute").onclick = () => { setMuted(!isMuted()); toggles(); };
  $("rlSpin").onclick = spin;
  $("rlBAct").onclick = () => drawer(S.dr === "act" ? null : "act");
  $("rlBHist").onclick = () => drawer(S.dr === "hist" ? null : "hist");
  $("rlDrX").onclick = () => drawer(null);
  $("rlClear").onclick = () => { S.hist = []; save(LS.hist, []); lists(); say("Historial borrado."); };
  root.addEventListener("keydown", (e) => { if (e.key === "Escape" && S.dr && $("rlOv").hidden) drawer(null); });
  root.querySelectorAll("[data-view]").forEach((b) => (b.onclick = () => {
    const tk = b.dataset.view === "tk";
    if (!tk && b.dataset.view !== S.mode) { if (S.spinning) return; setMode(b.dataset.view); }
    $("rlMain").hidden = tk; $("rlTkView").hidden = !tk;
    root.querySelectorAll("[data-view]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    if (tk || S.mode === "wipe") refreshDrops();
  }));
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-rm]"); if (b) act(b.dataset.rm, b.dataset.how);
  });
  root.addEventListener("change", async (e) => {
    const id = e.target.dataset.tg; if (!id) return;
    if (APP.user) {
      const { error } = await db.rpc("drop_target", { tid: id, tg: e.target.value || null });
      if (error) toast(error.message, true);
      await refreshDrops();
    } else { save(tkKey(), localTickets(uid()).map((t) => t.id === id ? { ...t, target: e.target.value } : t)); lists(); }
    root.querySelector(`[data-tg="${CSS.escape(id)}"]`)?.focus();
  });
  toggles(); setMode(S.mode); lists(); refreshTickets(); refreshDrops(); openWanted();
}

// usar / cumplido piden los datos del drop (cancelar no gasta ni sortea nada); descartar y quitar no
async function act(id, how) {
  const t = tickets().find((x) => x.id === id); if (!t) return;
  if (how === "retry") return refreshDrops();
  const drop = () => save(tkKey(), localTickets(uid()).filter((x) => x.id !== id));
  if (how === "forget") {
    if (await ask(`¿Quitar «${t.n}»? No está guardado en el servidor: se pierde.`, "Quitar")) { drop(); lists(); }
    return;
  }
  const using = how === "use" || how === "done";
  const yellow = kind(t).col === "amarillo";
  let res = null;
  if (using) {
    if (S.asking) return;
    const locked = isExp(t) && t.target;   // caducado «pk»: el objetivo ya no se cambia
    const rivals = APP.players.filter((p) => p.user_id !== uid()).map((p) => ({ id: p.user_id, name: playerName(p.user_id), off: yellow && (locked ? p.user_id !== t.target : !!passed(t, p)) }));
    S.asking = true;
    try { res = await askUse(t, { me: uid(), rivals, target: t.target }); } catch (e) { console.warn(e); toast("No se pudieron cargar los datos. Vuelve a intentarlo.", true); } finally { S.asking = false; }
    if (!res) return;
  }
  const retarget = yellow && res?.rival && res.rival !== t.target ? res.rival : null;
  const shown = () => { say(msg); if (res?.rolled) showRolled(t.n, res.rolled); };
  const msg = `${using ? "Ticket usado" : how === "old" ? "Ticket quitado" : "Ticket descartado"}: ${t.n}.`;
  if (APP.user) {
    let { error } = retarget ? await db.rpc("drop_target", { tid: id, tg: retarget }) : {};
    const txt = t.wipe && t.note ? `${t.note} — ${res?.note.replace(`${t.n}: `, "")}`.slice(0, 500) : res?.note;
    if (!error) ({ error } = !using ? await db.rpc("drop_discard", { tid: id, was_expired: how === "old" })
      : res.keep ? await db.rpc("wipe_keep", { tid: id, keep: res.keep, txt }) : await db.rpc("drop_use", { tid: id, txt }));
    if (error) toast(error.message, true); else shown();
    return refreshDrops();
  }
  const status = using ? (isRed(t) ? "aplicado" : "usado") : how === "old" ? "caducado" : "descartado";
  save(tkKey(), localTickets(uid()).map((x) => x.id === id ? { ...x, status, used: Date.now(), note: res?.note, target: retarget || x.target } : x));
  shown(); lists();
}

// tickets y aceptaciones del servidor al día; si falla, se conserva lo anterior
async function refreshDrops() {
  try { await loadDrops(); } catch (e) { console.warn(e); }
  lists();
}

const q = (id) => S.root.querySelector("#" + id);
function drawer(w) {
  S.dr = w; const el = q("rlDr");
  el.hidden = !w; q("rlBAct").setAttribute("aria-expanded", String(w === "act")); q("rlBHist").setAttribute("aria-expanded", String(w === "hist"));
  if (!w) return;
  q("rlDrT").textContent = w === "act" ? "🎫 Mis tickets" : "🕘 Últimas tiradas";
  q("rlAct").hidden = w !== "act"; q("rlHist").hidden = w !== "hist"; q("rlClear").hidden = w !== "hist";
}
// chip de tickets y estado del botón Girar (cada giro exige 1 ticket)
function tkUi() {
  const chip = q("rlTk"), btn = q("rlSpin"); if (!chip || !btn) return;
  const wipeMode = S.mode === "wipe";
  chip.hidden = wipeMode;
  chip.innerHTML = APP.user ? `${TICKET} <b>${S.tk ?? "…"}</b> tickets` : "Inicia sesión para usar tickets";
  const ok = !S.spinning && (wipeMode ? !wipeBlock() : S.tk > 0);
  if (wipeMode) q("rlWipeMsg").textContent = wipeBlock() || "Tienes 1 ticket de Wipeo. Pulsa la rueda: primero se sortea y luego se aplica lo que salga.";
  btn.setAttribute("aria-label", wipeMode ? "Girar la ruleta de Wipeo" : "Girar la ruleta (gasta 1 ticket)");
  btn.classList.toggle("off", !ok); btn.setAttribute("aria-disabled", String(!ok));
}
// por qué no se puede girar la de Wipeo ("" = se puede)
const wipeBlock = () => !APP.user ? "Inicia sesión para girar la ruleta de Wipeo." : APP.wipes === undefined || APP.drops === undefined ? "Cargando…"
  : !APP.wipes || !APP.drops ? "La ruleta de Wipeo no está disponible (¿falta supabase/wipeada.sql?)." : !APP.players.some((p) => p.user_id === uid()) ? "Solo los jugadores pueden girarla."
  : load("rlWipe:" + uid()) ? "" : !APP.entries.some((e) => e.user_id === uid()) ? "No tienes Pokémon."
  : !APP.wipeTk ? "Pulsa WIPEADA (arriba) para conseguir tu ticket." : "";
const noTicket = () => !APP.user ? "Inicia sesión para usar tickets." : S.tk === null ? "Tickets no disponibles (¿falta supabase/tickets.sql?)." : "Necesitas un ticket: vence a un jefe con ruleta y que te acepten la misión.";
export async function refreshTickets() {
  if (!S) return;
  const root = S.root;
  // giro de Wipeo que se quedó a medias (pestaña cerrada, fallo de red): se aplica al volver
  const wk = APP.user && "rlWipe:" + uid();
  if (wk && !S.spinning && load(wk, null) && !(await db.rpc("wipe_apply")).error) localStorage.removeItem(wk);
  if (APP.user) { const { data, error } = await db.rpc("rl_tickets"); S.tk = error ? null : data; } else S.tk = null;
  if (S && S.root === root) tkUi();
}
const say = (t) => { const l = q("rlLive"); if (l) l.textContent = t; };

function toggles() {
  const mu = q("rlMute");
  mu.setAttribute("aria-pressed", String(isMuted())); mu.textContent = isMuted() ? "🔇" : "🔊"; mu.title = isMuted() ? "Silenciado: pulsa para activar el sonido" : "Sonido activado: pulsa para silenciar";
}

// un trozo por drop, todos del mismo tamaño y en orden mezclado (la probabilidad va aparte, en el peso)
function segments() { return S.order.map((d) => ({ d, w: 1, pw: d.w, color: TIERS[d.r].color })); }

function draw() {
  const cv = q("rlWheel"), g = cv.getContext("2d"), N = cv.width, R = N / 2 - 4, cx = N / 2;
  const seg = S.seg = segments(), tot = seg.length;
  g.clearRect(0, 0, N, N);
  let a = 0;
  seg.forEach((s, i) => {
    s.a0 = a; a += s.w / tot * TAU; s.a1 = a;
    const m = (s.a0 + s.a1) / 2, span = s.a1 - s.a0, dim = S.hi >= 0 && S.hi !== i;
    g.save(); g.globalAlpha = dim ? .32 : 1;
    g.beginPath(); g.moveTo(cx, cx); g.arc(cx, cx, R, s.a0 - Math.PI / 2, s.a1 - Math.PI / 2); g.closePath();
    const gr = g.createRadialGradient(cx, cx, R * .12, cx, cx, R);
    const alt = i % 2 ? 1.08 : .94;
    gr.addColorStop(0, mix(s.color, .42)); gr.addColorStop(.55, mix(s.color, .8 * alt)); gr.addColorStop(1, mix(s.color, 1.12 * alt));
    g.fillStyle = gr; g.fill();
    // brillo del borde exterior de cada trozo
    g.beginPath(); g.arc(cx, cx, R - 7, s.a0 - Math.PI / 2, s.a1 - Math.PI / 2); g.lineWidth = 5; g.strokeStyle = "rgba(255,255,255,.3)"; g.stroke();
    g.beginPath(); g.moveTo(cx, cx); g.arc(cx, cx, R, s.a0 - Math.PI / 2, s.a1 - Math.PI / 2); g.closePath(); g.lineWidth = 3; g.strokeStyle = "rgba(8,11,24,.9)"; g.stroke();
    // etiqueta radial: icono y nombre si caben; solo icono si el trozo es estrecho
    g.translate(cx, cx); g.rotate(m - Math.PI / 2);
    const light = s.d.r === 0 || s.d.r === 3, fs = 31, im = S.imgs[s.d.n];
    g.textBaseline = "middle"; g.fillStyle = light ? "#0e1120" : "#fff"; g.shadowColor = light ? "rgba(255,255,255,.35)" : "rgba(0,0,0,.6)"; g.shadowBlur = 5;
    g.textAlign = "center";
    if (im) { g.imageSmoothingEnabled = false; g.shadowColor = "rgba(0,0,0,.55)"; g.shadowBlur = 6; g.drawImage(im, R * .9 - fs * 1.3, -fs * 1.3, fs * 2.6, fs * 2.6); g.shadowBlur = 5; }
    else { g.font = `${fs * 1.5}px system-ui,"Segoe UI Emoji","Apple Color Emoji",sans-serif`; g.fillText(s.d.i, R * .9 - fs * .2, 0); }
    g.textAlign = "right"; g.font = `900 ${fs}px Nunito,system-ui,sans-serif`; fit(g, s.d.n, R * .9 - fs * 1.4 - R * .2, R * .9 - fs * 1.4, 0);
    g.restore();
  });
  // anillo interior junto al centro
  const ring = g.createRadialGradient(cx, cx, R * .17, cx, cx, R * .24);
  ring.addColorStop(0, "rgba(0,0,0,.55)"); ring.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = ring; g.beginPath(); g.arc(cx, cx, R * .24, 0, TAU); g.fill();
  q("rlWheel").style.transform = `rotate(${S.rot}rad)`;
}
function fit(g, text, maxW, x, y) { // recorta con … si no cabe
  let t = text; while (t.length > 3 && g.measureText(t).width > maxW) t = t.slice(0, -2) + "…";
  g.fillText(t, x, y);
}

const ago = (ts) => { const m = Math.round((Date.now() - ts) / 6e4); return m < 1 ? "ahora" : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`; };
export function repaintTickets() { if (S?.cat) lists(); }
function lists() {
  if (!q("rlAct")) return;   // aún cargando
  const tk = tickets(); let alive = 0;
  q("rlAct").innerHTML = tk.length ? tk.map((t) => {
    const k = kind(t), red = k.col === "rojo", exp = isExp(t), old = exp && !k.pk, id = esc(t.id);
    if (!old && !red) alive++;
    const note = t.pend ? "<b>Pendiente de guardar en el servidor.</b>" : old ? "<b>Caducado</b>" : exp ? `<b>Caducado</b>: solo en Pokémon obtenidos antes de que ${k.col === "azul" ? "vencieras" : "tu objetivo venciera"} a ${REGENTES[expiry(t, uid()) - 1]}.` : until(k.col, expiry(t, uid()));
    const btn = (how, txt) => `<button type="button" class="btn" data-rm="${id}" data-how="${how}">${txt}</button>`;
    const btns = t.pend ? btn("retry", "↻ Reintentar") + btn("forget", "✖ Quitar") : red ? btn("done", "✔ Cumplido") : old ? btn("old", "✖ Quitar")
      : btn("use", "✔ Usar") + btn("discard", "✖ Descartar");
    return `<li class="rl-it rl-tkt ${k.col}${old ? " old" : ""}"><span class="rl-ic">${ico(t)}</span><span class="rl-tx"><b>${esc(t.n)}</b><small class="rl-tag">${t.wipe ? "💀 Wipeo" : `Ticket ${k.col} · ${COL[k.col]}`}</small><small>${esc(t.d)}</small>${k.col === "amarillo" ? target(t, exp || t.pend) : ""}<small>${note}</small></span>
    <span class="rl-bt">${btns}</span></li>`;
  }).join("") : `<li class="muted rl-empty">Sin tickets. Cada resultado de la ruleta se guarda aquí.</li>`;
  const all = allDrops();
  q("rlTkHist").innerHTML = all?.length ? all.map((t) => dropRow(t, APP.user ? playerName(t.uid) : "Tú")).join("")
    : `<li class="muted rl-empty">${all === undefined ? "Cargando…" : all === null ? "Historial no disponible (¿falta supabase/drop_tickets.sql?)." : "Aún no hay drops."}</li>`;
  q("rlHist").innerHTML = S.hist.length ? S.hist.map((h) => `<li class="rl-it r${h.r | 0}"><span class="rl-ic">${ico(h)}</span><span class="rl-tx"><b>${esc(h.n)}</b><small>${esc(ago(h.ts))}</small></span></li>`).join("")
    : `<li class="muted rl-empty">Aún no has girado.</li>`;
  q("rlClear").disabled = !S.hist.length; q("rlActN").textContent = alive; tkUi();
}

// ---------- giro ----------
async function spin() {
  if (S.spinning) return;
  tone({ f: 300, dur: .01, vol: .0001 });   // despierta el AudioContext en el gesto
  if (S.mode === "wipe") return spinWipe();
  if (!APP.user || !(S.tk > 0)) { toast(noTicket(), true); return; }
  S.spinning = true; tkUi();   // sin doble clic mientras el servidor cobra
  const key = tkKey();   // dueño del giro: la sesión puede cambiar mientras gira
  const { data, error } = await db.rpc("rl_spend");
  if (error) { S.spinning = false; toast(error.message, true); return refreshTickets(); }
  tkUi();
  S.tk = data;
  clearHit(); if (S.hi >= 0) { S.hi = -1; draw(); }
  if (data === 0) await refreshDrops();   // última tirada: hay que saber si es la del boss final
  const seg = S.seg, win = pickW(spinPool(seg, data, APP.mis?.missions, APP.mis?.completions, uid()), (s) => s.pw), drop = win.d;   // cada drop con su probabilidad
  const tk = { id: tkId(), i: drop.i, img: drop.img, n: drop.n, d: drop.d, r: drop.r, ts: Date.now() };
  save(key, [tk, ...load(key, []).filter(okR)]);   // antes de animar: recargar a medio giro no pierde la tirada pagada
  animate(win, () => done(S.cat, drop, seg.indexOf(win), key, tk));
}

// Wipeo: sin ticket, con confirmación (no toca los Pokémon hasta que para la rueda, con wipe_apply). Sortea y guarda el servidor (wipe_spin) antes de animar; si falla el envío, se reintenta con el mismo cid.
async function spinWipe() {
  const no = wipeBlock(); if (no) return toast(no, true);
  const me = uid(), key = "rlWipe:" + me;
  let cid = load(key, null);
  if (S.asking) return;
  S.asking = true;
  try { if (!(await ask("¿WIPEADA? El resultado es inapelable y se aplica a tus Pokémon.", "Sí, girar"))) return; } finally { S.asking = false; }
  if (S.spinning || S.mode !== "wipe" || uid() !== me) return;
  S.spinning = true; tkUi();
  cid ||= "w-" + tkId();
  save(key, cid);
  const { data, error } = await db.rpc("wipe_spin", { cid });
  if (error?.code === "P0001") localStorage.removeItem(key);   // P0001: el servidor lo rechaza, no hay nada guardado
  const win = S.seg.find((s) => s.d.n === data?.name);
  if (!win) { S.spinning = false; tkUi(); if (error) toast(error.message, true); return; }
  clearHit(); if (S.hi >= 0) { S.hi = -1; draw(); }
  animate(win, async () => {
    const drop = win.d;
    const { error: fail } = await db.rpc("wipe_apply");
    if (fail) toast(`No se pudo aplicar el resultado: ${fail.message}. Vuelve a pulsar la rueda.`, true);
    else localStorage.removeItem(key);
    landed(drop, S.seg.indexOf(win));
    const after = async () => {   // Último aliento: elegir al que revive (si se cancela, queda en «Mis tickets»)
      await refreshDrops();
      const t = tickets().find((x) => x.cid === (data.cid || cid));
      if (t) act(t.id, "done");
    };
    showCard(S.cat.wipeo, drop, `💀 Resultado inapelable. ${esc(wipeText(data.note))}`, after);
    refreshDrops();
  });
}

function animate(win, end) {
  const seg = S.seg;
  const target = win.a0 + (win.a1 - win.a0) * (.15 + rnd() * .7);   // punto del trozo que queda bajo la aguja
  const cur = ((S.rot % TAU) + TAU) % TAU;
  let delta = ((-target - cur) % TAU + TAU) % TAU;
  const quick = reduced(), spins = quick ? 0 : 6 + Math.floor(rnd() * 3), dur = quick ? 500 : 6200 + rnd() * 1800;
  delta += spins * TAU;
  const from = S.rot, t0 = performance.now(), ptr = q("rlPtr"), box = q("rlBox");
  box.classList.add("go"); say("Girando…"); let last = segAt(from);
  // desaceleración: la aguja se frena al final como una ruleta real
  const ease = (x) => 1 - Math.pow(1 - x, 4.2);
  const frame = (now) => {
    const x = Math.min(1, (now - t0) / dur), r = from + delta * ease(x);
    S.rot = r; q("rlWheel").style.transform = `rotate(${r}rad)`;
    const idx = segAt(r);
    if (idx !== last) {
      last = idx; tone({ f: 1500 + rnd() * 200, dur: .035, type: "square", vol: .035 }); noise({ dur: .03, vol: .05, hz: 3500, q: 2 });
      if (!quick) { ptr.classList.remove("kick"); void ptr.offsetWidth; ptr.classList.add("kick"); }
    }
    if (x < 1) S.raf = requestAnimationFrame(frame); else { box.classList.remove("go"); end(); }
  };
  S.raf = requestAnimationFrame(frame);
}
const clearHit = () => S.root.querySelectorAll(".rl-cd.hit").forEach((e) => e.classList.remove("hit"));
function segAt(rot) { const a = (((-rot) % TAU) + TAU) % TAU; const i = S.seg.findIndex((s) => a >= s.a0 && a < s.a1); return i < 0 ? 0 : i; }

// rueda parada: historial local, trozo ganador y sonido
function landed(drop, idx) {
  S.spinning = false; tkUi();
  S.rot = ((S.rot % TAU) + TAU) % TAU;
  const r = drop.r;
  S.hist.unshift({ i: drop.i, img: drop.img, n: drop.n, d: drop.d, r, ts: Date.now() }); S.hist.length = Math.min(S.hist.length, 20);
  save(LS.hist, S.hist);
  S.hi = idx; draw();   // el trozo ganador se ilumina y el resto se atenúa
  const hit = [...S.root.querySelectorAll(".rl-cd")].find((e) => e.dataset.n === drop.n); if (hit) hit.classList.add("hit");
  lists();
  say(`Resultado: ${drop.n}. ${drop.d}`);
  sfx(r);
}

function done(cat, drop, idx, key, tk) {
  landed(drop, idx);
  const saved = load(key, []).some((x) => x.id === tk.id);
  const k = kind(drop);
  showCard(cat, drop, saved ? `🎫 Guardado en Mis tickets: <b>ticket ${k.col} · ${COL[k.col]}</b>. ${until(k.col, expiry(tk, uid()))}` : "No se pudo guardar el ticket en este navegador: apúntalo.");
  if (APP.user && key === tkKey()) flushDrops(tk).then((ok) => {
    if (!ok) toast(`No se pudo guardar el ticket en el servidor: ${saved ? "queda en este navegador y se reintentará." : "apúntalo."}`, true);
    return refreshDrops();
  });
}

function sfx(r) {
  const q5 = [0, 4, 7, 12, 16];
  if (r === 0) bell({ f: 660, dur: .8, vol: .08 });
  else if (r === 4) shinyFanfare(false);
  else q5.slice(0, r + 2).forEach((s, i) => bell({ f: 660 * 2 ** (s / 12), dur: 1, vol: .07, at: i * .1 }));
  if (r >= 3) noise({ dur: .6, hz: 6000, vol: .04, q: 3 });
}

function showCard(cat, drop, savedHtml, after) {
  const ov = q("rlOv"), tier = TIERS[drop.r], col = tier.color, rm = reduced();
  const k = kind(drop);
  ov.hidden = false;
  ov.innerHTML = `<div class="rl-card r${drop.r}${rm ? " rm" : ""}" role="dialog" aria-modal="true" aria-labelledby="rlCT" style="--c:${col};--cc:${esc(cat.c)}">
    <canvas class="rl-conf" aria-hidden="true"></canvas>
    <div class="rl-flash" aria-hidden="true"></div>
    <div class="rl-cat">${esc(cat.i)} ${esc(cat.n)}</div>
    <div class="rl-big" aria-hidden="true">${imgUrl(drop.img) ? `<img class="rl-px" src="${imgUrl(drop.img)}" alt="" width="96" height="96">` : esc(drop.i)}</div>
    <h3 id="rlCT">${esc(drop.n)}</h3>
    <span class="rl-tier" style="--c:${col}">${pc(share(drop))}</span>
    <p>${esc(drop.d)}</p>
    <p class="rl-saved rl-tkt ${k.col}">${savedHtml}</p>
    <div class="rl-acts"><button type="button" class="btn primary" id="rlOk">Cerrar</button></div>
  </div>`;
  const close = () => { ov.hidden = true; ov.innerHTML = ""; document.removeEventListener("keydown", key); cancelAnimationFrame(S.cf); q("rlSpin").focus(); after?.(); };
  const key = (e) => { if (e.key === "Escape") close(); else if (e.key === "Tab") { const f = [...ov.querySelectorAll("button:not([disabled])")]; if (!f.length) return; const i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); } };
  document.addEventListener("keydown", key);
  ov.onclick = (e) => { if (e.target === ov) close(); };
  ov.querySelector("#rlOk").onclick = close; ov.querySelector("#rlOk").focus();
  if (!rm) confetti(ov.querySelector(".rl-conf"), drop.r, col);
}

function confetti(cv, r, col) {
  const w = cv.width = cv.clientWidth, h = cv.height = cv.clientHeight, g = cv.getContext("2d");
  const n = [0, 28, 60, 110, 170][r], rb = r === 4, cols = ["#ffd75a", "#fff", col, "#ff4fd8", "#4fc8ff", "#7dff9a"];
  const P = Array.from({ length: n }, () => ({ x: w / 2 + (rnd() - .5) * 60, y: h * .42, vx: (rnd() - .5) * 14, vy: -6 - rnd() * 11, s: 4 + rnd() * 6, rot: rnd() * TAU, vr: (rnd() - .5) * .4, c: rb ? cols[Math.floor(rnd() * cols.length)] : (rnd() < .5 ? col : cols[Math.floor(rnd() * 3)]) }));
  let t = 0;
  const step = () => {
    g.clearRect(0, 0, w, h); t++;
    P.forEach((p) => { p.vy += .35; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.rot += p.vr; g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.c; g.globalAlpha = Math.max(0, 1 - t / 170); g.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * .6); g.restore(); });
    if (t < 170 && n) S.cf = requestAnimationFrame(step); else g.clearRect(0, 0, w, h);
  };
  step();
}

export function stopRuletaLocke() { if (S) cancelAnimationFrame(S.cf); }   // el giro en curso termina solo

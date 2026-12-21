// Pestaña «Ruleta Locke»: una sola ruleta (Randomlocke) donde cada drop tiene su trozo (todos iguales y mezclados, para poder leerlos); la probabilidad la decide el peso, no el tamaño.
// Reglas activas y últimas tiradas van en un cajón aparte. Girar gasta 1 ticket (Supabase: rl_tickets / rl_spend).
import { esc, db, S as APP, toast } from "./core.js";
import { tone, noise, bell, shinyFanfare, isMuted, setMuted } from "./casino-audio.js";
import { TIERS } from "./casino-gacha-logic.js";

const LS = { hist: "rlHist", act: "rlActive" };
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const okR = (x) => x && Number.isInteger(x.r) && x.r >= 0 && x.r <= 4 && typeof x.n === "string";   // descarta restos de versiones anteriores
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const TAU = Math.PI * 2;
// azar criptográfico en [0,1)
const rnd = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
const pickW = (arr, wf) => { let t = arr.reduce((s, x) => s + wf(x), 0) * rnd(); for (const x of arr) { t -= wf(x); if (t < 0) return x; } return arr[arr.length - 1]; };
const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (h, k) => { const [r, g, b] = hex2rgb(h); return `rgb(${[r, g, b].map((v) => Math.min(255, Math.round(v * k))).join(",")})`; };   // k<1 oscurece, k>1 aclara
// icono pixel-art (sprites de objetos en img/ruleta); si falta, el emoji
const imgUrl = (n) => /^[a-z0-9-]+$/.test(n || "") ? new URL(`../img/ruleta/${n}.png`, import.meta.url).href : "";
const ico = (x) => imgUrl(x.img) ? `<img class="rl-px" src="${imgUrl(x.img)}" alt="" width="32" height="32" loading="lazy">` : esc(x.i);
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

export async function mountRuletaLocke(root) {
  if (!root) return;
  if (S && S.root === root) { refreshTickets(); return; }   // al volver a la pestaña, saldo al día
  S = { tk: null, root, cat: null, order: [], tot: 0, hi: -1, dr: null, hist: load(LS.hist, []).filter(okR), act: load(LS.act, []).filter(okR), seg: [], rot: 0, spinning: false, raf: 0 };
  root.innerHTML = `<div class="rl"><p class="muted">Cargando la ruleta…</p></div>`;
  try { S.cat = (await (await fetch(new URL("../data/ruleta-locke.json?v=5", import.meta.url))).json()).cats[0]; }
  catch (e) { root.innerHTML = `<div class="rl"><p class="muted">No se pudo cargar data/ruleta-locke.json.</p></div>`; S = null; return; }
  S.tot = S.cat.drops.reduce((t, d) => t + d.w, 0);
  S.order = shuffle(S.cat.drops);
  S.imgs = {}; await Promise.all(S.cat.drops.map((d) => new Promise((ok) => { const u = imgUrl(d.img); if (!u) return ok(); const im = new Image(); im.onload = () => { S.imgs[d.n] = im; ok(); }; im.onerror = ok; im.src = u; })));
  build();
}

const share = (d) => d.w / S.tot * 100;

function build() {
  const { root, cat } = S;
  const sorted = cat.drops.slice().sort((a, b) => a.r - b.r);
  root.innerHTML = `<div class="rl">
    <div class="rl-bar">
      <span class="rl-title">🎡 Ruleta Randomlocke · Pokémon Z</span>
      <span class="rl-bar-r">
        <button type="button" class="btn rl-mini" id="rlBAct" aria-expanded="false" aria-controls="rlDr" title="Reglas activas">📌 Reglas <b id="rlActN">0</b></button>
        <button type="button" class="btn rl-mini" id="rlBHist" aria-expanded="false" aria-controls="rlDr" title="Últimas tiradas">🕘 Tiradas</button>
        <button type="button" class="btn rl-mini rl-tg" id="rlMute" aria-pressed="false"></button>
        <span class="rl-tickets" id="rlTk" title="Tickets: se ganan con misiones aceptadas"></span>
      </span>
    </div>
    <aside class="rl-dr" id="rlDr" hidden aria-label="Panel de reglas y tiradas">
      <div class="rl-hh"><h3 id="rlDrT"></h3><span><button type="button" class="btn" id="rlClear">Borrar</button> <button type="button" class="btn" id="rlDrX" aria-label="Cerrar panel">✖</button></span></div>
      <ul id="rlAct" class="rl-list"></ul><ul id="rlHist" class="rl-list"></ul>
    </aside>
    <section class="rl-stage" aria-label="Ruleta">
      <div class="rl-wheelbox" id="rlBox">
        <div class="rl-rim" aria-hidden="true">${Array.from({ length: 48 }, (_, i) => `<span style="--i:${i}"></span>`).join("")}</div>
        <canvas id="rlWheel" class="rl-wheel" width="1500" height="1500" aria-hidden="true"></canvas>
        <div class="rl-ptr" id="rlPtr" aria-hidden="true"></div>
        <button type="button" class="rl-hub" id="rlSpin" aria-label="Girar la ruleta (gasta 1 ticket)"><img src="${new URL("../img/logo-128.png", import.meta.url).href}" alt="" draggable="false"><span class="rl-tap" aria-hidden="true">¡PULSA!</span></button>
      </div>
      <p id="rlLive" class="rl-sr" role="status" aria-live="polite"></p>
    </section>
    <section class="rl-box rl-all" aria-label="Todos los drops posibles">
      <h3>📖 Todos los drops posibles <small class="muted">(${cat.drops.length}) · el porcentaje es la probabilidad de cada uno</small></h3>
      <ul class="rl-cat-list">${sorted.map((d) => `<li class="rl-cd" data-n="${esc(d.n)}" style="--c:${TIERS[d.r].color}"><span class="rl-ic">${ico(d)}</span><span class="rl-tx"><b>${esc(d.n)}</b><small>${esc(d.d)}</small></span><em>${pc(share(d))}</em></li>`).join("")}</ul>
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
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-rm]"); if (b) { const i = +b.dataset.rm; const r = S.act[i]; S.act.splice(i, 1); save(LS.act, S.act); lists(); say(b.dataset.how === "ok" ? `Regla cumplida: ${r.n}.` : `Regla descartada: ${r.n}.`); }
  });
  toggles(); lists(); draw(); refreshTickets();
}

const q = (id) => S.root.querySelector("#" + id);
function drawer(w) {
  S.dr = w; const el = q("rlDr");
  el.hidden = !w; q("rlBAct").setAttribute("aria-expanded", String(w === "act")); q("rlBHist").setAttribute("aria-expanded", String(w === "hist"));
  if (!w) return;
  q("rlDrT").textContent = w === "act" ? "📌 Reglas activas" : "🕘 Últimas tiradas";
  q("rlAct").hidden = w !== "act"; q("rlHist").hidden = w !== "hist"; q("rlClear").hidden = w !== "hist";
}
// chip de tickets y estado del botón Girar (cada giro exige 1 ticket)
function tkUi() {
  const chip = q("rlTk"), btn = q("rlSpin"); if (!chip || !btn) return;
  chip.innerHTML = APP.user ? `🎟 <b>${S.tk ?? "…"}</b> tickets` : "Inicia sesión para usar tickets";
  const ok = !S.spinning && S.tk > 0;
  btn.classList.toggle("off", !ok); btn.setAttribute("aria-disabled", String(!ok));
}
const noTicket = () => !APP.user ? "Inicia sesión para usar tickets." : S.tk === null ? "Tickets no disponibles (¿falta supabase/tickets.sql?)." : "Necesitas un ticket: consigue misiones aceptadas.";
export async function refreshTickets() {
  if (!S) return;
  const root = S.root;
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
function lists() {
  q("rlAct").innerHTML = S.act.length ? S.act.map((r, i) => `<li class="rl-it r${r.r | 0}"><span class="rl-ic">${ico(r)}</span><span class="rl-tx"><b>${esc(r.n)}</b><small>${esc(r.d)}</small></span>
    <span class="rl-bt"><button type="button" class="btn" data-rm="${i}" data-how="ok" title="Marcar como cumplida">✔ Cumplida</button><button type="button" class="btn" data-rm="${i}" data-how="no" title="Descartar la regla">✖ Descartar</button></span></li>`).join("")
    : `<li class="muted rl-empty">Sin reglas activas. Al salir un drop puedes añadirlo aquí.</li>`;
  q("rlHist").innerHTML = S.hist.length ? S.hist.map((h) => `<li class="rl-it r${h.r | 0}"><span class="rl-ic">${ico(h)}</span><span class="rl-tx"><b>${esc(h.n)}</b><small>${esc(ago(h.ts))}</small></span></li>`).join("")
    : `<li class="muted rl-empty">Aún no has girado.</li>`;
  q("rlClear").disabled = !S.hist.length; q("rlActN").textContent = S.act.length;
}

// ---------- giro ----------
async function spin() {
  if (S.spinning) return;
  tone({ f: 300, dur: .01, vol: .0001 });   // despierta el AudioContext en el gesto
  if (!APP.user || !(S.tk > 0)) { toast(noTicket(), true); return; }
  S.spinning = true; tkUi();   // sin doble clic mientras el servidor cobra
  const { data, error } = await db.rpc("rl_spend");
  if (error) { S.spinning = false; toast(error.message, true); return refreshTickets(); }
  tkUi();
  S.tk = data;
  clearHit(); if (S.hi >= 0) { S.hi = -1; draw(); }
  const seg = S.seg, win = pickW(seg, (s) => s.pw), drop = win.d;   // cada drop con su probabilidad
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
    if (x < 1) S.raf = requestAnimationFrame(frame); else { box.classList.remove("go"); done(S.cat, drop, seg.indexOf(win)); }
  };
  S.raf = requestAnimationFrame(frame);
}
const clearHit = () => S.root.querySelectorAll(".rl-cd.hit").forEach((e) => e.classList.remove("hit"));
function segAt(rot) { const a = (((-rot) % TAU) + TAU) % TAU; const i = S.seg.findIndex((s) => a >= s.a0 && a < s.a1); return i < 0 ? 0 : i; }

function done(cat, drop, idx) {
  S.spinning = false; tkUi();
  S.rot = ((S.rot % TAU) + TAU) % TAU;
  const r = drop.r;
  S.hist.unshift({ i: drop.i, img: drop.img, n: drop.n, d: drop.d, r, ts: Date.now() }); S.hist.length = Math.min(S.hist.length, 20);
  save(LS.hist, S.hist);
  S.hi = idx; draw();   // el trozo ganador se ilumina y el resto se atenúa
  const hit = [...S.root.querySelectorAll(".rl-cd")].find((e) => e.dataset.n === drop.n); if (hit) hit.classList.add("hit");
  lists();
  say(`Resultado: ${drop.n}. ${drop.d}`);
  sfx(r); showCard(cat, drop);
}

function sfx(r) {
  const q5 = [0, 4, 7, 12, 16];
  if (r === 0) bell({ f: 660, dur: .8, vol: .08 });
  else if (r === 4) shinyFanfare(false);
  else q5.slice(0, r + 2).forEach((s, i) => bell({ f: 660 * 2 ** (s / 12), dur: 1, vol: .07, at: i * .1 }));
  if (r >= 3) noise({ dur: .6, hz: 6000, vol: .04, q: 3 });
}

function showCard(cat, drop) {
  const ov = q("rlOv"), tier = TIERS[drop.r], col = tier.color, rm = reduced();
  const already = S.act.some((a) => a.n === drop.n);
  ov.hidden = false;
  ov.innerHTML = `<div class="rl-card r${drop.r}${rm ? " rm" : ""}" role="dialog" aria-modal="true" aria-labelledby="rlCT" style="--c:${col};--cc:${esc(cat.c)}">
    <canvas class="rl-conf" aria-hidden="true"></canvas>
    <div class="rl-flash" aria-hidden="true"></div>
    <div class="rl-cat">${esc(cat.i)} ${esc(cat.n)}</div>
    <div class="rl-big" aria-hidden="true">${imgUrl(drop.img) ? `<img class="rl-px" src="${imgUrl(drop.img)}" alt="" width="96" height="96">` : esc(drop.i)}</div>
    <h3 id="rlCT">${esc(drop.n)}</h3>
    <span class="rl-tier" style="--c:${col}">${pc(share(drop))}</span>
    <p>${esc(drop.d)}</p>
    <div class="rl-acts"><button type="button" class="btn primary" id="rlAdd"${already ? " disabled" : ""}>${already ? "Ya está activa" : "📌 Añadir a reglas activas"}</button><button type="button" class="btn" id="rlOk">Cerrar</button></div>
  </div>`;
  const close = () => { ov.hidden = true; ov.innerHTML = ""; document.removeEventListener("keydown", key); cancelAnimationFrame(S.cf); q("rlSpin").focus(); };
  const key = (e) => { if (e.key === "Escape") close(); else if (e.key === "Tab") { const f = [...ov.querySelectorAll("button:not([disabled])")]; if (!f.length) return; const i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); } };
  document.addEventListener("keydown", key);
  ov.onclick = (e) => { if (e.target === ov) close(); };
  ov.querySelector("#rlOk").onclick = close; ov.querySelector("#rlOk").focus();
  ov.querySelector("#rlAdd").onclick = (e) => { S.act.unshift({ i: drop.i, img: drop.img, n: drop.n, d: drop.d, r: drop.r }); save(LS.act, S.act); lists(); say(`Regla activa añadida: ${drop.n}.`); close(); };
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

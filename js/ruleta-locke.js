// Pestaña «Ruleta Locke»: ruleta de reglas/drops para el Nuzlocke. Reglas en localStorage; solo girar Randomlocke usa Supabase (tickets: rl_tickets / rl_spend).
import { esc, db, S as APP, toast } from "./core.js";
import { tone, noise, bell, shinyFanfare, isMuted, setMuted } from "./casino-audio.js";
import { TIERS } from "./casino-gacha-logic.js";

const LS = { hist: "rlHist", act: "rlActive", used: "rlUsed", nr: "rlNoRepeat", cat: "rlCat" };
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const TAU = Math.PI * 2;
// azar criptográfico en [0,1)
const rnd = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
const pickW = (arr, wf) => { let t = arr.reduce((s, x) => s + wf(x), 0) * rnd(); for (const x of arr) { t -= wf(x); if (t < 0) return x; } return arr[arr.length - 1]; };
const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (h, k) => { const [r, g, b] = hex2rgb(h); return `rgb(${[r, g, b].map((v) => Math.round(v * k)).join(",")})`; };   // k<1 oscurece, k>1 aclara hacia blanco

let S = null;   // estado de la vista montada

export async function mountRuletaLocke(root) {
  if (!root) return;
  if (S && S.root === root) { refreshTickets(); return; }   // al volver a la pestaña, saldo al día
  S = { tk: null, root, cats: [], cat: load(LS.cat, "all"), noRepeat: !!load(LS.nr, false), hist: load(LS.hist, []), act: load(LS.act, []), used: load(LS.used, []), seg: [], rot: 0, spinning: false, raf: 0 };
  root.innerHTML = `<div class="rl"><p class="muted">Cargando la ruleta…</p></div>`;
  try { S.cats = (await (await fetch(new URL("../data/ruleta-locke.json?v=2", import.meta.url))).json()).cats; }
  catch (e) { root.innerHTML = `<div class="rl"><p class="muted">No se pudo cargar data/ruleta-locke.json.</p></div>`; S = null; return; }
  if (S.cat !== "all" && !S.cats.some((c) => c.id === S.cat)) S.cat = "all";
  build();
}

function build() {
  const { root, cats } = S;
  root.innerHTML = `<div class="rl">
    <div class="rl-bar">
      <label class="rl-sel"><span>Ruleta</span><select id="rlCat">${[`<option value="all">🎡 Todas (por categoría)</option>`, ...cats.map((c) => `<option value="${esc(c.id)}">${esc(c.i)} ${esc(c.n)}</option>`)].join("")}</select></label>
      <button type="button" class="btn rl-tg" id="rlNr" aria-pressed="false"></button>
      <button type="button" class="btn rl-tg" id="rlMute" aria-pressed="false"></button>
      <span class="rl-tickets" id="rlTk" title="Tickets: se ganan con misiones aceptadas"></span>
    </div>
    <div class="rl-main">
      <div class="rl-stage">
        <div class="rl-wheelbox">
          <div class="rl-ptr" id="rlPtr" aria-hidden="true"></div>
          <canvas id="rlWheel" class="rl-wheel" width="800" height="800" aria-hidden="true"></canvas>
          <div class="rl-hub" aria-hidden="true">Z</div>
        </div>
        <button type="button" class="btn primary rl-spin" id="rlSpin">🎡 Girar</button>
        <p id="rlLive" class="rl-live muted" role="status" aria-live="polite">Pulsa Girar para obtener un drop.</p>
      </div>
      <aside class="rl-side">
        <section class="rl-box"><h3>📌 Reglas activas</h3><ul id="rlAct" class="rl-list"></ul></section>
        <section class="rl-box"><div class="rl-hh"><h3>🕘 Últimas tiradas</h3><button type="button" class="btn" id="rlClear">Borrar</button></div><ul id="rlHist" class="rl-list"></ul></section>
      </aside>
    </div>
    <div id="rlOv" class="rl-ov" hidden></div>
  </div>`;
  const $ = (id) => root.querySelector("#" + id);
  $("rlCat").value = S.cat;
  $("rlCat").onchange = (e) => { if (S.spinning) { e.target.value = S.cat; return; } S.cat = e.target.value; save(LS.cat, S.cat); draw(); refreshTickets(); };
  $("rlNr").onclick = () => { if (S.spinning) return; S.noRepeat = !S.noRepeat; save(LS.nr, S.noRepeat); toggles(); draw(); };
  $("rlMute").onclick = () => { setMuted(!isMuted()); toggles(); };
  $("rlSpin").onclick = spin;
  $("rlClear").onclick = () => { S.hist = []; S.used = []; save(LS.hist, []); save(LS.used, []); lists(); draw(); say("Historial borrado."); };
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-rm]"); if (b) { const i = +b.dataset.rm; const r = S.act[i]; S.act.splice(i, 1); save(LS.act, S.act); lists(); say(b.dataset.how === "ok" ? `Regla cumplida: ${r.n}.` : `Regla descartada: ${r.n}.`); }
  });
  toggles(); lists(); draw(); refreshTickets();
}

const q = (id) => S.root.querySelector("#" + id);
const RK = () => S.cat === "randomlocke";
// chip de tickets y estado del botón Girar (Randomlocke exige 1 ticket)
function tkUi() {
  const chip = q("rlTk"), btn = q("rlSpin"); if (!chip || !btn) return;
  chip.innerHTML = APP.user ? `🎟 <b>${S.tk ?? "…"}</b> tickets` : "Inicia sesión para usar tickets";
  btn.textContent = RK() ? "🎡 Girar (1 🎟)" : "🎡 Girar";
  btn.disabled = S.spinning || (RK() && !(S.tk > 0));
  if (RK() && !S.spinning && !(S.tk > 0)) say(!APP.user ? "Inicia sesión para usar tickets." : S.tk === null ? "Tickets no disponibles (¿falta supabase/tickets.sql?)." : "Necesitas un ticket: consigue misiones aceptadas.");
}
export async function refreshTickets() {
  if (!S) return;
  const root = S.root;
  if (APP.user) { const { data, error } = await db.rpc("rl_tickets"); S.tk = error ? null : data; } else S.tk = null;
  if (S && S.root === root) tkUi();
}
const say = (t) => { const l = q("rlLive"); if (l) l.textContent = t; };

function toggles() {
  const nr = q("rlNr"), mu = q("rlMute");
  nr.setAttribute("aria-pressed", String(S.noRepeat)); nr.textContent = S.noRepeat ? "🚫 No repetir drop" : "🔁 Repetir drop";
  nr.title = S.noRepeat ? "Un drop ya salido no vuelve a salir hasta borrar el historial" : "Los drops pueden repetirse";
  mu.setAttribute("aria-pressed", String(isMuted())); mu.textContent = isMuted() ? "🔇 Silenciado" : "🔊 Sonido";
}

// segmentos de la rueda actual (ángulos proporcionales al peso, así lo que ves es lo que hay)
function segments() {
  if (S.cat === "all") return S.cats.filter((c) => c.id !== "randomlocke").map((c) => ({ w: 1, label: c.n, i: c.i, color: c.c, cat: c }));
  const c = S.cats.find((x) => x.id === S.cat);
  let pool = c.drops.map((d) => ({ w: d.w, label: d.n, i: d.i, color: c.c, cat: c, drop: d, shade: 1.25 - d.r * .2 }));
  if (S.noRepeat) { const left = pool.filter((p) => !S.used.includes(c.id + ":" + p.drop.n)); if (left.length) pool = left; }
  return pool;
}

function draw() {
  const cv = q("rlWheel"), g = cv.getContext("2d"), N = cv.width, R = N / 2 - 6, cx = N / 2;
  const seg = S.seg = segments(), tot = seg.reduce((s, x) => s + x.w, 0);
  g.clearRect(0, 0, N, N);
  let a = 0;
  seg.forEach((s, i) => {
    s.a0 = a; a += s.w / tot * TAU; s.a1 = a;
    const m = (s.a0 + s.a1) / 2, span = s.a1 - s.a0;
    g.beginPath(); g.moveTo(cx, cx); g.arc(cx, cx, R, s.a0 - Math.PI / 2, s.a1 - Math.PI / 2); g.closePath();
    const gr = g.createRadialGradient(cx, cx, R * .15, cx, cx, R);
    const base = s.shade ? mix(s.color, s.shade) : s.color;
    gr.addColorStop(0, mix(s.color, .55)); gr.addColorStop(1, s.shade && s.shade > 1 ? mix(s.color, s.shade) : base);
    g.fillStyle = gr; g.fill(); g.lineWidth = 3; g.strokeStyle = "rgba(10,14,28,.85)"; g.stroke();
    // etiqueta radial: icono siempre (si cabe), texto si el trozo es ancho
    g.save(); g.translate(cx, cx); g.rotate(m - Math.PI / 2);
    const arcW = span * R * .8;
    if (arcW > 26) {
      g.textBaseline = "middle"; g.textAlign = "center";
      g.font = `${Math.min(46, arcW * .75)}px system-ui,"Segoe UI Emoji","Apple Color Emoji",sans-serif`; g.fillText(s.i, R * .87, 0);
      if (arcW > 70) { g.fillStyle = "#fff"; g.shadowColor = "rgba(0,0,0,.8)"; g.shadowBlur = 4; g.font = `800 ${Math.min(25, arcW * .24)}px Nunito,system-ui,sans-serif`; g.textAlign = "right"; fit(g, s.label, R * .5, R * .74, 0); }
    }
    g.restore();
  });
  // aro exterior con luces
  g.lineWidth = 14; g.strokeStyle = "#1b2240"; g.beginPath(); g.arc(cx, cx, R + 1, 0, TAU); g.stroke();
  for (let i = 0; i < 32; i++) { const t = i / 32 * TAU; g.fillStyle = i % 2 ? "#ffd75a" : "#fff"; g.beginPath(); g.arc(cx + Math.cos(t) * (R + 1), cx + Math.sin(t) * (R + 1), 3.4, 0, TAU); g.fill(); }
  q("rlWheel").style.transform = `rotate(${S.rot}rad)`;
}
function fit(g, text, maxW, x, y) { // recorta con … si no cabe
  let t = text; while (t.length > 3 && g.measureText(t).width > maxW) t = t.slice(0, -2) + "…";
  g.fillText(t, x, y);
}

const ago = (ts) => { const m = Math.round((Date.now() - ts) / 6e4); return m < 1 ? "ahora" : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`; };
function lists() {
  q("rlAct").innerHTML = S.act.length ? S.act.map((r, i) => `<li class="rl-it r${r.r}"><span class="rl-ic">${esc(r.i)}</span><span class="rl-tx"><b>${esc(r.n)}</b><small>${esc(r.d)}</small></span>
    <span class="rl-bt"><button type="button" class="btn" data-rm="${i}" data-how="ok" title="Marcar como cumplida">✔ Cumplida</button><button type="button" class="btn" data-rm="${i}" data-how="no" title="Descartar la regla">✖ Descartar</button></span></li>`).join("")
    : `<li class="muted rl-empty">Sin reglas activas. Al salir un drop puedes añadirlo aquí.</li>`;
  q("rlHist").innerHTML = S.hist.length ? S.hist.map((h) => `<li class="rl-it r${h.r}"><span class="rl-ic">${esc(h.i)}</span><span class="rl-tx"><b>${esc(h.n)}</b><small>${esc(h.cat)} · ${esc(TIERS[h.r].name)} · ${ago(h.ts)}</small></span></li>`).join("")
    : `<li class="muted rl-empty">Aún no has girado.</li>`;
  q("rlClear").disabled = !S.hist.length;
}

// ---------- giro ----------
async function spin() {
  if (S.spinning) return;
  tone({ f: 300, dur: .01, vol: .0001 });   // despierta el AudioContext en el gesto
  if (RK()) {
    if (!APP.user) return tkUi();
    const btn0 = q("rlSpin"); btn0.disabled = true; S.spinning = true;   // sin doble clic mientras el servidor cobra
    const { data, error } = await db.rpc("rl_spend");
    S.spinning = false;
    if (error) { toast(error.message, true); return refreshTickets(); }
    S.tk = data;
  }
  draw();   // reconstruye (por si «No repetir» cambió el reparto)
  const seg = S.seg;
  const win = pickW(seg, (s) => s.w);
  const cat = win.cat, free = cat.drops.filter((d) => !S.noRepeat || !S.used.includes(cat.id + ":" + d.n)), drop = win.drop || pickW(free.length ? free : cat.drops, (d) => d.w);
  const target = win.a0 + (win.a1 - win.a0) * (.12 + rnd() * .76);   // punto del trozo que queda bajo la aguja
  const cur = ((S.rot % TAU) + TAU) % TAU;
  let delta = ((-target - cur) % TAU + TAU) % TAU;
  const quick = reduced(), spins = quick ? 0 : 5 + Math.floor(rnd() * 3), dur = quick ? 500 : 5200 + rnd() * 1800;
  delta += spins * TAU;
  const from = S.rot, t0 = performance.now(), ptr = q("rlPtr"), btn = q("rlSpin");
  S.spinning = true; btn.disabled = true; q("rlCat").disabled = true; q("rlNr").disabled = true;
  say("Girando…"); let last = segAt(from);
  // desaceleración: easeOutQuint suave, la aguja se frena al final como una ruleta real
  const ease = (x) => 1 - Math.pow(1 - x, 4.2);
  const frame = (now) => {
    const x = Math.min(1, (now - t0) / dur), r = from + delta * ease(x);
    S.rot = r; q("rlWheel").style.transform = `rotate(${r}rad)`;
    const idx = segAt(r);
    if (idx !== last) {
      last = idx; tone({ f: 1500 + rnd() * 200, dur: .035, type: "square", vol: .035 }); noise({ dur: .03, vol: .05, hz: 3500, q: 2 });
      if (!quick) { ptr.classList.remove("kick"); void ptr.offsetWidth; ptr.classList.add("kick"); }
    }
    if (x < 1) S.raf = requestAnimationFrame(frame); else done(cat, drop);
  };
  S.raf = requestAnimationFrame(frame);
}
function segAt(rot) { const a = (((-rot) % TAU) + TAU) % TAU; const i = S.seg.findIndex((s) => a >= s.a0 && a < s.a1); return i < 0 ? 0 : i; }

function done(cat, drop) {
  S.spinning = false; q("rlCat").disabled = false; q("rlNr").disabled = false; tkUi();
  S.rot = ((S.rot % TAU) + TAU) % TAU;
  const r = drop.r, tier = TIERS[r];
  S.hist.unshift({ i: drop.i, n: drop.n, d: drop.d, r, cat: cat.n, ts: Date.now() }); S.hist.length = Math.min(S.hist.length, 20);
  S.used.push(cat.id + ":" + drop.n); save(LS.hist, S.hist); save(LS.used, S.used);
  lists();
  say(`Resultado: ${drop.n}. Categoría ${cat.n}. Rareza ${tier.name}. ${drop.d}`);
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
    <div class="rl-big" aria-hidden="true">${esc(drop.i)}</div>
    <h3 id="rlCT">${esc(drop.n)}</h3>
    <span class="rl-tier" style="--c:${col}">${esc(tier.name)}</span>
    <p>${esc(drop.d)}</p>
    <div class="rl-acts"><button type="button" class="btn primary" id="rlAdd"${already ? " disabled" : ""}>${already ? "Ya está activa" : "📌 Añadir a reglas activas"}</button><button type="button" class="btn" id="rlOk">Cerrar</button></div>
  </div>`;
  const close = () => { ov.hidden = true; ov.innerHTML = ""; document.removeEventListener("keydown", key); cancelAnimationFrame(S.cf); q("rlSpin").focus(); };
  const key = (e) => { if (e.key === "Escape") close(); else if (e.key === "Tab") { const f = [...ov.querySelectorAll("button:not([disabled])")]; if (!f.length) return; const i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); } };
  document.addEventListener("keydown", key);
  ov.onclick = (e) => { if (e.target === ov) close(); };
  ov.querySelector("#rlOk").onclick = close; ov.querySelector("#rlOk").focus();
  ov.querySelector("#rlAdd").onclick = (e) => { S.act.unshift({ i: drop.i, n: drop.n, d: drop.d, r: drop.r }); save(LS.act, S.act); lists(); say(`Regla activa añadida: ${drop.n}.`); close(); };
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

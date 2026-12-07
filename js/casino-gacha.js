// Gacha de cromos del Álbum: cada tirada gasta Fichas (servidor) y da un cromo; la rareza es solo cosmética.
// Animaciones por rareza en un overlay con un único canvas 2D (se conserva); máquina gachapon en SVG/CSS.
import { S, monByN, sprite, esc, toast } from "./core.js";
import { ALBUM_COST, ALBUM_COST10, pullAlbum, pullAlbum10, adminGiveCoins, refillFichas /* TEMPORAL: quitar el refill */ } from "./api.js";
import { tone, noise, isMuted, setMuted } from "./casino-audio.js";
import { TIERS, tierOf } from "./casino-gacha-logic.js";

const RAIN = ["#ff4f4f", "#ffb400", "#fff04f", "#4fff7a", "#4fc8ff", "#b04fff", "#ff4fd8"];
const BLUE = "#3b9cff", GOLD = "#ffc83a", LEG = 3, TOTAL = 1018;
const nameOf = (r) => r.name || `#${r.n}`;
const dexNo = (n) => String(n).padStart(3, "0");

// ---------- sonido ----------
const BASE = [523, 659, 784, 988, 1175];
function sfxRiser(t, ms) {
  tone({ f: 180 + t * 50, to: 700 + t * 450, dur: ms / 1000, type: t >= LEG ? "sawtooth" : "triangle", vol: .06 + t * .01 });
  if (t >= 1) noise({ dur: ms / 1000, hz: 900 + t * 700, vol: .04 + t * .02, q: 2 });
}
function sfxImpact(t) {
  const f = BASE[t]; tone({ f, dur: .35 + t * .12, type: "triangle", vol: .2 });
  if (t >= 2) { tone({ f: f * 1.25, dur: .5, vol: .12, at: .06 }); tone({ f: f * 1.5, dur: .6, vol: .12, at: .12 }); }
  if (t >= LEG) { tone({ f: 90, to: 40, dur: .7, vol: .35 }); noise({ dur: .6, hz: 250, vol: .4 }); [0, 1, 2, 3].forEach((i) => tone({ f: f * (1 + i * .25), dur: .4, type: "square", vol: .06, at: .3 + i * .1 })); }
}

// ---------- motor de partículas (un solo canvas, se destruye al terminar) ----------
function makeFx(stage, reduced) {
  const cv = document.createElement("canvas"); cv.className = "cg-cv"; stage.append(cv);
  const g = cv.getContext("2d"), ps = [], bolts = [];
  let W = 0, H = 0, raf = 0, last = performance.now(), alive = true;
  const fx = { scale: 1, attr: null, size: () => ({ W, H }) };
  const resize = () => { const d = Math.min(devicePixelRatio || 1, 2); W = stage.clientWidth; H = stage.clientHeight; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); };
  resize(); addEventListener("resize", resize);
  const add = (p) => { if (ps.length < 1600) ps.push({ g: 0, drag: 0, size: 3, r: 0, vr: 0, ...p, max: p.life }); };
  // n se reduce con prefers-reduced-motion para no saturar
  const q = (n) => (reduced ? Math.ceil(n * .15) : n);
  fx.burst = (x, y, n, cols, speed, life = 1, o = {}) => { for (let i = 0; i < q(n); i++) { const a = Math.random() * 6.283, v = speed * (.3 + Math.random() * .7); add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (.6 + Math.random() * .6), c: cols[i % cols.length], size: 2 + Math.random() * 3, drag: 1.2, ...o }); } };
  fx.add = (n, f) => { for (let i = 0; i < q(n); i++) add(f(i)); };
  fx.bolt = (x1, y1, x2, y2) => { const pts = [[x1, y1]], k = 9; for (let i = 1; i < k; i++) pts.push([x1 + (x2 - x1) * i / k + (Math.random() - .5) * 70, y1 + (y2 - y1) * i / k + (Math.random() - .5) * 30]); pts.push([x2, y2]); bolts.push({ pts, life: .18 }); };
  fx.clear = () => { ps.length = 0; bolts.length = 0; fx.attr = null; };
  fx.destroy = () => { alive = false; cancelAnimationFrame(raf); removeEventListener("resize", resize); cv.remove(); };
  function frame(t) {
    if (!alive) return;
    const dt = Math.min(.05, (t - last) / 1000) * fx.scale; last = t;
    g.clearRect(0, 0, W, H); g.globalCompositeOperation = "lighter";
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i]; p.life -= dt;
      if (p.life <= 0) { ps.splice(i, 1); continue; }
      if (fx.attr) { const dx = fx.attr.x - p.x, dy = fx.attr.y - p.y, d = Math.hypot(dx, dy) || 1; if (d < 14) { ps.splice(i, 1); continue; } p.vx += dx / d * fx.attr.k * dt; p.vy += dy / d * fx.attr.k * dt; }
      p.vy += p.g * dt; const dr = Math.max(0, 1 - p.drag * dt); p.vx *= dr; p.vy *= dr; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
      g.globalAlpha = Math.min(1, p.life / p.max * 1.5); g.fillStyle = p.c;
      if (p.rect) { g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillRect(-p.size, -p.size / 2, p.size * 2, p.size); g.restore(); }
      else { g.beginPath(); g.arc(p.x, p.y, p.size, 0, 6.283); g.fill(); }
    }
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i]; b.life -= dt; if (b.life <= 0) { bolts.splice(i, 1); continue; }
      g.globalAlpha = b.life / .18; g.lineJoin = "round";
      [[8, "rgba(176,92,255,.5)"], [2, "#fff"]].forEach(([w, c]) => { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); b.pts.forEach(([x, y], j) => (j ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); });
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return fx;
}


// ---------- tarjetas ----------
function cardHTML(r) {
  const T = TIERS[r.tier];
  const seal = r.isNew ? `<span class="jg-hanko" title="Cromo nuevo">NUEVO</span>` : `<span class="jg-hanko jg-rep" title="Repetido">×${r.count}</span>`;
  return `<div class="cg-card cg-t${r.tier}" style="--c:${T.color}"><span class="cg-badge">${esc(T.name)}</span>${seal}<img src="${esc(sprite(r.id))}" alt="" loading="lazy"><b>${esc(nameOf(r))}</b><i>Nº ${dexNo(r.n)}</i><span class="cg-glare"></span></div>`;
}
// inclinación 3D siguiendo el ratón (+ brillo) para las tarjetas holográficas
function tilt(card) {
  card.onpointermove = (e) => { const b = card.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height; card.style.setProperty("--rx", (.5 - y) * 26 + "deg"); card.style.setProperty("--ry", (x - .5) * 26 + "deg"); card.style.setProperty("--gx", x * 100 + "%"); card.style.setProperty("--gy", y * 100 + "%"); };
  card.onpointerleave = () => ["--rx", "--ry"].forEach((k) => card.style.setProperty(k, "0deg"));
}

// ---------- secuencias de animación ----------
const el = (cls, html = "", st) => { const d = document.createElement("div"); d.className = cls; d.innerHTML = html; return d; };
const wait = (st, ms) => new Promise((res) => setTimeout(() => { if (!st.dead) res(); }, ms)); // tras saltar nunca resuelve: la secuencia queda huérfana
const put = (st, cls, css = "", life = 3000) => { const d = el(cls); d.style.cssText = css; st.fxl.append(d); setTimeout(() => d.remove(), life); return d; };
const flash = (st, col = "#fff") => { if (!st.reduced) put(st, "cg-flash", `--f:${col}`, 700); };
const shake = (st, lvl) => { if (st.reduced) return; st.stage.classList.remove("cg-sh1", "cg-sh2"); void st.stage.offsetWidth; st.stage.classList.add("cg-sh" + lvl); setTimeout(() => st.stage.classList.remove("cg-sh" + lvl), 700); };
const tag = (st, text, cls) => { const w = el("cg-word " + cls); w.setAttribute("aria-hidden", "true"); [...text].forEach((ch, i) => { const s = document.createElement("span"); s.textContent = ch; s.style.animationDelay = i * (st.reduced ? 0 : 110) + "ms"; w.append(s); }); st.fxl.append(w); return w; };
function showCard(st, r) {
  st.slot.innerHTML = `<div class="cg-pop cg-p${r.tier}">${cardHTML(r)}</div>`;
  const c = st.slot.querySelector(".cg-card"); if (r.tier >= 2) tilt(c);
  st.cardShown = true;
}
function setAura(st, col) { st.aura.style.setProperty("--ac", col); }
const rand = (a, b) => a + Math.random() * (b - a);

// carga con tensión: el aura y las partículas llevan el color de la rareza (sin engaño); el Mítico cicla el arcoíris
async function charge(st, r, cx, cy, msOver) {
  const ms = st.reduced ? 600 : msOver ?? TIERS[r.tier].charge, t0 = performance.now(), col = TIERS[r.tier].color, myth = r.tier >= 4;
  sfxRiser(r.tier, ms);
  setAura(st, myth ? RAIN[0] : col); st.aura.style.animationDuration = ms + "ms"; st.aura.classList.add("on");
  let n = 0;
  while (performance.now() - t0 < ms) {
    const k = (performance.now() - t0) / ms, c = myth ? RAIN[n++ % 7] : col;
    if (myth) setAura(st, c);
    if (!st.reduced) st.fx.add(Math.round(1 + k * (3 + r.tier)), () => { const a = rand(0, 6.283), d = rand(.25, .5) * Math.min(st.fx.size().W, st.fx.size().H); return { x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, vx: -Math.cos(a) * d * 2.2, vy: -Math.sin(a) * d * 2.2, life: .45, c, size: 2 + r.tier * .4 }; });
    await wait(st, 70);
  }
  st.aura.classList.remove("on");
}

const REVEAL = [
  // Común: destello sutil + rebote (el rebote lo da la clase cg-p0)
  async (st, r, cx, cy) => { flash(st, "#fff"); st.fx.burst(cx, cy, 14, [TIERS[0].color], 170, .6); sfxImpact(0); await wait(st, 350); },
  // Raro: anillos de energía, partículas azules, brillo en el borde
  async (st, r, cx, cy) => {
    for (let i = 0; i < 3; i++) put(st, "cg-ring", `--c:${TIERS[1].color};animation-delay:${i * .18}s`, 1500);
    st.fx.burst(cx, cy, 60, [BLUE, "#9fd0ff"], 320, .9); flash(st, BLUE); sfxImpact(1); await wait(st, 700);
  },
  // Épico: grietas de luz, relámpagos, partículas en espiral, shake leve
  async (st, r, cx, cy) => {
    for (let i = 0; i < 9; i++) put(st, "cg-crack", `--a:${i * 40 + rand(-10, 10)}deg;--c:${TIERS[2].color}`, 2200);
    shake(st, 1); flash(st, "#d9b3ff"); sfxImpact(2);
    const W = st.fx.size().W; for (let i = 0; i < 4; i++) st.fx.bolt(rand(W * .2, W * .8), 0, cx + rand(-60, 60), cy);
    for (let k = 0; k < 28 && !st.reduced; k++) { const a = k * .5; st.fx.add(3, (j) => ({ x: cx, y: cy, vx: Math.cos(a + j * 2) * 240, vy: Math.sin(a + j * 2) * 240, life: 1.1, c: j % 2 ? "#b05cff" : "#e4c6ff", drag: .8, size: 3 })); if (k % 7 === 6) st.fx.bolt(cx + rand(-200, 200), 0, cx, cy); await wait(st, 40); }
    st.fx.burst(cx, cy, 40, ["#b05cff", "#fff"], 380, 1); await wait(st, 500);
  },
  // Legendario: pantalla negra, haz, explosión dorada, lluvia de monedas, rayos giratorios, flash, texto letra a letra
  async (st, r, cx, cy) => {
    st.stage.classList.add("cg-black"); await wait(st, st.reduced ? 100 : 300);
    put(st, "cg-beam", "", 2500); sfxImpact(3); await wait(st, st.reduced ? 100 : 250);
    put(st, "cg-rays", "", 4000); shake(st, 2); flash(st, "#fff");
    st.fx.burst(cx, cy, 220, [GOLD, "#fff2b0", "#ff9d00"], 520, 1.4);
    const H = st.fx.size().H, W = st.fx.size().W;
    for (let k = 0; k < (st.reduced ? 1 : 16); k++) { st.fx.add(8, (j) => ({ x: rand(0, W), y: -10, vx: rand(-40, 40), vy: rand(100, 300), g: 380, life: (H + 40) / 340 + 1, c: j % 3 ? GOLD : ["#ff5a7a", "#5ad1ff", "#9dff6a"][j % 3], size: 3, rect: true, vr: rand(-8, 8) })); await wait(st, 60); }
    tag(st, "LEGENDARIO", "cg-w3"); await wait(st, st.reduced ? 200 : 900);
  },
  // Mítico (~6 s): slow-mo, glitch, fondo roto, agujero de luz, fuegos artificiales, texto neón
  async (st, r, cx, cy) => {
    const { W, H } = st.fx.size(), rain = ["#ff4f4f", "#ffb400", "#fff04f", "#4fff7a", "#4fc8ff", "#b04fff", "#ff4fd8"];
    st.fx.scale = .3; st.stage.classList.add("cg-glitch", "cg-black"); sfxImpact(2); shake(st, 1);
    await wait(st, st.reduced ? 100 : 500); st.fx.scale = 1;
    // fragmentos del fondo roto
    if (!st.reduced) for (let i = 0; i < 18; i++) { const x = (i % 6) / 6 * 100, y = Math.floor(i / 6) / 3 * 100, w = 100 / 6, h = 100 / 3; put(st, "cg-shard", `left:${x}%;top:${y}%;width:${w + .5}%;height:${h + .5}%;--dx:${rand(-60, 60)}vw;--dy:${rand(-40, 90)}vh;--r:${rand(-200, 200)}deg;clip-path:polygon(${Math.random() < .5 ? "0 0,100% 0,100% 100%" : "0 0,100% 100%,0 100%"});animation-delay:${i * 30}ms`, 2500); }
    st.stage.classList.remove("cg-glitch");
    // agujero de luz que absorbe partículas
    put(st, "cg-hole", "", 2600); st.fx.attr = { x: cx, y: cy, k: 1100 };
    for (let k = 0; k < (st.reduced ? 2 : 14); k++) { st.fx.add(14, (j) => { const a = rand(0, 6.283), d = Math.max(W, H) * rand(.4, .7); return { x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, vx: 0, vy: 0, life: 1.6, c: rain[j % 7], size: 2.5 }; }); await wait(st, 55); }
    st.fx.attr = null; st.fx.scale = .35; flash(st, "#fff"); sfxImpact(4); shake(st, 2); st.stage.classList.add("cg-glitch");
    st.fx.burst(cx, cy, 320, rain, 600, 1.6); await wait(st, st.reduced ? 100 : 350); st.fx.scale = 1; st.stage.classList.remove("cg-glitch");
    // fuegos artificiales
    for (let k = 0; k < (st.reduced ? 1 : 7); k++) { const x = rand(W * .15, W * .85), y = rand(H * .1, H * .5), c = rain[k % 7]; st.fx.burst(x, y, 70, [c, "#fff"], 300, 1.3, { g: 160 }); tone({ f: rand(600, 1400), to: 200, dur: .25, vol: .08 }); await wait(st, 180); }
    tag(st, "MÍTICO", "cg-w4"); await wait(st, st.reduced ? 200 : 400);
  },
];

// ---------- overlay ----------
// Crea el overlay modal (Esc salta, Tab atrapado). finish() limpia, pinta el resultado y espera al botón Cerrar.
function openOv(label, opener) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ov = el("cg-ov");
  ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", label);
  ov.innerHTML = `<div class="cg-stage"><div class="cg-bg"></div><div class="cg-aura"></div><div class="cg-fxl"></div><div class="cg-slot"></div></div><div class="cg-sr" aria-live="polite"></div><button type="button" class="cg-skip" aria-label="Saltar animación">Saltar animación <kbd>Esc</kbd></button><button type="button" class="cg-close" aria-label="Cerrar resultado" hidden>Cerrar</button>`;
  document.body.append(ov);
  const stage = ov.querySelector(".cg-stage"), btnSkip = ov.querySelector(".cg-skip"), btnClose = ov.querySelector(".cg-close");
  const st = { ov, stage, aura: ov.querySelector(".cg-aura"), fxl: ov.querySelector(".cg-fxl"), slot: ov.querySelector(".cg-slot"), reduced, dead: false, cardShown: false };
  st.fx = makeFx(stage, reduced);
  let skip; const skipP = new Promise((res) => (skip = res)), prev = document.activeElement;
  let finished = false, close;
  const closeP = new Promise((res) => (close = res));
  const onKey = (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finished ? close() : (st.dead = true, skip()); }
    else if (e.key === "Tab") { e.preventDefault(); (finished ? btnClose : btnSkip).focus(); }
  };
  document.addEventListener("keydown", onKey, true);
  btnSkip.onclick = () => { st.dead = true; skip(); }; btnClose.onclick = () => close();
  btnSkip.focus();
  async function finish(summary, paint) {
    st.dead = true; st.fx.clear(); st.fxl.innerHTML = ""; st.aura.classList.remove("on"); st.stage.className = "cg-stage";
    st.stage.querySelectorAll(".cg-zoom").forEach((n) => n.remove());
    paint();
    ov.querySelector(".cg-sr").textContent = summary;
    finished = true; btnSkip.hidden = true; btnClose.hidden = false; btnClose.focus();
    await closeP;
    document.removeEventListener("keydown", onKey, true); st.fx.destroy(); ov.remove();
    if (prev && prev.focus && document.contains(prev)) prev.focus(); else opener?.focus();
  }
  return { st, skipP, finish };
}

// Reproduce la tirada; resuelve al cerrar. El resultado ya está guardado en el servidor: saltar solo acorta la animación.
async function play(r, opener) {
  const { st, skipP, finish } = openOv("Resultado de la tirada", opener);
  const cx = () => st.fx.size().W / 2, cy = () => st.fx.size().H / 2;
  const seq = (async () => { await charge(st, r, cx(), cy()); await REVEAL[r.tier](st, r, cx(), cy()); showCard(st, r); })();
  await Promise.race([seq.catch(() => {}), skipP]); // un fallo de la secuencia no debe dejar el overlay abierto
  await finish(`Obtuviste ${nameOf(r)}, número ${r.n}, ${TIERS[r.tier].name}. ${r.isNew ? "Cromo nuevo." : `Repetido, ya tienes ${r.count}.`}`, () => showCard(st, r));
}

// ---------- tirada x10: tambor, abanico de cápsulas, aperturas ascendentes y gran final con el mejor cromo ----------
const cellHTML = (r, i) => `<div class="cg-cell${r.tier >= 4 ? " cg-m" : ""}" style="--c:${TIERS[r.tier].color};--t:${r.tier}" data-i="${i}"><div class="cg-cp"></div><div class="cg-fc">${cardHTML(r)}</div></div>`;
function mini(st, cell, tier) { // versión reducida de REVEAL para Épico+ que no es el mejor
  const b = cell.getBoundingClientRect(), s = st.stage.getBoundingClientRect(), x = b.left - s.left + b.width / 2, y = b.top - s.top + b.height / 2, col = TIERS[tier].color;
  st.fx.burst(x, y, 24 + tier * 18, [col, "#fff"], 260 + tier * 60, .8); flash(st, col); shake(st, tier >= 3 ? 2 : 1); sfxImpact(tier);
}
async function play10(items, opener) {
  const sorted = [...items].sort((a, b) => a.tier - b.tier || a.isNew - b.isNew), best = sorted[sorted.length - 1], nNew = items.filter((r) => r.isNew).length;
  const { st, skipP, finish } = openOv("Resultado de la tirada x10", opener), R = st.reduced;
  let grid = null;
  const build = (done) => { st.slot.classList.add("cg-x10"); st.slot.innerHTML = `<div class="cg-g10${done ? " done" : ""}">${sorted.map(cellHTML).join("")}</div>`; grid = st.slot.firstChild; grid.lastChild.classList.add("cg-star"); return [...grid.children]; };
  const seq = (async () => {
    const { W, H } = st.fx.size(), cx = W / 2, cy = H / 2;
    // 1) tambor con las 10 cápsulas girando cada vez más rápido
    const drum = put(st, "cg-drum", "", 9e4);
    drum.innerHTML = sorted.map((r, i) => `<i class="cg-orb${r.tier >= 4 ? " cg-m" : ""}" style="--c:${TIERS[r.tier].color};--i:${i}"></i>`).join("");
    shake(st, 1); await charge(st, best, cx, cy, 1100); shake(st, 2); flash(st, TIERS[best.tier].color); drum.remove();
    // 2) las 10 cápsulas salen en abanico desde abajo y caen a la rejilla 5x2 con rebote
    const cells = build(false), sb = st.stage.getBoundingClientRect();
    cells.forEach((c, i) => { const b = c.getBoundingClientRect(); c.style.setProperty("--dx", W / 2 - (b.left - sb.left + b.width / 2) + (i - 4.5) * 40 + "px"); c.style.setProperty("--dy", H - (b.top - sb.top) + 60 + "px"); c.style.setProperty("--rot", rand(-720, 720) + "deg"); c.style.setProperty("--dl", i * .09 + "s"); c.classList.add("fall"); setTimeout(() => { if (!st.dead) tone({ f: 220 + i * 25, dur: .08, type: "square", vol: .06 }); }, 600 + i * 90); });
    await wait(st, R ? 100 : 800);
    // 3) aperturas de menor a mayor rareza, cada una más aguda; el mejor se reserva
    for (let i = 0; i < cells.length - 1; i++) {
      const r = sorted[i]; cells[i].classList.add("op"); cells[i].scrollIntoView({ block: "center", inline: "nearest" });
      tone({ f: 440 * 2 ** (i / 7), dur: .22, type: "triangle", vol: .15 }); noise({ dur: .08, hz: 3500, vol: .08 });
      if (r.tier >= 2) mini(st, cells[i], r.tier); else if (!R) st.fx.burst(cells[i].getBoundingClientRect().left - sb.left + 30, cells[i].getBoundingClientRect().top - sb.top + 40, 10, [TIERS[r.tier].color], 150, .5);
      await wait(st, R ? 50 : 200 + (r.tier >= 2 ? 150 : 0));
    }
    // 4) final: pausa dramática, se oscurece el resto y el mejor llena la pantalla con su animación completa
    grid.classList.add("cg-dim"); cells[cells.length - 1].scrollIntoView({ block: "center" });
    for (let k = 0; k < (R ? 1 : 2); k++) { tone({ f: 70, to: 50, dur: .18, vol: .3 }); await wait(st, R ? 100 : 180); }
    grid.style.opacity = 0; await wait(st, R ? 50 : 200);
    await charge(st, best, cx, cy, 500); await REVEAL[best.tier](st, best, cx, cy);
    const zoom = el("cg-zoom", `<div class="cg-pop cg-p${best.tier}">${cardHTML(best)}</div>`); st.stage.append(zoom);
    if (best.tier >= 2) tilt(zoom.querySelector(".cg-card"));
    const w = tag(st, "当たり！", "cg-w3 cg-atari"); w.lang = "ja";
    tone({ f: 988, dur: .5, vol: .2 }); tone({ f: 1319, dur: .7, vol: .2, at: .12 });
    for (let k = 0; k < (R ? 1 : 6); k++) { st.fx.add(8, (j) => ({ x: rand(0, W), y: -10, vx: rand(-40, 40), vy: rand(100, 300), g: 380, life: (H + 40) / 340 + 1, c: j % 3 ? GOLD : "#ff9db8", size: 3, rect: true, vr: rand(-8, 8) })); await wait(st, 90); }
    if (best.tier >= 3) for (let k = 0; k < (R ? 1 : 3); k++) { st.fx.burst(rand(W * .15, W * .85), rand(H * .1, H * .5), 70, [RAIN[k % 7], "#fff"], 300, 1.3, { g: 160 }); tone({ f: rand(600, 1400), to: 200, dur: .25, vol: .08 }); await wait(st, 150); }
    await wait(st, R ? 100 : 500);
  })();
  await Promise.race([seq.catch(() => {}), skipP]); // un fallo de la secuencia no debe dejar el overlay abierto
  await finish(`Obtuviste ${nNew} ${nNew === 1 ? "nuevo" : "nuevos"}; mejor: ${nameOf(best)}, ${TIERS[best.tier].name}.`, () => { const c = build(true); c.forEach((e) => e.classList.add("op")); });
  return best;
}

// ---------- máquina gachapon (SVG) ----------
const CAPS = ["#e63946", "#f4a261", "#ffd23f", "#2a9d8f", "#3b9cff", "#b05cff", "#ff6fb5", "#7bd88f", "#f4f1de"];
const capSvg = (x, y, c, i) => `<g class="jg-bc" style="--i:${i}" transform="translate(${x} ${y})"><g class="jg-bci"><path d="M-14 0A14 14 0 0 1 14 0Z" fill="${c}"/><path d="M-14 0A14 14 0 0 0 14 0Z" fill="#f6efe0"/><path d="M-14 0H14" stroke="#0003" stroke-width="1.5"/><path d="M-9-6A10 10 0 0 1 0-11" stroke="#fff9" stroke-width="2.5" fill="none" stroke-linecap="round"/></g></g>`;
const POS = [[78, 118], [108, 108], [140, 116], [166, 128], [64, 144], [94, 142], [126, 140], [154, 150], [110, 166], [80, 168], [140, 170], [172, 160]];
const MACHINE = `<svg class="jg-svg" viewBox="0 0 240 340" role="img" aria-label="Máquina de gachapon">
<defs><linearGradient id="jgLac" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7d1410"/><stop offset=".45" stop-color="#d2352b"/><stop offset="1" stop-color="#6a100d"/></linearGradient>
<radialGradient id="jgGl" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset=".5" stop-color="#cfe9ff" stop-opacity=".12"/><stop offset="1" stop-color="#9ec9ff" stop-opacity=".2"/></radialGradient>
<clipPath id="jgDome"><circle cx="120" cy="124" r="82"/></clipPath></defs>
<rect x="38" y="298" width="164" height="14" rx="4" fill="#1b0d0d"/>
<path d="M62 206h116l12 92H50z" fill="url(#jgLac)" stroke="#2b0907" stroke-width="3"/>
<rect x="52" y="196" width="136" height="16" rx="4" fill="#e8b84a" stroke="#6b4a10" stroke-width="2"/>
<g clip-path="url(#jgDome)"><circle cx="120" cy="124" r="82" fill="#150c14"/><g class="jg-caps">${POS.map(([x, y], i) => capSvg(x, y, CAPS[i % CAPS.length], i)).join("")}</g></g>
<circle cx="120" cy="124" r="82" fill="url(#jgGl)" stroke="#e8b84a" stroke-width="5"/>
<path d="M82 78A58 58 0 0 1 130 62" stroke="#fff" stroke-opacity=".7" stroke-width="5" fill="none" stroke-linecap="round"/>
<rect x="104" y="30" width="32" height="16" rx="4" fill="#e8b84a" stroke="#6b4a10" stroke-width="2"/><circle cx="120" cy="26" r="7" fill="#d2352b" stroke="#2b0907" stroke-width="2"/>
<g class="jg-plate"><rect x="78" y="222" width="84" height="40" rx="6" fill="#12090b" stroke="#e8b84a" stroke-width="2.5"/>
<text x="120" y="238" text-anchor="middle" class="jg-t1">10 FICHAS</text><rect x="106" y="244" width="28" height="5" rx="2.5" fill="#000" stroke="#e8b84a"/><text x="120" y="258" text-anchor="middle" class="jg-t2">入れる</text></g>
<g class="jg-crank" transform="translate(120 280)"><circle r="17" fill="#e8b84a" stroke="#6b4a10" stroke-width="3"/><g class="jg-crank-spin"><rect x="-4" y="-27" width="8" height="27" rx="4" fill="#f3e6c8" stroke="#6b4a10" stroke-width="2"/><circle cy="-29" r="8" fill="#d2352b" stroke="#2b0907" stroke-width="2"/></g><circle r="5" fill="#6b4a10"/></g>
<path d="M70 308h100l-8 28H78z" fill="#12090b" stroke="#e8b84a" stroke-width="2.5"/><path d="M82 314h76l-5 18H87z" fill="#000"/>
</svg>`;

const TORII = `<svg class="jg-torii" viewBox="0 0 120 100" aria-hidden="true" fill="currentColor"><path d="M4 14C30 24 90 24 116 14l-4 12C86 34 34 34 8 26z"/><rect x="16" y="32" width="88" height="8"/><rect x="26" y="26" width="9" height="74"/><rect x="85" y="26" width="9" height="74"/><rect x="54" y="26" width="12" height="14"/></svg>`;
const KANJI = ["普通", "珍しい", "叙事", "伝説", "神話"];
const PETALS = Array.from({ length: 9 }, (_, i) => `<i style="--x:${(i * 11 + 4) % 100}%;--d:${9 + (i * 5) % 7}s;--w:${-i * 1.7}s;--s:${.7 + (i % 3) * .25}"></i>`).join("");

// ---------- panel ----------
let ui = null;  // { render } una vez montado
export const refreshGacha = () => ui?.render();

export function mountGacha(root) {
  const admin = !!S.isAdmin, recent = []; let busy = false;
  const COST10 = ALBUM_COST10;
  const ADM = admin ? `<section class="jg-admin" aria-label="Administrar fichas"><h3>Dar fichas <span>(admin)</span></h3>
    <form class="jg-form"><label>Jugador<select class="jg-u">${S.players.map((p) => `<option value="${esc(p.user_id)}">${esc(p.profiles?.display_name || "???")}</option>`).join("")}</select></label>
    <label>Cantidad<input class="jg-a" type="number" step="1" required placeholder="Ej. 50"></label><button type="submit" class="btn primary">Dar fichas</button></form></section>` : "";
  root.innerHTML = `<div class="jg">
  <header class="jg-hero"><div class="jg-sea" aria-hidden="true"></div><div class="jg-asa" aria-hidden="true"></div><div class="jg-petals" aria-hidden="true">${PETALS}</div>
    ${TORII}
    <div class="jg-vert" aria-hidden="true">ポケモンＺ・カプセル</div>
    <div class="jg-title"><span class="jg-kana" lang="ja">ガチャ</span><span class="jg-lat">GACHA</span><p>Gira la manivela y consigue cromos para tu Álbum</p></div>
    <span class="jg-hanko jg-h1" aria-hidden="true">運</span>
    <div class="jg-cartela">
      <div class="jg-mach" aria-hidden="false">${MACHINE}<div class="jg-cap" hidden><i class="jg-ch"></i><i class="jg-cb"></i><b class="jg-spark"></b></div></div>
      <div class="jg-ctl">
        <div class="jg-purse"><span class="jg-yen" aria-hidden="true">円</span><div><small>Tus fichas</small><b class="jg-coins">0</b></div>
          <button type="button" class="jg-snd" aria-pressed="false">Sonido</button></div>
        ${admin ? "" : `<div class="jg-refill-row"><button type="button" class="jg-link jg-refill">Refill de fichas (+100)</button><small class="jg-refill-tag">pruebas · se quitará</small></div>`}<!-- TEMPORAL: quitar el refill -->
        <div class="jg-spins"><button type="button" class="jg-spin"><span class="jg-sk" lang="ja">回す</span><span class="jg-sl">GIRAR · <span class="jg-cost">${ALBUM_COST}</span> fichas</span></button>
        <button type="button" class="jg-spin jg-spin10"><span class="jg-sk" lang="ja">十連</span><span class="jg-sl">TIRAR x10 · <span class="jg-cost">${COST10}</span> fichas</span></button></div>
        <p class="jg-why" role="status"></p>
        <button type="button" class="jg-link jg-go" hidden>Ir a Misiones para ganar fichas</button>
        <div class="jg-prog"><div class="jg-pt"><span>Álbum</span><b class="jg-pn"></b></div><div class="jg-bar" role="progressbar" aria-label="Cromos del álbum" aria-valuemin="0" aria-valuemax="${TOTAL}"><i></i></div>
          <button type="button" class="jg-link jg-alb">Ver álbum</button></div>
      </div>
    </div>
  </header>
  <div class="cg-sr jg-sr" aria-live="polite"></div>
  ${ADM}
  <section class="jg-sec"><h3><span lang="ja">最近</span> Últimos cromos de esta sesión</h3><div class="jg-strip"></div></section>
  <section class="jg-sec"><h3><span lang="ja">希少度</span> Rareza</h3><p class="jg-note">La rareza es solo estética (todos los cromos tienen la misma probabilidad) y se ve en el color de la cápsula antes de abrirla.</p>
    <ul class="jg-rar">${TIERS.map((t, i) => `<li style="--c:${t.color}"><span class="jg-k" lang="ja">${KANJI[i]}</span><b>${esc(t.name)}</b></li>`).join("")}</ul></section>
  </div>`;
  const $ = (s) => root.querySelector(s), mach = $(".jg-mach"), spin = $(".jg-spin"), spin10 = $(".jg-spin10"), capEl = $(".jg-cap");
  const nav = (tab) => document.querySelector(`[data-tab="${tab}"]`)?.click();
  $(".jg-go").onclick = () => nav("misiones"); $(".jg-alb").onclick = () => nav("album");
  const snd = $(".jg-snd"), sndUp = () => { snd.textContent = isMuted() ? "Sonido: no" : "Sonido: sí"; snd.setAttribute("aria-pressed", String(isMuted())); };
  snd.onclick = () => { setMuted(!isMuted()); sndUp(); }; sndUp();
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sleep = (ms) => new Promise((r) => setTimeout(r, reduced() ? Math.min(ms, 120) : ms));

  function render() {
    const coins = S.wallets?.[S.user?.id] ?? 0, have = [...(S.album || [])].filter(([, q]) => q > 0).length, miss = ALBUM_COST - coins, miss10 = COST10 - coins;
    $(".jg-coins").textContent = coins;
    $(".jg-pn").textContent = `${have} / ${TOTAL} cromos`;
    $(".jg-bar i").style.width = Math.min(100, have / TOTAL * 100) + "%"; $(".jg-bar").setAttribute("aria-valuenow", have);
    spin.disabled = busy || admin || miss > 0; spin10.disabled = busy || admin || miss10 > 0;
    spin.setAttribute("aria-busy", String(busy)); spin10.setAttribute("aria-busy", String(busy));
    $(".jg-why").textContent = admin ? "Modo exhibición: el admin no puede tirar." : (m => m > 0 ? `Te faltan ${m} ${m === 1 ? "ficha" : "fichas"} — consíguelas haciendo misiones` : "")(miss > 0 ? miss : miss10);
    $(".jg-go").hidden = admin || miss10 <= 0;
    mach.classList.toggle("idle", admin);
    $(".jg-strip").innerHTML = recent.map((r) => `<span class="jg-ch-i" style="--c:${TIERS[r.tier].color}" title="${esc(nameOf(r))} · Nº ${dexNo(r.n)}"><img src="${esc(sprite(r.id))}" alt="${esc(nameOf(r))}" loading="lazy"><em>${dexNo(r.n)}</em></span>`).join("") || `<span class="jg-empty">Aún no has tirado. ¡Gira la manivela!</span>`;
  }
  ui = { render };

  const endPull = () => { S.pulling = false; document.dispatchEvent(new Event("gacha-done")); }; // data.js hace reload() al oírlo
  const litUp = (t) => { mach.style.setProperty("--tc", TIERS[t].color); mach.style.setProperty("--ti", t); mach.classList.add("lit"); };
  const litOff = () => mach.classList.remove("lit");
  // secuencia: manivela + cápsulas agitadas, caída por el tobogán, apertura con destello y paso al overlay
  async function go() {
    if (busy || admin) return;
    busy = true; S.pulling = true; render();
    mach.classList.add("spinning");
    const clicks = setInterval(() => tone({ f: 300 + Math.random() * 200, dur: .05, type: "square", vol: .05 }), 160);
    let res, err;
    try { [res] = await Promise.all([pullAlbum(), sleep(1700)]); } catch (e) { err = e; }
    clearInterval(clicks); mach.classList.remove("spinning");
    if (err || !res) { busy = false; endPull(); render(); toast(err?.message || "No se pudo tirar", true); return; }
    try {
    const mon = monByN(res.n) || {}, id = mon.id ?? res.n, prevQ = S.album?.get(res.n) || 0;
    S.album?.set(res.n, prevQ + 1); S.wallets[S.user.id] = res.coins;
    const r = { n: res.n, id, name: mon.es, tier: tierOf(id), isNew: !!res.isNew, count: prevQ + 1 };
    recent.unshift(r); recent.length = Math.min(recent.length, 6);
    litUp(r.tier); capEl.style.setProperty("--cc", TIERS[r.tier].color); capEl.style.setProperty("--ti", r.tier); capEl.hidden = false; capEl.className = `jg-cap drop t${r.tier}`;
    tone({ f: 500, to: 160, dur: .35, vol: .12 }); await sleep(950);
    capEl.classList.add("open"); noise({ dur: .15, hz: 3000, vol: .15 }); tone({ f: 880, dur: .3, vol: .12 }); await sleep(650);
    capEl.hidden = true; capEl.className = "jg-cap"; litOff();
    await play(r, spin);
      $(".jg-sr").textContent = `Última tirada: ${nameOf(r)}, número ${r.n}. ${r.isNew ? "Nuevo." : "Repetido."}`;
    } catch (e) { toast(e?.message || "Error al mostrar la tirada", true);
    } finally { litOff(); busy = false; endPull(); render(); }
  }
  spin.onclick = go;

  // x10: la máquina vibra más y las cápsulas de la cúpula toman los colores de las 10 rarezas; luego overlay épico
  async function go10() {
    if (busy || admin) return;
    busy = true; S.pulling = true; render();
    mach.classList.add("spinning", "mega");
    const clicks = setInterval(() => tone({ f: 300 + Math.random() * 300, dur: .05, type: "square", vol: .05 }), 90);
    let res, err;
    try {
      [res] = await Promise.all([pullAlbum10(), sleep(1500)]);
    } catch (e) { err = e; }
    clearInterval(clicks); mach.classList.remove("spinning", "mega");
    if (err || !res?.items?.length) { busy = false; endPull(); render(); toast(err?.message || "No se pudo tirar", true); return; }
    try {
      const items = res.items.map((it) => { // ojo repetidos dentro de la tanda: el contador sube con cada uno
        const mon = monByN(it.n) || {}, id = mon.id ?? it.n, prevQ = S.album?.get(it.n) || 0;
        S.album?.set(it.n, prevQ + 1);
        return { n: it.n, id, name: mon.es, tier: tierOf(id), isNew: !!it.isNew, count: prevQ + 1 };
      });
      S.wallets[S.user.id] = res.coins;
      items.forEach((r) => recent.unshift(r)); recent.length = Math.min(recent.length, 6);
      mach.querySelectorAll(".jg-bc").forEach((g, i) => g.style.setProperty("--k", TIERS[items[i % items.length].tier].color));
      mach.classList.add("lit10", "spinning"); await sleep(500); mach.classList.remove("lit10", "spinning");
      const b = await play10(items, spin10);
      $(".jg-sr").textContent = `Tirada x10: ${items.filter((r) => r.isNew).length} nuevos; mejor: ${nameOf(b)}, ${TIERS[b.tier].name}.`;
    } catch (e) { toast(e?.message || "Error al mostrar la tirada", true);
    } finally { mach.classList.remove("lit10", "spinning", "mega"); busy = false; endPull(); render(); }
  }
  spin10.onclick = go10;
  const f = $(".jg-form");
  if (f) f.onsubmit = async (e) => {
    e.preventDefault();
    const amt = parseInt($(".jg-a").value, 10);
    if (!amt) return toast("Esa cantidad no vale. Escribe un número.", true);
    try { await adminGiveCoins($(".jg-u").value, amt); $(".jg-a").value = ""; toast("¡Fichas entregadas!", false, true); }
    catch (err) { toast(err.message || "No se pudo", true); }
  };
  // TEMPORAL: quitar el refill
  const rf = $(".jg-refill");
  if (rf) rf.onclick = async () => {
    rf.disabled = true;
    try { S.wallets[S.user.id] = await refillFichas(); render(); toast("+100 fichas", false, true); }
    catch (err) { toast(err?.message || "No se pudo hacer el refill", true); }
    finally { rf.disabled = false; }
  };
  render();
}

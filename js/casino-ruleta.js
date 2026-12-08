// Ruleta europea (0-36, un solo cero). Monedas locales compartidas con el resto del Casino.
import { getBalance, addCoins, spend, onBalance } from "./casino-wallet.js";
import { randInt, reduced, mk, sfx } from "./casino-ui.js";

export const ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
export const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const colorOf = (n) => (n === 0 ? "green" : RED.has(n) ? "red" : "black");
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const ALL = range(1, 36);
// claves de apuesta → números que cubre y pago total (incluye la apuesta): pleno 36x, caballo 18x, docena/columna 3x, simples 2x
export function cover(key) {
  const [t, v] = key.split(":");
  if (t === "n") return { nums: [+v], mult: 36 };
  if (t === "s") return { nums: v.split("-").map(Number), mult: 18 };
  const S = {
    red: ALL.filter((n) => RED.has(n)), black: ALL.filter((n) => !RED.has(n)), even: ALL.filter((n) => n % 2 === 0), odd: ALL.filter((n) => n % 2),
    low: range(1, 18), high: range(19, 36), d1: range(1, 12), d2: range(13, 24), d3: range(25, 36),
    c1: ALL.filter((n) => n % 3 === 1), c2: ALL.filter((n) => n % 3 === 2), c3: ALL.filter((n) => n % 3 === 0),
  }[key];
  return { nums: S, mult: key[0] === "d" || key[0] === "c" ? 3 : 2 };
}
export const payout = (bets, n) => { let w = 0; for (const [k, a] of bets) { const c = cover(k); if (c.nums.includes(n)) w += a * c.mult; } return w; };

const CHIPS = [1, 5, 25, 100, 500];
const NAMES = { red: "Rojo", black: "Negro", even: "Par", odd: "Impar", low: "1-18", high: "19-36", d1: "1ª docena", d2: "2ª docena", d3: "3ª docena", c1: "Columna 1", c2: "Columna 2", c3: "Columna 3" };
const nameOf = (k) => (NAMES[k] || (k[0] === "n" ? `Pleno ${k.slice(2)}` : `Caballo ${k.slice(2)}`));
const mod = (a, n) => ((a % n) + n) % n;
const D = 360 / 37, SVGNS = "http://www.w3.org/2000/svg";
const pt = (r, a) => `${(r * Math.sin(a * Math.PI / 180)).toFixed(2)} ${(-r * Math.cos(a * Math.PI / 180)).toFixed(2)}`;

function wheelSVG() {
  const sec = ORDER.map((n, i) => {
    const a0 = i * D - D / 2, a1 = a0 + D, R = 104, r = 76;
    return `<path d="M${pt(R, a0)} A${R} ${R} 0 0 1 ${pt(R, a1)} L${pt(r, a1)} A${r} ${r} 0 0 0 ${pt(r, a0)}Z" class="rl-p rl-${colorOf(n)}"/>`
      + `<text transform="rotate(${i * D}) translate(0 -89)" text-anchor="middle" dominant-baseline="central" class="rl-num">${n}</text>`;
  }).join("");
  return `<svg class="rl-wheel" viewBox="-120 -120 240 240" aria-hidden="true">
 <circle r="119" fill="#3a2412"/><circle r="116" fill="none" stroke="#c99a4b" stroke-width="2"/><circle r="112" fill="#1b1209"/>
 <g data-rl="wheel">${sec}<circle r="76" fill="#0d1a12" stroke="#c99a4b" stroke-width="2"/><circle r="60" fill="url(#rlHub)"/>
  <g stroke="#c99a4b" stroke-width="3" stroke-linecap="round"><path d="M-30 0H30M0 -30V30"/></g><circle r="9" fill="#c99a4b"/></g>
 <defs><radialGradient id="rlHub"><stop offset="0" stop-color="#2a5a3a"/><stop offset="1" stop-color="#0b2417"/></radialGradient></defs>
 <circle data-rl="ball" r="4.600" cx="0" cy="-110" fill="#fff" stroke="#999" stroke-width=".6"/></svg>`;
}

export function mountRuleta(root) {
  root.textContent = "";
  root.innerHTML = `<div class="cg rl">
<div class="cg-stage rl-top">
 <div class="rl-wheelbox">${wheelSVG()}<div class="rl-res" data-rl="res" aria-hidden="true"></div></div>
 <div class="rl-side"><p class="cg-msg" role="status" aria-live="polite" data-rl="msg">Coloca tus fichas en la mesa y pulsa Girar.</p>
  <div class="rl-hist" data-rl="hist" role="list" aria-label="Últimos números"></div></div>
</div>
<div class="cg-stage rl-felt"><div class="rl-scroll"><div class="rl-table" data-rl="table"></div></div></div>
<div class="cg-panel">
 <div class="cg-row" role="group" aria-label="Valor de la ficha" data-rl="chips"></div>
 <p class="cg-hint" data-rl="tot"></p>
 <div class="cg-row">
  <button type="button" class="cg-btn" data-rl="undo">Deshacer</button>
  <button type="button" class="cg-btn" data-rl="clear">Borrar apuestas</button>
  <button type="button" class="cg-btn" data-rl="again">Repetir</button>
  <button type="button" class="cg-btn cg-primary" data-rl="spin">Girar</button>
 </div>
 <details><summary>Pagos</summary><table><thead><tr><th>Apuesta</th><th>Paga</th></tr></thead><tbody>
 <tr><td>Pleno (1 número)</td><td>35 a 1</td></tr><tr><td>Caballo (2 números, pulsa la línea entre ellos)</td><td>17 a 1</td></tr>
 <tr><td>Docena / Columna</td><td>2 a 1</td></tr><tr><td>Rojo/Negro, Par/Impar, 1-18/19-36</td><td>1 a 1</td></tr></tbody></table>
 <p class="cg-hint">Ruleta europea con un solo cero: ventaja de la casa 2,7 %. El 0 pierde todas las apuestas simples, de docena y de columna. Los caballos se eligen con ratón o táctil; con teclado usa los números y las apuestas exteriores.</p></details>
</div></div>`;
  const q = (k) => root.querySelector(`[data-rl=${k}]`);
  const tbl = q("table"), msg = q("msg"), wheel = q("wheel"), ball = q("ball"), hist = q("hist"), res = q("res"), totEl = q("tot");
  const bSpin = q("spin"), bUndo = q("undo"), bClear = q("clear"), bAgain = q("again");
  let chip = 5, bets = new Map(), undo = [], last = null, busy = false, raf = 0, alive = true, settle = null, history = [];
  const els = new Map();   // clave → botón de la mesa
  const timers = new Set();

  /* ---- mesa ---- */
  function cellBtn(key, label, cls, style) {
    const b = mk("button", `rl-cell ${cls}`); b.type = "button"; b.dataset.k = key; b.style.cssText = style;
    const t = mk("span", "rl-lbl", label); b.appendChild(t); b.appendChild(mk("span", "rl-chip")); b.onclick = () => place(key);
    els.set(key, b); tbl.appendChild(b); return b;
  }
  cellBtn("n:0", "0", "rl-green", "grid-column:1;grid-row:1/4");
  for (let k = 1; k <= 12; k++) for (let r = 0; r < 3; r++) { const n = 3 * k - r; cellBtn("n:" + n, String(n), "rl-" + colorOf(n), `grid-column:${k + 1};grid-row:${r + 1}`); }
  ["c3", "c2", "c1"].forEach((c, r) => cellBtn(c, "2:1", "rl-out", `grid-column:14;grid-row:${r + 1}`));
  [["d1", 2], ["d2", 6], ["d3", 10]].forEach(([d, c]) => cellBtn(d, NAMES[d], "rl-out", `grid-column:${c}/${c + 4};grid-row:4`));
  [["low", "1-18", ""], ["even", "Par", ""], ["red", "", "rl-red"], ["black", "", "rl-black"], ["odd", "Impar", ""], ["high", "19-36", ""]].forEach(([k, t, cl], i) => {
    const b = cellBtn(k, t, "rl-out " + cl, `grid-column:${2 + i * 2}/${4 + i * 2};grid-row:5`);
    if (!t) { b.querySelector(".rl-lbl").innerHTML = `<i class="rl-dia ${cl}"></i>`; b.setAttribute("aria-label", NAMES[k]); }
  });
  // caballos: zonas finas sobre las líneas entre dos números contiguos
  const zone = (a, b, x, y) => {
    const key = `s:${Math.min(a, b)}-${Math.max(a, b)}`, z = cellBtn(key, "", "rl-split", `left:${x / 14 * 100}%;top:${y / 5 * 100}%`);
    z.tabIndex = -1; z.setAttribute("aria-label", nameOf(key));
  };
  for (let r = 0; r < 3; r++) { zone(0, 3 - r, 1, r + .5); for (let k = 1; k < 12; k++) zone(3 * k - r, 3 * (k + 1) - r, k + 1, r + .5); }
  for (let k = 1; k <= 12; k++) for (let r = 0; r < 2; r++) zone(3 * k - r, 3 * k - r - 1, k + .5, r + 1);
  els.forEach((b, k) => { if (!b.getAttribute("aria-label")) b.setAttribute("aria-label", nameOf(k)); });
  const split = (b) => b.classList.contains("rl-split");

  function paint() {
    els.forEach((b, k) => { const v = bets.get(k) || 0, c = b.querySelector(".rl-chip"); c.textContent = v || ""; c.hidden = !v; b.classList.toggle("has", !!v); b.setAttribute("aria-label", nameOf(k) + (v ? `, apostado ${v}` : "")); });
    const tot = [...bets.values()].reduce((a, b) => a + b, 0);
    totEl.textContent = tot ? `En la mesa: ${tot} monedas` : "Sin apuestas.";
    bSpin.disabled = busy || !tot; bUndo.disabled = busy || !undo.length; bClear.disabled = busy || !tot; bAgain.disabled = busy || tot > 0 || !last;
    root.querySelectorAll("[data-c]").forEach((b) => (b.disabled = busy || b.dataset.c > getBalance()));
  }
  function place(key) {
    if (busy) return;
    if (!spend(chip)) { msg.textContent = "No tienes monedas para esa ficha."; return; }
    bets.set(key, (bets.get(key) || 0) + chip); undo.push([key, chip]); sfx.chip(); paint();
  }
  function refund() { let t = 0; bets.forEach((v) => (t += v)); if (t) addCoins(t); bets = new Map(); undo = []; }
  bUndo.onclick = () => { const u = undo.pop(); if (!u) return; addCoins(u[1]); const v = bets.get(u[0]) - u[1]; v ? bets.set(u[0], v) : bets.delete(u[0]); sfx.click(); paint(); };
  bClear.onclick = () => { refund(); sfx.click(); paint(); };
  bAgain.onclick = () => {
    const need = [...last.values()].reduce((a, b) => a + b, 0);
    if (need > getBalance()) { msg.textContent = "No alcanza el saldo para repetir la apuesta anterior."; return; }
    spend(need); bets = new Map(last); undo = [...last].map(([k, v]) => [k, v]); sfx.chip(); paint();
  };
  const chipsBox = q("chips");
  CHIPS.forEach((v) => {
    const b = mk("button", "rl-token", String(v)); b.type = "button"; b.dataset.c = v; b.dataset.v = v; b.setAttribute("aria-label", `Ficha de ${v}`); b.setAttribute("aria-pressed", String(v === chip));
    b.onclick = () => { chip = v; chipsBox.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); sfx.click(); };
    chipsBox.appendChild(b);
  });

  /* ---- historial ---- */
  function paintHist() {
    hist.textContent = "";
    history.forEach((n) => { const s = mk("span", `rl-h rl-${colorOf(n)}`, String(n)); s.setAttribute("role", "listitem"); hist.appendChild(s); });
  }

  /* ---- giro ---- */
  const setWheel = (a) => wheel.setAttribute("transform", `rotate(${a.toFixed(2)})`);
  const setBall = (a, r) => { ball.setAttribute("cx", (r * Math.sin(a * Math.PI / 180)).toFixed(2)); ball.setAttribute("cy", (-r * Math.cos(a * Math.PI / 180)).toFixed(2)); };
  let wAng = 0;
  setWheel(0); setBall(0, 110);

  function finish(n, bs) {
    busy = false; settle = null;
    const win = payout(bs, n), stake = [...bs.values()].reduce((a, b) => a + b, 0), net = win - stake;
    if (win) addCoins(win);
    history = [n, ...history].slice(0, 14); paintHist();
    res.textContent = n; res.className = `rl-res rl-${colorOf(n)} cg-pop`;
    const nm = `${n} ${colorOf(n) === "red" ? "rojo" : colorOf(n) === "black" ? "negro" : "verde"}`;
    msg.className = "cg-msg " + (win ? "win" : "lose");
    msg.textContent = win ? `Sale el ${nm}. ¡Cobras ${win} monedas (${net >= 0 ? "+" : ""}${net})!` : `Sale el ${nm}. Pierdes ${stake}.`;
    els.forEach((b, k) => b.classList.toggle("win", bs.has(k) && cover(k).nums.includes(n)));
    els.get("n:" + n).classList.add("hit");
    win ? sfx.win(win >= stake * 10) : sfx.lose();
    bets = new Map(); undo = []; paint();
  }

  bSpin.onclick = () => {
    if (busy || !bets.size) return;
    busy = true; last = new Map(bets); const bs = last; bets = new Map(); undo = [];   // la apuesta ya está cobrada: queda en `last`
    els.forEach((b) => b.classList.remove("win", "hit")); res.className = "rl-res"; res.textContent = "";
    msg.className = "cg-msg"; msg.textContent = "No va más…";
    const n = ORDER[randInt(37)], i = ORDER.indexOf(n);
    settle = () => finish(n, bs);
    // la apuesta sigue contando como "en mesa" visualmente hasta el final
    paint(); totEl.textContent = `En juego: ${[...bs.values()].reduce((a, b) => a + b, 0)} monedas`;
    if (reduced()) { setWheel(0); setBall(i * D, 91); settle(); return; }
    const T = 6200, W = 540 + randInt(180), w0 = wAng, b0 = randInt(360);
    const Dist = mod(b0 - w0 - W - i * D, 360) + 360 * 6;   // la bola gira al revés y acaba justo en la casilla i de la rueda
    let t0 = 0, lastPk = -1, lastTick = 0;
    const frame = (now) => {
      t0 = t0 || now;
      const x = Math.min(1, (now - t0) / T), ew = 1 - (1 - x) ** 2.2, eb = 1 - (1 - x) ** 2.6;
      wAng = w0 + W * ew; setWheel(wAng);
      const ba = b0 - Dist * eb;
      let r = 110;
      if (x > .62) { const k = (x - .62) / .38, e = k * k * (3 - 2 * k); r = 110 - 19 * e + 5 * (1 - k) * Math.abs(Math.sin(k * 11)) * (k < 1 ? 1 : 0); }
      setBall(ba, r);
      if (x > .5) { const pk = Math.floor(mod(ba - wAng + D / 2, 360) / D); if (pk !== lastPk && now - lastTick > 55) { sfx.tick(2400 + (pk % 5) * 200); lastTick = now; } lastPk = pk; }
      if (x < 1) raf = requestAnimationFrame(frame); else { raf = 0; setBall(wAng + i * D, 91); sfx.thud(); finish(n, bs); }
    };
    raf = requestAnimationFrame(frame);
  };

  const unsub = onBalance(paint);
  paint(); paintHist();
  return {
    stop() {
      if (!alive) return; alive = false; cancelAnimationFrame(raf); timers.forEach(clearTimeout); unsub();
      if (settle) settle(); else refund();   // girando: se resuelve ya; con fichas sin jugar: se devuelven
    },
  };
}

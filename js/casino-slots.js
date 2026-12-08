// Tragaperras Pokémon: 5 carretes x 3 filas, 10 líneas. Reglas en casino-slots-rules.js; saldo en casino-wallet.js.
import { getBalance, addCoins, spend, onBalance } from "./casino-wallet.js";
import { tone } from "./casino-audio.js";
import { randInt, reduced, mk, sfx, betBox } from "./casino-ui.js";
import { SYMS, STRIPS, LINES, PAY, SCAT_PAY, gridAt, evaluate, WILD, SCAT } from "./casino-slots-rules.js";

const MIN_BET = 10;
const ART = {
  hoja: `<path d="M12 52C10 28 26 10 54 10c0 28-14 44-38 42Z" fill="#3fbf5a" stroke="#1d7a33" stroke-width="3"/><path d="M14 50C26 36 36 26 48 16" stroke="#1d7a33" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  gota: `<path d="M32 5C32 5 13 28 13 40a19 19 0 0 0 38 0C51 28 32 5 32 5Z" fill="#3aa0ff" stroke="#1565c0" stroke-width="3"/><path d="M23 40a9 9 0 0 0 7 9" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round" opacity=".8"/>`,
  llama: `<path d="M32 3C36 18 53 27 51 43a19 19 0 0 1-38 0C13 32 22 28 24 17c4 4 5 8 6 10C32 19 30 11 32 3Z" fill="#ff7a1a" stroke="#c4380a" stroke-width="3" stroke-linejoin="round"/><path d="M32 59a9 9 0 0 1-9-9c0-6 6-8 9-16 3 8 9 10 9 16a9 9 0 0 1-9 9Z" fill="#ffd54a"/>`,
  rayo: `<path d="M39 3L13 36h15l-7 25 30-37H35Z" fill="#ffd400" stroke="#b8860b" stroke-width="3" stroke-linejoin="round"/>`,
  siete: `<text x="32" y="52" text-anchor="middle" font-family="Georgia,serif" font-weight="900" font-size="58" fill="#e3350d" stroke="#ffd54a" stroke-width="4" paint-order="stroke">7</text>`,
  pika: `<path d="M17 26L7 4l19 9Z M47 26L57 4 38 13Z" fill="#ffd400" stroke="#5a3d00" stroke-width="2.5" stroke-linejoin="round"/><path d="M9 8l-2-4 7 3Z M55 8l2-4-7 3Z" fill="#222"/><ellipse cx="32" cy="38" rx="23" ry="20" fill="#ffd400" stroke="#5a3d00" stroke-width="3"/><circle cx="23" cy="34" r="3.4" fill="#222"/><circle cx="41" cy="34" r="3.4" fill="#222"/><circle cx="24" cy="33" r="1.1" fill="#fff"/><circle cx="42" cy="33" r="1.1" fill="#fff"/><circle cx="14" cy="44" r="5" fill="#e3350d"/><circle cx="50" cy="44" r="5" fill="#e3350d"/><path d="M26 44q6 6 12 0" stroke="#222" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
  wild: `<circle cx="32" cy="32" r="27" fill="#fff"/><path d="M5 32a27 27 0 0 1 54 0Z" fill="#e3350d"/><circle cx="32" cy="32" r="27" fill="none" stroke="#222" stroke-width="3.5"/><rect x="5" y="29.500" width="54" height="5" fill="#222"/><circle cx="32" cy="32" r="9" fill="#fff" stroke="#222" stroke-width="3.5"/><circle cx="32" cy="32" r="3.500" fill="#ffd54a" stroke="#222" stroke-width="1.500"/>`,
  star: `<path d="M32 3l8.500 18.500L61 24l-15 14 4 20.500L32 48 14 58.500 18 38 3 24l20.500-2.500Z" fill="#b57bff" stroke="#5a2db0" stroke-width="3" stroke-linejoin="round"/><path d="M32 17l4 9 10 1-7.500 7 2 10L32 38l-8.500 6 2-10L18 27l10-1Z" fill="#fff3a8"/>`,
};
const sym = (s, cls = "") => `<svg class="sl-sym ${cls}" viewBox="0 0 64 64" aria-hidden="true"><use href="#sl-${SYMS[s].id}"/></svg>`;
const mod = (a, n) => ((a % n) + n) % n;

export function mountSlots(root) {
  root.textContent = "";
  const L = STRIPS.map((s) => s.length);
  root.innerHTML = `<div class="cg sl">
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${SYMS.map((s) => `<symbol id="sl-${s.id}" viewBox="0 0 64 64">${ART[s.id]}</symbol>`).join("")}</defs></svg>
<div class="cg-stage sl-stage">
 <div class="sl-top" aria-hidden="true"><span>POKÉ</span><b>SLOTS</b><span>777</span></div>
 <div class="sl-machine"><div class="sl-reels" data-sl="reels"></div>
  <svg class="sl-lines" viewBox="0 0 5 3" preserveAspectRatio="none" aria-hidden="true"><polyline data-sl="line" points="" fill="none"/></svg></div>
 <p class="cg-msg" role="status" aria-live="polite" data-sl="msg">Pulsa Girar para jugar.</p>
</div>
<div class="cg-panel">
 <div data-sl="bet"></div>
 <p class="cg-hint" data-sl="per"></p>
 <div class="cg-row">
  <button type="button" class="cg-btn cg-primary" data-sl="spin">Girar</button>
  <button type="button" class="cg-btn" data-sl="turbo" aria-pressed="false">Giro rápido</button>
  <button type="button" class="cg-btn" data-sl="auto" aria-pressed="false">Auto-giro</button>
 </div>
 <details><summary>Tabla de pagos</summary>
  <p class="cg-hint">10 líneas fijas, de izquierda a derecha. Premio = multiplicador × apuesta por línea (apuesta total ÷ 10). La Poké Ball es comodín y sustituye a todo menos a la Estrella. Retorno teórico ≈ 95 %.</p>
  <table><thead><tr><th>Símbolo</th><th>×3</th><th>×4</th><th>×5</th></tr></thead><tbody>
  ${[5, 4, 3, 2, 1, 0].map((s) => `<tr><th scope="row">${sym(s, "sl-mini")} ${SYMS[s].name}</th>${PAY[s].map((m) => `<td>${m}</td>`).join("")}</tr>`).join("")}
  <tr><th scope="row">${sym(WILD, "sl-mini")} Comodín</th><td colspan="3">Sustituye; 5 seguidos pagan como Pikachu</td></tr>
  <tr><th scope="row">${sym(SCAT, "sl-mini")} Estrella (scatter)</th>${[3, 4, 5].map((n) => `<td>${SCAT_PAY[n]}× total</td>`).join("")}</tr>
  </tbody></table>
 </details>
</div></div>`;
  const q = (k) => root.querySelector(`[data-sl=${k}]`);
  const msg = q("msg"), reelsEl = q("reels"), lineEl = q("line"), spinB = q("spin"), turboB = q("turbo"), autoB = q("auto"), perEl = q("per"), stage = root.querySelector(".sl-stage");
  const bet = betBox(q("bet"), { min: MIN_BET, onChange: () => paint() });
  // carretes: 5 celdas por carrete (filas -1..3), se recolocan cada fotograma
  const cells = STRIPS.map(() => { const reel = mk("div", "sl-reel"); const cs = []; for (let i = 0; i < 5; i++) { const c = mk("div", "sl-cell"); c.dataset.s = ""; cs.push(c); reel.appendChild(c); } reelsEl.appendChild(reel); return { reel, cs }; });
  const pos = [0, 1, 2, 3, 4].map((c) => randInt(L[c]));   // posición flotante de cada carrete (u)
  const render = (c) => {
    const u = pos[c], base = Math.floor(u), f = u - base;
    for (let r = -1; r <= 3; r++) {
      const cell = cells[c].cs[r + 1], s = STRIPS[c][mod(r - base, L[c])];
      if (cell.dataset.s !== String(s)) { cell.dataset.s = s; cell.innerHTML = sym(s); }
      cell.style.transform = `translateY(${(r + f) * 100}%)`;
    }
  };
  for (let c = 0; c < 5; c++) { pos[c] = -pos[c]; render(c); }   // pos ≡ -parada: la fila superior es STRIPS[parada]

  let busy = false, pending = 0, raf = 0, alive = true, auto = false, turbo = false;
  const timers = new Set(), later = (f, ms) => { const t = setTimeout(() => { timers.delete(t); f(); }, ms); timers.add(t); };
  let cycle = 0;
  const unsub = onBalance(() => paint());

  function paint() {
    const b = bet.get(), bal = getBalance();
    perEl.textContent = `Apuesta total ${b} · ${b / 10} por línea · 10 líneas`;
    spinB.disabled = busy || bal < MIN_BET;
    if (!busy && bal < MIN_BET) msg.textContent = "Sin monedas suficientes: usa «Recarga gratis» en la cabecera.";
  }
  const clearWin = () => { clearInterval(cycle); lineEl.setAttribute("points", ""); stage.classList.remove("sl-big"); root.querySelectorAll(".sl-cell.win").forEach((c) => c.classList.remove("win")); root.querySelectorAll(".sl-reel").forEach((r) => r.classList.remove("spin")); };

  function finish(res, b) {
    busy = false; pending = 0;
    if (res.win) addCoins(res.win);
    const big = res.win >= b * 10;
    if (res.win) {
      const parts = [];
      if (res.lines.length) parts.push(`${res.lines.length} línea${res.lines.length > 1 ? "s" : ""}`);
      if (res.scatter) parts.push(`${res.scatter.n} Estrellas`);
      msg.textContent = `${big ? "¡PREMIAZO! " : "¡Premio! "}+${res.win} monedas (${parts.join(" y ")}).`;
      msg.classList.add("win"); msg.classList.remove("lose");
      sfx.win(big); if (big) stage.classList.add("sl-big");
      const all = [...res.lines.flatMap((l) => l.cells), ...(res.scatter ? res.scatter.cells : [])];
      all.forEach(([r, c]) => cells[c].cs[r + 1].classList.add("win"));
      if (res.lines.length) {
        let i = 0; const show = () => { const l = res.lines[i++ % res.lines.length]; lineEl.setAttribute("points", LINES[l.line].map((r, c) => `${c + .5},${r + .5}`).join(" ")); };
        show(); if (res.lines.length > 1) { cycle = setInterval(show, 1100); }
      }
    } else { msg.textContent = "Sin premio esta vez."; msg.classList.remove("win"); msg.classList.add("lose"); sfx.lose(); }
    paint();
    if (!auto && !spinB.disabled && (document.activeElement === document.body || root.contains(document.activeElement))) spinB.focus({ preventScroll: true });
    if (auto) { if (getBalance() >= bet.get() && bet.get() >= MIN_BET) later(spin, (res.win ? 1700 : 450) * (turbo ? .4 : 1)); else setAuto(false); }
    else bet.lock(false);
  }

  function spin() {
    if (busy || !alive) return;
    const b = bet.get();
    if (getBalance() < b || b < MIN_BET || !spend(b)) { msg.textContent = "No tienes monedas suficientes para esa apuesta."; setAuto(false); return; }
    clearWin(); busy = true; bet.lock(true); spinB.disabled = true; msg.classList.remove("win", "lose"); msg.textContent = "Girando…";
    const stops = L.map((n) => randInt(n)), res = evaluate(gridAt(stops), b);
    pending = res.win; cur = { res, b };
    sfx.click();
    if (reduced()) { stops.forEach((s, c) => { pos[c] = -s; render(c); }); finish(res, b); return; }
    const t0 = performance.now(), spinMs = turbo ? 350 : 1100, gap = turbo ? 110 : 380, V = turbo ? 30 : 22;
    const st = stops.map((s, c) => ({ s, ph: 0, t: 0, a: 0, to: 0, c, stopAt: t0 + spinMs + c * gap }));
    cells.forEach((x) => x.reel.classList.add("spin"));
    let last = t0, tickT = 0;
    const ease3 = (x) => 1 - (1 - x) ** 3;
    const frame = (now) => {
      const dt = Math.min(.05, (now - last) / 1000); last = now;
      let left = 0;
      for (const r of st) {
        if (r.ph === 3) continue;
        left++;
        if (r.ph === 0) {
          pos[r.c] += V * Math.min(1, (now - t0) / 300) ** 2 * dt;   // inercia al arrancar
          if (now >= r.stopAt) {   // frenada: hasta la parada + 0.3 de rebote, luego vuelve a su sitio
            let T = Math.ceil(pos[r.c] + 6); while (mod(T, L[r.c]) !== mod(-r.s, L[r.c])) T++;
            r.ph = 1; r.t = now; r.a = pos[r.c]; r.to = T; cells[r.c].reel.classList.remove("spin");
          }
        } else if (r.ph === 1) {
          const k = Math.min(1, (now - r.t) / (turbo ? 260 : 650));
          pos[r.c] = r.a + (r.to + .3 - r.a) * ease3(k);
          if (k === 1) { r.ph = 2; r.t = now; r.a = pos[r.c]; }
        } else {
          const k = Math.min(1, (now - r.t) / 190);
          pos[r.c] = r.a + (r.to - r.a) * (1 - Math.cos(k * Math.PI)) / 2;
          if (k === 1) { r.ph = 3; pos[r.c] = r.to; sfx.thud(); }
        }
        render(r.c);
      }
      if ((tickT += dt) > .085 && st.some((r) => r.ph < 2)) { tickT = 0; sfx.tick(1500 + Math.random() * 600); }
      if (left) raf = requestAnimationFrame(frame); else { raf = 0; finish(res, b); }
    };
    raf = requestAnimationFrame(frame);
  }
  let cur = null;

  function setAuto(on) { auto = on; autoB.setAttribute("aria-pressed", String(on)); autoB.textContent = on ? "Parar auto" : "Auto-giro"; if (!on && !busy) { bet.lock(false); paint(); } }
  spinB.onclick = spin;
  autoB.onclick = () => { setAuto(!auto); if (auto && !busy) spin(); };
  turboB.onclick = () => { turbo = !turbo; turboB.setAttribute("aria-pressed", String(turbo)); };
  paint();

  return {
    stop() {   // al salir: cancela temporizadores, cobra el premio ya decidido y suelta el saldo
      if (!alive) return; alive = false; auto = false;
      cancelAnimationFrame(raf); clearInterval(cycle); timers.forEach(clearTimeout); timers.clear(); unsub();
      if (busy && pending) addCoins(pending);
      busy = false;
    },
  };
}

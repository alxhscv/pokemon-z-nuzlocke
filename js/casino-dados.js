// Dados sobre/bajo: dos dados 3D, suma 2-12. Elige "Sobre" o "Bajo" un umbral; el multiplicador sale de la probabilidad real (ventaja 3 %).
import { getBalance, addCoins, spend, onBalance } from "./casino-wallet.js";
import { randInt, reduced, mk, sfx, betBox } from "./casino-ui.js";

export const EDGE = 0.97;
export const combos = (s) => 6 - Math.abs(s - 7);   // formas de sumar s con 2 dados
export const wins = (mode, t, s) => (mode === "over" ? s > t : s < t);
export function chance(mode, t) { let c = 0; for (let s = 2; s <= 12; s++) if (wins(mode, t, s)) c += combos(s); return c / 36; }
export const multiplier = (mode, t) => Math.floor((EDGE / chance(mode, t)) * 100) / 100;

const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const FACE = { 1: "rotateY(0deg)", 6: "rotateY(180deg)", 3: "rotateY(90deg)", 4: "rotateY(-90deg)", 2: "rotateX(90deg)", 5: "rotateX(-90deg)" };
const ANG = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 2: [-90, 0], 5: [90, 0] };   // giro del cubo que deja esa cara de frente
const dieHTML = () => `<div class="dc-die"><div class="dc-cube">${[1, 2, 3, 4, 5, 6].map((v) => `<div class="dc-face" style="transform:${FACE[v]} translateZ(var(--h))">${PIPS[v].map((p) => `<i style="grid-area:p${p}"></i>`).join("")}</div>`).join("")}</div></div>`;

export function mountDados(root) {
  root.textContent = "";
  root.innerHTML = `<div class="cg dc">
<div class="cg-stage dc-stage">
 <div class="dc-scene" aria-hidden="true">${dieHTML()}${dieHTML()}</div>
 <div class="dc-sum" data-dc="sum" aria-hidden="true">?</div>
 <p class="cg-msg" role="status" aria-live="polite" data-dc="msg">Elige Sobre o Bajo, mueve el umbral y tira.</p>
 <div class="dc-dist" data-dc="dist" role="img" aria-label="Probabilidad de cada suma"></div>
</div>
<div class="cg-panel">
 <div class="cg-row" role="group" aria-label="Modo"><button type="button" class="cg-btn" data-dc="over" aria-pressed="true">Sobre</button><button type="button" class="cg-btn" data-dc="under" aria-pressed="false">Bajo</button></div>
 <div class="dc-slider"><label for="dcT">Umbral: <b data-dc="tl"></b></label><input id="dcT" type="range" min="3" max="11" step="1" value="7" data-dc="t"></div>
 <div class="dc-stats"><div><small>Probabilidad</small><b data-dc="p"></b></div><div><small>Multiplicador</small><b data-dc="m"></b></div><div><small>Ganarías</small><b data-dc="g"></b></div></div>
 <div data-dc="bet"></div>
 <div class="cg-row"><button type="button" class="cg-btn cg-primary" data-dc="roll">Tirar dados</button></div>
 <div class="dc-hist" data-dc="hist" role="list" aria-label="Últimas tiradas"></div>
 <p class="cg-hint">«Sobre 7» gana si la suma es mayor que 7; «Bajo 7», si es menor. El 7 exacto pierde. Ventaja de la casa 3 %.</p>
</div></div>`;
  const q = (k) => root.querySelector(`[data-dc=${k}]`);
  const msg = q("msg"), sumEl = q("sum"), slider = q("t"), rollB = q("roll"), hist = q("hist");
  let mode = "over", busy = false, alive = true, settle = null, results = [];
  const timers = new Set(), later = (f, ms) => { const t = setTimeout(() => { timers.delete(t); f(); }, ms); timers.add(t); };
  const bet = betBox(q("bet"), { min: 20, onChange: () => paint() });
  const dice = [...root.querySelectorAll(".dc-die")].map((d) => ({ d, c: d.firstElementChild, rx: -25, ry: 35 }));
  dice.forEach((x, i) => { x.c.style.transform = `rotateX(${x.rx}deg) rotateY(${x.ry}deg)`; });

  function paint() {
    const t = +slider.value, p = chance(mode, t), m = multiplier(mode, t), b = bet.get();
    q("tl").textContent = `${mode === "over" ? "Sobre" : "Bajo"} ${t}`; slider.setAttribute("aria-valuetext", `${mode === "over" ? "Sobre" : "Bajo"} ${t}`);
    q("p").textContent = (p * 100).toFixed(2).replace(".", ",") + " %"; q("m").textContent = "×" + m.toFixed(2).replace(".", ",");
    q("g").textContent = Math.floor(b * m) + " monedas";
    const dist = q("dist"); dist.textContent = "";
    for (let s = 2; s <= 12; s++) { const col = mk("div", "dc-bar" + (wins(mode, t, s) ? " on" : "")), bar = mk("i"); bar.style.height = combos(s) / 6 * 100 + "%"; col.append(bar, mk("span", "", String(s))); dist.appendChild(col); }
    rollB.disabled = busy || getBalance() < 1;
    root.querySelectorAll("[data-dc=over],[data-dc=under]").forEach((b) => (b.disabled = busy));
    slider.disabled = busy;
  }
  ["over", "under"].forEach((k) => (q(k).onclick = () => { mode = k; q("over").setAttribute("aria-pressed", String(k === "over")); q("under").setAttribute("aria-pressed", String(k === "under")); sfx.click(); paint(); }));
  slider.oninput = () => { sfx.tick(1200); paint(); };

  function finish(sum, b, t, m, md) {
    busy = false; settle = null; bet.lock(false);
    const ok = wins(md, t, sum), pay = ok ? Math.floor(b * m) : 0;
    if (pay) addCoins(pay);
    sumEl.textContent = sum; sumEl.className = "dc-sum cg-pop " + (ok ? "ok" : "ko");
    msg.className = "cg-msg " + (ok ? "win" : "lose");
    msg.textContent = ok ? `Suma ${sum}: ¡ganas ${pay} monedas (+${pay - b})!` : `Suma ${sum}: pierdes ${b}.`;
    ok ? sfx.win(m >= 8) : sfx.lose();
    results = [{ sum, ok }, ...results].slice(0, 12); hist.textContent = "";
    results.forEach((r) => { const s = mk("span", "dc-h " + (r.ok ? "ok" : "ko"), String(r.sum)); s.setAttribute("role", "listitem"); s.setAttribute("aria-label", `${r.sum}, ${r.ok ? "ganada" : "perdida"}`); hist.appendChild(s); });
    paint();
    if (!rollB.disabled && alive) rollB.focus({ preventScroll: true });
  }
  rollB.onclick = () => {
    if (busy) return;
    const b = bet.get(), t = +slider.value, m = multiplier(mode, t), md = mode;
    if (!spend(b)) { msg.textContent = "No tienes monedas suficientes para esa apuesta."; return; }
    busy = true; bet.lock(true); sumEl.className = "dc-sum"; sumEl.textContent = "?"; msg.className = "cg-msg"; msg.textContent = "Rodando…";
    const v = [randInt(6) + 1, randInt(6) + 1], sum = v[0] + v[1];
    settle = () => finish(sum, b, t, m, md); paint(); sfx.click();
    dice.forEach((x, i) => {
      const [ax, ay] = ANG[v[i]];
      x.rx = (Math.floor(x.rx / 360) + 3 + randInt(2)) * 360 + ax; x.ry = (Math.floor(x.ry / 360) + 3 + randInt(2)) * 360 + ay;
      if (reduced()) { x.c.style.transition = "none"; x.c.style.transform = `rotateX(${x.rx}deg) rotateY(${x.ry}deg)`; return; }
      x.c.style.transition = `transform ${1.3 + i * .25}s cubic-bezier(.15,.7,.25,1)`;
      x.c.style.transform = `rotateX(${x.rx}deg) rotateY(${x.ry}deg)`;
      x.d.animate([{ transform: "translateY(0)" }, { transform: "translateY(-90px) scale(1.12)", offset: .35 }, { transform: "translateY(0)", offset: .6 }, { transform: "translateY(-18px)", offset: .8 }, { transform: "translateY(0)" }], { duration: 1300 + i * 250, easing: "ease-out" });
      for (let k = 0; k < 5; k++) later(() => sfx.tick(900 + k * 150), 350 + k * 180 + i * 90);
      later(sfx.thud, 1250 + i * 250);
    });
    later(settle, reduced() ? 0 : 1700);
  };
  const unsub = onBalance(paint);
  paint();
  return { stop() { if (!alive) return; alive = false; timers.forEach(clearTimeout); timers.clear(); unsub(); if (settle) settle(); } };
}

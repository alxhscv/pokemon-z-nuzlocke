// Tragaperras "POKÉ TUMBLE": rejilla 6x5, pagos por grupo (8+), cascadas, orbes multiplicador, giros gratis y compra de bonus.
// Reglas en casino-slots-rules.js (rollSpin decide la cadena entera ANTES de animar); saldo en casino-wallet.js.
import { getBalance, addCoins, spend, onBalance } from "./casino-wallet.js";
import { noise } from "./casino-audio.js";
import { randInt, reduced, mk, sfx, betBox } from "./casino-ui.js";
import {
  SYMS, COLS, ROWS, MIN_GROUP, SCAT, ORB, PAY, SCAT_PAY, FREE_AWARD, RETRIGGER_N, RETRIGGER_SPINS, MAX_WIN_X, BUYS,
  ORB_VALS_BASE, ORB_VALS_FREE, rollSpin, buyBonus,
} from "./casino-slots-rules.js?v=5";

const MIN_BET = 20;   // con 10 el redondeo de pagos infla el RTP
const SKEY = "pzSlotsBonus";
const num = (x) => typeof x === "number" && Number.isFinite(x);
function loadSaved() {   // bono en curso: memoria + sessionStorage (validado)
  try {
    const o = JSON.parse(sessionStorage.getItem(SKEY)), f = o && o.fs;
    const rg = (v, lo, hi) => num(v) && v >= lo && v <= hi;
    if (f && rg(f.left, 1, 100) && Number.isInteger(f.left) && rg(f.total, 0, 1e9) && rg(f.mult, 0, 1000) && rg(f.spinsPlayed, 0, 1000) && Number.isInteger(o.b) && rg(o.b, MIN_BET, 1e6)
      && (f.buyId === undefined || (typeof f.buyId === "string" && BUYS.some((x) => x.id === f.buyId))))
      return { fs: { left: f.left, total: f.total, mult: f.mult, spinsPlayed: f.spinsPlayed, ...(f.buyId ? { buyId: f.buyId } : {}) }, b: o.b };
  } catch (e) {}
  return null;
}
let saved = loadSaved();
function setSaved(v) { saved = v; try { if (v) sessionStorage.setItem(SKEY, JSON.stringify(v)); else sessionStorage.removeItem(SKEY); } catch (e) {} }
const fmt = (n) => Number(n).toLocaleString("es-ES");
const grad = (id, a, b) => `<linearGradient id="slg-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
const GRADS = grad("zidra", "#c4f576", "#3fa52a") + grad("meloc", "#fff58a", "#dfaa00") + grad("safre", "#ffb3da", "#d6307a") + grad("frambu", "#ff8a7a", "#b3141a")
  + grad("aranja", "#8aa2ff", "#3a3fbf") + grad("pomaro", "#d0a8ff", "#6a2fd0") + grad("latano", "#fff6b0", "#ff9f0a") + grad("red", "#ff6a4a", "#b3200a") + grad("orb", "#ff9ad5", "#c2185b");
const LEAF = `<path d="M32 13c-2-6-8-9-13-8 1 6 7 9 13 8Z" fill="#4fd060" stroke="#14692a" stroke-width="2.500" stroke-linejoin="round"/><path d="M32 15q0-5 4-9" stroke="#6b3e17" stroke-width="3" fill="none" stroke-linecap="round"/>`;
const SPARK = (x, y, r) => `<path d="M${x} ${y - r}l${r * .3} ${r * .7} ${r * .7} ${r * .3}-${r * .7} ${r * .3}-${r * .3} ${r * .7}-${r * .3}-${r * .7}-${r * .7}-${r * .3} ${r * .7}-${r * .3}Z" fill="#fff"/>`;
const ART = {   // 7 bayas (de menos a más valiosa), Poké Ball (scatter) y caramelo (multiplicador)
  zidra: `<circle cx="32" cy="38" r="22" fill="url(#slg-zidra)" stroke="#2a7a10" stroke-width="3"/><path d="M32 16q-5 3-6 8" stroke="#2a7a10" stroke-width="2.500" fill="none" stroke-linecap="round"/><path d="M17 32a16 16 0 0 1 9-11" stroke="#fff" stroke-width="3.500" fill="none" stroke-linecap="round" opacity=".7"/><circle cx="40" cy="46" r="2" fill="#2a7a10" opacity=".5"/><circle cx="26" cy="50" r="2" fill="#2a7a10" opacity=".5"/>${LEAF}`,
  meloc: `<path d="M32 16c-8 0-12 8-12 16 0 5-6 8-6 16 0 8 8 13 18 13s18-5 18-13c0-8-6-11-6-16 0-8-4-16-12-16Z" fill="url(#slg-meloc)" stroke="#9a7000" stroke-width="3" stroke-linejoin="round"/><path d="M24 26c-2 5-2 9-4 13M28 50c-4-1-8-4-9-8" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".75"/><path d="M40 30v10M44 38v6" stroke="#c98a00" stroke-width="2" stroke-linecap="round" opacity=".6"/>${LEAF}`,
  safre: `<path d="M32 58C10 44 5 29 11 21c6-8 17-4 21 4 4-8 15-12 21-4 6 8 1 23-21 37Z" fill="url(#slg-safre)" stroke="#9a1a58" stroke-width="3" stroke-linejoin="round"/><path d="M15 27c2-4 6-5 9-3" stroke="#fff" stroke-width="3.500" fill="none" stroke-linecap="round" opacity=".8"/><circle cx="38" cy="44" r="2" fill="#fff" opacity=".6"/><g transform="translate(0 10)">${LEAF}</g>`,
  frambu: `<g stroke="#7a0a10" stroke-width="2.500" fill="url(#slg-frambu)"><circle cx="21" cy="31" r="10"/><circle cx="43" cy="31" r="10"/><circle cx="32" cy="29" r="10"/><circle cx="26" cy="43" r="10"/><circle cx="38" cy="43" r="10"/><circle cx="32" cy="53" r="9"/></g><g fill="#fff" opacity=".8"><circle cx="18" cy="28" r="2.500"/><circle cx="29" cy="26" r="2.500"/><circle cx="40" cy="28" r="2.500"/><circle cx="23" cy="40" r="2.500"/><circle cx="35" cy="40" r="2.500"/><circle cx="30" cy="50" r="2.200"/></g>${LEAF}`,
  aranja: `<circle cx="32" cy="38" r="22" fill="url(#slg-aranja)" stroke="#1d2380" stroke-width="3"/><g fill="#ffe44d"><path d="M22 34l2 4 4 .5-3 3 1 4-4-2-4 2 1-4-3-3 4-.5Z"/><path d="M42 41l1.500 3 3 .4-2.300 2.200.7 3-2.900-1.500-2.800 1.500.6-3-2.300-2.200 3.100-.4Z"/></g><path d="M17 30a16 16 0 0 1 10-11" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".6"/>${LEAF}`,
  pomaro: `<path d="M32 20c-6 0-8 4-13 7-8 4-9 14-6 21 3 7 11 10 19 10s16-3 19-10c3-7 2-17-6-21-5-3-7-7-13-7Z" fill="url(#slg-pomaro)" stroke="#3d1a8a" stroke-width="3" stroke-linejoin="round"/><path d="M32 24v32M22 28c-4 8-4 18 0 26M42 28c4 8 4 18 0 26" stroke="#3d1a8a" stroke-width="2" fill="none" opacity=".45"/><path d="M18 34c1-4 4-6 8-7" stroke="#fff" stroke-width="3.500" fill="none" stroke-linecap="round" opacity=".7"/>${LEAF}`,
  latano: `<circle cx="32" cy="36" r="26" fill="url(#slg-latano)" stroke="#b36200" stroke-width="3.500"/><circle cx="32" cy="36" r="19" fill="none" stroke="#fff6b0" stroke-width="2.500" opacity=".8"/><path d="M32 22l4 9 10 1-7.500 6.500 2.500 10L32 43l-9 5.500 2.500-10L18 32l10-1Z" fill="#fff" stroke="#e08a00" stroke-width="2" stroke-linejoin="round"/>${SPARK(12, 16, 7)}${SPARK(54, 22, 6)}${SPARK(50, 54, 5)}${LEAF}`,
  ball: `<circle cx="32" cy="32" r="27" fill="#fff"/><path d="M5 32a27 27 0 0 1 54 0Z" fill="url(#slg-red)"/><circle cx="32" cy="32" r="27" fill="none" stroke="#222" stroke-width="3.500"/><rect x="5" y="29.500" width="54" height="5" fill="#222"/><circle cx="32" cy="32" r="9" fill="#fff" stroke="#222" stroke-width="3.500"/><circle cx="32" cy="32" r="3.500" fill="#7ee0ff"/><path d="M14 20a22 22 0 0 1 12-9" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".7"/>`,
  orb: `<path d="M4 20l12 8v8L4 44Z M60 20L48 28v8l12 8Z" fill="#ffd54a" stroke="#a86a00" stroke-width="2.500" stroke-linejoin="round"/><circle cx="32" cy="32" r="19" fill="url(#slg-orb)" stroke="#7a0f45" stroke-width="3"/><path d="M18 26c8-8 20-8 28 0M18 38c8 8 20 8 28 0" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".55"/><circle cx="24" cy="22" r="4" fill="#fff" opacity=".7"/>`,
};
const xf = (x) => Number(x).toLocaleString("es-ES", { maximumFractionDigits: 2 });
const sym = (s, cls = "") => `<svg class="sl-sym ${cls}" viewBox="0 0 64 64" aria-hidden="true"><use href="#sl-${SYMS[s].id}"/></svg>`;

// escena: cielo, sol, nubes, montañas, lago con olas, burbujas, peces sombra, rayos de bono y barca con pescador (decorativo)
const wave = (c, op) => `<svg class="sl-wave" viewBox="0 0 200 20" preserveAspectRatio="none"><path d="M0 10q12.500-10 25 0t25 0 25 0 25 0 25 0 25 0 25 0 25 0V20H0Z" fill="${c}" opacity="${op}"/></svg>`;
const fishShadow = (cls) => `<svg class="sl-shf ${cls}" viewBox="0 0 40 16"><path d="M2 8C8 0 20 0 28 8 20 16 8 16 2 8ZM26 8l12-7v14Z" fill="#021a33" opacity=".35"/></svg>`;
const bubbles = [8, 17, 29, 41, 53, 64, 74, 83, 92].map((x, i) => `<i class="sl-bub" style="left:${x}%;--d:${5 + (i % 4) * 1.700}s;--w:${i * .8}s;--z:${5 + (i % 3) * 3}px"></i>`).join("");
const SCENE = `<div class="sl-scene" aria-hidden="true"><div class="sl-sky"></div><div class="sl-sky sl-sky2"></div><div class="sl-sun"></div><div class="sl-rays"></div>
<svg class="sl-cloud c1" viewBox="0 0 80 30"><path d="M8 26a10 10 0 0 1 4-19 14 14 0 0 1 27-3 12 12 0 0 1 20 9 9 9 0 0 1 13 13Z" fill="#fff"/></svg>
<svg class="sl-cloud c2" viewBox="0 0 80 30"><path d="M8 26a10 10 0 0 1 4-19 14 14 0 0 1 27-3 12 12 0 0 1 20 9 9 9 0 0 1 13 13Z" fill="#fff"/></svg>
<svg class="sl-mts" viewBox="0 0 400 70" preserveAspectRatio="none"><path d="M0 70V40l40-28 36 26 30-18 50 34 40-30 60 36 40-22 50 32 54-30V70Z" fill="#5a79a8"/><path d="M0 70V54l60-18 50 20 70-26 70 24 60-18 90 22V70Z" fill="#3f6a8c"/></svg>
<div class="sl-lake">${wave("#37b3e6", ".9")}${wave("#1d8cc8", ".8")}${wave("#0e6aa6", ".85")}<div class="sl-glints"><i></i><i></i><i></i><i></i></div>${bubbles}${fishShadow("f1")}${fishShadow("f2")}${fishShadow("f3")}</div>
<div class="sl-deep"></div>
<svg class="sl-boat" viewBox="0 0 130 80"><g class="sl-rod"><path d="M70 40L116 6" stroke="#6b3e17" stroke-width="2.500" stroke-linecap="round"/><path d="M116 6q10 30 4 62" stroke="#fff" stroke-width="1" fill="none" opacity=".8"/><circle cx="120" cy="66" r="3.500" fill="#e3350d" stroke="#fff" stroke-width="1.200"/></g><path d="M6 52h92l-12 20H20Z" fill="#8a4b1c" stroke="#4a2608" stroke-width="2.500" stroke-linejoin="round"/><path d="M12 58h80" stroke="#c98a4a" stroke-width="2"/><circle cx="48" cy="26" r="8" fill="#ffd400" stroke="#5a3d00" stroke-width="2"/><path d="M42 20L38 8l9 5ZM54 20l4-12-9 5Z" fill="#ffd400" stroke="#5a3d00" stroke-width="1.500"/><circle cx="45.500" cy="26" r="1.300" fill="#222"/><circle cx="51" cy="26" r="1.300" fill="#222"/><ellipse cx="48" cy="19" rx="14" ry="3.500" fill="#e8c36a" stroke="#8a5a14" stroke-width="1.500"/><path d="M39 18c0-7 4-9 9-9s9 2 9 9Z" fill="#f6dc90" stroke="#8a5a14" stroke-width="1.500"/><path d="M38 34h20l4 18H34Z" fill="#e3350d" stroke="#7a1d12" stroke-width="2" stroke-linejoin="round"/><path d="M60 38l12 2" stroke="#ffd400" stroke-width="4" stroke-linecap="round"/></svg></div>`;

const orbTier = (v) => (v >= 50 ? 4 : v >= 12 ? 3 : v >= 5 ? 2 : 1);   // color del caramelo por valor

export function mountSlots(root) {
  root.textContent = "";
  const xs = (t) => t.map(([m]) => "×" + Number(m)).join(" ");
  root.innerHTML = `<div class="cg sl">
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${GRADS}${SYMS.map((s) => `<symbol id="sl-${s.id}" viewBox="0 0 64 64">${ART[s.id]}</symbol>`).join("")}</defs></svg>
<div class="cg-stage sl-stage">${SCENE}
 <div class="sl-top" aria-hidden="true"><span class="sl-sign"><small>~ Pokémon ~</small><b>POKÉ</b><em>TUMBLE</em></span></div>
 <div class="sl-hud">
  <div class="sl-hc"><small>Ganancia</small><b data-sl="win">0</b></div>
  <div class="sl-hc"><small>Multiplicador</small><b data-sl="mult">×1</b></div>
  <div class="sl-hc sl-hb"><small>Bono</small><b data-sl="bname" class="sl-bn">Giros gratis</b></div>
  <div class="sl-hc sl-hb"><small>Giros</small><b data-sl="left">0</b></div>
  <div class="sl-hc sl-hb"><small>Total bono</small><b data-sl="tot">0</b></div>
 </div>
 <div class="sl-machine"><div class="sl-grid" data-sl="grid" role="img" aria-label="Rejilla de ${COLS} por ${ROWS} símbolos"></div>
  <div class="sl-fx" data-sl="fx" aria-hidden="true"></div></div>
 <p class="cg-msg" data-sl="msg">Pulsa Girar para jugar.</p><p class="sl-sr" role="status" aria-live="polite" data-sl="sr"></p>
 <div class="sl-ov" data-sl="ov" role="dialog" aria-modal="false" aria-label="Premio" hidden>
  <div class="sl-card"><small data-sl="ovk"></small><h3 data-sl="ovt"></h3><div class="sl-amt" data-sl="ova"></div><button type="button" class="cg-btn cg-primary" data-sl="ovb">Continuar</button></div>
  <div class="sl-conf" data-sl="conf" aria-hidden="true"></div>
 </div>
</div>
<div class="cg-panel">
 <div data-sl="bet"></div>
 <p class="cg-hint" data-sl="per"></p>
 <div class="cg-row">
  <button type="button" class="cg-btn cg-primary" data-sl="spin">Girar</button>
  <button type="button" class="cg-btn" data-sl="turbo" aria-pressed="false">Giro rápido</button>
  <button type="button" class="cg-btn" data-sl="auto" aria-pressed="false">Auto-giro</button>
</div>
 <div class="sl-buy" role="group" aria-label="Comprar bonus"><span class="sl-buyt">Comprar bonus</span><div class="sl-buyc" data-sl="buys"></div></div>
 <div class="sl-leg" aria-label="Leyenda de premios">
  <span class="sl-lgt">Bayas ${Number(MIN_GROUP)}–9 / 10–11 / 12+ (×apuesta)</span>
  ${[6, 5, 4, 3, 2, 1, 0].map((s) => `<span class="sl-lg" title="${SYMS[s].name}">${sym(s, "sl-lgi")}<small>${PAY[s].map(xf).join(" / ")}</small></span>`).join("")}
  <span class="sl-lg w">${sym(SCAT, "sl-lgi")}<small>Poké Ball 4/5/6+: ×${[4, 5, 6].map((n) => Number(SCAT_PAY[n])).join("/×")} y ${[4, 5, 6].map((n) => Number(FREE_AWARD[n])).join("/")} giros gratis</small></span>
  <span class="sl-lg w">${sym(ORB, "sl-lgi")}<small>Caramelo ×${Number(ORB_VALS_BASE[0][0])}…×${Number(ORB_VALS_BASE[ORB_VALS_BASE.length - 1][0])}: multiplica; en el bono se acumula</small></span>
  <span class="sl-lgr">${Number(MIN_GROUP)}+ iguales en cualquier sitio · cascadas</span>
 </div>
 <details><summary>Tabla de pagos y reglas</summary>
  <p class="cg-hint">Rejilla ${COLS}×${ROWS}: pagan ${Number(MIN_GROUP)} o más símbolos iguales en cualquier sitio de la pantalla. Premio = multiplicador × apuesta total. Retorno teórico ≈ 94–96 % (juego base y cada compra). Premio máximo ${Number(MAX_WIN_X)}× la apuesta por giro y por bono (Mega bonus: ${Number(BUYS.find((x) => x.id === "mega").maxX)}×).</p>
  <table><thead><tr><th>Símbolo</th><th>${Number(MIN_GROUP)}–9</th><th>10–11</th><th>12+</th></tr></thead><tbody>
  ${[6, 5, 4, 3, 2, 1, 0].map((s) => `<tr><th scope="row">${sym(s, "sl-mini")} ${SYMS[s].name}</th>${PAY[s].map((m) => `<td>${Number(m)}</td>`).join("")}</tr>`).join("")}
  <tr><th scope="row">${sym(SCAT, "sl-mini")} Poké Ball</th><td colspan="3">${[4, 5, 6].map((n) => `${n}${n === 6 ? "+" : ""}: ${Number(SCAT_PAY[n])}× total y ${Number(FREE_AWARD[n])} giros`).join(" · ")}</td></tr>
  <tr><th scope="row">${sym(ORB, "sl-mini")} Caramelo</th><td colspan="3">Multiplicador: ${xs(ORB_VALS_BASE)}</td></tr>
  </tbody></table>
  <ul class="sl-rules">
   <li><b>Cascadas:</b> los símbolos ganadores explotan, los de arriba caen y entran nuevos; la cadena sigue mientras haya premio.</li>
   <li><b>Caramelos:</b> en el juego base, si la cadena paga, todos los caramelos se suman y multiplican el total de la cadena. En el bono se suman a un multiplicador que nunca se reinicia y cada paso paga con él.</li>
   <li><b>Giros gratis:</b> 4, 5 o 6+ Poké Balls dan ${[4, 5, 6].map((n) => Number(FREE_AWARD[n])).join(", ")} giros. Dentro del bono, ${Number(RETRIGGER_N)} o más Poké Balls dan +${Number(RETRIGGER_SPINS)} giros. En el bono salen más caramelos: ${xs(ORB_VALS_FREE)}.</li>
   <li><b>Comprar bonus:</b> entras directo al bono. Cuanto más caro, mayor es el multiplicador con el que empiezas (nunca se reinicia).</li>
  </ul>
  <table><thead><tr><th>Compra</th><th>Coste</th><th>Giros</th><th>Mult. inicial</th><th>Tope</th></tr></thead><tbody>${BUYS.map((x) => `<tr><th scope="row">${x.name}</th><td>${Number(x.costX)}×</td><td>${Number(x.spins)}</td><td>×${Math.max(1, Number(x.startMult))}</td><td>${Number(x.maxX)}×</td></tr>`).join("")}</tbody></table>
 </details>
</div></div>`;
  const q = (k) => root.querySelector(`[data-sl=${k}]`);
  const msg = q("msg"), gridEl = q("grid"), spinB = q("spin"), turboB = q("turbo"), autoB = q("auto"), buysEl = q("buys"), perEl = q("per"), fx = q("fx");
  const stage = root.querySelector(".sl-stage"), host = root.querySelector(".sl"), ov = q("ov"), conf = q("conf");
  const hud = { win: q("win"), left: q("left"), bname: q("bname"), mult: q("mult"), tot: q("tot") };
  const bet = betBox(q("bet"), { min: MIN_BET, onChange: () => { disarm(); paint(); } });

  const buyCards = BUYS.map((x) => {   // tarjetas de compra (texto por textContent)
    const bt = mk("button", "sl-bcard"); bt.type = "button"; bt.setAttribute("aria-pressed", "false");
    bt.append(mk("b", "", x.name), mk("span", "sl-bc"), mk("small", "", `${Number(x.spins)} giros · inicia ×${Math.max(1, Number(x.startMult))}`));
    bt.onclick = () => buy(x.id); buysEl.appendChild(bt); return { x, b: bt, cost: bt.querySelector(".sl-bc") };
  });
  // rejilla de 30 celdas fijas; cada celda lleva su símbolo y, si es caramelo, una etiqueta de valor
  const cells = []; for (let i = 0; i < COLS * ROWS; i++) { const c = mk("div", "sl-cell"); cells.push(c); gridEl.appendChild(c); }
  const cellEl = (r, c) => cells[r * COLS + c];
  function setCell(r, c, s, v = 0) {
    const e = cellEl(r, c); e.getAnimations().forEach((a) => a.cancel());
    e.className = "sl-cell" + (s === ORB ? ` orb o${orbTier(v)}` : s === SCAT ? " ball" : "");
    e.innerHTML = sym(s);   // s: entero de la tabla de símbolos
    if (s === ORB) e.appendChild(mk("span", "sl-val", "×" + Number(v)));
  }
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) setCell(r, c, randInt(7));
  const stepPx = () => cells[COLS].offsetTop - cells[0].offsetTop;

  let busy = false, pending = 0, alive = true, auto = false, turbo = false, free = null, cycle = 0, autoT = 0, buyT = 0, armed = "";
  const timers = new Set(), rafSet = new Set();
  const later = (f, ms) => { const t = setTimeout(() => { timers.delete(t); f(); }, ms); timers.add(t); return t; };
  const wait = (ms) => new Promise((r) => { if (alive) later(r, ms * (turbo ? .45 : 1)); });   // tras stop() nunca resuelve: la cadena async muere
  const unsub = onBalance(() => paint());
  const onVis = () => host.classList.toggle("sl-paused", document.hidden);
  document.addEventListener("visibilitychange", onVis); onVis();
  const pay = () => { if (pending > 0) { const p = pending; pending = 0; addCoins(p); } };
  const onHide = () => pay();
  window.addEventListener("pagehide", onHide);

  function tween(ms, fn) {   // rAF con limpieza en stop(); con reduced-motion salta al final
    return new Promise((res) => {
      if (!alive) return;
      if (reduced()) { fn(1); res(); return; }
      const t0 = performance.now(), o = { id: 0 }; rafSet.add(o);
      const f = (n) => { const k = Math.min(1, (n - t0) / ms); fn(k); if (k < 1) o.id = requestAnimationFrame(f); else { rafSet.delete(o); res(); } };
      o.id = requestAnimationFrame(f);
    });
  }
  const fxAnim = (box, el, kf, opts) => { box.appendChild(el); el.animate(kf, { fill: "forwards", ...opts }).onfinish = () => el.remove(); };
  const say = (t, cls, ann) => { if (ann) q("sr").textContent = t; msg.textContent = t; msg.classList.remove("win", "lose"); if (cls) msg.classList.add(cls); };
  const setWinRaw = (n) => { hud.win.textContent = fmt(n); };
  const popEl = (el) => { el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop"); };
  const setWin = (n) => { setWinRaw(n); popEl(hud.win); };
  const setMult = (m) => { hud.mult.textContent = "×" + Number(m); popEl(hud.mult); };

  function paint() {
    const b = bet.get(), bal = getBalance();
    perEl.textContent = `Apuesta mínima ${MIN_BET} · total ${fmt(b)}`;
    spinB.disabled = busy || bal < MIN_BET;
    buyCards.forEach((k) => { k.cost.textContent = fmt(b * k.x.costX) + " monedas"; k.b.disabled = busy || !!free || !!saved || bal < b * k.x.costX; });
    if (!busy && bal < MIN_BET) msg.textContent = "Sin monedas suficientes: usa «Recarga gratis» en la cabecera.";
  }
  function paintHud(fs) { hud.bname.textContent = (fs.buyId && BUYS.find((x) => x.id === fs.buyId)?.name) || "Giros gratis";  hud.left.textContent = fmt(fs.left); hud.tot.textContent = fmt(fs.total); hud.mult.textContent = "×" + Number(Math.max(1, fs.mult)); }
  const clearBoard = () => { clearInterval(cycle); stage.classList.remove("sl-big"); cells.forEach((e) => e.classList.remove("win", "ant")); fx.textContent = ""; pool.length = 0; };

  // ---- efectos ----
  const ctr = (r, c) => { const R = fx.getBoundingClientRect(), e = cellEl(r, c).getBoundingClientRect(); return [e.left - R.left + e.width / 2, e.top - R.top + e.height / 2]; };
  const pool = [];   // partículas reutilizables (máx. 60 nodos)
  function spark(x, y, n, cls) {
    if (reduced()) return;
    for (let i = 0; i < n; i++) {
      let p = pool.find((o) => !o.b);
      if (!p) { if (pool.length >= 60) return; p = { n: mk("i", "sl-spk"), b: false }; fx.appendChild(p.n); pool.push(p); }
      p.b = true; const a = Math.random() * 6.283, d = 24 + Math.random() * 46;
      p.n.className = "sl-spk " + cls; p.n.style.left = x + "px"; p.n.style.top = y + "px";
      p.n.animate([{ transform: "translate(-50%,-50%) scale(1)", opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * d}px),calc(-50% + ${Math.sin(a) * d + 16}px)) scale(.2)`, opacity: 0 }], { duration: 450 + Math.random() * 300, easing: "ease-out", fill: "forwards" }).onfinish = () => { p.b = false; };
    }
  }
  function floatTxt(x, y, text, cls) {
    if (reduced() || fx.childElementCount - pool.length > 75) return;
    const t = mk("span", "sl-float " + cls, text); t.style.left = x + "px"; t.style.top = y + "px";
    fxAnim(fx, t, [{ transform: "translate(-50%,-50%) scale(.6)", opacity: 0 }, { transform: "translate(-50%,-110%) scale(1.150)", opacity: 1, offset: .25 }, { transform: "translate(-50%,-230%) scale(1)", opacity: 0 }], { duration: 1100, easing: "ease-out" });
  }
  function shake(px) {
    if (reduced()) return;
    stage.animate([{ transform: "translate(0,0)" }, { transform: `translate(${-px}px,${px / 2}px)` }, { transform: `translate(${px}px,${-px / 2}px)` }, { transform: `translate(${-px / 2}px,0)` }, { transform: "translate(0,0)" }], { duration: 380 });
  }
  function banner(text) {
    sfx.win(true); say(text, "win", 1);
    if (reduced()) return;
    const b = mk("div", "sl-banner", text);
    fxAnim(stage, b, [{ transform: "translate(-50%,-50%) scale(.3)", opacity: 0 }, { transform: "translate(-50%,-50%) scale(1.100)", opacity: 1, offset: .2 }, { transform: "translate(-50%,-50%) scale(1)", opacity: 1, offset: .8 }, { transform: "translate(-50%,-70%) scale(1)", opacity: 0 }], { duration: 1500 });
  }
  // los caramelos vuelan al contador de multiplicador
  async function flyOrbs(list) {
    const R = fx.getBoundingClientRect(), T = hud.mult.getBoundingClientRect(), tx = T.left - R.left + T.width / 2, ty = T.top - R.top + T.height / 2;
    list.forEach((o, i) => {
      if (reduced() || fx.childElementCount - pool.length > 75) return;
      const [x, y] = ctr(o.r, o.c), n = mk("i", "sl-orbfly o" + orbTier(o.mult), "×" + Number(o.mult));
      fxAnim(fx, n, [{ transform: `translate(${x}px,${y}px) translate(-50%,-50%) scale(.8)` }, { transform: `translate(${x}px,${y - 30}px) translate(-50%,-50%) scale(1.300)`, offset: .25 }, { transform: `translate(${tx}px,${ty}px) translate(-50%,-50%) scale(.5)`, opacity: .9 }], { duration: 700, delay: i * 80, easing: "ease-in-out" });
      later(() => sfx.coin(i % 12), 600 + i * 80);
    });
    await wait(720 + list.length * 80);
  }

  // overlay con título, contador animado y botón; resuelve al pulsar, con Escape o tras autoMs
  function overlay({ kicker = "", title, amount = null, btn = "Continuar", autoMs = 0, cls = "", sparks = 0 }) {
    return new Promise((res) => {
      if (!alive) return;
      q("ovk").textContent = kicker; q("ovt").textContent = title; q("ovb").textContent = btn;
      const a = q("ova"); a.textContent = amount == null ? "" : "0"; a.hidden = amount == null;
      ov.className = "sl-ov " + cls; ov.hidden = false; conf.textContent = "";
      ov.setAttribute("aria-label", title);
      say((kicker ? kicker + " " : "") + title + (amount == null ? "" : " " + fmt(amount)), "", 1);
      if (sparks && !reduced()) for (let i = 0; i < Math.min(sparks, 40); i++) {
        const p = mk("i", "sl-sp"), ang = Math.random() * 6.283, d = 90 + Math.random() * 190;
        p.style.left = "50%"; p.style.top = "46%";
        fxAnim(conf, p, [{ transform: "translate(-50%,-50%) scale(.3)", opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(ang) * d}px),calc(-50% + ${Math.sin(ang) * d + 40}px)) scale(1)`, opacity: 0 }], { duration: 1100 + Math.random() * 900, delay: Math.random() * 400, easing: "ease-out" });
      }
      if (amount != null) tween(1500, (k) => { a.textContent = fmt(Math.round(amount * (1 - (1 - k) ** 3))); });
      let done = false;
      const close = () => { if (done) return; done = true; ov.hidden = true; conf.textContent = ""; q("ovb").onclick = null; ov.onkeydown = null; res(); };
      q("ovb").onclick = close; ov.onkeydown = (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } };
      if (autoMs) later(close, autoMs * (turbo ? .6 : 1));
      q("ovb").focus({ preventScroll: true });
    });
  }

  // ---- animación de la cadena ----
  // anima celdas (r,c,from) cayendo desde la fila `from` (negativa = por encima de la rejilla) con gravedad y rebote
  function dropAnim(d, delay, stp) {
    const e = cellEl(d.r, d.c), rows = d.r - d.from, dist = rows * stp, dur = 240 + rows * 85;
    e.animate([{ transform: `translateY(${-dist}px)`, easing: "cubic-bezier(.5,0,.9,.6)" }, { transform: "translateY(0)", offset: .78, easing: "ease-out" }, { transform: "translateY(-6px)", offset: .9, easing: "ease-in" }, { transform: "translateY(0)" }], { duration: dur + 130, delay, fill: "backwards" });
    return delay + dur + 130;
  }
  async function fall(res) {   // giro inicial: las columnas caen escalonadas; anticipación con 3 Poké Balls en las 4 primeras columnas
    const st0 = res.steps[0], stp = stepPx(), ov0 = new Map(st0.orbs.map((o) => [o.r * COLS + o.c, o.mult]));
    const early = st0.grid.reduce((a, row) => a + row.slice(0, COLS - 2).filter((s) => s === SCAT).length, 0), ant = !turbo && early >= 3;
    let end = 0;
    for (let c = 0; c < COLS; c++) {
      const extra = ant && c >= COLS - 2 ? 700 * (c - COLS + 3) : 0;
      for (let r = 0; r < ROWS; r++) {
        setCell(r, c, st0.grid[r][c], ov0.get(r * COLS + c) || 0);
        end = Math.max(end, dropAnim({ r, c, from: -(ROWS - r) - 1 }, c * 90 + (ROWS - 1 - r) * 35 + extra, stp));
        if (extra) cellEl(r, c).classList.add("ant");
      }
      later(() => { sfx.thud(); for (let r = 0; r < ROWS; r++) cellEl(r, c).classList.remove("ant"); }, (c * 90 + extra + 520) * (turbo ? .45 : 1));
    }
    sfx.click();
    await wait(end);
  }

  async function chain(res, b, fs) {
    const anyWin = res.steps.some((s) => s.wins.length), stp = stepPx();
    let run = 0, orbSum = 0, gm = res.inFree ? fs.mult : 0, scat = 0;
    for (const st of res.steps) {
      if (!alive) return;
      scat += st.scatters.length;
      if (st.scatters.length) { say(`Poké Balls en pantalla: ${scat}`); sfx.coin(7); }
      if (st.orbs.length && (res.inFree || anyWin)) {
        const add = st.orbs.reduce((a, o) => a + o.mult, 0);
        await flyOrbs(st.orbs); if (!alive) return;
        orbSum += add; gm += add; setMult(res.inFree ? Math.max(1, gm) : Math.max(1, orbSum));
      }
      if (!st.wins.length) break;
      let sx = 0, sy = 0, n = 0;
      st.wins.forEach((w) => w.cells.forEach(([r, c]) => { cellEl(r, c).classList.add("win"); const p = ctr(r, c); sx += p[0]; sy += p[1]; n++; }));
      sfx.win(st.stepPay >= b * 5);
      floatTxt(sx / n, sy / n, "+" + fmt(st.stepPay), st.stepPay >= b * 5 ? "t3" : "t1");
      await wait(560); if (!alive) return;
      run += st.stepPay; setWin(run);
      st.removed.forEach(([r, c]) => {   // explosión
        const e = cellEl(r, c), p = ctr(r, c);
        if (!reduced()) e.animate([{ transform: "scale(1)", opacity: 1 }, { transform: "scale(1.250)", opacity: 1, offset: .35 }, { transform: "scale(.1)", opacity: 0 }], { duration: 320, fill: "forwards" });
        spark(p[0], p[1], 2, "k" + ((r + c) % 3));
      });
      noise({ dur: .18, vol: .12, hz: 900, q: .8 });
      if (st.stepPay >= b * 5) { shake(Math.min(10, 4 + st.stepPay / b / 4)); stage.classList.add("sl-big"); later(() => stage.classList.remove("sl-big"), 500); }
      await wait(340); if (!alive) return;
      let end = 0;   // gravedad: las celdas de arriba caen y entran nuevas por arriba
      st.dropIn.forEach((d) => { setCell(d.r, d.c, d.sym, d.mult || 0); end = Math.max(end, dropAnim(d, (ROWS - 1 - d.r) * 20, stp)); });
      sfx.thud();
      await wait(end + 120);
    }
    if (res.scatterPay) { floatTxt(...ctr(2, 2), "Poké Balls +" + fmt(res.scatterPay), "t3"); sfx.win(true); }
    if (!res.inFree && res.mult > 1 && run > 0) { say(`Multiplicador ×${Number(res.mult)}`, "win"); await tween(900, (k) => setWinRaw(Math.round(run + (res.win - run) * k))); popEl(hud.win); sfx.boom(); shake(7); }
    setWin(res.win);
  }

  // un giro completo: azar -> animación -> premio. fs = estado del bono (null en juego base)
  async function round(b, fs) {
    let res;
    try { res = rollSpin({ bet: b, free: fs }); } catch (e) { if (!fs) addCoins(b); throw e; }   // devuelve la apuesta si el motor falla
    pending = res.win;
    if (res.freeState) setSaved(res.freeState.left > 0 ? { fs: res.freeState, b } : null);
    clearBoard(); setWinRaw(0); hud.mult.textContent = "×" + Number(fs ? Math.max(1, fs.mult) : 1); say("Girando…");
    if (reduced()) {
      const last = res.steps[res.steps.length - 1], om = new Map(last.orbs.map((o) => [o.r * COLS + o.c, o.mult]));
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) setCell(r, c, res.gridFinal[r][c], om.get(r * COLS + c) || 0);
      setWinRaw(res.win); hud.mult.textContent = "×" + Number(res.mult);
    } else { await fall(res); if (!alive) return res; await chain(res, b, fs); if (!alive) return res; }
    if (res.win) {
      const casc = res.steps.length - 1;
      say(`¡Premio! +${fmt(res.win)} monedas${casc > 0 ? ` (${casc} cascada${casc > 1 ? "s" : ""}${res.mult > 1 ? `, ×${Number(res.mult)}` : ""})` : ""}.`, "win", 1);
      if (res.win >= b * 10) sfx.win(true);
    } else { say("Sin premio esta vez.", "lose", 1); sfx.lose(); }
    if (res.capped) say(`¡Premio máximo alcanzado (${Number(MAX_WIN_X)}×)!`, "win");
    pay();
    return res;
  }

  const tier = (w, b) => (w >= b * 100 ? ["¡ÉPICO!", "epic", 80] : w >= b * 25 ? ["¡ENORME!", "huge", 50] : w >= b * 10 ? ["¡GRAN PREMIO!", "big", 30] : null);

  async function bonus(fs, b, award) {
    setSaved({ fs, b });
    if (award > 0) { await overlay({ kicker: fs.buyId ? "¡" + (BUYS.find((x) => x.id === fs.buyId)?.name || "BONUS").toUpperCase() + "!" : "¡GIROS GRATIS!", title: "+" + Number(award), btn: "Empezar", autoMs: 2500, cls: "intro", sparks: 24 }); if (!alive) return 0; }
    free = fs; host.classList.add("sl-bonus"); paintHud(free); paint();
    while (alive && free && free.left > 0) {
      paintHud(free); say(`Giros gratis: ${fmt(free.left)} · Multiplicador ×${Number(Math.max(1, free.mult))}`);
      await wait(900); if (!alive) return 0;
      const r = await round(b, free); if (!alive) return 0;
      free = r.freeState; paintHud(free);
      if (r.freeAward > 0) { banner(`+${Number(r.freeAward)} GIROS`); await wait(1300); }
      await wait(r.win ? 700 : 350);
    }
    const total = free ? free.total : 0;
    await overlay({ kicker: "TOTAL DEL BONO", title: "¡Fin de los giros!", amount: total, btn: "Continuar", autoMs: 6000, cls: "end", sparks: total >= b * 10 ? 40 : 12 });
    free = null; setSaved(null); host.classList.remove("sl-bonus");
    return total;
  }

  // sesión de juego: garantiza cobro y desbloqueo aunque algo falle
  async function session(task) {
    let out = null, threw = false;
    try { out = await task(); } catch (e) { threw = true; console.error(e); auto = false; autoB.setAttribute("aria-pressed", "false"); }
    finally { if (alive) { if (threw || !saved) { free = null; host.classList.remove("sl-bonus"); } pay(); busy = false; bet.lock(auto); paint(); } }
    if (!alive) return;
    if (out && out.stopAuto && auto) setAuto(false);
    if (!auto && !spinB.disabled && (document.activeElement === document.body || root.contains(document.activeElement))) spinB.focus({ preventScroll: true });
    if (auto) { if (getBalance() >= bet.get() && bet.get() >= MIN_BET) autoT = later(() => { autoT = 0; if (auto) spin(); }, (out && out.win ? 1500 : 450) * (turbo ? .4 : 1)); else setAuto(false); }
    else bet.lock(false);
  }
  async function spin() {
    if (busy || !alive) return;
    if (saved) { resume(); return; }
    busy = true; disarm();
    const b = bet.get();
    if (getBalance() < b || b < MIN_BET || !spend(b)) { busy = false; say("No tienes monedas suficientes para esa apuesta."); setAuto(false); return; }
    bet.lock(true); spinB.disabled = true; lockBuys();
    await session(async () => {
      let stopAuto = false;
      const res = await round(b, null); if (!alive) return null;
      const t = tier(res.win, b);
      if (t) { stopAuto = true; sfx.boom(); shake(9); await overlay({ title: t[0], amount: res.win, autoMs: t[1] === "epic" ? 4800 : 3400, cls: t[1], sparks: t[2] }); if (!alive) return null; }
      if (res.freeState && res.freeAward > 0) { stopAuto = true; const tot = await bonus(res.freeState, b, res.freeAward); if (!alive) return null; say(`Bono terminado: +${fmt(tot)} monedas.`, tot ? "win" : "lose"); }
      return { win: res.win, stopAuto };
    });
  }
  async function resume() {   // reanuda un bono guardado al volver a la pestaña
    if (!alive || !saved) return;
    busy = true; const { fs, b } = saved; bet.set(b); bet.lock(true); spinB.disabled = true; lockBuys();
    say(`Bono en curso: ${fmt(fs.left)} giros`, "win", 1);
    await session(async () => { const tot = await bonus(fs, b, 0); if (!alive) return null; say(`Bono terminado: +${fmt(tot)} monedas.`, tot ? "win" : "lose"); return { win: 0, stopAuto: true }; });
  }
  // compra de bonus con confirmación en dos pasos (primer clic arma, segundo compra)
  const lockBuys = () => buyCards.forEach((k) => { k.b.disabled = true; });
  function disarm() { clearTimeout(buyT); timers.delete(buyT); armed = ""; buyCards.forEach((k) => { k.b.setAttribute("aria-pressed", "false"); k.b.classList.remove("armed"); }); }
  function buy(id) {   // confirmación en dos pasos por tarjeta: el primer clic arma (y desarma las otras), el segundo compra
    if (busy || free || !alive) return;
    if (saved) { resume(); return; }   // bono pendiente: se reanuda, no se sobrescribe
    const b = bet.get(), { cost, freeState } = buyBonus(b, id), k = buyCards.find((x) => x.x.id === id);
    if (armed !== id) { disarm(); armed = id; k.b.setAttribute("aria-pressed", "true"); k.b.classList.add("armed"); k.cost.textContent = `¿Confirmar? −${fmt(cost)}`; buyT = later(() => { disarm(); paint(); }, 4000); say(`Pulsa de nuevo para confirmar ${k.x.name}: ${fmt(cost)} monedas`, "", 1); return; }
    disarm(); busy = true;
    if (getBalance() < cost || !spend(cost)) { busy = false; say("No tienes monedas suficientes para comprar el bonus."); paint(); return; }
    bet.lock(true); spinB.disabled = true; lockBuys();
    session(async () => { const tot = await bonus(freeState, b, freeState.left); if (!alive) return null; say(`Bono terminado: +${fmt(tot)} monedas.`, tot ? "win" : "lose"); return { win: 0, stopAuto: true }; });
  }

  function setAuto(on) { auto = on; autoB.setAttribute("aria-pressed", String(on)); if (!on) { clearTimeout(autoT); timers.delete(autoT); autoT = 0; if (!busy) { bet.lock(false); paint(); } } }
  spinB.onclick = spin;
  autoB.onclick = () => { setAuto(!auto); if (auto && !busy) spin(); };
  turboB.onclick = () => { turbo = !turbo; turboB.setAttribute("aria-pressed", String(turbo)); };
  if (saved) { busy = true; bet.lock(true); }   // bono pendiente: todo bloqueado hasta reanudar
  paint();
  if (saved) later(resume, 200);

  return {
    stop() {   // al salir: cancela todo, cobra el premio del giro ya decidido (sin duplicar) y suelta el saldo
      if (!alive) return; alive = false; auto = false;
      rafSet.forEach((o) => cancelAnimationFrame(o.id)); rafSet.clear();
      clearInterval(cycle); timers.forEach(clearTimeout); timers.clear(); unsub();
      document.removeEventListener("visibilitychange", onVis); window.removeEventListener("pagehide", onHide);
      pay(); busy = false; ov.hidden = true; q("ovb").onclick = null; ov.onkeydown = null;
      fx.textContent = ""; conf.textContent = "";
    },
  };
}

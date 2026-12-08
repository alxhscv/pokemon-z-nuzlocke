// Minas 5x5: destapa cristales sin pisar un Voltorb. El multiplicador sale de la probabilidad real (ventaja 3 %).
import { getBalance, addCoins, spend, onBalance } from "./casino-wallet.js";
import { randInt, reduced, mk, sfx, betBox } from "./casino-ui.js";

const N = 25, EDGE = 0.97;
// multiplicador tras k casillas seguras con m minas: EDGE · Π (N-i)/(N-m-i)
export function mult(m, k) { if (!k) return 1; let x = EDGE; for (let i = 0; i < k; i++) x *= (N - i) / (N - m - i); return Math.floor(x * 100) / 100; }
export function placeMines(m) {   // Fisher-Yates con crypto: las m primeras de una permutación de 0..24
  const a = Array.from({ length: N }, (_, i) => i);
  for (let i = N - 1; i > 0; i--) { const j = randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return new Set(a.slice(0, m));
}
const GEM = `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 6L56 26 32 58 8 26Z" fill="#4fd8ff" stroke="#0b6f96" stroke-width="3" stroke-linejoin="round"/><path d="M8 26H56M20 26L32 6 44 26 32 58Z" fill="none" stroke="#0b6f96" stroke-width="2"/><path d="M32 6L20 26h24Z" fill="#b9f0ff" opacity=".8"/></svg>`;
const VOLT = `<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="27" fill="#fff"/><path d="M5 32a27 27 0 0 1 54 0Z" fill="#e3350d"/><circle cx="32" cy="32" r="27" fill="none" stroke="#222" stroke-width="3.500"/><circle cx="32" cy="32" r="8" fill="#fff" stroke="#222" stroke-width="3"/><circle cx="21" cy="40" r="6" fill="#fff" stroke="#222" stroke-width="2.500"/><circle cx="43" cy="40" r="6" fill="#fff" stroke="#222" stroke-width="2.500"/><circle cx="22" cy="41" r="2.500" fill="#222"/><circle cx="42" cy="41" r="2.500" fill="#222"/><path d="M13 31l12 4M51 31L39 35" stroke="#222" stroke-width="3.500" stroke-linecap="round"/></svg>`;

export function mountMinas(root) {
  root.textContent = "";
  root.innerHTML = `<div class="cg mn">
<div class="cg-stage mn-stage">
 <div class="mn-info" aria-hidden="false"><div><small>Cristales</small><b data-mn="k">0</b></div><div><small>Multiplicador</small><b data-mn="m">×1,00</b></div><div><small>Siguiente</small><b data-mn="nx">—</b></div><div><small>Retirada</small><b data-mn="pay">0</b></div></div>
 <div class="mn-grid" data-mn="grid" role="group" aria-label="Tablero de minas 5 por 5"></div>
 <p class="cg-msg" role="status" aria-live="polite" data-mn="msg">Elige apuesta y minas, y pulsa Empezar.</p>
</div>
<div class="cg-panel">
 <div data-mn="bet"></div>
 <div class="mn-mines"><label for="mnM">Minas (Voltorb): <b data-mn="ml">3</b></label><input id="mnM" type="range" min="1" max="24" value="3" data-mn="mines">
  <div class="cg-row">${[1, 3, 5, 10, 24].map((v) => `<button type="button" class="cg-btn cg-sm" data-q="${v}">${v}</button>`).join("")}</div></div>
 <div class="cg-row">
  <button type="button" class="cg-btn cg-primary" data-mn="start">Empezar</button>
  <button type="button" class="cg-btn" data-mn="rand">Casilla al azar</button>
  <button type="button" class="cg-btn" data-mn="cash">Retirar</button>
 </div>
 <p class="cg-hint">Cada cristal sube el multiplicador; un Voltorb lo pierde todo. Retira cuando quieras. Ventaja de la casa 3 %.</p>
</div></div>`;
  const q = (k) => root.querySelector(`[data-mn=${k}]`);
  const grid = q("grid"), msg = q("msg"), startB = q("start"), cashB = q("cash"), randB = q("rand"), slider = q("mines");
  const bet = betBox(q("bet"), { min: 20, onChange: () => paint() });
  const tiles = [];
  for (let i = 0; i < N; i++) {
    const t = mk("button", "mn-tile"); t.type = "button"; t.innerHTML = `<span class="mn-in"><span class="mn-front" aria-hidden="true"></span><span class="mn-back" aria-hidden="true"></span></span>`;
    t.setAttribute("aria-label", `Casilla ${Math.floor(i / 5) + 1}, ${i % 5 + 1}: sin destapar`); t.onclick = () => reveal(i); tiles.push(t); grid.appendChild(t);
  }
  let G = null, alive = true;   // G = partida en curso { bet, m, mines:Set, k, over }
  const unsub = onBalance(() => paint());

  function paint() {
    const m = +slider.value, k = G ? G.k : 0, mm = G ? G.m : m;
    q("ml").textContent = m; q("k").textContent = k;
    q("m").textContent = "×" + mult(mm, k).toFixed(2).replace(".", ",");
    q("nx").textContent = G && k < N - mm ? "×" + mult(mm, k + 1).toFixed(2).replace(".", ",") : "—";
    q("pay").textContent = G && k ? Math.floor(G.bet * mult(mm, k)) : 0;
    slider.disabled = !!G; root.querySelectorAll("[data-q]").forEach((b) => (b.disabled = !!G));
    startB.disabled = !!G || getBalance() < 1; cashB.disabled = !G || !k; randB.disabled = !G;
    tiles.forEach((t) => (t.disabled = !G && !t.classList.contains("rev")));
    if (G) bet.lock(true); else bet.lock(false);
  }
  slider.oninput = () => { sfx.tick(1200); paint(); };
  root.querySelectorAll("[data-q]").forEach((b) => (b.onclick = () => { slider.value = b.dataset.q; sfx.click(); paint(); }));

  function open(i, kind, dim) {
    const t = tiles[i]; t.classList.add("rev", kind, ...(dim ? ["dim"] : []));
    t.querySelector(".mn-back").innerHTML = kind === "safe" ? GEM : VOLT;
    t.setAttribute("aria-label", `Casilla ${Math.floor(i / 5) + 1}, ${i % 5 + 1}: ${kind === "safe" ? "cristal" : "Voltorb"}`);
  }
  function start() {
    if (G) return;
    const b = bet.get(), m = +slider.value;
    if (!spend(b)) { msg.textContent = "No tienes monedas suficientes para esa apuesta."; return; }
    tiles.forEach((t) => { t.className = "mn-tile"; t.querySelector(".mn-back").innerHTML = ""; });
    G = { bet: b, m, mines: placeMines(m), k: 0 }; msg.className = "cg-msg"; msg.textContent = `Apuesta ${b} con ${m} mina${m > 1 ? "s" : ""}. Destapa casillas.`;
    sfx.chip(); paint(); tiles[0].focus({ preventScroll: true });
  }
  function end(win) {
    const g = G; G = null;
    g.mines.forEach((i) => { if (!tiles[i].classList.contains("rev")) open(i, "mine", true); });
    const pay = win ? Math.floor(g.bet * mult(g.m, g.k)) : 0;
    if (pay) addCoins(pay);
    msg.className = "cg-msg " + (win ? "win" : "lose");
    msg.textContent = win ? `¡Retiras ${pay} monedas (+${pay - g.bet}) con ${g.k} cristal${g.k > 1 ? "es" : ""}!` : `¡Voltorb! Pierdes ${g.bet}.`;
    paint(); startB.focus({ preventScroll: true });
  }
  function reveal(i) {
    if (!G || tiles[i].classList.contains("rev")) return;
    if (G.mines.has(i)) { open(i, "mine"); tiles[i].classList.add("boom"); sfx.boom(); end(false); return; }
    G.k++; open(i, "safe"); sfx.coin(G.k);
    paint();
    if (G.k === N - G.m) { sfx.win(true); end(true); }
    else msg.textContent = `Cristal ${G.k}: llevas ×${mult(G.m, G.k).toFixed(2).replace(".", ",")}.`;
  }
  startB.onclick = start;
  cashB.onclick = () => { if (G && G.k) { sfx.win(G.k > 4); end(true); } };
  randB.onclick = () => { if (!G) return; const free = tiles.map((_, i) => i).filter((i) => !tiles[i].classList.contains("rev")); reveal(free[randInt(free.length)]); };
  paint();
  return {
    stop() {   // al salir a media partida: se retira lo ganado (o se devuelve la apuesta si no había casillas)
      if (!alive) return; alive = false; unsub();
      if (G) addCoins(G.k ? Math.floor(G.bet * mult(G.m, G.k)) : G.bet);
      G = null;
    },
  };
}

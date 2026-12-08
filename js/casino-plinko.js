// Plinko: tablero de clavijas en canvas 2D, un solo bucle rAF para todas las bolas (máx. 5). El resultado sale de rollPlinko ANTES de animar.
import { getBalance, addCoins, spend, onBalance } from "./casino-wallet.js";
import { reduced, mk, sfx, betBox } from "./casino-ui.js";
import { ROWS_OPTS, RISKS, MULTS, rtp, rollPlinko, payout, probs } from "./casino-plinko-rules.js?v=1";

let W = 420;
const MAXB = Infinity, AUTO_MS = 700, BIG = 50;
const fmt = (m) => String(m).replace(".", ",");
// color frío→caliente por multiplicador (escala log); H en canvas y en los chips del historial
const hue = (m) => 215 - 215 * Math.min(1, Math.max(0, Math.log(m / 0.3) / Math.log(500 / 0.3))) ** 0.8;
const col = (m) => `hsl(${hue(m).toFixed(0)} 75% 36%)`;
const lab = (m) => (m >= 1000 ? Math.round(m / 100) / 10 + "k" : m >= 10 ? String(Math.round(m)) : fmt(m));

export function mountPlinko(root) {
  root.textContent = "";
  root.innerHTML = `<div class="cg pl">
<div class="cg-stage pl-stage">
 <canvas class="pl-cv" data-pl="cv" role="img"></canvas>
 <p class="sr-only" role="status" aria-live="polite" data-pl="msg">Elige riesgo y filas, y suelta una bola.</p>
</div>
<div class="cg-panel">
 <div class="cg-row" role="group" aria-label="Riesgo" data-pl="risks"></div>
 <div class="cg-row" role="group" aria-label="Filas" data-pl="rows"></div>
 <div data-pl="bet"></div>
 <div class="cg-row"><button type="button" class="cg-btn cg-primary" data-pl="drop">Soltar</button><button type="button" class="cg-btn" data-pl="auto" aria-pressed="false">Auto</button><button type="button" class="cg-btn" data-pl="turbo" aria-pressed="false">Turbo</button></div>
 <div class="pl-hist" data-pl="hist" role="list" aria-label="Últimas caídas"></div>
 <div class="pl-leg" data-pl="leg" role="list" aria-label="Multiplicadores por casilla"></div>
 <p class="cg-hint pl-info" data-pl="info"></p>
</div></div>`;
  const q = (k) => root.querySelector(`[data-pl=${k}]`);
  const cv = q("cv"), ctx = cv.getContext("2d"), msg = q("msg"), dropB = q("drop"), autoB = q("auto"), turboB = q("turbo"), hist = q("hist");
  let rows = 12, risk = "medio", turbo = false, auto = false, alive = true, raf = 0, last = 0, autoT = 0;
  let balls = [], flashes = [], floats = [], results = [], g;
  const bet = betBox(q("bet"), { min: 20, onChange: () => paint() });

  function geom() {
    W = Math.max(280, Math.min(720, Math.round(cv.clientWidth || 420)));
    const gx = W / (rows + 2), gy = gx * 0.85, top = 18, sh = gy * 0.95;
    g = { gx, gy, top, sh, pr: Math.max(2, gx * 0.1), br: Math.max(3, gx * 0.22), H: Math.ceil(top + rows * gy + sh + 8), sy: top + (rows - 1) * gy + gy * 0.7 };
    const dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = g.H * dpr; cv.style.aspectRatio = W + " / " + g.H; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cv.setAttribute("aria-label", `Tablero de Plinko, ${rows} filas, riesgo ${risk}`);
  }
  const px = (k, r) => W / 2 + (k - r / 2) * g.gx;   // x de la clavija k de la fila r (o de la casilla k si r = rows)

  function draw() {
    ctx.clearRect(0, 0, W, g.H);
    ctx.fillStyle = "rgba(255,255,255,.7)";
    for (let r = 0; r < rows; r++) for (let k = 0; k <= r; k++) { ctx.beginPath(); ctx.arc(px(k, r), g.top + r * g.gy, g.pr, 0, 7); ctx.fill(); }
    const m = MULTS[risk][rows], sw = g.gx - 2, fs = Math.max(W < 500 ? 11 : 13, Math.min(20, sw * 0.5));
    ctx.font = `800 ${fs}px system-ui,sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    m.forEach((v, k) => {
      const x = px(k, rows) - sw / 2, y = g.sy - g.sh * 0.3;
      ctx.fillStyle = col(v); ctx.beginPath(); ctx.roundRect(x, y, sw, g.sh, 4); ctx.fill();
      const f = flashes.find((o) => o.k === k);
      if (f) { ctx.fillStyle = `rgba(255,255,255,${0.7 * (1 - f.t / 700)})`; ctx.fill(); }
      ctx.lineJoin = "round"; ctx.lineWidth = 3; ctx.strokeStyle = "rgba(0,0,0,.75)"; ctx.strokeText(lab(v), x + sw / 2, y + g.sh / 2 + 1);
      ctx.fillStyle = "#fff"; ctx.fillText(lab(v), x + sw / 2, y + g.sh / 2 + 1);
    });
    ctx.fillStyle = "#f2c94c"; ctx.strokeStyle = "#7a5b00"; ctx.lineWidth = 1;
    for (const b of balls) { const [x, y] = pos(b); ctx.beginPath(); ctx.arc(x, y, g.br, 0, 7); ctx.fill(); ctx.stroke(); }
    ctx.font = `800 ${Math.max(14, g.gx * 0.5)}px system-ui,sans-serif`; ctx.lineWidth = 3; ctx.strokeStyle = "rgba(0,0,0,.7)";
    for (const f of floats) { const a = 1 - f.t / 1100; ctx.globalAlpha = a; ctx.strokeText(f.s, f.x, f.y - f.t * 0.035); ctx.fillStyle = "#7dffb0"; ctx.fillText(f.s, f.x, f.y - f.t * 0.035); }
    ctx.globalAlpha = 1;
  }

  // puntos de la trayectoria: salida, clavija de cada fila y casilla; segmento j va de pts[j] a pts[j+1]
  function plan(res) {
    const pts = [[W / 2, g.top - g.gy - g.pr - g.br]];
    let k = 0;
    for (let r = 0; r < rows; r++) { pts.push([px(k, r), g.top + r * g.gy - g.pr - g.br]); k += res.path[r]; }
    pts.push([px(res.slot, rows), g.sy]);
    return pts;
  }
  function pos(b) {
    const T = turbo ? 70 : 150, j = Math.min(rows, Math.floor(b.t / T)), u = Math.min(1, b.t / T - j), [xa, ya] = b.pts[j], [xb, yb] = b.pts[j + 1];
    const last = j === rows;
    return [xa + (xb - xa) * u + (last ? 0 : b.jit[j] * Math.sin(Math.PI * u)), ya + (yb - ya) * u - (j ? g.gy * 0.4 * 4 * u * (1 - u) : 0)];
  }

  function settle(b) {
    if (b.done) return;
    b.done = true;
    const pay = payout(b.bet, b.mult);
    if (pay) addCoins(pay);   // la apuesta ya se cobró al soltar
    results = [{ m: b.mult }, ...results].slice(0, 10); hist.textContent = "";
    for (const r of results) { const s = mk("span", "pl-h", "×" + fmt(r.m)); s.style.background = col(r.m); s.setAttribute("role", "listitem"); hist.appendChild(s); }
    flashes.push({ k: b.slot, t: 0 }); floats.push({ x: px(b.slot, rows), y: g.sy - g.sh * 0.5, s: "+" + pay, t: 0 });
    msg.className = "cg-msg " + (pay > b.bet ? "win" : "lose");
    msg.textContent = `Bola: ×${fmt(b.mult)} → ${pay} monedas (${pay >= b.bet ? "+" : "−"}${Math.abs(pay - b.bet)}).`;
    msg.classList.remove("sr-only");
    b.mult >= 10 ? sfx.win(b.mult >= BIG) : b.mult >= 1 ? sfx.coin(2) : sfx.thud();
    if (b.mult >= BIG && auto) setAuto(false);
  }
  const flush = () => { for (const b of balls) settle(b); balls = []; };

  function frame(ts) {
    raf = 0; if (!alive) return;
    const dt = Math.min(50, ts - (last || ts)); last = ts;
    const T = turbo ? 70 : 150;
    for (const b of balls) { const j0 = Math.floor(b.t / T); b.t += dt; if (j0 < rows && Math.floor(b.t / T) > j0) sfx.tick(1500 + Math.random() * 600); if (b.t >= (rows + 1) * T) settle(b); }
    const n = balls.length; balls = balls.filter((b) => !b.done);
    flashes.forEach((f) => (f.t += dt)); floats.forEach((f) => (f.t += dt));
    flashes = flashes.filter((f) => f.t < 700); floats = floats.filter((f) => f.t < 1100);
    draw();
    if (n !== balls.length) paint();
    if (balls.length || flashes.length || floats.length) { raf = requestAnimationFrame(frame); } else last = 0;
  }
  const kick = () => { if (!raf && alive) raf = requestAnimationFrame(frame); };

  function drop() {
    if (!alive || balls.length >= MAXB) return false;
    const b = bet.get();
    if (!spend(b)) { msg.className = "cg-msg"; msg.textContent = "No tienes monedas suficientes para esa apuesta."; return false; }
    const res = rollPlinko({ rows, risk }), ball = { ...res, bet: b, t: 0, done: false, pts: plan(res), jit: Array.from({ length: rows }, () => (Math.random() - 0.5) * g.gx * 0.25) };
    sfx.click();
    if (reduced()) { settle(ball); draw(); setTimeout(() => alive && (flashes = [], floats = [], draw()), 700); }
    else { balls.push(ball); kick(); }
    paint();
    return true;
  }

  function setAuto(on) {
    auto = on; clearTimeout(autoT); autoB.setAttribute("aria-pressed", String(on)); autoB.textContent = on ? "Parar" : "Auto";
    const tick = () => { if (!auto || !alive) return; if (balls.length < MAXB && !drop()) { setAuto(false); return; } autoT = setTimeout(tick, AUTO_MS); };
    if (on) tick();
    paint();
  }

  function paint() {
    const b = bet.get(), busy = balls.length > 0 || auto, mm = Math.max(...MULTS[risk][rows]);
    dropB.disabled = balls.length >= MAXB || getBalance() < b; autoB.disabled = !auto && getBalance() < b;
    q("risks").querySelectorAll("button").forEach((x) => (x.disabled = busy));
    q("rows").querySelectorAll("button").forEach((x) => (x.disabled = busy));
    const pr = probs(rows), lg = q("leg");
    if (lg.dataset.k !== risk + rows) {
      lg.dataset.k = risk + rows; lg.textContent = "";
      MULTS[risk][rows].forEach((v, k) => {
        const c = mk("span", "pl-lg", ""); c.setAttribute("role", "listitem"); c.style.background = col(v);
        c.append(mk("b", "", "×" + fmt(v)), mk("small", "", fmt(+(pr[k] * 100).toFixed(pr[k] < 0.01 ? 3 : 2)) + " %"));
        lg.appendChild(c);
      });
    }
    q("info").textContent = `RTP ${fmt((rtp(rows, risk) * 100).toFixed(2))} % · Pago máximo ×${fmt(mm)} (${payout(b, mm)} monedas con esta apuesta)`;
  }
  function opts(host, list, label, get, set) {
    list.forEach((v) => {
      const x = mk("button", "cg-btn", label(v)); x.type = "button"; x.dataset.v = v;
      x.setAttribute("aria-pressed", String(get() === v));
      x.onclick = () => { set(v); host.querySelectorAll("button").forEach((y) => y.setAttribute("aria-pressed", String(y === x))); sfx.click(); flashes = []; floats = []; geom(); draw(); paint(); };
      host.appendChild(x);
    });
  }
  opts(q("risks"), RISKS, (v) => "Riesgo " + v, () => risk, (v) => (risk = v));
  opts(q("rows"), ROWS_OPTS, (v) => v + " filas", () => rows, (v) => (rows = v));
  dropB.onclick = () => drop();
  autoB.onclick = () => setAuto(!auto);
  turboB.onclick = () => { turbo = !turbo; turboB.setAttribute("aria-pressed", String(turbo)); balls.forEach((b) => (b.t = 0 + b.t * (turbo ? 70 / 150 : 150 / 70))); };
  const unsub = onBalance(paint);
  addEventListener("pagehide", flush);
  geom(); draw(); paint();
  let rw = W;
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => { if (alive && Math.round(cv.clientWidth) !== rw && cv.clientWidth) { geom(); rw = W; draw(); } }) : null;
  ro?.observe(cv);
  return {
    stop() {
      if (!alive) return;
      alive = false; cancelAnimationFrame(raf); clearTimeout(autoT); removeEventListener("pagehide", flush); unsub();
      flush(); ro?.disconnect();
    },
  };
}

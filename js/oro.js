import { S, esc } from "./core.js";
import { parseGold, pushPoint, sanitize, change, minsAgo, perGram, perKg, inRange } from "./oro-logic.js?v=2";

const URL = "https://api.gold-api.com/price/XAU/EUR", KEY = "pz-oro-eur", EVERY = 30000, MIN_GAP = 15000;
const st = { buf: [], err: null, errAt: 0, loading: false, last: 0, timer: 0, el: null, hooked: false, first: 0, range: 0, w: 0 };
const RANGES = [[900000, "15 min"], [3600000, "1 h"], [0, "Todo"]];
const nf = (x, d = 2) => Number(x).toLocaleString("es", { minimumFractionDigits: d, maximumFractionDigits: d });

try { st.buf = sanitize(JSON.parse(localStorage.getItem(KEY))); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st.buf)); } catch (e) {} };
const panel = () => document.getElementById("panel-mercado");
const live = () => !document.hidden && !!S.user && !!panel()?.classList.contains("active") && st.el?.isConnected;

export function stopOro() { const was = st.timer; clearInterval(st.timer); st.timer = 0; if (was) draw(); }
function startOro() {
  if (st.timer || !live()) return;
  st.timer = setInterval(() => { if (!live()) return stopOro(); load(); }, EVERY);
}

async function load() {
  if (st.loading || Date.now() - st.last < MIN_GAP) return;
  st.loading = true; st.last = Date.now(); draw();
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), 8000);
  try {
    const r = await fetch(URL, { signal: ac.signal, cache: "no-store" });
    if (!r.ok) throw new Error("http");
    const pt = parseGold(await r.json());
    if (!pt) throw new Error("bad");
    st.buf = pushPoint(st.buf, pt.t > (st.buf.at(-1)?.t ?? 0) ? pt : { t: Date.now(), p: pt.p }); save(); st.err = null;
  } catch (e) { st.err = e.name === "AbortError" ? "tiempo agotado" : "sin conexión o datos no válidos"; st.errAt = Date.now(); }
  clearTimeout(to); st.loading = false; draw();
}

const hm = (t, s) => new Date(t).toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit", ...(s ? { second: "2-digit" } : {}) });

// Gráfico SVG a tamaño real (W px) para que el texto no se deforme; devuelve html + escalas para el crosshair
function chart(b, W) {
  const H = 210, L = 58, B = 26, T = 12, R = 14;
  const ps = b.map((x) => x.p); let lo = Math.min(...ps), hi = Math.max(...ps);
  const pad = Math.max((hi - lo) * 0.12, 0.5); lo -= pad; hi += pad;
  const t0 = b[0].t, dt = Math.max(1, b.at(-1).t - t0), last = b.at(-1);
  const X = (t) => (b.length > 1 ? L + ((t - t0) / dt) * (W - L - R) : (L + W - R) / 2), Y = (p) => T + (1 - (p - lo) / (hi - lo)) * (H - T - B);
  const d = hi - lo >= 12 ? 0 : 2, ticks = [0, 1, 2, 3].map((i) => lo + ((hi - lo) * i) / 3);
  const line = b.map((x) => `${X(x.t).toFixed(1)},${Y(x.p).toFixed(1)}`).join(" "), yl = Y(last.p).toFixed(1), xl = X(last.t).toFixed(1);
  const xt = b.length > 1 ? [[L, t0, "start"], [(L + W - R) / 2, t0 + dt / 2, "middle"], [W - R, last.t, "end"]] : [[(L + W - R) / 2, t0, "middle"]];
  const html = `<svg class="oro-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico del precio del oro, ${b.length} puntos, de ${nf(Math.min(...ps))} a ${nf(Math.max(...ps))} euros por onza">
    <defs><linearGradient id="oroG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="oro-s1"/><stop offset="1" class="oro-s2"/></linearGradient></defs>
    ${ticks.map((v) => `<line class="oro-grid" x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text class="oro-tx" x="${L - 8}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${nf(v, d)} €</text>`).join("")}
    ${xt.map(([x, t, a]) => `<text class="oro-tx" x="${x}" y="${H - 6}" text-anchor="${a}">${hm(t)}</text>`).join("")}
    <line class="oro-cur" x1="${L}" x2="${W - R}" y1="${yl}" y2="${yl}"/>
    ${b.length > 1 ? `<polygon class="oro-area" points="${X(t0).toFixed(1)},${H - B} ${line} ${xl},${H - B}"/><polyline class="oro-line" points="${line}"/>` : ""}
    <line class="oro-xh" y1="${T}" y2="${H - B}" hidden/><circle class="oro-hov" r="5" hidden/>
    <circle class="oro-halo" cx="${xl}" cy="${yl}" r="9"/><circle class="oro-end" cx="${xl}" cy="${yl}" r="4.5"/></svg>`;
  return { html, X, Y, t0, dt, L, R, W };
}

function draw() {
  const el = st.el; if (!el?.isConnected) return;
  const all = st.buf, b = inRange(all, RANGES[st.range][0]), c = change(b), last = all.at(-1);
  const W = (st.w = Math.max(260, Math.round(el.clientWidth - 32))), g = last && chart(b, W);
  const pill = st.err ? ["err", "sin conexión"] : st.timer ? ["live", "en vivo"] : ["off", "pausado"];
  const dir = c.dir > 0 ? "up" : c.dir < 0 ? "down" : "", arrow = c.dir > 0 ? "▲" : c.dir < 0 ? "▼" : "•", sg = c.dir > 0 ? "+" : c.dir < 0 ? "−" : "";
  let main;
  if (!last) main = st.err ? "" : `<div class="oro-skel" aria-hidden="true"><i></i><i></i><i></i></div><span class="visually-hidden">Cargando precio del oro…</span>`;
  else main = `<div class="oro-price"><b>${nf(last.p)} €</b><small>/ onza troy</small></div>
    <div class="oro-chg ${dir}">${arrow} ${sg}${nf(Math.abs(c.abs))} € <span>(${sg}${nf(Math.abs(c.pct))} %)</span> <small class="muted">en ${esc(RANGES[st.range][1] === "Todo" ? "el histórico guardado" : RANGES[st.range][1])}</small></div>
    <div class="oro-stats"><div><small>€ / gramo</small><b>${nf(perGram(last.p))} €</b></div><div><small>€ / kilo</small><b>${nf(perKg(last.p), 0)} €</b></div><div><small>Actualizado (API)</small><b>${hm(last.t, 1)}</b></div></div>
    <div class="oro-ranges" role="group" aria-label="Rango del gráfico">${RANGES.map(([, l], i) => `<button type="button" data-oro-range="${i}" aria-pressed="${i === st.range}">${l}</button>`).join("")}<span class="muted">${b.length} ${b.length === 1 ? "punto" : "puntos"}</span></div>
    <div class="oro-plot">${g.html}<div class="oro-tip" role="status" hidden></div></div>`;
  el.innerHTML = `<div class="oro-head"><span class="oro-ico" aria-hidden="true">Au</span><h3>Oro <span>XAU/EUR</span></h3><span class="oro-pill ${pill[0]}">${pill[1]}</span></div>${main}
    ${st.err ? `<p class="oro-err" role="alert">No se pudo actualizar (${esc(st.err)}). ${last ? esc(`Dato de hace ${minsAgo(last.t)} min.`) : ""} <button type="button" class="btn ghost" data-oro-retry>Reintentar</button></p>` : ""}
    <p class="oro-foot muted">Precio spot de mercado de gold-api.com (no es el fixing oficial LBMA, que no es gratuito). Orientativo; no es consejo financiero.</p>`;
  el.setAttribute("aria-busy", String(st.loading));
  const svg = el.querySelector(".oro-svg");
  if (svg) {
    const tip = el.querySelector(".oro-tip"), dot = svg.querySelector(".oro-hov"), xh = svg.querySelector(".oro-xh");
    const move = (e) => {
      const r = svg.getBoundingClientRect(), x = e.clientX - r.left, want = g.t0 + ((x - g.L) / (W - g.L - g.R)) * g.dt;
      const q = b.reduce((m, p) => (Math.abs(p.t - want) < Math.abs(m.t - want) ? p : m)), px = g.X(q.t);
      dot.setAttribute("cx", px); dot.setAttribute("cy", g.Y(q.p)); dot.hidden = false;
      xh.setAttribute("x1", px); xh.setAttribute("x2", px); xh.hidden = false;
      tip.innerHTML = `<b>${nf(q.p)} €</b> · ${hm(q.t, 1)}`; tip.hidden = false;
      tip.style.left = `${Math.min(W - 70, Math.max(70, px))}px`;
    };
    svg.onpointermove = svg.onpointerdown = move;
    svg.onpointerleave = () => { tip.hidden = true; dot.hidden = true; xh.hidden = true; };
  }
}

// Monta la tarjeta en `el` (se puede llamar en cada render: sin intervalos ni listeners duplicados)
export function mountOro(el) {
  if (!el) return;
  st.el = el;
  el.className = "oro-card";
  el.onclick = (e) => {
    const r = e.target.closest("[data-oro-range]");
    if (r) { st.range = +r.dataset.oroRange; draw(); } else if (e.target.closest("[data-oro-retry]")) load();
  };
  if (window.ResizeObserver) { st.ro ??= new ResizeObserver(() => { if (st.el && Math.abs(st.el.clientWidth - 32 - st.w) > 8) draw(); }); st.ro.disconnect(); st.ro.observe(el); }
  if (!st.hooked) {   // una sola vez: pausa con la pestaña oculta y para al salir del panel de Mercado
    st.hooked = true;
    document.addEventListener("visibilitychange", () => (document.hidden ? stopOro() : (startOro(), live() && load())));
    const p = panel();
    if (p) new MutationObserver(() => { if (!p.classList.contains("active")) stopOro(); }).observe(p, { attributes: true, attributeFilter: ["class"] });
  }
  startOro(); draw(); load();
}

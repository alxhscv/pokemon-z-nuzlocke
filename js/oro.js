import { S, esc } from "./core.js";
import { parseGold, pushPoint, sanitize, change, minsAgo, perGram, perKg, RANGES, HIST_TTL, parseHist, downsample, sliceRange, withLive, fmtAxis, fmtTip } from "./oro-logic.js?v=3";

const URL = "https://api.gold-api.com/price/XAU/EUR", HURL = "https://api.coingecko.com/api/v3/coins/pax-gold/market_chart?vs_currency=eur&days=";
const KEY = "pz-oro-eur", HKEY = "pz-oro-hist-", EVERY = 30000, MIN_GAP = 15000;
// h[id] = { pts, at, err, loading, retryAt }: histórico en memoria por rango
const st = { buf: [], err: null, loading: false, last: 0, timer: 0, el: null, hooked: false, range: 0, w: 0, h: {} };
const nf = (x, d = 2) => Number(x).toLocaleString("es", { minimumFractionDigits: d, maximumFractionDigits: d });

try { st.buf = sanitize(JSON.parse(localStorage.getItem(KEY))); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st.buf)); } catch (e) {} };
const panel = () => document.getElementById("panel-mercado");
const live = () => !document.hidden && !!S.user && !!panel()?.classList.contains("active") && st.el?.isConnected;
const hs = (id) => (st.h[id] ??= { pts: null, at: 0, err: null, loading: false, retryAt: 0 });

export function stopOro() { const was = st.timer; clearInterval(st.timer); st.timer = 0; if (was) draw(); }
function startOro() {
  if (st.timer || !live()) return;
  st.timer = setInterval(() => { if (!live()) return stopOro(); load(); loadHist(); }, EVERY);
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
  } catch (e) { st.err = e.name === "AbortError" ? "tiempo agotado" : "sin conexión o datos no válidos"; }
  clearTimeout(to); st.loading = false; draw();
}

// Histórico del rango activo: caché 5 min (memoria + localStorage), nunca más de 1 llamada por rango cada 5 min
async function loadHist() {
  const R = RANGES[st.range]; if (!R.days) return;
  const h = hs(R.id), now = Date.now();
  if (!h.pts) try { const c = JSON.parse(localStorage.getItem(HKEY + R.id)); const p = parseHist({ prices: c?.pts?.map((x) => [x.t, x.p]) }); if (p && c.at <= now) { h.pts = p; h.at = c.at; } } catch (e) {}
  if (h.loading || (h.pts && now - h.at < HIST_TTL) || now < h.retryAt) return;
  h.loading = true; h.err = null; draw();
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), 8000);
  try {
    const r = await fetch(HURL + R.days, { signal: ac.signal });
    if (r.status === 429) throw new Error("429");
    if (!r.ok) throw new Error("http");
    const p = parseHist(await r.json());
    if (!p) throw new Error("bad");
    h.pts = downsample(sliceRange(p, R.ms)); h.at = Date.now(); h.retryAt = 0;
    try { localStorage.setItem(HKEY + R.id, JSON.stringify({ at: h.at, pts: h.pts })); } catch (e) {}
  } catch (e) {
    h.retryAt = Date.now() + (e.message === "429" ? 60000 : 30000);   // reintento automático con el temporizador
    h.err = e.name === "AbortError" ? "tiempo agotado" : e.message === "429" ? "límite de peticiones de CoinGecko, reintento en 1 min" : "sin conexión o datos no válidos";
  }
  clearTimeout(to); h.loading = false; draw();
}

const stamp = (b) => (b.length ? new Date(b.at(-1).t).toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "");

// Gráfico SVG a tamaño real (W px) para que el texto no se deforme; devuelve html + escalas para el crosshair
function chart(b, W, id, dir) {
  const H = 250, L = 58, B = 26, T = 12, R = 14, open = b[0].p;
  const ps = b.map((x) => x.p); let lo = Math.min(...ps, open), hi = Math.max(...ps, open);
  const pad = Math.max((hi - lo) * 0.12, 0.5); lo -= pad; hi += pad;
  const t0 = b[0].t, dt = Math.max(1, b.at(-1).t - t0), last = b.at(-1);
  const X = (t) => (b.length > 1 ? L + ((t - t0) / dt) * (W - L - R) : (L + W - R) / 2), Y = (p) => T + (1 - (p - lo) / (hi - lo)) * (H - T - B);
  const d = hi - lo >= 12 ? 0 : 2, ticks = [0, 1, 2, 3].map((i) => lo + ((hi - lo) * i) / 3);
  const line = b.map((x) => `${X(x.t).toFixed(1)},${Y(x.p).toFixed(1)}`).join(" "), yl = Y(last.p).toFixed(1), xl = X(last.t).toFixed(1), yo = Y(open).toFixed(1);
  const n = W < 420 ? 3 : 5, xt = b.length > 1 ? Array.from({ length: n }, (_, i) => [L + ((W - L - R) * i) / (n - 1), t0 + (dt * i) / (n - 1), i ? (i === n - 1 ? "end" : "middle") : "start"]) : [[(L + W - R) / 2, t0, "middle"]];
  const html = `<svg class="oro-svg ${dir > 0 ? "up" : dir < 0 ? "down" : ""}" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico del precio del oro (${esc(id)}), ${b.length} puntos, de ${nf(Math.min(...ps))} a ${nf(Math.max(...ps))} euros por onza">
    <defs><linearGradient id="oroG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="oro-s1"/><stop offset="1" class="oro-s2"/></linearGradient></defs>
    ${ticks.map((v) => `<line class="oro-grid" x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text class="oro-tx" x="${L - 8}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${nf(v, d)} €</text>`).join("")}
    ${xt.map(([x, t, a]) => `<text class="oro-tx" x="${x.toFixed(1)}" y="${H - 6}" text-anchor="${a}">${esc(fmtAxis(t, id))}</text>`).join("")}
    <line class="oro-open" x1="${L}" x2="${W - R}" y1="${yo}" y2="${yo}"/>
    ${b.length > 1 ? `<polygon class="oro-area" points="${X(t0).toFixed(1)},${H - B} ${line} ${xl},${H - B}"/><polyline class="oro-line" points="${line}"/>` : ""}
    <line class="oro-xh" y1="${T}" y2="${H - B}" hidden/><circle class="oro-hov" r="5" hidden/>
    <circle class="oro-halo" cx="${xl}" cy="${yl}" r="9"/><circle class="oro-end" cx="${xl}" cy="${yl}" r="4.5"/></svg>`;
  return { html, X, Y, t0, dt, L, R, W };
}

function draw() {
  const el = st.el; if (!el?.isConnected) return;
  const R = RANGES[st.range], h = hs(R.id), lastLive = st.buf.at(-1);
  // serie del rango: histórico + último spot; «En vivo» = buffer de la sesión
  const b = R.days ? (h.pts ? withLive(h.pts, lastLive) : []) : st.buf, last = lastLive || b.at(-1);
  const c = change(b), W = (st.w = Math.max(260, Math.round(el.clientWidth - 32))), g = b.length ? chart(b, W, R.id, c.dir) : null;
  const pill = st.err ? ["err", "sin conexión"] : st.timer ? ["live", "en vivo"] : ["off", "pausado"];
  const dir = c.dir > 0 ? "up" : c.dir < 0 ? "down" : "", arrow = c.dir > 0 ? "▲" : c.dir < 0 ? "▼" : "•", sg = c.dir > 0 ? "+" : c.dir < 0 ? "−" : "";
  const skel = `<div class="oro-skel" aria-hidden="true"><i></i><i></i><i></i></div><span class="visually-hidden">Cargando precio del oro…</span>`;
  const plot = g ? `<div class="oro-plot${h.loading ? " busy" : ""}">${g.html}<div class="oro-tip" role="status" hidden></div></div>`
    : h.err ? "" : `<div class="oro-skel plot" aria-hidden="true"><i></i></div>`;
  let main;
  if (!last) main = st.err ? "" : skel;
  else main = `<div class="oro-price"><b>${nf(last.p)} €</b><small>/ onza troy</small></div>
    <div class="oro-chg ${dir}">${b.length > 1 ? `${arrow} ${sg}${nf(Math.abs(c.abs))} € <span>(${sg}${nf(Math.abs(c.pct))} %)</span> <small class="muted">${esc(R.name)}</small>` : `<small class="muted">${esc(R.name)}</small>`}</div>
    <div class="oro-stats"><div><small>€ / gramo</small><b>${nf(perGram(last.p))} €</b></div><div><small>€ / kilo</small><b>${nf(perKg(last.p), 0)} €</b></div><div><small>Actualizado (API)</small><b>${stamp(st.buf.length ? st.buf : b)}</b></div></div>`;
  const ranges = `<div class="oro-ranges" role="group" aria-label="Rango del gráfico">${RANGES.map((r, i) => `<button type="button" data-oro-range="${i}" aria-pressed="${i === st.range}">${esc(r.label)}</button>`).join("")}<span class="muted">${b.length} ${b.length === 1 ? "punto" : "puntos"}</span></div>`;
  const errs = [st.err && `precio actual: ${st.err}`, R.days && h.err && `histórico: ${h.err}`].filter(Boolean).join("; ");
  el.innerHTML = `<div class="oro-head"><span class="oro-ico" aria-hidden="true">Au</span><h3>Oro <span>XAU/EUR</span></h3><span class="oro-pill ${pill[0]}">${pill[1]}</span></div>${main}${ranges}${plot}
    ${errs ? `<p class="oro-err" role="alert">No se pudo actualizar (${esc(errs)}). ${lastLive ? esc(`Dato de hace ${minsAgo(lastLive.t)} min.`) : ""} <button type="button" class="btn ghost" data-oro-retry>Reintentar</button></p>` : ""}
    <p class="oro-foot muted">Precio actual: spot gold-api.com. Histórico: PAX Gold (CoinGecko), referencia 1:1 al oro; orientativo, no es el fixing LBMA ni consejo financiero.</p>`;
  el.setAttribute("aria-busy", String(st.loading || h.loading));
  const svg = el.querySelector(".oro-svg");
  if (svg) {
    const tip = el.querySelector(".oro-tip"), dot = svg.querySelector(".oro-hov"), xh = svg.querySelector(".oro-xh");
    const move = (e) => {
      const r = svg.getBoundingClientRect(), x = e.clientX - r.left, want = g.t0 + ((x - g.L) / (W - g.L - g.R)) * g.dt;
      const q = b.reduce((m, p) => (Math.abs(p.t - want) < Math.abs(m.t - want) ? p : m)), px = g.X(q.t);
      dot.setAttribute("cx", px); dot.setAttribute("cy", g.Y(q.p)); dot.hidden = false;
      xh.setAttribute("x1", px); xh.setAttribute("x2", px); xh.hidden = false;
      tip.textContent = ""; const bo = document.createElement("b"); bo.textContent = `${nf(q.p)} €`; tip.append(bo, ` · ${fmtTip(q.t, R.id)}`); tip.hidden = false;
      tip.style.left = `${Math.min(W - 80, Math.max(80, px))}px`;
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
    if (r) { st.range = +r.dataset.oroRange; draw(); loadHist(); }
    else if (e.target.closest("[data-oro-retry]")) { const h = hs(RANGES[st.range].id); h.retryAt = 0; load(); loadHist(); }
  };
  if (window.ResizeObserver) { st.ro ??= new ResizeObserver(() => { if (st.el && Math.abs(st.el.clientWidth - 32 - st.w) > 8) draw(); }); st.ro.disconnect(); st.ro.observe(el); }
  if (!st.hooked) {   // una sola vez: pausa con la pestaña oculta y para al salir del panel de Mercado
    st.hooked = true;
    document.addEventListener("visibilitychange", () => (document.hidden ? stopOro() : (startOro(), live() && (load(), loadHist()))));
    const p = panel();
    if (p) new MutationObserver(() => { if (!p.classList.contains("active")) stopOro(); }).observe(p, { attributes: true, attributeFilter: ["class"] });
  }
  startOro(); draw(); load(); loadHist();
}

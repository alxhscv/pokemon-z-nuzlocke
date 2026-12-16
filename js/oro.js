import { S, esc } from "./core.js";
import { parseGold, pushPoint, sanitize, change, minsAgo } from "./oro-logic.js";

const URL = "https://api.gold-api.com/price/XAU", KEY = "pz-oro", EVERY = 30000, MIN_GAP = 15000;
const st = { buf: [], err: null, errAt: 0, loading: false, last: 0, timer: 0, el: null, hooked: false, first: 0 };
const nf = (x, d = 2) => Number(x).toLocaleString("es", { minimumFractionDigits: d, maximumFractionDigits: d });

try { st.buf = sanitize(JSON.parse(localStorage.getItem(KEY))); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st.buf)); } catch (e) {} };
const panel = () => document.getElementById("panel-mercado");
const live = () => !document.hidden && !!S.user && !!panel()?.classList.contains("active") && st.el?.isConnected;

export function stopOro() { clearInterval(st.timer); st.timer = 0; }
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

function chart(b) {
  const W = 600, H = 200, L = 52, B = 22, T = 10, R = 12;
  const ps = b.map((x) => x.p); let lo = Math.min(...ps), hi = Math.max(...ps);
  if (hi - lo < 0.5) { lo -= 0.5; hi += 0.5; }
  const t0 = b[0].t, dt = Math.max(1, b.at(-1).t - t0);
  const X = (t) => L + ((t - t0) / dt) * (W - L - R), Y = (p) => T + (1 - (p - lo) / (hi - lo)) * (H - T - B);
  const pts = b.map((x) => `${X(x.t).toFixed(1)},${Y(x.p).toFixed(1)}`), last = b.at(-1);
  const hm = (t) => new Date(t).toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" });
  return `<svg class="oro-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico del precio del oro, ${b.length} puntos, de ${nf(lo)} a ${nf(hi)} dólares">
    <line class="oro-ax" x1="${L}" y1="${T}" x2="${L}" y2="${H - B}"/><line class="oro-ax" x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}"/>
    <text class="oro-tx" x="${L - 6}" y="${T + 4}" text-anchor="end">${nf(hi, 0)}</text><text class="oro-tx" x="${L - 6}" y="${H - B}" text-anchor="end">${nf(lo, 0)}</text>
    <text class="oro-tx" x="${L}" y="${H - 6}">${hm(t0)}</text><text class="oro-tx" x="${W - R}" y="${H - 6}" text-anchor="end">${hm(last.t)}</text>
    ${b.length > 1 ? `<polyline class="oro-line" points="${pts.join(" ")}"/>` : ""}
    <circle class="oro-end" cx="${X(last.t).toFixed(1)}" cy="${Y(last.p).toFixed(1)}" r="5"/>
    <circle class="oro-hov" r="5" hidden/></svg>`;
}

function draw() {
  const el = st.el; if (!el?.isConnected) return;
  const b = st.buf, c = change(b), last = b.at(-1);
  const stale = st.err && last ? `Dato de hace ${minsAgo(last.t)} min.` : "";
  let main;
  if (!last) main = st.err ? "" : `<div class="oro-skel" aria-hidden="true"></div><span class="visually-hidden">Cargando precio del oro…</span>`;
  else main = `<div class="oro-price"><b>${nf(last.p)}</b> <small>USD/oz</small> <span class="oro-chg ${c.dir > 0 ? "up" : c.dir < 0 ? "down" : ""}">${c.dir > 0 ? "▲" : c.dir < 0 ? "▼" : "•"} ${nf(Math.abs(c.abs))} (${nf(Math.abs(c.pct))}%)</span></div>
    <small class="muted">Variación desde el primer punto guardado · ${b.length} ${b.length === 1 ? "punto" : "puntos"}</small>
    <div class="oro-plot">${chart(b)}<div class="oro-tip" role="status" hidden></div></div>`;
  el.innerHTML = `<h3>Oro (XAU/USD)</h3>${main}
    ${st.err ? `<p class="oro-err" role="alert">No se pudo actualizar (${esc(st.err)}). ${esc(stale)} <button type="button" class="btn ghost" data-oro-retry>Reintentar</button></p>` : ""}
    <p class="oro-foot muted">Datos: gold-api.com, orientativos. No es consejo financiero.</p>`;
  el.setAttribute("aria-busy", String(st.loading));
  const svg = el.querySelector(".oro-svg");
  if (svg) {
    const tip = el.querySelector(".oro-tip"), dot = svg.querySelector(".oro-hov");
    const move = (e) => {
      const r = svg.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * 600;
      const t0 = b[0].t, dt = Math.max(1, last.t - t0), want = t0 + ((x - 52) / (600 - 64)) * dt;
      const q = b.reduce((m, p) => (Math.abs(p.t - want) < Math.abs(m.t - want) ? p : m));
      const px = 52 + ((q.t - t0) / dt) * (600 - 64), ps = b.map((z) => z.p), lo = Math.min(...ps) - (Math.max(...ps) - Math.min(...ps) < 0.5 ? 0.5 : 0), hi = Math.max(...ps) + (Math.max(...ps) - Math.min(...ps) < 0.5 ? 0.5 : 0);
      dot.setAttribute("cx", px); dot.setAttribute("cy", 10 + (1 - (q.p - lo) / (hi - lo)) * 168); dot.hidden = false;
      tip.textContent = `${nf(q.p)} USD · ${new Date(q.t).toLocaleTimeString("es")}`; tip.hidden = false;
      tip.style.left = `${Math.min(80, Math.max(20, (px / 600) * 100))}%`;
    };
    svg.onpointermove = svg.onpointerdown = move;
    svg.onpointerleave = () => { tip.hidden = true; dot.hidden = true; };
  }
}

// Monta la tarjeta en `el` (se puede llamar en cada render: sin intervalos ni listeners duplicados)
export function mountOro(el) {
  if (!el) return;
  st.el = el;
  el.className = "oro-card";
  el.onclick = (e) => { if (e.target.closest("[data-oro-retry]")) load(); };
  if (!st.hooked) {   // una sola vez: pausa con la pestaña oculta y para al salir del panel de Mercado
    st.hooked = true;
    document.addEventListener("visibilitychange", () => (document.hidden ? stopOro() : (startOro(), live() && load())));
    const p = panel();
    if (p) new MutationObserver(() => { if (!p.classList.contains("active")) stopOro(); }).observe(p, { attributes: true, attributeFilter: ["class"] });
  }
  draw(); startOro(); load();
}

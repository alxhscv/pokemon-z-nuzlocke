// Lógica pura del gráfico del oro (sin DOM ni imports).
export const MAX_POINTS = 200;

// respuesta de gold-api.com → {t, p} o null si es inválida
export function parseGold(j, now = Date.now()) {
  const p = Number(j?.price);
  if (!j || typeof j !== "object" || !Number.isFinite(p) || p <= 0 || p > 1e6) return null;
  const u = Date.parse(j.updatedAt);
  return { t: Number.isFinite(u) && u <= now + 6e4 ? u : now, p };
}

// añade un punto respetando el límite; ignora puntos con el mismo t o anteriores al último
export function pushPoint(buf, pt, max = MAX_POINTS) {
  const out = Array.isArray(buf) ? buf.slice() : [];
  const last = out[out.length - 1];
  if (pt && (!last || pt.t > last.t)) out.push(pt);
  return out.length > max ? out.slice(out.length - max) : out;
}

// restaura de localStorage descartando basura
export function sanitize(arr, max = MAX_POINTS) {
  if (!Array.isArray(arr)) return [];
  const ok = arr.filter((x) => x && Number.isFinite(x.t) && Number.isFinite(x.p) && x.p > 0).sort((a, b) => a.t - b.t);
  return ok.slice(-max);
}

// variación respecto al primer punto
export function change(buf) {
  if (!buf || buf.length < 2) return { abs: 0, pct: 0, dir: 0 };
  const a = buf[0].p, b = buf[buf.length - 1].p, abs = b - a;
  return { abs, pct: (abs / a) * 100, dir: Math.sign(abs) };
}

// minutos desde un instante (para «dato de hace X min»)
export const minsAgo = (t, now = Date.now()) => Math.max(0, Math.floor((now - t) / 6e4));

// onza troy → gramo / kilo
export const OZ_G = 31.1034768;
export const perGram = (p) => p / OZ_G;
export const perKg = (p) => (p * 1000) / OZ_G;

// puntos de los últimos `ms` ms (0 = todos); siempre devuelve al menos el último punto
export function inRange(buf, ms, now = Date.now()) {
  if (!Array.isArray(buf) || !buf.length || !ms) return buf || [];
  const r = buf.filter((x) => x.t >= now - ms);
  return r.length ? r : buf.slice(-1);
}

// ---- Histórico por rangos (PAX Gold en EUR, CoinGecko) ----
const D = 864e5;
export const RANGES = [
  { id: "1D", label: "1D", name: "hoy (24 h)", days: 1, ms: D },
  { id: "5D", label: "5D", name: "5 días", days: 7, ms: 5 * D },
  { id: "1M", label: "1M", name: "1 mes", days: 30, ms: 30 * D },
  { id: "6M", label: "6M", name: "6 meses", days: 180, ms: 180 * D },
  { id: "1A", label: "1A", name: "1 año", days: 365, ms: 365 * D },
  { id: "live", label: "En vivo", name: "esta sesión", days: 0, ms: 0 },
];
export const HIST_TTL = 5 * 6e4, HIST_POINTS = 300;

// respuesta de CoinGecko market_chart → [{t,p}] ordenados y sin duplicados; null si no sirve
export function parseHist(j) {
  if (!j || !Array.isArray(j.prices)) return null;
  const ok = j.prices.filter((x) => Array.isArray(x) && Number.isFinite(x[0]) && x[0] > 0 && Number.isFinite(x[1]) && x[1] > 0 && x[1] < 1e6)
    .map((x) => ({ t: x[0], p: x[1] })).sort((a, b) => a.t - b.t);
  const out = ok.filter((x, i) => !i || x.t > ok[i - 1].t);
  return out.length >= 2 ? out : null;
}

// reduce a ≤ max puntos conservando primero y último
export function downsample(pts, max = HIST_POINTS) {
  if (!Array.isArray(pts) || pts.length <= max) return pts || [];
  const k = (pts.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => pts[Math.round(i * k)]);
}

// puntos de la ventana `ms` que termina en el último punto (0 = todos)
export function sliceRange(pts, ms) {
  if (!Array.isArray(pts) || !pts.length || !ms) return pts || [];
  const from = pts[pts.length - 1].t - ms;
  return pts.filter((x) => x.t >= from);
}

// añade el precio spot actual como último punto si es posterior
export const withLive = (pts, live) => (live && pts.length && live.t > pts[pts.length - 1].t ? [...pts, live] : pts);

// etiqueta del eje X según el rango
export function fmtAxis(t, id) {
  const d = new Date(t);
  if (id === "1D" || id === "live") return d.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" });
  if (id === "6M") return d.toLocaleDateString("es", { month: "short" });
  if (id === "1A") return d.toLocaleDateString("es", { month: "short", year: "2-digit" });
  return d.toLocaleDateString("es", { day: "numeric", month: "short" });
}

// fecha + hora para el tooltip
export function fmtTip(t, id) {
  const o = { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", ...(id === "6M" || id === "1A" ? { year: "numeric" } : {}), ...(id === "live" ? { second: "2-digit" } : {}) };
  return new Date(t).toLocaleString("es", o);
}

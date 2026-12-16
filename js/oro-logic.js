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

// Juicios: arte (personajes humanoides pixel art originales dibujados en código, siluetas, icono de prueba, polígono dentado).
// Cada sprite es un SVG de <rect> en rejilla 32x48 con capas de pose: el CSS (por clase .talk/.slam/.sweat/.shock del contenedor
// o del propio svg) muestra boca abierta (.m1), ojos grandes (.e1), brazos en alto (.a1), cejas (.b1 enfado, .b2 apuro) y gota (.sw).
const K = "#14121f", SK = ["#f6d7bd", "#e9b98f", "#c98e5f", "#8f5a3a"], DEF = { h: "#4a3020", c: "#556", a: "#c8263a" };
const col = (c, d) => (/^#[0-9a-f]{3,8}$/i.test(c) ? c : d);
// grupo de formas [x,y,w,h,color,sinContorno]: primero todos los contornos (1px oscuro), luego los rellenos
const G = (a) => a.filter((s) => s[5] !== 0).map(([x, y, w, h]) => `<rect x="${x - 1}" y="${y - 1}" width="${w + 2}" height="${h + 2}" fill="${K}"/>`).join("") + a.map(([x, y, w, h, c]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`).join("");
const cache = new Map();
function build(sp) {
  const k = SK[sp.k | 0] || SK[0], h = col(sp.h, DEF.h), c = col(sp.c, DEF.c), a = col(sp.a, DEF.a), p = col(sp.p, "#2a2d44"), o = sp.o || "suit", x = Array.isArray(sp.x) ? sp.x : [], has = (n) => x.includes(n), s = sp.s | 0;
  const bare = o === "dress" || o === "robe";
  const torso = { suit: [[8, 22, 16, 19, c], [13, 22, 6, 10, "#fff", 0], [15, 23, 2, 8, a, 0], [16, 34, 1, 1, K, 0]],
    coat: [[7, 22, 18, 25, c], [13, 22, 6, 5, "#fff", 0], [14, 22, 4, 3, a, 0], [7, 33, 18, 2, K, 0]],
    dress: [[9, 22, 14, 10, c], [7, 31, 18, 11, c], [7, 40, 18, 2, a, 0], [13, 22, 6, 2, a, 0]],
    robe: [[6, 22, 20, 26, c], [13, 22, 6, 7, "#fff", 0], [15, 29, 2, 18, "#3a3a52", 0]],
    tee: [[8, 22, 16, 17, c], [8, 28, 16, 2, a, 0]] }[o] || [];
  const arms = o === "tee" ? [[4, 23, 4, 5, c], [24, 23, 4, 5, c], [4, 28, 4, 10, k], [24, 28, 4, 10, k]] : [[4, 23, 4, 12, c], [24, 23, 4, 12, c], [4, 35, 4, 3, k], [24, 35, 4, 3, k]];
  const body = [[11, 40, 4, 8, bare ? k : p], [17, 40, 4, 8, bare ? k : p], [10, 46, 6, 2, "#1c1a26"], [16, 46, 6, 2, "#1c1a26"], [14, 20, 4, 3, k], ...torso, ...arms];
  const head = [[10, 7, 12, 13, k], [9, 12, 1, 3, k], [22, 12, 1, 3, k]];
  const cap = [9, 5, 14, 5, h], sb = [[9, 10, 2, 4, h], [21, 10, 2, 4, h]];
  const hair = [[], [cap, ...sb, [10, 2, 3, 3, h], [15, 1, 3, 4, h], [19, 2, 3, 3, h], [12, 10, 2, 2, h]], [cap, ...sb, [8, 10, 3, 16, h], [21, 10, 3, 16, h]], [cap, ...sb, [6, 2, 5, 5, h], [21, 2, 5, 5, h]],
    [[9, 8, 2, 6, h], [21, 8, 2, 6, h], [14, 6, 4, 1, h]], [cap, [8, 8, 3, 10, h], [21, 8, 3, 10, h], [10, 10, 12, 1, h]], [cap, ...sb, [10, 1, 12, 5, h]],
    [cap, ...sb, [5, 10, 4, 13, h], [23, 10, 4, 13, h]], [[7, 3, 18, 9, h], ...sb], [cap, ...sb, [22, 8, 4, 4, h], [24, 12, 3, 12, h]]][s] || [cap, ...sb];
  const face = `<g class="e0">${G([[12, 13, 2, 3, K, 0], [18, 13, 2, 3, K, 0]])}</g>${G([[11, 11, 4, 1, K, 0], [17, 11, 4, 1, K, 0], [14, 17, 4, 1, "#7a2a2a", 0]])}`;
  const acc = { glasses: [[10, 12, 5, 1, K, 0], [10, 15, 5, 1, K, 0], [10, 12, 1, 4, K, 0], [14, 12, 1, 4, K, 0], [17, 12, 5, 1, K, 0], [17, 15, 5, 1, K, 0], [17, 12, 1, 4, K, 0], [21, 12, 1, 4, K, 0], [15, 13, 2, 1, K, 0]],
    shades: [[10, 12, 5, 3, K, 0], [17, 12, 5, 3, K, 0], [15, 12, 2, 1, K, 0], [11, 12, 1, 1, "#8fb6ff", 0], [18, 12, 1, 1, "#8fb6ff", 0]],
    visor: [[9, 12, 14, 3, "#d83a4a"], [11, 13, 3, 1, "#fff", 0], [18, 13, 3, 1, "#fff", 0]],
    tophat: [[8, 5, 16, 2, "#222"], [11, -1, 10, 6, "#222"], [11, 3, 10, 1, a, 0]],
    cap: [[9, 4, 14, 4, c], [14, 7, 11, 2, c]], fedora: [[8, 6, 16, 2, "#6a5230"], [11, 2, 10, 5, "#6a5230"], [11, 5, 10, 1, K, 0]],
    phones: [[9, 5, 14, 1, K, 0], [8, 10, 3, 5, a], [21, 10, 3, 5, a]], beard: [[11, 17, 10, 5, "#f0f0f0"], [12, 16, 8, 1, "#f0f0f0", 0], [14, 17, 4, 1, "#7a2a2a", 0]],
    scarf: [[9, 20, 14, 4, a], [20, 22, 4, 10, a]], jabot: [[12, 22, 8, 9, "#fff"], [14, 24, 4, 1, "#c8c8dc", 0], [14, 27, 4, 1, "#c8c8dc", 0]],
    bow: [[21, 4, 5, 4, a], [20, 5, 2, 2, K, 0]], bandana: [[9, 6, 14, 2, a], [22, 6, 4, 3, a]] };
  const over = `<g class="e1">${G([[11, 12, 4, 4, "#fff"], [17, 12, 4, 4, "#fff"], [12, 13, 2, 2, K, 0], [18, 13, 2, 2, K, 0]])}</g>`
    + `<g class="b1">${G([[11, 10, 2, 1, K, 0], [13, 11, 2, 1, K, 0], [19, 10, 2, 1, K, 0], [17, 11, 2, 1, K, 0]])}</g><g class="b2">${G([[11, 11, 2, 1, K, 0], [13, 10, 2, 1, K, 0], [19, 11, 2, 1, K, 0], [17, 10, 2, 1, K, 0]])}</g>`
    + `<g class="m1">${G([[14, 16, 4, 3, "#5a1418", 0], [15, 18, 2, 1, "#e06a7a", 0]])}</g><g class="sw">${G([[22, 5, 3, 4, "#7fd4ff"]])}</g>`
    + `<g class="a1">${G([[2, 24, 5, 6, c], [25, 24, 5, 6, c], [0, 29, 6, 5, k], [26, 29, 6, 5, k]])}</g>`;
  return G(body) + G(head) + G(hair) + face + x.map((n) => G(acc[n] || [])).join("") + over;
}
// Personaje = humanoide pixel art original; info.sp (del JSON) define piel, pelo, peinado, ropa y accesorios. Sin imágenes externas.
// Sprites externos opcionales (los pone el usuario en img/juicios/<clave>/<pose>.png|gif|webp, ver LEEME.md). Se sondean con <img> una sola vez.
const POSES = ["idle", "talk", "slam", "sweat", "shock"], SPR = new Map(), PROBES = new Map(), FAIL = new Map();   // FAIL: instante del último sondeo sin arte (puede ser un fallo de red): se reintenta tras 60 s
const imgUrl = (p) => new URL(`../img/juicios/${p}`, import.meta.url).href;
const probe = (u) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(u); i.onerror = () => ok(null); i.src = u; });
// orden webp, gif, png (lo habitual primero); la extensión que acierta se prueba antes en las demás poses -> menos 404
async function firstExt(base, exts = ["webp", "gif", "png"]) { for (const e of exts) { const u = await probe(imgUrl(`${base}.${e}`)); if (u) return u; } return null; }
const EXTS = ["webp", "gif", "png"], BAD = new Set(["judge/slam", "edgeworth/slam", "larry/shock", "phoenix/slam"]);   // poses descargadas mal recortadas / sin transparencia: usan idle
// resuelve a true si alguna clave tiene idle externo; sprite() usa SPR de forma síncrona, así que hay que esperar a esta promesa antes de pintar
// recuadro real del personaje por clave/pose ([W,H,x,y,w,h,cx] del primer fotograma; cx = centro del cuerpo (mitad inferior) para centrar sin que cuente un brazo extendido, ver data/juicios-sprite-box.json): se usa para centrarlo y homogeneizar su altura
let BOX = null, BOXP = null;
const boxes = () => BOXP ||= fetch(new URL("../data/juicios-sprite-box.json?v=16", import.meta.url)).then((r) => r.json()).catch(() => ({})).then((j) => BOX = j);
const T = 0.96;   // altura del personaje / alto de la caja 4:3
function place(k, p) {
  const b = BOX?.[k]?.[p]; if (!b) return '"';   // devuelve el resto del atributo class + style; " lo" = lienzo <600 px (pixelated, ampliación limitada)
  const [W, H, x, y, w, h, cx = x + w / 2, u0 = x, u1 = x + w] = b, lo = W < 600, q = Math.min(T * 0.75 / h, 0.96 / w, lo ? 0.0052 : 9), f = (n) => +(n * 100).toFixed(2), lw = -q * u0, hi = 1 - q * u1, L = lw > hi ? (lw + hi) / 2 : Math.min(hi, Math.max(lw, 0.5 - q * cx));   // L: centro del cuerpo en el centro, sin sacar de la caja el barrido del brazo
  return (lo ? ' lo"' : '"') + ` style="--l:${f(L)}%;--t:${f((0.75 - q * (y + h)) / 0.75)}%;--w:${f(q * W)}%;--h:${f(q * H / 0.75)}%"`;
}
export async function probeSprites(keys) {
  await boxes();
  return Promise.all(keys.filter((k) => /^[\w-]+$/.test(k)).map((k) => {
    if (FAIL.has(k) && Date.now() - FAIL.get(k) > 60e3) { PROBES.delete(k); FAIL.delete(k); }
    if (!PROBES.has(k)) PROBES.set(k, (async () => {
      const idle = await firstExt(`${k}/idle`); if (!idle) { FAIL.set(k, Date.now()); return false; }
      const ex = idle.split(".").pop(), order = [ex, ...EXTS.filter((e) => e !== ex)], o = { idle };
      await Promise.all(POSES.slice(1).map(async (p) => { const u = BAD.has(`${k}/${p}`) ? null : await firstExt(`${k}/${p}`, order); if (u) o[p] = u; }));
      SPR.set(k, o);
      return true;
    })());
    return PROBES.get(k);
  })).then((r) => r.some(Boolean));
}
export const probeBg = (name) => firstExt(`bg/${name}`, ["png"]);
export function sprite(key, info = {}, cls = "") {
  const ext = SPR.get(key);
  if (ext) return `<span class="jz-spr jz-img ${cls}" aria-hidden="true">${POSES.filter((p) => ext[p]).map((p) => `<img class="p-${p}${place(key, p)} src="${ext[p]}" alt="" draggable="false">`).join("")}</span>`;
  const sp = info.sp && typeof info.sp === "object" ? info.sp : DEF, ck = JSON.stringify(sp);
  let b = cache.get(ck); if (!b) { b = build(sp); cache.set(ck, b); }
  return `<svg class="jz-spr ${cls}" viewBox="-1 -1 34 50" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${b}</svg>`;
}
// silueta de espectador (cabeza + hombros)
export const silhouette = (i = 0) => `<svg class="jz-sil" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><path d="M2 40Q2 26 20 25Q38 26 38 40Z" fill="currentColor"/><circle cx="20" cy="15" r="${8 + (i % 3)}" fill="currentColor"/></svg>`;
// iconos de prueba en SVG propio (cuchillo, documento, recibo, lupa, foto, maletín, llave, cinta, frasco, pastilla, móvil, guante)
const IC = [
  '<path d="M5 19L15 9L19 5L21 9L11 20Z" fill="#cfd6e6"/><path d="M3 21L8 16" stroke="#7a4a22" stroke-width="3"/>',
  '<path d="M6 3H15L19 7V21H6Z" fill="#fff"/><path d="M9 11H16M9 14H16M9 17H14" stroke="#556"/>',
  '<path d="M6 3H18V21L15 19L12 21L9 19L6 21Z" fill="#fff"/><path d="M9 8H15M9 12H15" stroke="#556"/>',
  '<circle cx="10" cy="10" r="6" fill="#bfe6ff"/><path d="M14.500 14.500L21 21" stroke="#7a4a22" stroke-width="3"/>',
  '<rect x="3" y="7" width="18" height="13" fill="#444"/><circle cx="12" cy="13.500" r="4" fill="#9ad"/><rect x="8" y="4" width="6" height="3" fill="#444"/>',
  '<rect x="3" y="8" width="18" height="12" rx="1" fill="#8a5a2a"/><path d="M9 8V5H15V8M3 13H21" stroke-width="1.500"/>',
  '<circle cx="7" cy="8" r="4" fill="#f5c64a"/><path d="M10 11L21 20M17 17V21M20 19V22" stroke="#b8860b" stroke-width="2.500"/>',
  '<rect x="3" y="6" width="18" height="12" rx="2" fill="#333"/><circle cx="8" cy="12" r="3" fill="#bbb"/><circle cx="16" cy="12" r="3" fill="#bbb"/>',
  '<path d="M9 3H15V8L19 20H5L9 8Z" fill="#7be0a6"/>',
  '<rect x="4" y="9" width="16" height="7" rx="3.500" transform="rotate(-30 12 12)" fill="#ff9ec4"/>',
  '<rect x="7" y="3" width="10" height="18" rx="2" fill="#2a3550"/><rect x="9" y="6" width="6" height="10" fill="#7fb4ff"/>',
  '<path d="M7 21V12L5 8L7 7L9 10V4H11V10V3H13V10V4H15V11L17 9L19 10L17 16V21Z" fill="#f6ecd2"/>',
];
export const evIcon = (id) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="${K}" stroke-width="1.5" stroke-linejoin="round">${IC[Math.abs(parseInt(id, 10) || 0) % IC.length]}</svg>`;
// balanza de la justicia (escudo de la sala)
export const scales = `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" fill="none" stroke="#3a2a06" stroke-width="2" stroke-linejoin="round"><path d="M24 6V40M14 42H34M8 14H40" /><path d="M8 14L3 28H13Z M40 14L35 28H45Z" fill="#f5d88a"/><path d="M3 28Q8 34 13 28M35 28Q40 34 45 28" fill="#c89a2a"/><circle cx="24" cy="6" r="3" fill="#f5d88a"/></svg>`;
// polígono dentado (globo de cómic): n puntas, radios en % (50 = borde)
export function jag(n = 22, rIn = 40, rOut = 50, ph = 0) {
  const p = [];
  for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2 + ph, r = i % 2 ? rIn : rOut; p.push(`${(50 + Math.cos(a) * r * 1.0).toFixed(1)}% ${(50 + Math.sin(a) * r * .9).toFixed(1)}%`); }
  return `polygon(${p.join(",")})`;
}

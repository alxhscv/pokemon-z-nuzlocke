// Juicios: arte vectorial (busto de personaje, siluetas, icono de prueba, polígono dentado). Solo SVG/CSS, sin imágenes.
// Las expresiones (hablar, golpear, sudar, parpadeo) las pinta el CSS por clase del contenedor (.talk/.slam/.sweat).
const K = "#14121f", OK_COLOR = /^#[0-9a-f]{3,8}$/i;
const LOOK = {   // s = peinado, h = pelo, a = accesorios
  phoenix: { s: "spike", h: "#1b1b2b" }, maya: { s: "bun", h: "#1c1626", a: ["magatama"] }, edgeworth: { s: "slick", h: "#cfd0da", a: ["jabot"] },
  mia: { s: "long", h: "#2a2236" }, franziska: { s: "long", h: "#e4e4ee", a: ["whip"] }, larry: { s: "short", h: "#6a4520" },
  godot: { s: "slick", h: "#3b2a1e", a: ["visor", "mug"] }, judge: { s: "bald", h: "#f4f4f4", a: ["beard"] }, pearl: { s: "twin", h: "#3a2a1a", a: ["magatama"] },
  gumshoe: { s: "short", h: "#4a3220", a: ["fedora", "stubble"] }, athena: { s: "long", h: "#7a3a1a", a: ["phones"] }, apollo: { s: "spike", h: "#7a2a1a" },
  trucy: { s: "long", h: "#6a3a8a", a: ["tophat"] }, klavier: { s: "wavy", h: "#f0d878", a: ["shades"] }, vonkarma: { s: "slick", h: "#c8c8d4" },
  ema: { s: "short", h: "#8a4a1a", a: ["glasses"] }, kay: { s: "bun", h: "#e8c840", a: ["scarf"] }, iris: { s: "long", h: "#3a2a1a", a: ["fedora"] },
  winston: { s: "short", h: "#2a2a2a", a: ["glasses"] }, lotta: { s: "wavy", h: "#4a1a1a" },
};
const col = (c, d) => (OK_COLOR.test(c || "") ? c : d);

// Busto 48x64. key = clave del personaje; info = {color,...}
export function sprite(key, info = {}, cls = "") {
  const L = LOOK[key] || { s: "short", h: "#3a2a1a" }, a = L.a || [], has = (x) => a.includes(x), h = L.h, skin = "#f3cba5";
  const judge = key === "judge", suit = judge ? "#17151f" : col(info.color, "#667");
  const back = { long: `<rect x="9" y="10" width="30" height="36" rx="8" fill="${h}"/>`, twin: `<circle cx="7" cy="28" r="6" fill="${h}"/><circle cx="41" cy="28" r="6" fill="${h}"/>`, bun: `<circle cx="24" cy="3" r="7" fill="${h}"/>`, wavy: `<rect x="10" y="12" width="28" height="22" rx="8" fill="${h}"/>` }[L.s] || "";
  const cap = `<path d="M13 21V13Q13 6 24 6Q35 6 35 13V21L31 15L24 13.5L17 15Z" fill="${h}"/>`;
  const front = {
    spike: `${cap}<path d="M14 11L9 1L20 7Z M21 7L24 -5L28 7Z M29 7L39 0L35 12Z" fill="${h}"/>`,
    slick: `${cap}<path d="M13 18Q10 29 14 31L15 20Z M35 18Q38 29 34 31L33 20Z M18 14Q19 22 23 25L23 14Z" fill="${h}"/>`,
    bun: `${cap}<path d="M13 20Q11 32 15 34L15 22Z M35 20Q37 32 33 34L33 22Z" fill="${h}"/>`,
    long: `${cap}<path d="M14 14Q13 24 17 26L19 14Z M34 14Q35 24 31 26L29 14Z" fill="${h}"/>`,
    twin: `${cap}<rect x="12" y="12" width="24" height="3" fill="#e0405a"/>`,
    short: `${cap}<path d="M16 14L24 19L32 14Z" fill="${h}"/>`,
    wavy: `${cap}<path d="M13 20Q9 28 14 32L16 22Z M35 20Q39 28 34 32L32 22Z M16 15Q22 22 28 14Z" fill="${h}"/>`,
    bald: `<path d="M12 22V17Q12 12 15 12L16 22Z M36 22V17Q36 12 33 12L32 22Z" fill="${h}"/>`,
  }[L.s] || cap;
  const eyes = has("visor") ? `<rect x="12" y="19" width="24" height="7" rx="1.5" fill="#8f9cb2"/><rect x="14" y="20" width="9" height="1.5" fill="#d8e2f2" stroke="none"/>`
    : has("shades") ? `<rect x="15" y="20" width="8" height="5" rx="1" fill="#2a3550"/><rect x="25" y="20" width="8" height="5" rx="1" fill="#2a3550"/>`
    : `<g class="eyes" stroke="none"><rect x="16.5" y="21" width="5" height="5" fill="#fff"/><rect x="26.5" y="21" width="5" height="5" fill="#fff"/><rect x="18" y="21.5" width="3" height="4" fill="${K}"/><rect x="27.500" y="21.5" width="3" height="4" fill="${K}"/><rect x="18.500" y="22" width="1" height="1" fill="#fff"/><rect x="28" y="22" width="1" height="1" fill="#fff"/></g>`;
  const glasses = has("glasses") ? `<rect x="14.5" y="19" width="9" height="8" rx="1.5" fill="none"/><rect x="24.5" y="19" width="9" height="8" rx="1.5" fill="none"/><path d="M23.5 22h1"/>` : "";
  const bcol = h === "#f4f4f4" ? "#e8e8e8" : h;
  const accBack = has("whip") ? `<path d="M44 64V40Q50 30 44 24" fill="none" stroke="#7a4a22" stroke-width="2"/><path d="M44 24Q42 20 46 19" fill="none" stroke="#c0306a" stroke-width="1.5"/>` : "";
  const accFront = [
    has("jabot") ? `<path d="M17 38H31L29 52L24 47L19 52Z" fill="#fff"/>` : "",
    has("scarf") ? `<rect x="16" y="35" width="16" height="6" rx="2" fill="#f4e46a"/>` : "",
    has("magatama") ? `<path d="M22 44a3 3 0 1 1 4 3a3 3 0 0 1-4-3z" fill="#4ad0a8"/>` : "",
    has("beard") ? `<path d="M14 27Q14 46 24 51Q34 46 34 27Q30 35 24 33Q18 35 14 27Z" fill="#f4f4f4"/><path d="M19 29Q24 27 29 29Q24 32 19 29Z" fill="#f4f4f4" stroke-width=".8"/>` : "",
    has("stubble") ? `<path d="M17 31Q24 36 31 31" fill="none" stroke="#6a5a4a" stroke-dasharray="1 1.4"/>` : "",
    has("phones") ? `<path d="M13 22Q13 4 24 4Q35 4 35 22" fill="none" stroke="#e8e8f2" stroke-width="2"/><rect x="10" y="19" width="5" height="9" rx="2" fill="#e8e8f2"/><rect x="33" y="19" width="5" height="9" rx="2" fill="#e8e8f2"/>` : "",
    has("tophat") ? `<rect x="14" y="-5" width="20" height="13" fill="${suit}"/><rect x="9" y="7" width="30" height="3.5" rx="1" fill="${suit}"/><rect x="14" y="4" width="20" height="2.5" fill="#fff" stroke="none"/>` : "",
    has("fedora") ? `<path d="M15 10Q15 1 24 1Q33 1 33 10Z" fill="#6a4a26"/><rect x="8" y="9" width="32" height="3.5" rx="1.5" fill="#6a4a26"/>` : "",
    has("mug") ? `<rect x="37" y="48" width="8" height="8" rx="1" fill="#fff"/><path d="M45 50h2v4h-2" fill="none"/><rect x="38" y="49" width="6" height="2" fill="#5a3320" stroke="none"/>` : "",
  ].join("");
  const body = judge ? `<path d="M2 64V46Q2 39 13 37L35 37Q46 39 46 46V64Z" fill="${suit}"/><path d="M17 37L24 47L31 37Z" fill="#fff"/>`
    : `<path d="M3 64V46Q3 39 14 37L34 37Q45 39 45 46V64Z" fill="${suit}"/><path d="M19 37L24 50L29 37Z" fill="#fff"/><path d="M23 39h2l1 10l-2 3l-2-3z" fill="#c8263a" stroke-width=".8"/><path d="M14 38L22 52M34 38L26 52" fill="none" stroke-width=".9"/>`;
  return `<svg class="jz-spr ${cls}" viewBox="-4 -8 56 72" shape-rendering="crispEdges" aria-hidden="true" focusable="false"><g stroke="${K}" stroke-width="1.3" stroke-linejoin="round">${accBack}${back}${body}<rect x="20" y="31" width="8" height="8" fill="${skin}"/>`
    + `<rect x="12" y="19" width="3" height="8" fill="${skin}"/><rect x="33" y="19" width="3" height="8" fill="${skin}"/><rect x="14" y="10" width="20" height="24" rx="4" fill="${skin}"/>`
    + `${front}${eyes}${glasses}<rect class="br l" x="16" y="17" width="7" height="2" fill="${bcol}" stroke="none"/><rect class="br r" x="25" y="17" width="7" height="2" fill="${bcol}" stroke="none"/>`
    + `<rect x="23" y="25" width="2" height="3" fill="#d9a77d" stroke="none"/><rect class="mo" x="20" y="29.5" width="8" height="1.8" rx=".9" fill="#6a2a2a" stroke="none"/>`
    + `${accFront}<path class="sw" d="M37 11Q41 16 37.500 19Q34 16 37 11Z" fill="#7fd4ff"/></g></svg>`;
}
// silueta de espectador (cabeza + hombros)
export const silhouette = (i = 0) => `<svg class="jz-sil" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><path d="M2 40Q2 26 20 25Q38 26 38 40Z" fill="currentColor"/><circle cx="20" cy="15" r="${8 + (i % 3)}" fill="currentColor"/></svg>`;
const ICONS = ["🔪", "📄", "🧾", "🔍", "📸", "💼", "🗝️", "📼", "🧪", "💊", "📱", "🧤"];
export const evIcon = (id) => ICONS[Math.abs(parseInt(id, 10) || 0) % ICONS.length];
// polígono dentado (globo de cómic): n puntas, radios en % (50 = borde)
export function jag(n = 22, rIn = 40, rOut = 50, ph = 0) {
  const p = [];
  for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2 + ph, r = i % 2 ? rIn : rOut; p.push(`${(50 + Math.cos(a) * r * 1.0).toFixed(1)}% ${(50 + Math.sin(a) * r * .9).toFixed(1)}%`); }
  return `polygon(${p.join(",")})`;
}

// Juicios: efectos (splash de cómic, veredicto, máquina de escribir, sonido). Textos del usuario solo vía textContent.
import { tone, noise } from "./casino-audio.js";   // tone/noise ya respetan el botón Sonido
import { jag } from "./juicios-art.js";
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
let timers = new Set(), overlay = null;
const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };

// golpe de mesa + sting de trompetas (3 sierras con vibrato lento)
const thump = () => { noise({ dur: .22, vol: .6, hz: 160 }); noise({ dur: .08, vol: .35, hz: 1800, at: 0 }); tone({ f: 120, to: 38, dur: .28, type: "triangle", vol: .55 }); };
const brass = (notes, at = 0, len = .5, vol = .1) => notes.forEach((f) => { tone({ f, dur: len, type: "sawtooth", vol, at }); tone({ f: f * 1.005, dur: len, type: "square", vol: vol * .5, at }); });
export const SPLASH = {
  objection: { text: "¡PROTESTO!", cls: "obj", snd: () => { thump(); brass([392, 494], .1, .16); brass([523, 659], .26, .16); brass([659, 784, 988], .42, .7, .12); } },
  holdit: { text: "¡UN MOMENTO!", cls: "hold", snd: () => { thump(); brass([330, 415], .1, .18); brass([494, 622], .28, .18); brass([622, 740, 988], .46, .6, .11); } },
  takethat: { text: "¡TOMA ESO!", cls: "take", snd: () => { thump(); brass([294, 370], .1, .14); brass([440, 554], .24, .14); brass([587, 740, 880], .38, .75, .12); tone({ f: 2200, to: 900, dur: .2, type: "square", vol: .08, at: .05 }); } },
};
export const gavel = (n = 1) => { for (let i = 0; i < n; i++) { noise({ dur: .2, vol: .55, hz: 260, at: i * .45 }); tone({ f: 150, to: 50, dur: .24, type: "triangle", vol: .4, at: i * .45 }); } };

function mount(html, cls) {
  clear();
  overlay = document.createElement("div");
  overlay.className = "jz-splash " + cls; overlay.setAttribute("aria-hidden", "true");
  overlay.innerHTML = html;   // solo plantillas fijas + SVG de juicios-art
  document.body.appendChild(overlay);
  return overlay;
}
export function clear() { overlay?.remove(); overlay = null; document.querySelector(".jz-cab")?.classList.remove("shake"); }
export function stopFx() { timers.forEach(clearTimeout); timers.clear(); clear(); }
const shake = () => { const c = document.querySelector(".jz-cab"); if (c && !reduced()) { c.classList.remove("shake"); void c.offsetWidth; c.classList.add("shake"); later(() => c.classList.remove("shake"), 700); } };
const balloon = (n, ph) => `<div class="jz-balloon" style="clip-path:${jag(n, 41, 50, ph)}"><div class="in" style="clip-path:${jag(n, 41, 50, ph)}"><b></b></div></div>`;

// kind: objection|holdit|takethat; who = nombre (textContent); spr = SVG del personaje (de juicios-art)
export function splash(kind, who = "", spr = "") {
  const s = SPLASH[kind]; if (!s) return;
  s.snd(); shake();
  const o = mount(`<div class="jz-flash"></div><div class="jz-lines"></div><div class="jz-panel"><div class="jz-char slam">${spr}<div class="jz-desk-edge"></div></div>${balloon(26, .1)}</div><small class="jz-who"></small>`, s.cls + (reduced() ? " calm" : ""));
  o.querySelector("b").textContent = s.text; o.querySelector(".jz-who").textContent = who;
  later(clear, reduced() ? 1000 : 1700);
}

// v: "culpable"|"inocente"|"nulo"; text = fundamentos del juez (textContent)
export function verdict(v, done, text = "") {
  const T = { culpable: ["¡CULPABLE!", "guilty"], inocente: ["¡NO CULPABLE!", "innocent"], nulo: ["JUICIO NULO", "void"] }[v] || ["CASO CERRADO", "void"], calm = reduced();
  const parts = calm || v === "nulo" ? "" : Array.from({ length: 44 }, (_, i) => `<i style="--x:${(i * 37) % 100}%;--d:${(i * 13 % 20) / 10}s;--s:${6 + (i * 7) % 10}px;--r:${(i * 53) % 360}deg;--c:${v === "culpable" ? ["#ff3340", "#ff8a3a", "#ffd24a"][i % 3] : ["#ff9ec4", "#fff", "#ffd24a", "#7be0a6", "#7fb4ff"][i % 5]}"></i>`).join("");
  const o = mount(`<div class="jz-frame"><div class="jz-gav"><svg viewBox="0 0 120 90" aria-hidden="true"><g stroke="#14121f" stroke-width="3" stroke-linejoin="round"><rect class="hd" x="20" y="8" width="60" height="26" rx="4" fill="#d6a24a"/><rect x="14" y="10" width="10" height="22" fill="#a8742a"/><rect x="76" y="10" width="10" height="22" fill="#a8742a"/><rect class="hn" x="46" y="34" width="8" height="46" fill="#8a5a2a"/></g><rect x="6" y="80" width="92" height="8" rx="2" fill="#5a3a1a" stroke="#14121f" stroke-width="3"/></svg></div><div class="jz-parts">${parts}</div><div class="jz-big"><b></b><p></p></div></div>`, "verd " + T[1] + (calm ? " calm" : ""));
  o.querySelector("b").textContent = T[0]; o.querySelector("p").textContent = text;
  gavel(3);
  later(() => { if (v === "culpable") { brass([196, 233], 0, .9, .1); tone({ f: 98, to: 49, dur: 1, type: "sawtooth", vol: .14 }); } else if (v === "inocente") [523, 659, 784, 1047, 1319].forEach((f, i) => tone({ f, dur: .35, type: "triangle", vol: .14, at: i * .1 })); }, 1300);
  later(() => { clear(); done?.(); }, calm ? 2200 : 5200);
}

// escribe text en el nodo el (textContent); devuelve cancelar(); onDone al terminar o cancelar
export function typewriter(el, text, onDone) {
  el.textContent = "";
  if (reduced() || !text) { el.textContent = text || ""; onDone?.(); return () => {}; }
  let i = 0, t = 0;
  const step = () => {
    i = Math.min(text.length, i + 1); el.textContent = text.slice(0, i);
    if (i % 3 === 0 && text[i - 1] !== " ") tone({ f: 620 + (i % 5) * 18, dur: .03, type: "square", vol: .025 });
    if (i < text.length) t = setTimeout(step, /[.,!?]/.test(text[i - 1]) ? 140 : 22); else onDone?.();
  };
  step();
  return () => { clearTimeout(t); el.textContent = text; onDone?.(); };
}

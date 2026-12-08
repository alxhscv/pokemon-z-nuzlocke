// Juicios: efectos (splash dramático, veredicto, máquina de escribir, sonido). Solo texto vía textContent.
import { tone, noise } from "./casino-audio.js";   // tone/noise ya respetan el botón Sonido
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
let timers = new Set(), overlay = null;
const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };

export const SPLASH = {
  objection: { text: "¡PROTESTO!", cls: "obj", snd: () => { noise({ dur: .12, vol: .3, hz: 900 }); tone({ f: 440, to: 880, dur: .12, type: "square", vol: .16 }); tone({ f: 880, dur: .35, type: "sawtooth", vol: .12, at: .1 }); } },
  holdit: { text: "¡UN MOMENTO!", cls: "hold", snd: () => { tone({ f: 523, dur: .12, type: "square", vol: .14 }); tone({ f: 784, dur: .12, type: "square", vol: .14, at: .1 }); tone({ f: 1047, dur: .35, type: "square", vol: .14, at: .2 }); } },
  takethat: { text: "¡TOMA ESO!", cls: "take", snd: () => { noise({ dur: .15, vol: .35, hz: 600 }); tone({ f: 330, to: 660, dur: .25, type: "sawtooth", vol: .14 }); tone({ f: 988, dur: .3, type: "square", vol: .12, at: .2 }); } },
};
export const gavel = (n = 1) => { for (let i = 0; i < n; i++) { noise({ dur: .18, vol: .45, hz: 300, at: i * .35 }); tone({ f: 140, to: 60, dur: .2, type: "triangle", vol: .3, at: i * .35 }); } };

function mount(html, cls) {
  clear();
  overlay = document.createElement("div");
  overlay.className = "jz-splash " + cls; overlay.setAttribute("aria-hidden", "true");
  overlay.innerHTML = html;   // solo plantillas fijas de este fichero
  document.body.appendChild(overlay);
  return overlay;
}
export function clear() { overlay?.remove(); overlay = null; }
export function stopFx() { timers.forEach(clearTimeout); timers.clear(); clear(); }

// kind: objection|holdit|takethat; who = nombre (textContent)
export function splash(kind, who = "") {
  const s = SPLASH[kind]; if (!s) return;
  s.snd();
  const o = mount(`<div class="jz-flash"></div><div class="jz-lines"></div><div class="jz-big"><b></b><small></small></div>`, s.cls + (reduced() ? " calm" : ""));
  o.querySelector("b").textContent = s.text; o.querySelector("small").textContent = who;
  later(clear, reduced() ? 900 : 1500);
}

// v: "culpable"|"inocente"|"nulo"
export function verdict(v, done) {
  const T = { culpable: ["¡CULPABLE!", "guilty"], inocente: ["¡NO CULPABLE!", "innocent"], nulo: ["JUICIO NULO", "void"] }[v] || ["CASO CERRADO", "void"];
  const o = mount(`<div class="jz-flash"></div><div class="jz-hammer">🔨</div><div class="jz-big"><b></b></div>`, "verd " + T[1] + (reduced() ? " calm" : ""));
  o.querySelector("b").textContent = T[0];
  gavel(3);
  later(() => { if (v === "culpable") tone({ f: 196, to: 98, dur: .9, type: "sawtooth", vol: .12 }); else [523, 659, 784, 1047].forEach((f, i) => tone({ f, dur: .3, type: "triangle", vol: .13, at: i * .1 })); }, 1100);
  later(() => { clear(); done?.(); }, reduced() ? 1800 : 3600);
}

// escribe text en el nodo el (textContent); devuelve cancelar()
export function typewriter(el, text) {
  el.textContent = "";
  if (reduced() || !text) { el.textContent = text || ""; return () => {}; }
  let i = 0, t = 0;
  const step = () => {
    i = Math.min(text.length, i + 1); el.textContent = text.slice(0, i);
    if (i % 3 === 0 && text[i - 1] !== " ") tone({ f: 620 + (i % 5) * 18, dur: .03, type: "square", vol: .025 });
    if (i < text.length) t = setTimeout(step, /[.,!?]/.test(text[i - 1]) ? 140 : 22);
  };
  step();
  return () => { clearTimeout(t); el.textContent = text; };
}

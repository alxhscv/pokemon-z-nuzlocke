// Piezas comunes de los juegos nuevos del Casino (Tragaperras, Ruleta, Dados, Minas): azar, sonido y control de apuesta.
import { getBalance } from "./casino-wallet.js";
import { tone, noise } from "./casino-audio.js";

// entero uniforme en [0,n) con crypto.getRandomValues (rechazo para evitar sesgo de módulo)
export function randInt(n) {
  const a = new Uint32Array(1), lim = Math.floor(4294967296 / n) * n;
  do crypto.getRandomValues(a); while (a[0] >= lim);
  return a[0] % n;
}
export const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export const sfx = {
  click: () => tone({ f: 700, to: 500, dur: .05, type: "triangle", vol: .08 }),
  chip: () => { tone({ f: 2000, to: 1500, dur: .06, type: "triangle", vol: .1 }); noise({ dur: .04, vol: .15, hz: 4500 }); },
  tick: (hz = 1800) => noise({ dur: .025, vol: .12, hz, q: 3 }),
  thud: () => { tone({ f: 140, to: 60, dur: .12, type: "sine", vol: .2 }); noise({ dur: .06, vol: .1, hz: 600 }); },
  coin: (k = 0) => tone({ f: 880 * 2 ** (k / 12), dur: .16, type: "triangle", vol: .11 }),
  win: (big) => [523, 659, 784, ...(big ? [1047, 1319] : [])].forEach((f, i) => tone({ f, dur: .24, type: "triangle", vol: .13, at: i * .09 })),
  lose: () => tone({ f: 330, to: 140, dur: .45, type: "sawtooth", vol: .07 }),
  boom: () => { noise({ dur: .5, vol: .35, hz: 300, q: .6 }); tone({ f: 120, to: 35, dur: .5, type: "sawtooth", vol: .16 }); },
};

const STEPS = [1, 5, 10, 25, 50, 100, 250, 500, 1000];
// Control de apuesta: [-] [número] [+] ½ ×2 Máx. min = apuesta mínima. Devuelve { get, lock, node }.
export function betBox(host, { min = 1, label = "Apuesta", onChange = () => {} } = {}) {
  const box = mk("div", "cg-bet"), inp = mk("input"), lab = mk("label", "cg-lbl", label);
  inp.type = "number"; inp.min = min; inp.step = 1; inp.inputMode = "numeric"; inp.id = "cgb" + Math.random().toString(36).slice(2, 8); lab.htmlFor = inp.id;
  const b = (t, aria, f) => { const x = mk("button", "cg-btn cg-sm", t); x.type = "button"; x.setAttribute("aria-label", aria); x.onclick = () => { sfx.chip(); set(f(+inp.value || min)); }; return x; };
  const steps = STEPS.filter((s) => s >= min);
  const down = b("−", "Bajar apuesta", (v) => [...steps].reverse().find((s) => s < v) ?? min);
  const up = b("+", "Subir apuesta", (v) => steps.find((s) => s > v) ?? v);
  const half = b("½", "Mitad de la apuesta", (v) => v >> 1), dbl = b("×2", "Doblar apuesta", (v) => v * 2), max = b("Máx", "Apostar todo el saldo", () => getBalance());
  const clamp = (v) => Math.max(min, Math.min(Math.floor(v) || min, getBalance() || min));
  function set(v) { inp.value = clamp(v); onChange(+inp.value); }
  inp.onchange = () => set(+inp.value);
  inp.value = min * (min >= 10 ? 1 : 10) > getBalance() ? min : Math.max(min, Math.min(10, getBalance()));
  box.append(lab, down, inp, up, half, dbl, max); host.appendChild(box);
  return {
    node: box, set,
    get: () => { const v = clamp(+inp.value); inp.value = v; return v; },   // siempre dentro de [min, saldo]
    lock: (on) => box.querySelectorAll("input,button").forEach((x) => (x.disabled = on)),
  };
}

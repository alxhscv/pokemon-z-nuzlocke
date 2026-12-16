import { roll } from "./destino-logic.js";

const MSGS = ["Sigues vivo. Esta vez.", "El destino se lo piensa… y te perdona.", "Un Magikarp saltó y te salvó.", "Nada ocurre. Sospechoso.", "Has esquivado la bala. Otra vez.", "El 99 % está de tu lado.", "Tu suerte aguanta. Por ahora."];
const KEY = "pz_destino";
let last = -1;

const load = () => { try { return { p: 0, m: 0, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return { p: 0, m: 0 }; } };
const save = (d) => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch {} };

// Para probar desde consola: window.__destinoRng = () => 0.0099 (cierra) / () => 0.5 (no).
const DEBUG = ["localhost", "127.0.0.1"].includes(location.hostname) || new URLSearchParams(location.search).has("debug");
const rng = () => (DEBUG && typeof window.__destinoRng === "function" ? window.__destinoRng : undefined);

function gameOver() {
  const o = document.createElement("div");
  o.className = "destino-over";
  o.setAttribute("role", "alertdialog");
  o.setAttribute("aria-modal", "true");
  o.setAttribute("aria-labelledby", "destinoOverT");
  o.innerHTML = `<div><h2 id="destinoOverT">Fin de la partida</h2><p>Game Over</p><button type="button" class="btn primary">Volver a empezar</button></div>`;
  const b = o.querySelector("button");
  b.addEventListener("click", () => location.reload());
  o.addEventListener("keydown", (e) => { if (e.key === "Tab") { e.preventDefault(); b.focus(); } });
  document.body.appendChild(o);
  b.focus();
}

function init() {
  const btn = document.getElementById("destinoBtn");
  const out = document.getElementById("destinoMsg");
  const cnt = document.getElementById("destinoCount");
  if (!btn || btn.dataset.ready) return;
  btn.dataset.ready = "1";
  const d = load();
  const paint = () => { cnt.textContent = `Pulsaciones: ${d.p} · Veces cerrada: ${d.m}`; };
  paint();
  btn.addEventListener("click", () => {
    d.p++;
    if (roll(rng())) {
      d.m++; save(d); paint();
      out.textContent = "¡Se acabó!";
      try { window.close(); } catch {}
      setTimeout(gameOver, 150); // si window.close() no cerró la pestaña
      return;
    }
    save(d); paint();
    let i;
    do { i = Math.floor(Math.random() * MSGS.length); } while (i === last); // solo cosmético
    last = i;
    out.textContent = MSGS[i];
    out.classList.remove("destino-pop"); void out.offsetWidth; out.classList.add("destino-pop");
  });
}
init();

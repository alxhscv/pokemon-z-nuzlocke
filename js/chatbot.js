// UI del chatbot de apoyo moral (bot de frases local; nada sale del navegador ni se guarda).
import { esc } from "./core.js";
import { reply, estadoInicial } from "./chatbot-logic.js";

const SPRITE = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/113.png";   // Chansey
const RAPIDAS = ["Se me ha muerto un Pokémon", "Un jefe me ha ganado", "Estoy de mala racha capturando"];
let wired = false;

export function wireChatbot() {
  if (wired) return; wired = true;
  const st = estadoInicial();
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const av = `<img src="${SPRITE}" alt="" width="40" height="40" onerror="this.style.visibility='hidden'">`;
  const root = document.createElement("div");
  root.className = "cbot";
  root.innerHTML = `
    <button type="button" class="cbot-fab" id="cbotFab" aria-haspopup="dialog" aria-expanded="false" aria-controls="cbotPanel" title="Hablar con la Enfermera Joy">${av}<span class="cbot-fab-t">Ánimo</span></button>
    <section class="cbot-panel" id="cbotPanel" role="dialog" aria-modal="false" aria-labelledby="cbotName" hidden>
      <header class="cbot-head">${av}<div><b id="cbotName">Enfermera Joy, de guardia</b><small>Apoyo moral Nuzlocke</small></div>
        <button type="button" class="cbot-x" id="cbotClose" aria-label="Cerrar chat">&times;</button></header>
      <p class="cbot-note">Soy un bot de frases, no un profesional. Nada de lo que escribas sale de tu navegador ni se guarda.</p>
      <div class="cbot-log" id="cbotLog" role="log" aria-live="polite"></div>
      <div class="cbot-quick" id="cbotQuick"></div>
      <form class="cbot-form" id="cbotForm" autocomplete="off">
        <input id="cbotIn" type="text" maxlength="300" placeholder="Cuéntame qué tal vas…" aria-label="Tu mensaje">
        <button type="submit" class="cbot-send" aria-label="Enviar">&#10148;</button>
      </form>
    </section>`;
  document.body.appendChild(root);
  const $ = (id) => root.querySelector("#" + id);
  const fab = $("cbotFab"), panel = $("cbotPanel"), log = $("cbotLog"), input = $("cbotIn"), quick = $("cbotQuick");
  let busy = false;

  const bubble = (who, text) => {
    const d = document.createElement("div");
    d.className = "cbot-m cbot-" + who;
    d.textContent = text;
    log.appendChild(d); log.scrollTop = log.scrollHeight;
    return d;
  };
  const setOpen = (o) => {
    panel.hidden = !o; fab.setAttribute("aria-expanded", o); root.classList.toggle("open", o);
    if (o) { if (!log.children.length) welcome(); input.focus(); } else fab.focus();
  };
  const welcome = () => {
    bubble("bot", "¡Hola, entrenador! Soy Joy, la enfermera de guardia. No te curo los Pokémon caídos, pero sí el ánimo. ¿Qué tal vas?");
    quick.innerHTML = RAPIDAS.map((q) => `<button type="button" class="cbot-chip">${esc(q)}</button>`).join("");
  };
  const send = (txt) => {
    txt = txt.trim().slice(0, 300);
    if (!txt || busy) return;
    quick.innerHTML = ""; input.value = "";
    bubble("user", txt);
    const r = reply(txt, st);
    const show = () => {
      const m = bubble("bot", r.text); if (r.grave) m.classList.add("cbot-care");
      busy = false;
    };
    busy = true;
    if (reduce.matches) return show();
    const t = bubble("bot", "escribiendo…"); t.classList.add("cbot-typing");
    setTimeout(() => { t.remove(); show(); }, 500 + Math.random() * 400);
  };

  fab.onclick = () => setOpen(panel.hidden);
  $("cbotClose").onclick = () => setOpen(false);
  $("cbotForm").onsubmit = (e) => { e.preventDefault(); send(input.value); };
  quick.onclick = (e) => { const b = e.target.closest(".cbot-chip"); if (b) send(b.textContent); };
  panel.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } });
}

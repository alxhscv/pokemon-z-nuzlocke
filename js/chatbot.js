// UI del chatbot de apoyo moral (Enfermera Joy). IA (Gemini) con caída a un bot de frases local; nada se guarda.
import { esc } from "./core.js";
import { reply, estadoInicial, pideImagen } from "./chatbot-logic.js?v=5";
import { askAI, askImage, aiAvailable, msUntilNext, errKind } from "./chatbot-ai.js?v=10";

const SPRITE = "img/joy.png";   // enfermera (sprite de entrenador, local)
const RAPIDAS = ["Se me ha muerto un Pokémon", "Un jefe me ha ganado", "Estoy de mala racha capturando"];
const MAX = 2000;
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
      <header class="cbot-head">${av}<div><b id="cbotName">Enfermera Joy, de guardia</b><small id="cbotAI" class="cbot-ai" role="status">IA: se comprueba al escribir</small></div>
        <button type="button" class="cbot-new" id="cbotNew" title="Borrar la conversación y empezar de nuevo">Nueva</button>
        <button type="button" class="cbot-info" id="cbotInfo" aria-expanded="false" aria-controls="cbotNote" aria-label="Información sobre privacidad" title="Información sobre privacidad">i</button>
        <button type="button" class="cbot-x" id="cbotClose" aria-label="Cerrar chat">&times;</button></header>
      <p class="cbot-note" id="cbotNote" hidden>Soy un bot, no un profesional. Las respuestas las genera una IA externa (Google Gemini); tu mensaje se envía a su servidor. No escribas datos personales. Las descripciones para crear imágenes se envían a Cloudflare. Los mensajes de malestar serio nunca se envían.</p>
      <div class="cbot-log" id="cbotLog" role="log" aria-live="polite"></div>
      <div class="cbot-quick" id="cbotQuick"></div>
      <form class="cbot-form" id="cbotForm" autocomplete="off">
        <input id="cbotIn" type="text" maxlength="${MAX}" placeholder="Cuéntame qué tal vas…" aria-label="Tu mensaje" aria-describedby="cbotCount">
        <button type="button" class="cbot-img" id="cbotImg" aria-label="Crear imagen con lo escrito" title="Crear imagen con lo escrito"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="M4 18l5-5 4 4 3-3 4 4"/></svg></button>
        <button type="submit" class="cbot-send" id="cbotSend" aria-label="Enviar">&#10148;</button>
      </form>
      <div class="cbot-count" id="cbotCount" aria-live="off"></div>
    </section>`;
  document.body.appendChild(root);
  const $ = (id) => root.querySelector("#" + id);
  const fab = $("cbotFab"), panel = $("cbotPanel"), log = $("cbotLog"), input = $("cbotIn"), quick = $("cbotQuick");
  const sendBtn = $("cbotSend"), imgBtn = $("cbotImg"), aiEl = $("cbotAI"), count = $("cbotCount");

  let busy = false, ctl = null, downAt = 0, noticed = false;
  const hist = [];   // solo en memoria; incluye respuestas locales, nunca casos serios

  const setBusy = (b) => { busy = b; sendBtn.disabled = imgBtn.disabled = b; };
  const setAI = (ok, txt) => { aiEl.textContent = txt; aiEl.classList.toggle("on", ok === true); aiEl.classList.toggle("off", ok === false); };
  const bubble = (who, text) => {
    const d = document.createElement("div");
    d.className = "cbot-m cbot-" + who;
    d.textContent = text;
    log.appendChild(d); log.scrollTop = log.scrollHeight;
    return d;
  };
  const updCount = () => { const n = input.value.length; count.textContent = n >= MAX - 200 ? `${n}/${MAX}` : ""; count.classList.toggle("max", n >= MAX); };
  const welcome = () => {
    bubble("bot", "¡Hola, entrenador! Soy Joy, la enfermera de guardia. No te curo los Pokémon caídos, pero sí el ánimo. ¿Qué tal vas?");
    quick.innerHTML = RAPIDAS.map((q) => `<button type="button" class="cbot-chip">${esc(q)}</button>`).join("");
  };
  const cancel = () => { if (ctl) { ctl.abort(); ctl = null; } log.querySelector(".cbot-typing")?.remove(); setBusy(false); };
  let pending = "";
  const setOpen = (o) => {
    if (!o) { if (busy && pending) { input.value = pending; updCount(); } cancel(); }
    panel.hidden = !o; fab.setAttribute("aria-expanded", o); root.classList.toggle("open", o);
    if (o) { if (!log.children.length) welcome(); input.focus(); } else fab.focus();
  };
  const reset = () => {
    cancel(); log.textContent = ""; quick.textContent = ""; hist.length = 0;
    Object.assign(st, estadoInicial()); noticed = false; input.value = ""; updCount();
    welcome(); input.focus();
  };
  const sleep = (ms, signal) => new Promise((res) => {
    const t = setTimeout(res, ms);
    signal.addEventListener("abort", () => { clearTimeout(t); res(); }, { once: true });
  });
  const retryChip = (txt) => {
    quick.textContent = "";
    const b = document.createElement("button");
    b.type = "button"; b.className = "cbot-chip cbot-retry"; b.textContent = "Reintentar con la IA";
    b.onclick = () => { quick.textContent = ""; downAt = 0; hist.length -= 2; lastBot?.remove(); send(txt, true); };
    quick.appendChild(b);
  };
  let lastBot = null;

  const draw = async (txt, t, signal) => {   // la imagen no entra en hist
    const done = () => { t.remove(); setBusy(false); ctl = null; };
    try {
      const src = await askImage(txt, { signal });
      if (signal.aborted) return;
      done();
      const img = document.createElement("img");
      img.onload = () => { log.scrollTop = log.scrollHeight; };
      img.alt = txt; img.src = src;
      bubble("bot", "").appendChild(img);
    } catch (e) {
      if (signal.aborted) return;
      done();
      if (errKind(e) === "rate") bubble("bot", "Vas muy rápido, espera un poco y prueba otra vez.");
      else bubble("bot", "No he podido crear la imagen ahora. Prueba más tarde.").classList.add("cbot-sys");
      if (!input.value) { input.value = txt; updCount(); }
    }
  };

  const send = async (txt, retry = false, image = false) => {
    txt = txt.trim().slice(0, MAX);
    if (!txt || busy) return;
    pending = txt;
    const dibujo = pideImagen(txt) || (image ? txt : null);   // pedirlo escribiendo vale igual que el botón
    quick.textContent = ""; input.value = ""; updCount();
    if (!retry) bubble("user", txt);
    const r = reply(txt, st);   // el detector local va SIEMPRE primero
    setBusy(true);
    const mine = ctl = new AbortController();
    const t = bubble("bot", dibujo && !r.grave && !st.serious ? "dibujando" : "escribiendo"); t.classList.add("cbot-typing");
    const show = (text, grave) => {
      t.remove(); setBusy(false); ctl = null;
      const m = bubble("bot", text); if (grave) m.classList.add("cbot-care");
      lastBot = m; return m;
    };
    const local = () => { hist.push({ role: "user", content: txt }, { role: "assistant", content: r.text }); return show(r.text, false); };
    // serio (o seguimiento tras un caso serio): solo bot local, nada a la red ni al historial
    if (r.grave || st.serious) {
      await sleep(reduce.matches ? 0 : 500 + Math.random() * 400, mine.signal);
      if (!mine.signal.aborted) show(r.text, r.grave);
      return;
    }
    if (dibujo) return draw(dibujo, t, mine.signal);
    if (!aiAvailable(Date.now(), downAt)) {   // IA caída hace poco: frases sin insistir
      await sleep(reduce.matches ? 0 : 400 + Math.random() * 300, mine.signal);
      if (!mine.signal.aborted) local();
      return;
    }
    const wait = msUntilNext() && msUntilNext() + 50;   // cooldown: se espera con "escribiendo" en vez de contestar enlatado
    if (wait) { await sleep(wait, mine.signal); if (mine.signal.aborted) return; }
    const h = [...hist, { role: "user", content: txt }];
    try {
      const out = await askAI(h, { signal: mine.signal });
      if (mine.signal.aborted) return;
      hist.push(h.at(-1), { role: "assistant", content: out });
      downAt = 0; noticed = false; setAI(true, "IA conectada");
      show(out, false);
    } catch (e) {
      if (mine.signal.aborted) return;
      const k = errKind(e);
      if (k === "rate") { show("Vas muy rápido, espera un poco y prueba otra vez.", false); return; }   // no cuenta como caída ni entra al historial
      if (k !== "bad") { downAt = Date.now(); setAI(false, "Modo frases (IA no disponible)"); }
      local();
      if (k === "down" || k === "net") {
        if (!noticed) { noticed = true; bubble("bot", "La IA no está disponible ahora; te respondo con mis frases.").classList.add("cbot-sys"); }
        if (k === "net") retryChip(txt);
      }
    }
  };

  fab.onclick = () => setOpen(panel.hidden);
  $("cbotClose").onclick = () => setOpen(false);
  $("cbotNew").onclick = reset;
  $("cbotInfo").onclick = (e) => { const n = $("cbotNote"); n.hidden = !n.hidden; e.currentTarget.setAttribute("aria-expanded", String(!n.hidden)); };
  $("cbotForm").onsubmit = (e) => { e.preventDefault(); send(input.value); };
  imgBtn.onclick = () => {
    if (input.value.trim()) return send(input.value, false, true);
    input.focus(); bubble("bot", "Escribe qué quieres que dibuje y pulsa el botón de imagen.").classList.add("cbot-sys");
  };
  input.addEventListener("input", updCount);
  quick.onclick = (e) => { const b = e.target.closest(".cbot-chip:not(.cbot-retry)"); if (b) send(b.textContent); };
  panel.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } });
}

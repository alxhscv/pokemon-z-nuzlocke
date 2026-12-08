// Banners de casas de apuestas de PARODIA (marcas inventadas, es una broma). Solo existen mientras se está en el Casino:
// startBanners() al entrar, stopBanners() al salir quita nodos, timers y listeners.
import { esc, toast } from "./core.js";

const ADS = [
  { b: "Poképuesta Max", c: "¡Bono de bienvenida del 1000 % en Pokéballs!", s: "Pokéballs no incluidas", k: 0 },
  { b: "Magikarp Bet", c: "Apuesta sin riesgo (riesgo incluido)", s: "Condiciones: todas", k: 1 },
  { b: "Ludopatía Z", c: "Tu primer combate Nuzlocke GRATIS", s: "El segundo te lo cobra Brock", k: 2 },
  { b: "Casino Gengar", c: "Doblamos tu saldo… en el Mundo Espejo", s: "Fantasmal de verdad", k: 3 },
  { b: "Pikachu Bet 777", c: "¡Cuota x9999 a que Ash no gana la Liga!", s: "Estadísticamente acertado", k: 4 },
  { b: "Magikarp Jackpot", c: "Salpicadura segura: 0 % de victorias garantizado", s: "Gana la casa. Y Gyarados", k: 1 },
  { b: "Snorlax Slots", c: "Juega mientras duermes (nosotros también cobramos)", s: "Bloquea la ruta y tu cartera", k: 3 },
  { b: "Meowth Cash", c: "Pay Day: tú pagas, nosotros cobramos", s: "Nyahaha", k: 0 },
];
const FOOT = "+18 · Juega con responsabilidad · (esto es una broma)";
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
let nodes = [], timers = [], onKey = null, active = false, btn = null;
const KEY = "pz_casino_ads_off";
const isOff = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };

const adHTML = (a, cls = "") => `<button type="button" class="cb-ad cb-k${a.k} ${cls}" data-cb-joke><span class="cb-brand">${esc(a.b)}</span><span class="cb-claim">${esc(a.c)}</span><small class="cb-sub">${esc(a.s)}</small><span class="cb-cta" aria-hidden="true">¡JUGAR YA!</span></button>`;
const add = (el, parent) => { parent.appendChild(el); nodes.push(el); return el; };
const mk = (tag, cls, html, label) => { const e = document.createElement(tag); e.className = cls; if (html) e.innerHTML = html; if (label) e.setAttribute("aria-label", label); return e; };

function paintBtn() {
  const off = isOff();
  btn.textContent = off ? "📢 Mostrar anuncios" : "🚫 Ocultar anuncios";
  btn.setAttribute("aria-pressed", String(off));
}

export function startBanners(panel) {
  if (active || !panel) return;
  active = true;
  btn = mk("button", "cb-toggle");
  btn.type = "button";
  const bar = panel.querySelector(".cas-bar"); // junto a Sonido/Reiniciar; en Gacha el CSS oculta toda la barra
  bar ? bar.appendChild(btn) : panel.prepend(btn);
  paintBtn();
  btn.onclick = () => {
    const off = !isOff();
    try { localStorage.setItem(KEY, off ? "1" : "0"); } catch {}
    clearAds(); paintBtn();
    if (!off) showAds(panel);
  };
  if (!isOff()) showAds(panel);
}

function showAds(panel) {
  const head = null; // el Casino ya no tiene cabecera: el CSS ordena marquesina y banner con "order"

  // marquesina
  const items = ADS.map((a) => `<span class="cb-mi cb-k${a.k}"><b>${esc(a.b)}</b> ${esc(a.c)}</span>`).join("");
  const strip = mk("div", "cb-strip", `<div class="cb-track">${items}<span aria-hidden="true">${items}</span></div>`, "Publicidad de parodia");
  strip.setAttribute("role", "region");
  head ? head.after(strip) : panel.prepend(strip);
  nodes.push(strip);

  // banner central que rota
  let i = 0;
  const hero = mk("div", "cb-hero", "", "Anuncio rotatorio de parodia");
  hero.setAttribute("role", "region");
  const paint = () => { hero.innerHTML = adHTML(ADS[i % ADS.length], reduced() ? "" : "cb-blink") + `<small class="cb-tag">Publicidad</small>`; };
  paint(); strip.after(hero); nodes.push(hero);

  // laterales (solo pantallas anchas; el CSS los oculta si no caben)
  const side = ["cb-l", "cb-r"].map((c, n) => { const e = mk("aside", `cb-side ${c}`, "", "Publicidad de parodia"); document.body.appendChild(e); nodes.push(e); return [e, n]; });
  const paintSide = () => side.forEach(([e, n]) => { e.innerHTML = adHTML(ADS[(i + 2 + n * 3) % ADS.length], reduced() ? "" : "cb-blink") + `<small class="cb-tag">Publicidad</small>`; });
  paintSide();
  if (!reduced()) timers.push(setInterval(() => { if (document.hidden) return; i++; paint(); paintSide(); }, 6500));

  // pie
  add(mk("p", "cb-foot", esc(FOOT)), panel);

  // un solo clic-broma para todos los anuncios (delegado en document, se quita al salir)
  const jokes = (e) => { if (e.target.closest("[data-cb-joke]")) toast("Es una broma: aquí no hay bono que reclamar. Ni casa de apuestas.", false); };
  document.addEventListener("click", jokes);
  timers.push({ off: () => document.removeEventListener("click", jokes) });

  // pop-up descartable, una vez por entrada; no es modal (no bloquea el Blackjack)
  timers.push(setTimeout(() => {
    const a = ADS[Math.floor(Math.random() * ADS.length)];
    const pop = mk("div", "cb-pop", `<button type="button" class="cb-x" aria-label="Cerrar anuncio">✕</button><b class="cb-ph">¡OFERTA ÚNICA!</b>${adHTML(a, reduced() ? "" : "cb-blink")}<small class="cb-tag">Publicidad · broma</small>`, "Anuncio emergente de parodia");
    pop.setAttribute("role", "dialog");
    add(pop, document.body);
    const close = () => { pop.remove(); nodes = nodes.filter((n) => n !== pop); if (onKey) { document.removeEventListener("keydown", onKey); onKey = null; } };
    pop.querySelector(".cb-x").onclick = close;
    onKey = (e) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) close(); };
    document.addEventListener("keydown", onKey);
  }, 1500));
}

export function stopBanners() {
  if (!active) return;
  active = false;
  clearAds();
  if (btn) btn.remove();
  btn = null;
}

function clearAds() {
  timers.forEach((t) => (t.off ? t.off() : (clearInterval(t), clearTimeout(t))));
  timers = [];
  if (onKey) document.removeEventListener("keydown", onKey);
  onKey = null;
  nodes.forEach((n) => n.remove());
  nodes = [];
}

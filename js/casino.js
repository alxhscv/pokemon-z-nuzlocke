// Pestaña Casino: subpestañas Blackjack, Tragaperras, Ruleta, Dados, Minas y Plinko (saldo local, casino-wallet) y Apuestas deportivas (Fichas reales). Tolera que falte algún id del HTML.
import { $, S, db } from "./core.js";
import { ask } from "./dex.js";
import { pushCoins } from "./api.js";
import { getBalance, onBalance, recharge, resetWallet } from "./casino-wallet.js";
import { isMuted, setMuted } from "./casino-audio.js";
import { mountBlackjack } from "./casino-bj.js";
import { mountApuestas } from "./apuestas.js";
import { mountSlots } from "./casino-slots.js?v=8";
import { mountRuleta } from "./casino-ruleta.js";
import { mountDados } from "./casino-dados.js";
import { mountMinas } from "./casino-minas.js";
import { mountPlinko } from "./casino-plinko.js?v=3";
import { mountGacha, refreshGacha } from "./casino-gacha.js";

let shown = getBalance(), raf = 0, ready = false, current = "gacha", gachaOn = false, pickFn = null;
// juegos nuevos: se montan al abrir su subpestaña y se desmontan (stop) al salir del Casino; la vista guarda el id del contenedor
const GAMES = { slots: ["casSlots", mountSlots], roul: ["casRoul", mountRuleta], dice: ["casDice", mountDados], mines: ["casMines", mountMinas], plinko: ["casPlinko", mountPlinko] };
const live = {};
export function stopCasino(keep) { for (const k in live) if (k !== keep) { live[k].stop(); delete live[k]; if ($(GAMES[k][0])) $(GAMES[k][0]).textContent = ""; } }

// el contador sube/baja animado hacia el saldo real
function animateTo(target) {
  cancelAnimationFrame(raf);
  const from = shown, t0 = performance.now(), reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const step = (t) => {
    const k = reduce ? 1 : Math.min(1, (t - t0) / 600);
    shown = Math.round(from + (target - from) * (1 - Math.pow(1 - k, 3)));
    if ($("casBal")) $("casBal").textContent = shown;
    if (k < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  const box = $("casBalBox");
  if (box) { box.classList.remove("up", "down"); void box.offsetWidth; if (target !== from) box.classList.add(target > from ? "up" : "down"); }

}

// abre una subpestaña desde fuera (p. ej. selectTab("gacha") de shell.js)
export function openCasinoTab(k) { initCasino(); pickFn?.(k); }

export function initCasino() {
  if (ready) { if (GAMES[current]) mountGame(current); if (current === "gacha") refreshGacha(); return; }
  ready = true;
  onBalance(animateTo);
  // ranking de monedas: envío con debounce al servidor (silencioso; el saldo lo manda el cliente, ficticio)
  let ct = 0, last = -1, tries = 0;
  const send = () => {
    clearTimeout(ct); const b = getBalance();
    if (!S.user) return;
    if (!S.myPlayer) { if (tries++ < 5) ct = setTimeout(send, 3000); return; }   // aún cargando: reintenta (máx. 5)
    tries = 0; if (b === last) return;
    last = b; pushCoins(b).catch((e) => { last = -1; console.warn("casino coins:", e.message); });
  };
  onBalance(() => { clearTimeout(ct); ct = setTimeout(send, 2000); });
  db.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_OUT" || ev === "SIGNED_IN") { last = -1; tries = 0; if (ev === "SIGNED_IN") { clearTimeout(ct); ct = setTimeout(send, 3000); } } });   // otro usuario → reenviar
  setTimeout(send, 3000); addEventListener("pagehide", send);   // sin keepalive: pushCoins usa el cliente supabase (RPC con token), fetch manual no es trivial
  if ($("casBal")) $("casBal").textContent = shown;
  if ($("casRecharge")) { $("casRecharge").onclick = recharge; }
  if ($("casReset")) $("casReset").onclick = async () => { if (await ask("¿Seguro que quieres volver al saldo inicial?", "Reiniciar")) resetWallet(); };
  const m = $("casMute");
  if (m) {
    const mute = () => { m.textContent = isMuted() ? "Sonido: no" : "Sonido: sí"; m.setAttribute("aria-pressed", String(isMuted())); };
    m.onclick = () => { setMuted(!isMuted()); mute(); };
    mute();
  }
  if ($("casBj")) mountBlackjack($("casBj"));
  initSubtabs();
}

function mountGame(k) {
  const host = $(GAMES[k][0]);
  if (host && !live[k]) live[k] = GAMES[k][1](host);
}

// subpestañas con patrón WAI-ARIA: flechas/Inicio/Fin mueven el foco y activan
function initSubtabs() {
  const tabs = [...document.querySelectorAll(".cas-tab[data-cas]")];
  const pick = (k, focus) => {
    tabs.forEach((t) => { const on = t.dataset.cas === k; t.classList.toggle("active", on); t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1; if (on && focus) t.focus(); });
    current = k; stopCasino(k);
    $("panel-casino")?.setAttribute("data-cas", k);   // el CSS oculta anuncios y saldo ficticio en Gacha   // al cambiar de juego el anterior se cierra (cobra lo pendiente y suelta temporizadores)
    const ids = { bj: "casBj", bets: "casBets", gacha: "casGacha", ...Object.fromEntries(Object.entries(GAMES).map(([g, [id]]) => [g, id])) };
    for (const g in ids) if ($(ids[g])) $(ids[g]).hidden = g !== k;
    const v = $(ids[k]);
    if (v) { v.classList.remove("cas-in"); void v.offsetWidth; v.classList.add("cas-in"); }
    if (k === "bets" && v) mountApuestas(v);
    if (GAMES[k]) mountGame(k);
    if (k === "gacha" && $("gachaRoot")) { if (!gachaOn) { gachaOn = true; mountGacha($("gachaRoot")); } refreshGacha(); }   // se monta al abrirla, no al entrar en el Casino
  };
  pickFn = pick;
  pick("gacha");   // Gacha es la primera subpestaña y se abre por defecto
  tabs.forEach((t, i) => {
    t.onclick = () => pick(t.dataset.cas);
    t.onkeydown = (e) => {
      const j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (j === undefined) return;
      e.preventDefault(); pick(tabs[(j + tabs.length) % tabs.length].dataset.cas, true);
    };
  });
}

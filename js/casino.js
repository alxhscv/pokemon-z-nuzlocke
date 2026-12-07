// Pestaña Casino: subpestañas Blackjack (saldo local, casino-wallet) y Apuestas deportivas (Fichas reales). Tolera que falte algún id del HTML.
import { $ } from "./core.js";
import { ask } from "./dex.js";
import { getBalance, onBalance, recharge, resetWallet } from "./casino-wallet.js";
import { isMuted, setMuted } from "./casino-audio.js";
import { mountBlackjack } from "./casino-bj.js";
import { mountApuestas } from "./apuestas.js";

let shown = getBalance(), raf = 0, ready = false;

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
  if ($("casRecharge")) $("casRecharge").hidden = target !== 0;
}

export function initCasino() {
  if (ready) return;
  ready = true;
  onBalance(animateTo);
  if ($("casBal")) $("casBal").textContent = shown;
  if ($("casRecharge")) { $("casRecharge").hidden = getBalance() !== 0; $("casRecharge").onclick = recharge; }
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

// subpestañas con patrón WAI-ARIA: flechas/Inicio/Fin mueven el foco y activan
function initSubtabs() {
  const tabs = [...document.querySelectorAll(".cas-tab[data-cas]")];
  const pick = (k, focus) => {
    tabs.forEach((t) => { const on = t.dataset.cas === k; t.classList.toggle("active", on); t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1; if (on && focus) t.focus(); });
    const bj = $("casBj"), bt = $("casBets");
    if (bj) bj.hidden = k !== "bj"; if (bt) bt.hidden = k !== "bets";
    const v = k === "bj" ? bj : bt;
    if (v) { v.classList.remove("cas-in"); void v.offsetWidth; v.classList.add("cas-in"); }
    if (k === "bets" && bt) mountApuestas(bt);
  };
  tabs.forEach((t, i) => {
    t.onclick = () => pick(t.dataset.cas);
    t.onkeydown = (e) => {
      const j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (j === undefined) return;
      e.preventDefault(); pick(tabs[(j + tabs.length) % tabs.length].dataset.cas, true);
    };
  });
}

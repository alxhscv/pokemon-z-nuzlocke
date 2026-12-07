// Pestaña Casino: solo Blackjack, con saldo local (casino-wallet). Tolera que falte algún id del HTML.
import { $ } from "./core.js";
import { ask } from "./dex.js";
import { getBalance, onBalance, recharge, resetWallet } from "./casino-wallet.js";
import { isMuted, setMuted } from "./casino-audio.js";
import { mountBlackjack } from "./casino-bj.js";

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
}

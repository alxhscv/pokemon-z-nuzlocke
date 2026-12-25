import { fillProfile } from "./perfil.js";
import { loadMissions } from "./misiones.js";
import { renderRanking } from "./ranking.js";
import { renderAlbum } from "./album.js";
import { renderMercado } from "./mercado.js";
import { initCasino, stopCasino, openCasinoTab } from "./casino.js";
import { startBanners, stopBanners } from "./casino-banners.js";
import { mountJuicios, stopJuicios } from "./juicios.js";
import { mountRuletaLocke, stopRuletaLocke } from "./ruleta-locke.js";
import { loadDex } from "./pokedex.js";
import { mountTipos } from "./tipostab.js?v=3";
import { $, S, toast } from "./core.js";

// modo admin: atributo en <html> y botón de la cabecera. #userInfo cambia de clase al entrar y al cerrar sesión, con S ya actualizado
function syncAdmin() {
  document.documentElement.toggleAttribute("data-admin", S.isAdmin);
  $("menuMode").classList.toggle("hidden", !S.canToggleAdmin);
  $("menuMode").setAttribute("aria-pressed", String(S.isAdmin));
}
if ($("userInfo")) new MutationObserver(syncAdmin).observe($("userInfo"), { attributes: true, attributeFilter: ["class"] });

// en escritorio el menú es vertical (mismo corte que styles.css): flechas arriba/abajo; izquierda/derecha ya las pone app.js
const side = matchMedia("(min-width: 1000px)");
const orient = () => $("tabs")?.setAttribute("aria-orientation", side.matches ? "vertical" : "horizontal");
side.addEventListener("change", orient);
orient();
$("tabs")?.addEventListener("keydown", (e) => {
  const d = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
  if (!d || !side.matches) return;
  e.preventDefault();
  const tabs = [...$("tabs").querySelectorAll(".tab:not(.hidden)")];
  const n = tabs[(tabs.indexOf(e.target) + d + tabs.length) % tabs.length];
  n.focus(); selectTab(n.dataset.tab);
});

// pestañas
export function selectTab(name) {
  const sub = name === "gacha" ? name : "";   // el Gacha vive dentro del Casino
  if (sub) name = "casino";
  document.querySelectorAll(".tab").forEach((b) => {
    const on = b.dataset.tab === name;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", on ? "true" : "false");
    if (on) b.scrollIntoView({ block: "nearest", inline: "nearest" });   // barra móvil y menú lateral con desplazamiento
  });
  document.querySelectorAll(".panel").forEach((p) => p.classList.toggle("active", p.id === "panel-" + name));
  if (name === "perfil") fillProfile();
  if (name === "misiones") loadMissions();
  if (name === "ranking") renderRanking();
  if (name === "arena") { const f = $("arenaFrame"); if (!f.src) f.src = f.dataset.src; } // carga perezosa
  if (name === "dex") loadDex();
  if (name === "tipos") mountTipos();
  if (name === "casino") { initCasino(); startBanners($("panel-casino")); } else { stopBanners(); stopCasino(); }   // los banners (broma) solo viven dentro del Casino
  if (name === "juicios") mountJuicios($("juiciosRoot")); else stopJuicios();
  if (name === "ruleta") mountRuletaLocke($("ruletaRoot")); else stopRuletaLocke();
  if (sub) openCasinoTab(sub);
  if (name === "album") renderAlbum();
  if (name === "mercado") renderMercado();
}

// tema claro/oscuro (botón + prefers-color-scheme por defecto)
export function currentTheme() {
  const set = document.documentElement.getAttribute("data-theme");
  if (set) return set;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
export function toggleTheme() {
  if (document.documentElement.dataset.skin) return toast("Este tema tiene su propio modo. Elige Clásico en Perfil para alternar claro y oscuro.");
  const next = currentTheme() === "dark" ? "light" : "dark";
  const apply = () => { document.documentElement.setAttribute("data-theme", next); applyThemeIcon(); };
  try { localStorage.setItem("theme", next); } catch (e) {}
  // crossfade único de toda la página (evita que cada elemento transicione por su cuenta); sin él o con reduced-motion, cambio directo
  if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) document.startViewTransition(apply);
  else apply();
}
export function toggleMenu() { const o = $("userMenu").classList.toggle("hidden"); $("userChip").setAttribute("aria-expanded", String(!o)); }
export function closeMenu() { $("userMenu")?.classList.add("hidden"); $("userChip")?.setAttribute("aria-expanded", "false"); }
export function applyThemeIcon() {
  const dark = currentTheme() === "dark";
  // el icono y el texto muestran el tema ACTUAL
  document.querySelector(".icon-moon")?.classList.toggle("hidden", !dark);
  document.querySelector(".icon-sun")?.classList.toggle("hidden", dark);
  $("themeName").textContent = $("menuThemeName").textContent = dark ? "Oscuro" : "Claro";
  $("themeToggle")?.toggleAttribute("aria-disabled", !!document.documentElement.dataset.skin);
  $("themeToggle")?.setAttribute("aria-label", dark ? "Cambiar a tema claro" : "Cambiar a tema oscuro");
}

// skeletons mientras carga Supabase
export function showSkeletons() {
  const sk = `<div class="skel skel-mon"></div>`.repeat(3);
  for (const st of ["team", "box", "dead"]) $("list-" + st).innerHTML = sk;
}

import { $, esc } from "./core.js";

// Ventana de información de objetos, habilidades y naturalezas. Datos: data/info.json (Fakedex). Cualquier [data-info="tipo|nombre"] abre la ventana.
const ICON = "https://assets.fakedex.es/fakedex/z/sprites/Icons/item";
const ST = { at: "Ataque", de: "Defensa", ae: "Ataque Esp.", ds: "Defensa Esp.", ve: "Velocidad" };
const NAT = { Fuerte: 0, Huraña: "at de", Audaz: "at ve", Firme: "at ae", Pícara: "at ds", Osada: "de at", Dócil: 0, Plácida: "de ve", Agrio: "de ae", Floja: "de ds", Miedosa: "ve at", Activa: "ve de",
  Seria: 0, Alegre: "ve ae", Ingenua: "ve ds", Modesta: "ae at", Afable: "ae de", Mansa: "ae ve", Tímida: 0, Alocada: "ae ds", Serena: "ds at", Amable: "ds de", Grosera: "ds ve", Cauta: "ds ae", Rara: 0 };
let INFO = { i: {}, a: {} };
export const items = () => Object.keys(INFO.i);
export const abilityOf = (n) => INFO.a[n];
let SP = null;   // data/dex.json: habilidades normales por especie (s[id].ab)
export const loadSpecies = async () => (SP ??= await fetch("data/dex.json").then((r) => r.json()).catch(() => ({ s: {} })));
export const abilitiesOf = (id) => SP?.s[id]?.ab || [];
export const loadInfo = () => fetch("data/info.json").then((r) => r.json()).then((d) => (INFO = d)).catch(() => {});

export const itemIcon = (n) => { const id = INFO.i[n]?.[0]; return id ? `<img class="iicon" src="${ICON}${String(id).padStart(3, "0")}.png" alt="" width="24" height="24" loading="lazy" onerror="this.remove()">` : ""; };
// Chips de equipo (objeto con icono, habilidad, naturaleza); cada uno abre su descripción
export const gearChips = ({ item, ability, nature }) =>
  [item && `<span class="gchip" data-info="i|${esc(item)}">${itemIcon(item)}${esc(item)}</span>`,
   ability && `<span class="gchip" data-info="a|${esc(ability)}">${esc(ability)}</span>`,
   nature && `<span class="gchip" data-info="n|${esc(nature)}">${esc(nature)}</span>`].filter(Boolean).join("");

export function openInfo(kind, name) {
  let tag, body;
  if (kind === "i") { tag = "Objeto"; body = INFO.i[name]?.[1]; }
  else if (kind === "r") {   // habilidad al azar: lista de las posibles con su descripción
    $("infoBody").innerHTML = `<p class="muted">Habilidad al azar</p><h3>Una de estas</h3><p class="muted">El juego no la fija: sale una de las normales de la especie.</p><ul class="alist">${name.split("|").map((a) => `<li><b>${esc(a)}</b><br>${esc(INFO.a[a]) || "Sin descripción."}</li>`).join("")}</ul>`;
    return $("infoDialog").showModal();
  } else if (kind === "a") { tag = "Habilidad"; body = INFO.a[name]; }
  else {
    tag = "Naturaleza";
    const [up, down] = (NAT[name] || "").split(" ");
    body = up ? `Sube ${ST[up]} un 10 % y baja ${ST[down]} un 10 %.` : "Neutra: no sube ni baja ninguna estadística.";
  }
  $("infoBody").innerHTML = `<p class="muted">${tag}</p><h3>${kind === "i" ? itemIcon(name) : ""}${esc(name)}</h3><p>${esc(body) || "Sin descripción."}</p>`;
  $("infoDialog").showModal();
}
export function wireInfo() {
  $("infoClose").onclick = () => $("infoDialog").close();
  // en captura: las tarjetas de Pokémon son botones y abrirían el editor
  document.addEventListener("click", (e) => {
    const c = e.target.closest("[data-info]");
    if (!c) return;
    e.stopPropagation();
    const [k, ...n] = c.dataset.info.split("|");
    openInfo(k, n.join("|"));
  }, true);
}

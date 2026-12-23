import { $, esc } from "./core.js";
import { TIPOS, mult, fmt } from "./tipos.js";
import { TIPO } from "./mons.js";
import { selectTab } from "./shell.js";

const nom = (t) => TIPO[t] || t;
let built = false;

function build() {
  const head = TIPOS.map((t) => `<th scope="col" class="t-${t}" title="${esc(nom(t))}"><span>${esc(nom(t).slice(0, 3))}</span></th>`).join("");
  const rows = TIPOS.map((a) => `<tr><th scope="row" class="t-${a}"><span class="f">${esc(nom(a))}</span><span class="s">${esc(nom(a).slice(0, 3))}</span></th>${TIPOS.map((d) => {
    const m = mult(a, [d]);
    const c = m === 2 ? "x2" : m === 0.5 ? "xh" : m === 0 ? "x0" : "";
    const txt = m === 2 ? "2" : m === 0.5 ? "½" : m === 0 ? "0" : "";
    return `<td class="${c}" title="${esc(nom(a))} contra ${esc(nom(d))}: ${fmt(m)}" aria-label="${esc(nom(a))} contra ${esc(nom(d))}: ${fmt(m)}">${txt}</td>`;
  }).join("")}</tr>`).join("");
  $("tiposBody").innerHTML = `<div class="tipos-scroll"><table class="tipos-tbl"><thead><tr><td></td>${head}</tr></thead><tbody>${rows}</tbody></table></div>
    <p class="tipos-leg"><i class="x2">2</i> Muy eficaz (×2) <i class="xh">½</i> Poco eficaz (×½) <i class="x0">0</i> Sin efecto · Vacío: normal</p>
    <p class="muted tipos-more">¿Quieres el calculador completo (habilidades, teratipo, equipo)? Ve a la pestaña <a href="#" id="tiposGo">Calculadora</a>.</p>`;
  $("tiposGo").onclick = (e) => { e.preventDefault(); $("tiposDialog").close(); selectTab("tipos"); };
}

export function wireTipos() {
  $("typesBtn").onclick = () => { if (!built) { build(); built = true; } $("tiposDialog").showModal(); };
  $("tiposClose").onclick = () => $("tiposDialog").close();
}

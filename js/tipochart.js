import { $, esc } from "./core.js";
import { TIPOS, mult, fmt } from "./tipos.js";
import { TIPO } from "./mons.js";

const nom = (t) => TIPO[t] || t;
const chip = (t) => `<span class="tchip t-${t}">${esc(nom(t))}</span>`;
let built = false;
const MOVIL = () => matchMedia("(max-width:600px)").matches;   // en móvil se abre en Defensor (la matriz cabe, pero la lista se lee mejor)
const S = { mode: "tabla", atk: null, def: [] };   // def: 0-2 tipos defensores

function build() {
  const head = TIPOS.map((t) => `<th scope="col" class="t-${t}" data-c="${t}"><button type="button" class="tt-h" data-def="${t}" aria-pressed="false" title="${esc(nom(t))} (defensor)"><span>${esc(nom(t).slice(0, 3))}</span></button></th>`).join("");
  const rows = TIPOS.map((a) => `<tr data-r="${a}"><th scope="row" class="t-${a}"><button type="button" class="tt-h" data-atk="${a}" aria-pressed="false" title="${esc(nom(a))} (atacante)"><span class="f">${esc(nom(a))}</span><span class="s">${esc(nom(a).slice(0, 3))}</span></button></th>${TIPOS.map((d) => {
    const m = mult(a, [d]);
    const c = m === 2 ? "x2" : m === 0.5 ? "xh" : m === 0 ? "x0" : "";
    const txt = m === 2 ? "2" : m === 0.5 ? "½" : m === 0 ? "0" : "";
    return `<td class="${c}" data-c="${d}" title="${esc(nom(a))} contra ${esc(nom(d))}: ${fmt(m)}" aria-label="${esc(nom(a))} contra ${esc(nom(d))}: ${fmt(m)}">${txt}</td>`;
  }).join("")}</tr>`).join("");
  $("tiposBody").innerHTML = `<div class="tipos-modes" role="group" aria-label="Modo">
      <button type="button" class="chip on" data-mode="tabla" aria-pressed="true">Tabla</button>
      <button type="button" class="chip" data-mode="def" aria-pressed="false">Defensor</button>
      <button type="button" class="chip" data-mode="atk" aria-pressed="false">Atacante</button></div>
    <div id="tiposPick" class="tipos-pick" hidden></div>
    <div id="tiposRes" class="tipos-res" aria-live="polite"></div>
    <div class="tipos-scroll"><table class="tipos-tbl"><thead><tr><td></td>${head}</tr></thead><tbody>${rows}</tbody></table></div>
    <p class="tipos-leg"><i class="x2">2</i> Muy eficaz (×2) <i class="xh">½</i> Poco eficaz (×½) <i class="x0">0</i> Sin efecto · Vacío: normal</p>`;
  $("tiposBody").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.mode) S.mode = b.dataset.mode;
    else if (b.dataset.atk) S.atk = S.atk === b.dataset.atk ? null : b.dataset.atk;
    else if (b.dataset.def) toggleDef(b.dataset.def);
    else if (b.dataset.pick) { if (S.mode === "atk") S.atk = b.dataset.pick; else toggleDef(b.dataset.pick); }
    else return;
    paint();
    if (b.dataset.pick) $("tiposPick").querySelector(`[data-pick="${b.dataset.pick}"]`)?.focus();   // el repintado no pierde el foco
  });
}

function toggleDef(t) {
  const i = S.def.indexOf(t);
  if (i >= 0) S.def.splice(i, 1); else S.def = [...S.def, t].slice(-2);
}

function group(list) {   // [[mult, [tipos]]...] en orden de más a menos daño
  return [4, 2, 1, 0.5, 0.25, 0].map((m) => [m, list.filter(([, x]) => x === m).map(([t]) => t)]).filter(([, l]) => l.length);
}
const groups = (g) => g.map(([m, l]) => `<div class="tr-row"><b class="tr-m m${String(m).replace(".", "")}">${fmt(m)}</b>${l.map(chip).join("")}</div>`).join("");

function paint() {
  const root = $("tiposBody");
  root.querySelectorAll("[data-mode]").forEach((b) => { const on = b.dataset.mode === S.mode; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
  const pick = $("tiposPick"), res = $("tiposRes");
  pick.hidden = S.mode === "tabla";
  $("tiposDialog").dataset.mode = S.mode;
  const sel = S.mode === "atk" ? [S.atk] : S.def;
  pick.innerHTML = S.mode === "tabla" ? "" : TIPOS.map((t) => `<button type="button" class="tchip t-${t}${sel.includes(t) ? " sel" : ""}" data-pick="${t}" aria-pressed="${sel.includes(t)}">${esc(nom(t))}</button>`).join("");
  if (S.mode === "def") {
    res.innerHTML = S.def.length ? `<p class="muted">Daño que recibe ${S.def.map(chip).join(" + ")} según el tipo del ataque:</p>${groups(group(TIPOS.map((a) => [a, mult(a, S.def)])))}` : `<p class="muted">Elige 1 o 2 tipos defensores.</p>`;
  } else if (S.mode === "atk") {
    res.innerHTML = S.atk ? `<p class="muted">Un ataque ${chip(S.atk)} contra:</p>${groups(group(TIPOS.map((d) => [d, mult(S.atk, [d])])))}` : `<p class="muted">Elige un tipo atacante.</p>`;
  } else res.innerHTML = "";
  // resalta fila/columnas y atenúa el resto
  const ra = S.atk, cd = S.def, tbl = root.querySelector(".tipos-tbl");
  tbl.classList.toggle("hl", !!ra || cd.length > 0);
  tbl.querySelectorAll("[data-r]").forEach((r) => r.classList.toggle("on", r.dataset.r === ra));
  tbl.querySelectorAll("[data-c]").forEach((c) => c.classList.toggle("on", cd.includes(c.dataset.c)));
  tbl.querySelectorAll("[data-atk]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.atk === ra));
  tbl.querySelectorAll("[data-def]").forEach((b) => b.setAttribute("aria-pressed", cd.includes(b.dataset.def)));
}

export function wireTipos() {
  $("typesBtn").onclick = () => { if (!built) { if (MOVIL()) S.mode = "def"; build(); built = true; paint(); } $("tiposDialog").showModal(); };
  $("tiposClose").onclick = () => $("tiposDialog").close();
}

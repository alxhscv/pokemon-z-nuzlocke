import { $, esc } from "./core.js";
import { TIPOS, HABILIDADES, mult, multEx, fmt, cover, blind } from "./tipos.js";
import { TIPO } from "./mons.js";

const nom = (t) => TIPO[t] || t;
const chip = (t) => `<span class="tchip t-${t}">${esc(nom(t))}</span>`;
const S = { sub: "def", def: [], hab: "", tera: "", atk: null, team: [[], [], [], [], [], []] };
const SUBS = [["def", "Defensa · Solo"], ["atk", "Ataque"], ["team", "Equipo"]];
let root = null;

const uniq = (a) => [...new Set(a)].sort((x, y) => y - x);
const group = (list, ms) => ms.map((m) => [m, list.filter(([, x]) => x === m).map(([t]) => t)]).filter(([, l]) => l.length);
const groups = (g) => g.map(([m, l]) => `<div class="tr-row"><b class="tr-m ${m > 1 ? "up" : m < 1 ? "dn" : ""} m${String(m).replace(".", "")}">${fmt(m)}</b>${l.map(chip).join("")}</div>`).join("");
const pick = (t, on, attr) => `<button type="button" class="tchip t-${t}${on ? " sel" : ""}" ${attr}="${t}" aria-pressed="${on}">${esc(nom(t))}</button>`;
const opts = (list, cur, first) => `<option value="">${first}</option>` + list.map(([v, n]) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(n)}</option>`).join("");

function viewDef() {
  const defs = S.tera ? [S.tera] : S.def;   // el teratipo sustituye a los tipos
  const rs = TIPOS.map((a) => [a, multEx(a, S.def, { hab: S.hab || undefined, tera: S.tera || undefined })]);
  const res = S.def.length || S.tera
    ? `<p class="muted">Daño que recibe ${defs.map(chip).join(" + ")}${S.hab ? ` con ${esc(HABILIDADES.find((h) => h.id === S.hab)?.nombre || "")}` : ""}:</p>${groups(group(rs, uniq(rs.map(([, m]) => m))))}`
    : `<p class="muted">Elige 1 o 2 tipos defensores.</p>`;
  return `<div class="tt-pick" role="group" aria-label="Tipos del defensor">${TIPOS.map((t) => pick(t, S.def.includes(t), "data-def")).join("")}</div>
    <div class="tt-opts"><label>Habilidad <select id="ttHab">${opts(HABILIDADES.map((h) => [h.id, h.nombre]), S.hab, "Ninguna")}</select></label>
    <label>Teratipo <select id="ttTera">${opts(TIPOS.map((t) => [t, nom(t)]), S.tera, "Ninguno")}</select></label>
    <button type="button" class="btn ghost" data-clear>Limpiar selección</button></div>
    <div class="tt-res" aria-live="polite">${res}</div>`;
}

function viewAtk() {
  const res = S.atk ? `<p class="muted">Un ataque ${chip(S.atk)} contra:</p>${groups(group(TIPOS.map((d) => [d, mult(S.atk, [d])]), [2, 1, 0.5, 0]))}` : `<p class="muted">Elige un tipo atacante.</p>`;
  return `<div class="tt-pick" role="group" aria-label="Tipo atacante">${TIPOS.map((t) => pick(t, S.atk === t, "data-atk")).join("")}</div><div class="tt-res" aria-live="polite">${res}</div>`;
}

function viewTeam() {
  const tOpts = (cur) => opts(TIPOS.map((t) => [t, nom(t)]), cur, "—");
  const mem = S.team.map((m, i) => `<div class="tt-mem"><b>${i + 1}</b><select data-m="${i}" data-s="0" aria-label="Miembro ${i + 1}, tipo 1">${tOpts(m[0])}</select><select data-m="${i}" data-s="1" aria-label="Miembro ${i + 1}, tipo 2">${tOpts(m[1])}</select></div>`).join("");
  const team = S.team.filter((m) => m.length);
  let res = `<p class="muted">Elige los tipos de hasta 6 miembros.</p>`;
  if (team.length) {
    const rows = cover(team).map((c) => `<tr><th scope="row">${chip(c.t)}</th><td class="${c.weak > c.resist + c.immune ? "bad" : ""}">${c.weak}</td><td>${c.resist}</td><td>${c.immune}</td></tr>`).join("");
    const bl = blind(team);
    res = `<table class="tt-cov"><thead><tr><th>Ataque</th><th>Débiles</th><th>Resisten</th><th>Inmunes</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="tt-note ${bl.length ? "bad" : "ok"}">${bl.length ? `Sin golpe súper eficaz (con sus tipos) contra: ${bl.map(chip).join("")}` : "El equipo golpea súper eficaz a todos los tipos."}</p>`;
  }
  return `<div class="tt-team">${mem}</div><div class="tt-res" aria-live="polite">${res}</div>`;
}

function paint() {
  const keep = document.activeElement?.closest?.("#ttBody") ? document.activeElement : null;
  const sel = keep && keep.dataset.clear !== undefined ? "[data-clear]" : keep && (keep.dataset.def || keep.dataset.atk) ? keep.matches("[data-def]") ? `[data-def="${keep.dataset.def}"]` : `[data-atk="${keep.dataset.atk}"]` : keep?.id ? "#" + keep.id : keep?.dataset.m ? `[data-m="${keep.dataset.m}"][data-s="${keep.dataset.s}"]` : "";
  root.querySelectorAll("[data-sub]").forEach((b) => { const on = b.dataset.sub === S.sub; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
  $("ttBody").innerHTML = S.sub === "def" ? viewDef() : S.sub === "atk" ? viewAtk() : viewTeam();
  if (sel) $("ttBody").querySelector(sel)?.focus();   // el repintado no pierde el foco
}

export function mountTipos() {
  if (root) return;   // lazy: se construye en la primera visita
  root = $("tiposRoot");
  root.innerHTML = `<div class="tt-subs" role="group" aria-label="Vista">${SUBS.map(([k, n]) => `<button type="button" class="chip" data-sub="${k}" aria-pressed="false">${esc(n)}</button>`).join("")}</div><div id="ttBody"></div>`;
  root.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if (d.sub) S.sub = d.sub;
    else if (d.def) S.def = S.def.includes(d.def) ? S.def.filter((t) => t !== d.def) : [...S.def, d.def].slice(-2);
    else if (d.atk) S.atk = S.atk === d.atk ? null : d.atk;
    else if (d.clear !== undefined) { S.def = []; S.hab = S.tera = ""; }
    else return;
    paint();
  });
  root.addEventListener("change", (e) => {
    const s = e.target;
    if (s.id === "ttHab") S.hab = s.value;
    else if (s.id === "ttTera") S.tera = s.value;
    else if (s.dataset.m) {
      const m = S.team[s.dataset.m], i = +s.dataset.s;
      const cur = [m[0], m[1]]; cur[i] = s.value || undefined;
      S.team[s.dataset.m] = cur.filter((t, k, a) => t && a.indexOf(t) === k);   // sin huecos ni tipos repetidos
    } else return;
    paint();
  });
  paint();
}

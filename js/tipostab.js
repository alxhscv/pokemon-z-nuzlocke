import { $, esc } from "./core.js";
import { TIPOS, HABILIDADES, mult, multEx, fmt, cover, blind } from "./tipos.js";
import { TIPO } from "./mons.js";

const nom = (t) => TIPO[t] || t;
const chip = (t) => `<span class="tchip t-${t}">${esc(nom(t))}</span>`;
const S = { sub: "ds", atk: [], def: [], hab: "", tera: "", team: [[], [], [], [], [], []] };
// grupos de navegación como pkmn.help: ataque (individual/doble) y defensa (solo/equipo)
const NAV = [["Ataque", [["ai", "Individual"], ["ad", "Doble"]]], ["Defensa", [["ds", "Solo"], ["de", "Equipo"]]]];
let root = null;

const uniq = (a) => [...new Set(a)].sort((x, y) => y - x);
const group = (list, ms) => ms.map((m) => [m, list.filter(([, x]) => x === m).map(([t]) => t)]).filter(([, l]) => l.length);
const groups = (g) => g.map(([m, l]) => `<div class="tr-row"><b class="tr-m ${m > 1 ? "up" : m < 1 ? "dn" : ""} m${String(m).replace(".", "")}">${fmt(m)}</b>${l.map(chip).join("")}</div>`).join("");
const pick = (t, on, attr) => `<button type="button" class="tchip t-${t}${on ? " sel" : ""}" ${attr}="${t}" aria-pressed="${on}">${esc(nom(t))}</button>`;
const opts = (list, cur, first) => `<option value="">${first}</option>` + list.map(([v, n]) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(n)}</option>`).join("");

const card = (title, body) => `<section class="tt-card"><h3>${title}</h3>${body}</section>`;
const hint = (t) => `<p class="muted tt-hint">${t}</p>`;
const grid = (cur, attr, max) => `<div class="tt-pick" role="group" aria-label="Tipos">${TIPOS.map((t) => pick(t, cur.includes(t), attr)).join("")}</div>${max ? hint(`Máx. ${max} (el siguiente sustituye al más antiguo)`) : ""}`;
const clearBtn = `<button type="button" class="btn ghost" data-clear>Limpiar selección</button>`;
const view2 = (left, right) => `<div class="tt-cols">${card("Elige los tipos", left)}${card("Resultado", `<div class="tt-res" aria-live="polite">${right}</div>`)}</div>`;

function viewDef() {
  const o = { hab: S.hab || undefined, tera: S.tera || undefined };
  const rs = TIPOS.map((a) => [a, multEx(a, S.def, o)]);
  const defs = S.tera ? [S.tera] : S.def;   // el teratipo sustituye a los tipos
  const res = S.def.length || S.tera
    ? `<p class="tt-sum">Daño que recibe ${defs.map(chip).join(" + ")}${S.hab ? ` con ${esc(HABILIDADES.find((h) => h.id === S.hab)?.nombre || "")}` : ""}:</p><div class="tt-groups">${groups(group(rs, uniq(rs.map(([, m]) => m))))}</div>`
    : hint("Elige 1 o 2 tipos defensores.");
  return view2(`${grid(S.def, "data-def", 2)}<div class="tt-opts"><label>Habilidad <select id="ttHab">${opts(HABILIDADES.map((h) => [h.id, h.nombre]), S.hab, "Ninguna")}</select></label>
    <label>Teratipo <select id="ttTera">${opts(TIPOS.map((t) => [t, nom(t)]), S.tera, "Ninguno")}</select></label>${clearBtn}</div>`, res);
}

function viewAtk(n) {
  const sel = S.atk.slice(-n);
  const res = sel.length
    ? `<p class="tt-sum">${n > 1 ? "Mejor de los dos ataques" : "Un ataque"} ${sel.map(chip).join(" + ")} contra:</p><div class="tt-groups">${groups(group(TIPOS.map((d) => [d, Math.max(...sel.map((a) => mult(a, [d])))]), [2, 1, 0.5, 0]))}</div>`
    : hint(n > 1 ? "Elige 1 o 2 tipos atacantes (por ejemplo, dos movimientos)." : "Elige un tipo atacante.");
  return view2(`${grid(sel, "data-atk", n)}<div class="tt-opts">${clearBtn}</div>`, res);
}

function viewTeam() {
  const tOpts = (cur) => opts(TIPOS.map((t) => [t, nom(t)]), cur, "—");
  const mem = S.team.map((m, i) => `<div class="tt-mem"><b>${i + 1}</b><select data-m="${i}" data-s="0" aria-label="Miembro ${i + 1}, tipo 1">${tOpts(m[0])}</select><select data-m="${i}" data-s="1" aria-label="Miembro ${i + 1}, tipo 2">${tOpts(m[1])}</select></div>`).join("");
  const team = S.team.filter((m) => m.length);
  let res = hint("Elige los tipos de hasta 6 miembros.");
  if (team.length) {
    const rows = cover(team).map((c) => `<tr><th scope="row">${chip(c.t)}</th><td class="${c.weak > c.resist + c.immune ? "bad" : ""}">${c.weak}</td><td>${c.resist}</td><td>${c.immune}</td></tr>`).join("");
    const bl = blind(team);
    res = `<p class="tt-note ${bl.length ? "bad" : "ok"}">${bl.length ? `Sin golpe súper eficaz (con sus tipos) contra: ${bl.map(chip).join("")}` : "El equipo golpea súper eficaz a todos los tipos."}</p>
      <table class="tt-cov"><thead><tr><th>Ataque</th><th>Débiles</th><th>Resisten</th><th>Inmunes</th></tr></thead><tbody>${rows}</tbody></table>`;
  }
  return view2(`<div class="tt-team">${mem}</div><div class="tt-opts"><button type="button" class="btn ghost" data-clear>Limpiar equipo</button></div>`, res);
}

function paint() {
  const keep = document.activeElement?.closest?.("#ttBody") ? document.activeElement : null;
  const sel = keep && keep.dataset.clear !== undefined ? "[data-clear]" : keep && (keep.dataset.def || keep.dataset.atk) ? keep.matches("[data-def]") ? `[data-def="${keep.dataset.def}"]` : `[data-atk="${keep.dataset.atk}"]` : keep?.id ? "#" + keep.id : keep?.dataset.m ? `[data-m="${keep.dataset.m}"][data-s="${keep.dataset.s}"]` : "";
  root.querySelectorAll("[data-sub]").forEach((b) => { const on = b.dataset.sub === S.sub; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
  $("ttBody").innerHTML = S.sub === "ds" ? viewDef() : S.sub === "de" ? viewTeam() : viewAtk(S.sub === "ad" ? 2 : 1);
  if (sel) $("ttBody").querySelector(sel)?.focus();   // el repintado no pierde el foco
}

export function mountTipos() {
  if (root) return;   // lazy: se construye en la primera visita
  root = $("tiposRoot");
  root.innerHTML = `<div class="tt-wrap"><nav class="tt-nav" aria-label="Vista">${NAV.map(([g, l]) => `<div class="tt-grp" role="group" aria-label="${g}"><span class="tt-lbl">${g}</span>${l.map(([k, n]) => `<button type="button" class="chip" data-sub="${k}" aria-pressed="false">${esc(n)}</button>`).join("")}</div>`).join("")}</nav><div id="ttBody" class="tt-main"></div></div>`;
  root.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if (d.sub) S.sub = d.sub;
    else if (d.def) S.def = S.def.includes(d.def) ? S.def.filter((t) => t !== d.def) : [...S.def, d.def].slice(-2);
    else if (d.atk) S.atk = S.atk.includes(d.atk) ? S.atk.filter((t) => t !== d.atk) : [...S.atk, d.atk].slice(-(S.sub === "ad" ? 2 : 1));
    else if (d.clear !== undefined) { S.def = []; S.atk = []; S.hab = S.tera = ""; if (S.sub === "de") S.team = S.team.map(() => []); }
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

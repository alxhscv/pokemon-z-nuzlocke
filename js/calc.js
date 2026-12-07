import { $, byId, byName, esc } from "./core.js";
import { movs } from "./jefes.js";
import { damage, fmt, mult, statHp, statOf } from "./tipos.js";

// Calculadora de daño: atacante + movimiento (de los que aprende) vs defensor. Naturaleza neutra, 31 IV; sin objetos, habilidades, clima ni estados.
let D = null, MOV = null;
const pid = (el) => byName.get($(el).value.trim().toLowerCase());
const lvl = (el) => Math.min(100, Math.max(1, parseInt($(el).value) || 50));
const learn = (id) => { const d = D.s[id]; return [...new Set([...d.lv.map((x) => x[1]), ...d.tm, ...d.eg, ...d.tu])].filter((k) => MOV[k] && MOV[k].c !== "Estado" && MOV[k].p > 0); };

function fillMoves() {
  const a = pid("cAtk"), sel = $("cMove"), prev = sel.value;
  sel.innerHTML = a && D ? learn(a).sort((x, y) => MOV[y].p - MOV[x].p).map((k) => `<option value="${esc(k)}">${esc(MOV[k].n)} · ${MOV[k].p}</option>`).join("") : "";
  if ([...sel.options].some((o) => o.value === prev)) sel.value = prev;
  run();
}
function run() {
  const a = pid("cAtk"), d = pid("cDef"), k = $("cMove").value, out = $("cOut");
  if (!D || !a || !d || !k) { out.innerHTML = `<span class="muted">Elige atacante, defensor y movimiento.</span>`; return; }
  const m = MOV[k], sa = D.s[a].st, sd = D.s[d].st, ta = byId.get(a).t, td = byId.get(d).t, phys = m.c === "Físico";
  const la = lvl("cLvA"), ld = lvl("cLvD"), eA = +$("cEvA").value, eD = +$("cEvD").value;
  const atk = statOf(sa[phys ? 1 : 3], la, eA), def = statOf(sd[phys ? 2 : 4], ld, eD), hp = statHp(sd[0], ld, eD);
  const eff = mult(m.t, td), crit = $("cCrit").checked;
  const r = damage({ lv: la, power: m.p, atk, def, stab: ta.includes(m.t), eff, crit });
  const pc = (n) => (100 * n / hp).toFixed(1);
  const ko = r.max === 0 ? "No afecta." : r.min >= hp ? "KO de un golpe." : `KO en ${Math.ceil(hp / r.max)}${Math.ceil(hp / r.min) > Math.ceil(hp / r.max) ? "–" + Math.ceil(hp / r.min) : ""} golpe(s).`;
  out.innerHTML = `<b>${r.min}–${r.max}</b> de ${hp} PS (${pc(r.min)} %–${pc(r.max)} %)
    <div class="cbar" aria-hidden="true"><i style="width:${Math.min(100, pc(r.max))}%"></i></div>
    ${esc(ko)} <span class="muted">${esc(MOV[k].n)} ${phys ? "físico" : "especial"} ${fmt(eff)}${ta.includes(m.t) ? " · STAB" : ""}${crit ? " · crítico" : ""}</span>`;
}

export function wireCalc() {
  $("calcOpen").onclick = async () => {
    if (!D) { [D, MOV] = await Promise.all([fetch("data/dex.json").then((r) => r.json()), movs()]); fillMoves(); }
    $("calcDialog").showModal();
  };
  $("calcClose").onclick = () => $("calcDialog").close();
  $("cAtk").addEventListener("input", fillMoves);
  for (const id of ["cDef", "cLvA", "cLvD", "cEvA", "cEvD", "cCrit", "cMove"]) $(id).addEventListener("input", run);
}

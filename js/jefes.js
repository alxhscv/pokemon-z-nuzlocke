import { $, byId, esc, sprite } from "./core.js";
import { TIPO } from "./mons.js";

// Detalles de un jefe: su equipo completo (nivel, objeto, habilidad, naturaleza, movimientos). Datos: data/jefes.json
export function openBoss(b) {
  if (!b) return;
  $("bossHead").innerHTML = `<img src="${esc(b.img)}" alt="" width="72" height="72" onerror="this.style.visibility='hidden'"><div><h3 id="bossTitle">${esc(b.n)}</h3><p class="muted">${esc(b.r)}</p></div>`;
  const mon = (m) => {
    const p = byId.get(m.id);
    const types = (p?.t || []).map((t) => `<span class="tchip t-${esc(t)}">${TIPO[t] || esc(t)}</span>`).join("");
    const rows = [["Objeto", m.it], ["Habilidad", m.ab], ["Naturaleza", m.na]].filter(([, v]) => v).map(([k, v]) => `<li><small>${k}</small><b>${esc(v)}</b></li>`).join("");
    return `<li class="bmon"><img src="${sprite(m.id)}" alt="" width="64" height="64" loading="lazy" onerror="this.style.visibility='hidden'">
      <div><h4>${esc(p?.es || "???")} <span class="blv">Nv. ${m.lv}</span></h4><span class="tchips">${types}</span>
      <ul class="bstats">${rows}</ul>${m.mv?.length ? `<p class="bmoves">${m.mv.map((x) => `<span>${esc(x)}</span>`).join("")}</p>` : ""}</div></li>`;
  };
  $("bossNote").hidden = true;
  $("bossTeam").innerHTML = b.fights.map((f) => `<li class="bfight"><h4>${esc(f.l)}</h4>${f.it?.length ? `<p class="muted">Curas: ${f.it.map(esc).join(", ")}</p>` : ""}<ul class="boss-team">${f.team.map(mon).join("")}</ul></li>`).join("");
  $("bossDialog").showModal();
  $("bossDialog").scrollTop = 0;
}
export const wireBoss = () => { $("bossClose").onclick = () => $("bossDialog").close(); };

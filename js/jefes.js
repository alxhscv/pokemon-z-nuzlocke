import { $, S, byId, esc, sprite } from "./core.js";
import { best, fmt, mult } from "./tipos.js";
import { TIPO } from "./mons.js";
import { abilitiesOf, itemIcon, loadSpecies } from "./info.js";
import { spinsOf } from "./ruleta-locke-rules.js";

let MOV = null;   // data/movimientos.json: movimiento (nombre interno) → {n, t, c, p, a, pp, pr, e, k, d}
// Los 12 Regentes son los líderes de gimnasio: ganar su primer combate da la medalla N (las revanchas no). Título: «Derrota a X · Regente N»
export const medalOf = (title) => +(/ · Regente (\d+)$/.exec(title || "")?.[1] || 0) || null;
export const movs = async () => (MOV ??= await fetch("data/movimientos.json").then((r) => r.json()).catch(() => ({})));
const mv = (k) => MOV?.[k] || { n: k.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase()), t: "normal", c: "?", d: "" };

// Detalles de un jefe: su equipo completo (nivel, objeto, habilidad, naturaleza, movimientos). Datos: data/jefes.json
export async function openBoss(b) {
  if (!b) return;
  await Promise.all([movs(), loadSpecies()]);
  const medal = medalOf(b.k), spins = spinsOf(b.k);
  $("bossHead").innerHTML = `<img${medal ? ` class="gold"` : ""} src="${esc(b.img)}" alt="" width="72" height="72" onerror="this.style.visibility='hidden'"><div><h3 id="bossTitle">${esc(b.n)}</h3><p class="muted">${esc(b.r)}${medal ? ` · da la Medalla ${medal}` : ""}</p><p class="boss-tk${spins ? "" : " none"}">${spins ? `<span aria-hidden="true">🎟</span> Da ${spins === 1 ? "ticket" : `${spins} tickets`}` : "No da ticket"}</p></div>`;
  const team = S.entries.filter((e) => e.user_id === S.user?.id && e.status === "team").map((e) => ({ e, p: byId.get(e.pokemon_id) })).filter((x) => x.p?.t);
  // ¿Cómo voy?: de tu equipo, quién golpea mejor al Pokémon del jefe y quién menos sufre sus movimientos (por tipos; sin habilidades ni stats)
  const fit = (m, bt) => {
    if (!team.length) return "";
    const att = [...new Set((m.mv || []).map((k) => mv(k)).filter((x) => x.c !== "Estado" && x.t).map((x) => x.t))];
    const rows = team.map(({ e, p }) => {
      const off = best(p.t, bt), thr = att.length ? Math.max(...att.map((t) => mult(t, p.t))) : best(bt, p.t);
      return { e, p, off, thr, score: off / Math.max(thr, 0.25) };
    }).sort((a, b) => b.score - a.score).slice(0, 2);
    const pick = (r) => `<span class="pick"><img src="${sprite(r.e.pokemon_id)}" alt="" width="32" height="32" onerror="this.style.visibility='hidden'">${esc(r.e.nickname || r.p.es)}: ataca ${fmt(r.off)} · recibe ${fmt(r.thr)}</span>`;
    return `<p class="bfit"><b>¿Cómo voy?</b>${rows[0].score < 1 ? `<span class="none">Nadie de tu equipo destaca. Lo mejor:</span> ` : ""}${rows.map(pick).join("")}</p>`;
  };
  const mon = (m) => {
    const p = byId.get(m.id);
    const types = (p?.t || []).map((t) => `<span class="tchip t-${esc(t)}">${TIPO[t] || esc(t)}</span>`).join("");
    const abs = m.ab ? [] : abilitiesOf(m.id);   // sin habilidad fijada: 1 posible = esa; varias = al azar (clicable)
    const ab = m.ab || (abs.length === 1 ? abs[0] : null);
    const rows = [["Objeto", m.it, "Ninguno", "i"], ["Habilidad", ab, "Al azar", "a"], ["Naturaleza", m.na, "Al azar", "n"]].map(([k, v, d, t]) => `<li><small>${k}</small>${v ? `<b class="gchip" data-info="${t}|${esc(v)}">${t === "i" ? itemIcon(v) : ""}${esc(v)}</b>` : t === "a" && abs.length > 1 ? `<b class="gchip none" data-info="r|${esc(abs.join("|"))}">${d} · ver</b>` : `<b class="none">${d}</b>`}</li>`).join("");
    return `<li class="bmon"><img src="${sprite(m.id)}" alt="" width="64" height="64" loading="lazy" onerror="this.style.visibility='hidden'">
      <div><h4>${esc(p?.es || "???")} <span class="blv">Nv. ${m.lv}</span></h4><span class="tchips">${types}</span>
      <ul class="bstats">${rows}</ul>${fit(m, p?.t || [])}${m.mv?.length ? `<p class="bmoves">${m.mv.map((x) => `<button type="button" class="mvb t-${esc(mv(x).t)}" data-mv="${esc(x)}">${esc(mv(x).n)}</button>`).join("")}</p>` : ""}</div></li>`;
  };
  $("bossNote").hidden = true;
  $("bossTeam").innerHTML = b.fights.map((f) => `<li class="bfight">${f.l ? `<h4>${esc(f.l)}</h4>` : ""}${f.it?.length ? `<p class="muted">Curas: ${f.it.map(esc).join(", ")}</p>` : ""}<ul class="boss-team">${f.team.map(mon).join("")}</ul></li>`).join("");
  $("bossDialog").showModal();
  $("bossDialog").scrollTop = 0;
}
export function openMove(k) {
  const m = mv(k);
  $("moveBody").innerHTML = `<h3>${esc(m.n)}</h3><p class="tchips"><span class="tchip t-${esc(m.t)}">${TIPO[m.t] || esc(m.t)}</span><span class="tchip mcat">${esc(m.c)}</span></p>
    <ul class="mstats"><li><small>Potencia</small><b>${m.p || "—"}</b></li><li><small>Precisión</small><b>${m.a || "—"}</b></li><li><small>PP</small><b>${m.pp ?? "—"}</b></li><li><small>Prioridad</small><b>${m.pr > 0 ? "+" : ""}${m.pr ?? 0}</b></li>${m.e ? `<li><small>Prob. efecto</small><b>${m.e}%</b></li>` : ""}<li><small>Contacto</small><b>${m.k ? "Sí" : "No"}</b></li></ul>
    <p>${esc(m.d) || "Sin descripción."}</p>`;
  $("moveDialog").showModal();
}
export const wireBoss = () => {
  $("bossClose").onclick = () => $("bossDialog").close();
  $("moveClose").onclick = () => $("moveDialog").close();
  $("bossTeam").onclick = (e) => { const b = e.target.closest(".mvb"); if (b) openMove(b.dataset.mv); };
};

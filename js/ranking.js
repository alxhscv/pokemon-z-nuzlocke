import { $, S, esc, playerIcon, toast } from "./core.js";
import { computeRanking } from "./ranking-calc.js";
import { ask } from "./dex.js";
import { adminDeleteBattle, adminRecordBattle } from "./api.js";
import { presence, fmtDur } from "./presence.js";

const profOf = (uid) => S.players.find((p) => p.user_id === uid)?.profiles;
const nameOf = (uid) => profOf(uid)?.display_name || "???";

export function ago(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "hace un momento";
  const m = s / 60, h = m / 60, d = h / 24;
  if (m < 60) return `hace ${Math.floor(m)} min`;
  if (h < 24) return `hace ${Math.floor(h)} h`;
  return d < 30 ? `hace ${Math.floor(d)} d` : new Date(iso).toLocaleDateString("es-ES");
}

let rkView = "battles";
const rkTabs = () => `<div class="cas-tabs" role="group" aria-label="Tipo de ranking" style="margin-bottom:var(--sp-3)">${[["battles", "Batallas"], ["hours", "Horas"]].map(([k, l]) => `<button type="button" class="cas-tab${rkView === k ? " active" : ""}" aria-pressed="${rkView === k}" data-rkv="${k}">${l}</button>`).join("")}</div>`;

function hoursHtml() {
  const rows = S.players.map((p) => ({ id: p.user_id, name: p.profiles?.display_name || "???", s: presence.get(p.user_id)?.total_seconds || 0 }))
    .sort((a, b) => b.s - a.s || a.name.localeCompare(b.name, "es"));
  if (!rows.length) return `<div class="empty-state"><span>Aún no hay jugadores.</span></div>`;
  const podium = rows[0].s ? `<ol class="podium" aria-label="Podio">${[1, 0, 2].filter((i) => rows[i]?.s > 0).map((i) => `<li class="pod p${i + 1}">${playerIcon(profOf(rows[i].id))}<b>${esc(rows[i].name)}</b><span>${fmtDur(rows[i].s)}</span><div class="step"><span class="sr-only">Puesto </span>${i + 1}</div></li>`).join("")}</ol>` : "";
  return `${podium}<div class="table-wrap"><table class="rank-table">
    <caption class="sr-only">Ranking de horas totales jugadas</caption>
    <thead><tr><th scope="col">Puesto</th><th scope="col">Jugador</th><th scope="col" class="num">Horas jugadas</th></tr></thead>
    <tbody>${rows.map((r, i) => `<tr${r.id === S.user.id ? ' class="me"' : ""}><td class="pos p${i + 1}">${i + 1}</td>
      <th scope="row" class="who">${playerIcon(profOf(r.id))}<span>${esc(r.name)}</span></th><td class="num">${fmtDur(r.s)}</td></tr>`).join("")}</tbody></table></div><p class="muted">Tiempo total fichado.</p>`;
}

// solo la vista Horas y solo si se ve: la de Batallas tiene un formulario a medio escribir
document.addEventListener("presence-loaded", () => { if (rkView === "hours" && $("rankingBody")?.offsetParent) renderRanking(); });

export function renderRanking() {
  const box = $("rankingBody");
  if (!box || !S.user) return;
  if (rkView === "hours") {
    box.innerHTML = rkTabs() + hoursHtml();
    box.querySelectorAll("[data-rkv]").forEach((b) => (b.onclick = () => { rkView = b.dataset.rkv; renderRanking(); }));
    return;
  }
  const battles = S.battles || [];
  const keep = ["rkWin", "rkLose", "rkNote"].map((id) => $(id)?.value);   // no perder lo escrito al refrescar
  const rows = computeRanking(S.players, battles);
  const table = rows.length ? `<div class="table-wrap"><table class="rank-table">
    <caption class="sr-only">Clasificación de jugadores</caption>
    <thead><tr><th scope="col">Puesto</th><th scope="col">Jugador</th><th scope="col" class="num">Victorias</th><th scope="col" class="num">Derrotas</th><th scope="col" class="num">% victorias</th></tr></thead>
    <tbody>${rows.map((r, i) => `<tr${r.user_id === S.user.id ? ' class="me"' : ""}>
      <td class="pos p${i + 1}">${i + 1}</td>
      <th scope="row" class="who">${playerIcon(profOf(r.user_id))}<span>${esc(nameOf(r.user_id))}</span></th>
      <td class="num">${r.wins}</td><td class="num">${r.losses}</td><td class="num">${r.played ? Math.round(r.winrate * 100) + "%" : "–"}</td></tr>`).join("")}</tbody></table></div>`
    : `<div class="empty-state"><span>Aún no hay jugadores.</span></div>`;
  // podio: solo con alguna batalla jugada; orden visual 2º · 1º · 3º
  const podium = rows[0]?.played ? `<ol class="podium" aria-label="Podio">${[1, 0, 2].filter((i) => rows[i]?.played).map((i) => `<li class="pod p${i + 1}">${playerIcon(profOf(rows[i].user_id))}<b>${esc(nameOf(rows[i].user_id))}</b><span>${rows[i].wins} V</span><div class="step"><span class="sr-only">Puesto </span>${i + 1}</div></li>`).join("")}</ol>` : "";
  const opts = S.players.map((p) => `<option value="${esc(p.user_id)}">${esc(p.profiles?.display_name || "???")}</option>`).join("");
  const form = S.isAdmin ? `<form class="card admin-form" id="rkForm">
    <h3>Registrar batalla</h3>
    <p class="muted">El ganador recibe +50 fichas y el perdedor +20.</p>
    <div class="form-row">
      <label>Ganador<select id="rkWin" required>${opts}</select></label>
      <label>Perdedor<select id="rkLose" required>${opts}</select></label>
      <label>Nota (opcional)<input id="rkNote" maxlength="80" placeholder="Ej. Final de liga" autocomplete="off"></label>
    </div>
    <div class="form-actions"><button type="submit" class="btn primary">Registrar batalla</button></div></form>` : "";
  const list = battles.length ? `<ul class="battle-list">${battles.map((b) => `<li>
      <span class="bw">${playerIcon(profOf(b.winner_id))}<b>${esc(nameOf(b.winner_id))}</b></span>
      <span class="vs">venció a</span>
      <span class="bw">${playerIcon(profOf(b.loser_id))}<b>${esc(nameOf(b.loser_id))}</b></span>
      ${b.note ? `<span class="bnote">${esc(b.note)}</span>` : ""}
      <time class="when" datetime="${esc(b.created_at)}">${ago(b.created_at)}</time>
      ${S.isAdmin ? `<button type="button" class="btn danger sm" data-del="${esc(b.id)}" aria-label="Borrar batalla">Borrar</button>` : ""}</li>`).join("")}</ul>`
    : `<div class="empty-state"><span>Ninguna batalla todavía. La arena espera retadores.</span></div>`;
  box.innerHTML = `${rkTabs()}${podium}${table}${form}<h3 class="sect">Últimas batallas</h3>${list}`;
  ["rkWin", "rkLose", "rkNote"].forEach((id, i) => { if ($(id) && keep[i]) $(id).value = keep[i]; });
  if ($("rkLose") && !keep[1] && S.players[1]) $("rkLose").value = S.players[1].user_id;
  box.querySelectorAll("[data-rkv]").forEach((b) => (b.onclick = () => { rkView = b.dataset.rkv; renderRanking(); }));
  $("rkForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const w = $("rkWin").value, l = $("rkLose").value;
    if (w === l) return toast("Un entrenador no puede combatir contra sí mismo.", true);
    try { await adminRecordBattle(w, l, $("rkNote").value.trim().slice(0, 80) || null); $("rkNote").value = ""; toast("¡Batalla registrada!", false, true); }
    catch (err) { toast(err.message || "No se pudo registrar", true); }
  });
  box.querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => {
    if (!(await ask("¿Seguro que quieres borrar esta batalla?", "Borrar"))) return;
    try { await adminDeleteBattle(b.dataset.del); toast("Batalla borrada.", false, true); }
    catch (err) { toast(err.message || "No se pudo borrar", true); }
  }));
}

import { MEDALS } from "./config.js";
import { $, S, SVG, byId, dexNo, db, emptyState, esc, hasMedal, medalImg, sprite, toast } from "./core.js";
import { openDialog } from "./dialog.js";
import { blind, cover } from "./tipos.js";

// Cementerio global: todos los muertos de todos, con dueño, nivel y "último suspiro"
export function renderGraveyard() {
  const dead = S.entries.filter((e) => e.status === "dead");
  if (!dead.length) { $("graveWall").innerHTML = emptyState("dead"); return; }
  const nameOf = (uid) => S.players.find((p) => p.user_id === uid)?.profiles?.display_name || "???";
  $("graveWall").innerHTML = dead.map((e) => {
    const p = byId.get(e.pokemon_id);
    const nick = e.nickname || p?.es || "???";
    const species = e.nickname && p ? p.es : null;
    const mine = e.user_id === S.user.id || S.isAdmin;
    const note = e.notes
      ? `<span class="epitaph">«${esc(e.notes)}»</span>`
      : `<span class="epitaph none">${mine ? "Añade su último suspiro…" : "Sin últimas palabras."}</span>`;
    const tag = mine ? `button type="button" aria-label="Editar ${esc(nick)}"` : "div";
    return `<div class="grave-card ${mine ? "mine" : ""}" data-id="${esc(e.id)}"><${tag} class="grave-body">
      <span class="cross" aria-hidden="true">${SVG.dead}</span>
      <span class="sprite"><img src="${sprite(e.pokemon_id)}" alt="${esc(nick)}" width="72" height="72" loading="lazy" onerror="this.style.visibility='hidden'"></span>
      <span class="gname">${esc(nick)}</span>
      <span class="gmeta">${species ? esc(species) + " · " : ""}de <b>${esc(nameOf(e.user_id))}</b></span>
      ${e.level ? `<span class="glvl">Cayó a Nv. ${e.level}</span>` : ""}
      ${note}
    </${mine ? "button" : "div"}></div>`;
  }).join("");
  // editar las tuyas (apodo, nivel y último suspiro) desde su lápida
  $("graveWall").querySelectorAll(".grave-card.mine").forEach((c) =>
    (c.onclick = () => openDialog(S.entries.find((e) => e.id === c.dataset.id))));
}

export function renderMyColumns() {
  const mine = S.entries.filter((e) => e.user_id === S.user.id);
  for (const st of ["team", "box", "dead"]) {
    const items = mine.filter((e) => e.status === st);
    $("cnt-" + st).textContent = items.length;
    let html = items.map(monCard).join("") || emptyState(st);
    // Equipo: huecos de pokéball hasta 6 (se ve que caben 6)
    if (st === "team" && items.length > 0 && items.length < 6) {
      html += `<div class="team-slots">${'<span class="slot"></span>'.repeat(6 - items.length)}</div>`;
    }
    $("list-" + st).innerHTML = html;
  }
  wireMons($("myColumns"));
  renderCover(mine.filter((e) => e.status === "team"));
}

// Cobertura del equipo: a qué tipos es débil en conjunto y qué tipos no golpea súper eficaz (solo cuenta sus tipos, no sus movimientos)
function renderCover(team) {
  const box = $("teamCover"), tp = team.map((e) => byId.get(e.pokemon_id)?.t).filter(Boolean);
  box.classList.toggle("hidden", !tp.length);
  if (!tp.length) return;
  const chip = (t, extra = "") => `<span class="tchip t-${t}">${TIPO[t] || t}${extra}</span>`;
  const weak = cover(tp).map((c) => ({ ...c, net: c.weak - c.resist - c.immune })).filter((c) => c.net > 0).sort((a, b) => b.net - a.net || b.weak - a.weak);
  const bl = blind(tp);
  box.innerHTML = `<h3>Cobertura del equipo</h3>
    <p>${weak.length ? `<b>Flaco contra</b> (débiles − resistentes):` : `<b>Sin puntos débiles en común.</b>`}</p>
    ${weak.length ? `<div class="cv">${weak.map((c) => chip(c.t, `<small>${c.weak}/${tp.length}${c.net >= 2 ? " ⚠" : ""}</small>`)).join("")}</div>` : ""}
    <p>${bl.length ? `<b>No golpeas súper eficaz a</b> (con tus tipos):` : `<b>Tus tipos golpean súper eficaz a todo.</b>`}</p>
    ${bl.length ? `<div class="cv">${bl.map((t) => chip(t)).join("")}</div>` : ""}
    <p class="muted">Orientativo: cuenta los tipos de cada Pokémon, no sus movimientos ni habilidades. Con ${tp.length} en el equipo.</p>`;
}
export function wireMons(root) {
  root.querySelectorAll(".movebtn").forEach((b) =>
    (b.onclick = (ev) => { ev.stopPropagation(); updateStatus(b.dataset.id, b.dataset.move); }));
  root.querySelectorAll(".mon:not(.ro)").forEach((el) =>
    (el.onclick = (ev) => { if (ev.target.closest(".movebtn")) return; openDialog(S.entries.find((e) => e.id === el.dataset.id)); }));
}

// estados a los que se puede mover: icono SVG + etiqueta
export const MOVE = { box: [SVG.box, "A la caja"], team: [SVG.team, "Al equipo"], dead: [SVG.dead, "Al cementerio"] };

// partes comunes de la carta Pokédex (sprite en caja gris + nombre + Nº + Nv.)
export function monMark(e) {
  return e.status === "team" ? `<span class="state-mark pokeball" aria-hidden="true"></span>`
    : e.status === "dead" ? `<span class="state-mark" aria-hidden="true">${SVG.dead}</span>` : "";
}
import { gearChips } from "./info.js";
export const TIPO = { electrico: "eléctrico", psiquico: "psíquico", dragon: "dragón" };   // slug → etiqueta con tilde
export function monInner(e) {
  const p = byId.get(e.pokemon_id);
  const name = e.nickname || p?.es || "???";
  const species = e.nickname && p ? p.es : null;
  const sub = [e.location, species].filter(Boolean).join(" · ");
  const lv = Math.min(100, +e.level || 0);
  // «PS» decorativa: la barra refleja el nivel (verde / amarillo / rojo según lo llena que esté)
  const ps = lv ? `<span class="ps"><b>Nv. ${lv}</b><span class="psbar ${lv > 50 ? "hi" : lv > 20 ? "mid" : "lo"}" aria-hidden="true"><i style="width:${lv}%"></i></span></span>` : "";
  const types = (p?.t || []).map((t) => `<span class="tchip t-${esc(t)}">${TIPO[t] || esc(t)}</span>`).join("");   // p.t = tipos (si pokemon.json los trae)
  const gear = gearChips(e);
  return `<span class="sprite"><span class="dexn">Nº ${dexNo(e.pokemon_id)}</span>${e.shiny ? `<span class="shiny-mark" title="Shiny" aria-label="Shiny">✨</span>` : ""}<img src="${sprite(e.pokemon_id)}" alt="${esc(name)}" width="48" height="48" loading="lazy" onerror="this.style.visibility='hidden'"></span>
    <span class="info">
      <span class="nick">${esc(name)}</span>
      ${types ? `<span class="tchips">${types}</span>` : ""}
      ${sub ? `<span class="sub">${esc(sub)}</span>` : ""}
      ${gear ? `<span class="gear">${gear}</span>` : ""}
      ${ps}
    </span>`;
}

export function monCard(e) {
  const moves = ["box", "team", "dead"].filter((s) => s !== e.status).map((s) =>
    `<button type="button" class="movebtn" data-move="${s}" data-id="${e.id}" title="${MOVE[s][1]}" aria-label="${MOVE[s][1]}">${MOVE[s][0]}</button>`).join("");
  const mark = monMark(e);
  return `<div class="mon ${e.status}" data-id="${e.id}">${mark}<button type="button" class="mon-open" aria-label="Editar ${esc(e.nickname || byId.get(e.pokemon_id)?.es || "Pokémon")}">${monInner(e)}</button><div class="moves">${moves}</div></div>`;
}

// tarjeta solo-lectura (para ver el equipo de otro payo)
export function monCardRO(e) {
  return `<div class="mon ro ${e.status}">${monMark(e)}<div class="mon-open">${monInner(e)}</div></div>`;
}

export async function updateStatus(id, status) {
  const { error } = await db.from("entries").update({ status, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return toast(error.message, true);
}

// medallas visuales (solo lectura): las conseguidas en color, el resto en gris
export function medalsHTML(mask) {
  return MEDALS.map((m, k) => {
    const on = hasMedal(mask, k + 1);
    return `<span class="medal ${on ? "on" : "off"}" title="Medalla ${esc(m.name)}${on ? " ✓" : ""}" aria-label="Medalla ${esc(m.name)} ${on ? "conseguida" : "pendiente"}"><img src="${medalImg(m)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'"></span>`;
  }).join("");
}

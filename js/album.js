import { $, S, byId, sprite, dexNo, esc } from "./core.js";
import { TIERS, tierOf } from "./casino-gacha-logic.js";

const f = { mode: "all", tier: -1, q: "" };
let dirty = true, list = null;
const tierIdx = (id) => { const t = tierOf(id); return typeof t === "number" ? t : Math.max(0, TIERS.findIndex((x) => x === t || x.name === t?.name || x.name === t)); };

export function renderAlbum() {
  const root = $("albumRoot");
  if (!root) return;
  if (!$("panel-album").classList.contains("active")) { dirty = true; return; }
  dirty = false;
  if (!list) list = [...byId.values()].sort((a, b) => a.n - b.n);
  const have = S.album || new Map();
  const got = list.filter((p) => have.has(p.n)).length, tot = list.length;
  const pct = tot ? (got / tot) * 100 : 0;
  root.innerHTML = `<div class="al-sum"><b>${got} / ${tot}</b><div class="al-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${tot}" aria-valuenow="${got}"><i style="width:${pct}%"></i></div><span>${pct.toFixed(1)}%</span></div>
    <div class="al-filters">
      <div class="al-seg">${[["all", "Todos"], ["got", "Conseguidos"], ["miss", "Faltan"]].map(([k, l]) => `<button type="button" data-mode="${k}" aria-pressed="${f.mode === k}">${l}</button>`).join("")}</div>
      <input type="search" id="alQ" placeholder="Nombre o número…" autocomplete="off" aria-label="Buscar en el álbum" value="${esc(f.q)}" />
      <div class="al-tiers">${TIERS.map((t, i) => `<button type="button" data-tier="${i}" style="--tc:${esc(t.color)}" aria-pressed="${f.tier === i}">${esc(t.name)}</button>`).join("")}</div>
    </div><div class="al-grid" id="alGrid"></div><p class="muted" id="alEmpty" hidden>Ningún cromo coincide.</p>`;
  root.onclick = (e) => {
    const m = e.target.closest("[data-mode]"), t = e.target.closest("[data-tier]");
    if (m) f.mode = m.dataset.mode;
    else if (t) f.tier = f.tier === +t.dataset.tier ? -1 : +t.dataset.tier;
    else return;
    renderAlbum();
  };
  $("alQ").oninput = (e) => { f.q = e.target.value; grid(have); };
  grid(have);
}

function grid(have) {
  const q = f.q.trim().toLowerCase();
  const out = list.filter((p) => {
    const own = have.has(p.n);
    if (f.mode === "got" && !own) return false;
    if (f.mode === "miss" && own) return false;
    if (f.tier >= 0 && tierIdx(p.id) !== f.tier) return false;
    // no conseguido: solo se busca por número, para no revelar qué es
    return !q || String(p.n).includes(q) || (own && (p.es.toLowerCase().includes(q) || (p.en || "").toLowerCase().includes(q)));
  });
  $("alGrid").innerHTML = out.map((p) => {
    const n = have.get(p.n);
    if (!n) return `<div class="al-card miss" aria-label="Nº ${dexNo(p.id)}, sin conseguir"><span class="al-no">Nº ${dexNo(p.id)}</span><b class="al-q">?</b></div>`;
    const i = tierIdx(p.id), t = TIERS[i] || TIERS[0];
    return `<div class="al-card got${i >= 2 ? " holo" : ""}" style="--tc:${esc(t.color)}" title="${esc(t.name)}"><span class="al-no">Nº ${dexNo(p.id)}</span>${n > 1 ? `<em class="al-n">×${n}</em>` : ""}<img src="${esc(sprite(p.id))}" alt="" loading="lazy" width="72" height="72"><span class="al-name">${esc(p.es)}</span></div>`;
  }).join("");
  $("alEmpty").hidden = out.length > 0;
}

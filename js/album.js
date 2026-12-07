import { $, S, albumList, albumNo, formTag, esc } from "./core.js";
import { cardImg, openSell, own, quickSell } from "./mercado.js";
import { TIERS, tierOf } from "./casino-gacha-logic.js";

const f = { mode: "all", kind: "all", tier: -1, q: "" };
let dirty = true, list = null;
const tierIdx = (id) => { const t = tierOf(id); return typeof t === "number" ? t : Math.max(0, TIERS.findIndex((x) => x === t || x.name === t?.name || x.name === t)); };

export function renderAlbum() {
  const root = $("albumRoot");
  if (!root) return;
  if (!$("panel-album").classList.contains("active")) { dirty = true; return; }
  dirty = false;
  list = albumList();
  const have = S.album || new Map(), hv = (n) => { const v = own(have.get(n)); return v.c > 0 || v.s > 0 ? v : null; };
  const got = list.filter((p) => hv(p.n)).length, shn = list.filter((p) => own(have.get(p.n)).s > 0).length, tot = list.length;
  const pct = tot ? (got / tot) * 100 : 0;
  root.innerHTML = `<div class="al-sum"><b>${got} / ${tot}</b><div class="al-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${tot}" aria-valuenow="${got}"><i style="width:${pct}%"></i></div><span>${pct.toFixed(1)}%</span><span class="al-shn">★ ${shn} shiny</span></div>
    <div class="al-filters">
      <div class="al-seg">${[["all", "Todos"], ["got", "Conseguidos"], ["miss", "Faltan"], ["shiny", "Shiny ★"]].map(([k, l]) => `<button type="button" data-mode="${k}" aria-pressed="${f.mode === k}">${l}</button>`).join("")}</div>
      <div class="al-seg">${[["all", "Todos"], ["z", "Z"], ["rest", "Resto Nacional"], ["forms", "Formas"]].map(([k, l]) => `<button type="button" data-kind="${k}" aria-pressed="${f.kind === k}">${l}</button>`).join("")}</div>
      <input type="search" id="alQ" placeholder="Nombre o número…" autocomplete="off" aria-label="Buscar en el álbum" value="${esc(f.q)}" />
      <div class="al-tiers">${TIERS.map((t, i) => `<button type="button" data-tier="${i}" style="--tc:${esc(t.color)}" aria-pressed="${f.tier === i}">${esc(t.name)}</button>`).join("")}</div>
    </div><div class="al-grid" id="alGrid"></div><p class="muted" id="alEmpty" hidden>Ningún cromo coincide.</p>`;
  root.onclick = (e) => {
    const sv = e.target.closest("[data-sell]");
    if (sv) return openSell(+sv.dataset.sell);
    const qs = e.target.closest("[data-qs]");
    if (qs) return quickSell(+qs.dataset.qs, qs.dataset.sh === "1");
    const m = e.target.closest("[data-mode]"), t = e.target.closest("[data-tier]"), kd = e.target.closest("[data-kind]");
    if (kd) f.kind = kd.dataset.kind;
    else if (m) f.mode = m.dataset.mode;
    else if (t) f.tier = f.tier === +t.dataset.tier ? -1 : +t.dataset.tier;
    else return;
    renderAlbum();
  };
  $("alQ").oninput = (e) => { f.q = e.target.value; grid(have, hv); };
  grid(have, hv);
}

function grid(have, hv) {
  const q = f.q.trim().toLowerCase();
  const out = list.filter((p) => {
    const own = !!hv(p.n);
    if (f.mode === "shiny" && !(hv(p.n)?.s > 0)) return false;
    if (f.mode === "got" && !own) return false;
    if (f.mode === "miss" && own) return false;
    if (f.kind === "z" && p.extra) return false;
    if (f.kind === "rest" && (!p.extra || p.form)) return false;
    if (f.kind === "forms" && !p.form) return false;
    if (f.tier >= 0 && tierIdx(p.id) !== f.tier) return false;
    // no conseguido: solo se busca por número, para no revelar qué es
    return !q || String(p.n).includes(q) || (p.extra && String(p.base ?? p.id).includes(q)) || (own && (p.es.toLowerCase().includes(q) || (p.en || "").toLowerCase().includes(q)));
  });
  const sep = (p) => (p.form ? "Formas (Mega, Gigamax, regionales…)" : p.extra ? "Resto del Pokédex Nacional" : "");
  $("alGrid").innerHTML = out.map((p, k) => (sep(p) && sep(p) !== sep(out[k - 1] || {}) ? `<h3 class="al-sep">${sep(p)}</h3>` : "") + ((p) => {
    const n = hv(p.n);
    if (!n) return `<div class="al-card miss" aria-label="Nº ${albumNo(p)}, sin conseguir"><span class="al-no">Nº ${albumNo(p)}</span>${formTag(p)}<b class="al-q">?</b></div>`;
    const i = tierIdx(p.id), t = TIERS[i] || TIERS[0];
    const sh = n.s > 0, tot = n.c + n.s;
    return `<div class="al-card got${i >= 2 ? " holo" : ""}${sh ? " shiny" : ""}" style="--tc:${esc(t.color)}" title="${esc(t.name)}"><span class="al-no">Nº ${albumNo(p)}</span>${formTag(p)}${sh ? `<i class="al-star" aria-label="Shiny">★</i>` : ""}${tot > 1 ? `<em class="al-n">${[n.c > 0 ? `×${n.c}` : "", n.s > 0 ? `★×${n.s}` : ""].filter(Boolean).join(" ")}</em>` : ""}${cardImg(p, sh)}<span class="al-name">${esc(p.es)}</span>${n.c > 1 || n.s > 1 ? `<button type="button" class="al-sell" data-sell="${p.n}">Vender</button>` : ""}${[[n.c, 0], [n.s, 1]].filter(([q]) => q > 1).map(([, s]) => `<button type="button" class="al-sell" data-qs="${p.n}" data-sh="${s}">${s ? "★ " : ""}Venta rápida</button>`).join("")}</div>`;
  })(p)).join("");
  $("alEmpty").hidden = out.length > 0;
}

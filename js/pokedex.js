import { $, byId, dexNo, esc, sprite } from "./core.js";
import { TIPO } from "./mons.js";
import { movs, openMove } from "./jefes.js";

// Pestaña Pokédex: los 1018 Pokémon de Z con stats, habilidades, evolución y movimientos (data/dex.json, generado con scripts/build_dex.py).
// Dentro de cada ficha, «Puede aprender» comprueba un movimiento: por nivel, MT/MO, huevo o tutor, y avisa si solo lo aprende una preevolución.
let D = null, MOV = null, TYPE = "", tab = "lv";
// Sprites animados y shiny: Fakedex sirve cada Pokémon como una tira de frames cuadrados (ancho = nº de frames × alto); el shiny lleva «s» en el nombre.
const SB = "https://assets.fakedex.es/fakedex/z/sprites/", F3 = (n) => String(n).padStart(3, "0");
let fS = false;   // shiny SOLO del sprite grande de la ficha abierta; SHINY (botón de la cabecera) es el de la cuadrícula y la evolución
let SHINY = false; try { SHINY = localStorage.getItem("pkShiny") === "1"; } catch {}
// miniatura: normal = sprite local; shiny = primer frame del sprite grande shiny (si falla, vuelve al normal)
const thumb = (id, px = 68) => { const l = sprite(id);
  return SHINY ? `<img class="strip" src="${SB}Battlers/${F3(byId.get(id).n)}s.png" data-l="${l}" alt="" width="${px}" height="${px}" loading="lazy" onerror="this.onerror=null;this.src=this.dataset.l;this.classList.remove('strip')">`
    : `<img src="${l}" alt="" width="${px}" height="${px}" loading="lazy" onerror="this.style.visibility='hidden'">`; };
const fold = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const mv = (k) => MOV[k] || { n: k, t: "normal", c: "?", p: 0, a: 0, pp: 0, d: "" };
const tchip = (t) => `<span class="tchip t-${esc(t)}">${TIPO[t] || esc(t)}</span>`;
const mchip = (k) => `<button type="button" class="mvb t-${esc(mv(k).t)}" data-mv="${esc(k)}">${esc(mv(k).n)}</button>`;
const ids = () => [...byId.values()].sort((a, b) => a.n - b.n).map((p) => p.id);
const STATS = ["PS", "Ataque", "Defensa", "At. Esp.", "Def. Esp.", "Velocidad"];
const GROWTH = { Fast: "Rápido", Medium: "Medio rápido", Parabolic: "Medio lento", Slow: "Lento", Erratic: "Errático", Fluctuating: "Fluctuante" };
const GENDER = { AlwaysMale: "Siempre macho", AlwaysFemale: "Siempre hembra", Genderless: "Sin género", FemaleOneEighth: "87,5 % macho · 12,5 % hembra", Female25Percent: "75 % macho · 25 % hembra",
  Female50Percent: "50 % macho · 50 % hembra", Female75Percent: "25 % macho · 75 % hembra", FemaleSevenEighths: "12,5 % macho · 87,5 % hembra" };
const CAT = { "Físico": "Físico", "Especial": "Especial", "Estado": "Estado" };

// preevolución de cada Pokémon (una sola) y cadena completa hacia atrás
const pre = new Map();
const chain = (id) => { const o = []; while (pre.has(id)) o.push((id = pre.get(id))); return o; };

function evTree(id, cur) {
  const s = D.s[id];
  const node = `<button type="button" class="evn${id === cur ? " cur" : ""}" data-go="${id}">${thumb(id, 56)}<span>${esc(byId.get(id).es)}</span></button>`;
  if (!s.ev.length) return `<div class="evrow">${node}</div>`;
  return `<div class="evrow">${node}<div class="evkids">${s.ev.map(([to, m]) => `<div class="evkid"><span class="evarrow">${esc(m)}</span>${evTree(to, cur)}</div>`).join("")}</div></div>`;
}

const SPARK = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 2l2.2 6.2L20 10l-5.8 1.8L12 18l-2.2-6.2L4 10l5.8-1.8zM19 15l1 2.5 2.5 1-2.5 1L19 22l-1-2.5-2.5-1 2.5-1z"/></svg>`;
const mrow = (first, k) => { const m = mv(k); return `<tr><td class="mlv">${first}</td><td>${mchip(k)}</td><td>${CAT[m.c] || "?"}</td><td>${m.p || "—"}</td><td>${m.a || "—"}</td><td>${m.pp || "—"}</td></tr>`; };
const byName = (a, b) => mv(a).n.localeCompare(mv(b).n, "es");
const mtNum = (k) => { const n = D.tm[k] || "", v = parseInt(n.replace(/\D/g, ""), 10) || 999; return (n.startsWith("MO") ? 0 : 1000) + v; };
function moveRows(s) {
  if (tab === "lv") return s.lv.map(([l, k]) => mrow(l === 0 ? "Evo" : l, k)).join("");
  if (tab === "tm") return [...s.tm].sort((a, b) => mtNum(a) - mtNum(b)).map((k) => mrow(D.tm[k] || "MT", k)).join("");
  return [...s[tab]].sort(byName).map((k) => mrow("", k)).join("");
}
const TABS = [["lv", "Nivel"], ["tm", "MT / MO"], ["eg", "Huevo"], ["tu", "Tutor"]];

function stats(s) {
  const tot = s.st.reduce((a, b) => a + b, 0);
  return s.st.map((v, i) => `<div class="stat"><span>${STATS[i]}</span><b>${v}</b><i><u style="width:${Math.min(100, v / 2.55)}%;background:hsl(${Math.min(v, 180) / 180 * 125} 68% 46%)"></u></i></div>`).join("") +
    `<div class="stat tot"><span>Total</span><b>${tot}</b><i></i></div>`;
}

function render(id) {
  const p = byId.get(id), s = D.s[id], all = ids(), at = all.indexOf(id);
  const root = chain(id).pop() ?? id;
  const info = [["Altura", s.ht + " m"], ["Peso", s.wt + " kg"], ["Captura", s.cr], ["EXP base", s.xp], ["Crecimiento", GROWTH[s.gr] || s.gr], ["Amistad base", s.hp],
    ["Género", GENDER[s.gd] || s.gd], ["Grupo huevo", s.eggs.join(", ")], ["Pasos eclosión", s.eh.toLocaleString("es")], ["EVs que da", s.ef || "—"]];
  const abil = s.ab.map((a) => `<li>${esc(a)}</li>`).join("") + (s.ha ? `<li class="ha">${esc(s.ha)} <small>oculta</small></li>` : "");
  $("pkBody").innerHTML = `
    <div class="pk-top">
      <button type="button" class="pk-spr${fS ? " shiny" : ""}" data-act="anim" aria-label="Animar a ${esc(p.es)}" title="Pulsa para animarlo"><img src="${SB}Battlers/${F3(p.n)}${fS ? "s" : ""}.png" data-l="${sprite(id)}" alt="" onerror="this.onerror=null;this.src=this.dataset.l;this.parentNode.removeAttribute('data-act');this.classList.add('still')"></button>
      <div class="pk-id"><span class="pk-no">Nº ${dexNo(id)}</span><h3 id="pkName">${esc(p.es)}</h3><p class="tchips">${(p.t || []).map(tchip).join("")}</p>${p.en !== p.es ? `<p class="muted">${esc(p.en)}</p>` : ""}</div>
      <div class="pk-actions">
        <button type="button" class="btn shinybtn${fS ? " on" : ""}" data-act="shiny" aria-pressed="${fS}" title="Ver versión shiny">${SPARK}<span>Shiny</span></button>
        <button type="button" class="btn pk-can-btn" data-act="can" aria-expanded="false" aria-controls="pkCan">Puede aprender</button>
        <button type="button" class="btn ghost" data-go="${all[(at + all.length - 1) % all.length]}" aria-label="Pokémon anterior">‹</button>
        <button type="button" class="btn ghost" data-go="${all[(at + 1) % all.length]}" aria-label="Pokémon siguiente">›</button>
        <button type="button" class="btn ghost" data-act="close">Cerrar</button>
      </div>
    </div>
    <section class="pk-can" id="pkCan" hidden>
      <label for="pkCanQ">¿Puede aprender…?</label>
      <input id="pkCanQ" type="search" placeholder="Escribe un movimiento: lanzallamas, surf, terremoto…" autocomplete="off" />
      <div class="pk-sug" id="pkSug"></div>
      <div class="pk-res" id="pkRes" aria-live="polite"></div>
    </section>
    <div class="pk-cols">
      <section><h4>Stats base</h4>${stats(s)}</section>
      <section><h4>Habilidades</h4><ul class="pk-ab">${abil}</ul><h4>Datos</h4><dl class="pk-info">${info.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl></section>
    </div>
    <section><h4>Evolución</h4>${!s.ev.length && !pre.has(id) ? `<p class="muted">No evoluciona.</p>` : `<div class="evwrap">${evTree(root, id)}</div>`}</section>
    <section><h4>Movimientos</h4>
      <div class="pk-tabs" role="tablist">${TABS.map(([k, n]) => `<button type="button" role="tab" aria-selected="${k === tab}" class="${k === tab ? "sel" : ""}" data-tab="${k}">${n} <small>${s[k].length}</small></button>`).join("")}</div>
      ${s[tab].length ? `<div class="pk-moves"><table><thead><tr><th>${tab === "lv" ? "Nv." : tab === "tm" ? "MT" : ""}</th><th>Movimiento</th><th>Tipo</th><th>Pot.</th><th>Prec.</th><th>PP</th></tr></thead><tbody>${moveRows(s)}</tbody></table></div>` : `<p class="muted">Este Pokémon no aprende movimientos por esta vía.</p>`}
    </section>`;
  $("pkBody").dataset.id = id;
  // se anima solo al abrir la ficha (salvo con «reducir movimiento»); la tira puede tardar en llegar, así que se espera a su carga
  const box = $("pkBody").querySelector?.(".pk-spr"), im = box?.firstElementChild;
  if (im && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const go = () => box.dataset.act && !box.classList.contains("on") && play(box);
    im.complete && im.naturalWidth ? go() : im.addEventListener("load", go, { once: true });
  }
  $("pkBody").scrollTop = 0; $("pkDialog").scrollTop = 0;
}

// ¿puede aprender este movimiento? → vías directas y, si no, las de sus preevoluciones
function ways(id, k) {
  const s = D.s[id], o = [], lv = [...new Set(s.lv.filter((x) => x[1] === k).map((x) => x[0]))];
  if (lv.length) o.push(`Nivel ${lv.map((l) => l || "(al evolucionar)").join(", ")}`);
  if (s.tm.includes(k)) o.push(D.tm[k] || "MT");
  if (s.eg.includes(k)) o.push("Movimiento huevo");
  if (s.tu.includes(k)) o.push("Tutor");
  return o;
}
function verdict(id, k) {
  const m = mv(k), direct = ways(id, k);
  const card = `<div class="pk-mv">${mchip(k)}<span>${CAT[m.c] || ""}</span><span>Pot. ${m.p || "—"}</span><span>Prec. ${m.a || "—"}</span><span>PP ${m.pp || "—"}</span></div>${m.d ? `<p class="muted">${esc(m.d)}</p>` : ""}`;
  const name = esc(byId.get(id).es);
  if (direct.length) return `<div class="verdict yes"><b>SÍ</b><div>${name} puede aprender ${esc(m.n)}.<ul>${direct.map((w) => `<li>${esc(w)}</li>`).join("")}</ul></div></div>${card}`;
  const via = chain(id).map((p) => [p, ways(p, k)]).find(([, w]) => w.length);
  if (via) return `<div class="verdict maybe"><b>QUIZÁ</b><div>${name} no lo aprende por sí mismo, pero su preevolución <strong>${esc(byId.get(via[0]).es)}</strong> sí (${esc(via[1].join(" · "))}). Si lo aprende antes de evolucionar, lo conserva.</div></div>${card}`;
  return `<div class="verdict no"><b>NO</b><div>${name} no puede aprender ${esc(m.n)} (ni por nivel, ni MT/MO, ni huevo, ni tutor).</div></div>${card}`;
}
function suggest() {
  const q = fold($("pkCanQ").value.trim()), id = +$("pkBody").dataset.id;
  $("pkRes").innerHTML = "";
  if (!q) return ($("pkSug").innerHTML = "");
  const hits = Object.keys(MOV).filter((k) => fold(MOV[k].n).includes(q)).sort((a, b) => fold(MOV[a].n).startsWith(q) === fold(MOV[b].n).startsWith(q) ? byName(a, b) : fold(MOV[a].n).startsWith(q) ? -1 : 1);
  $("pkSug").innerHTML = hits.length ? hits.slice(0, 12).map((k) => `<button type="button" class="mvb t-${esc(MOV[k].t)}" data-pick="${esc(k)}">${esc(MOV[k].n)}${ways(id, k).length ? " ✓" : ""}</button>`).join("") + (hits.length > 12 ? `<small class="muted">+${hits.length - 12} más: sigue escribiendo</small>` : "")
    : `<small class="muted">Ningún movimiento se llama así.</small>`;
}

// sprite animado: la tira entera se desplaza un frame a la vez (CSS steps); otro clic lo para
function play(box) {
  const im = box.firstElementChild, on = box.classList.toggle("on");
  if (!on) return;
  const n = Math.max(1, Math.round(im.naturalWidth / im.naturalHeight));
  box.style.setProperty("--f", n); box.style.setProperty("--d", n * 50 + "ms");
}
function setShiny(v) {
  SHINY = v; try { localStorage.setItem("pkShiny", v ? "1" : "0"); } catch {}
  document.querySelectorAll("#pdGrid .dex-tile").forEach((t) => (t.firstElementChild.outerHTML = thumb(+t.dataset.id)));
  $("pdShiny").setAttribute("aria-pressed", String(v)); $("pdShiny").classList.toggle("on", v);
}
function grid() {
  const q = fold($("pdQ").value.trim()).replace(/^n?[º°.]*\s*0*(?=\d)/, "");
  let n = 0;
  for (const t of $("pdGrid").children) { const ok = (!q || t.dataset.q.includes(q)) && (!TYPE || t.dataset.t.includes(TYPE)); t.hidden = !ok; n += ok; }
  $("pdCount").textContent = `${n} de ${byId.size}`;
  $("pdEmpty").hidden = n > 0;
  document.querySelectorAll("#pdTypes button").forEach((b) => b.classList.toggle("sel", b.dataset.t === TYPE));
}

let loading = null;
export function loadDex() {
  return loading ??= (async () => {
    $("pdGrid").innerHTML = `<p class="muted">Cargando la Pokédex…</p>`;
    [D, MOV] = await Promise.all([fetch("data/dex.json").then((r) => r.json()).catch(() => null), movs()]);
    if (!D) { loading = null; return ($("pdGrid").innerHTML = `<p class="muted">No se pudo cargar la Pokédex.</p>`); }
    for (const [id, s] of Object.entries(D.s)) for (const [to] of s.ev) pre.set(+to, +id);
    $("pdGrid").innerHTML = [...byId.values()].sort((a, b) => a.n - b.n).map((p) =>
      `<button type="button" class="dex-tile" data-id="${p.id}" data-t="${(p.t || []).join(" ")}" data-q="${esc(fold(p.es + " " + p.en))} ${p.n}">
        ${thumb(p.id)}
        <b>Nº ${dexNo(p.id)}</b><span>${esc(p.es)}</span><span class="tchips">${(p.t || []).map((t) => `<em class="tchip t-${esc(t)}">${TIPO[t] || esc(t)}</em>`).join("")}</span></button>`).join("");
    $("pdTypes").innerHTML = `<button type="button" data-t="">Todos</button>` + Object.keys(TIPO_ALL).map((t) => `<button type="button" class="t-${t}" data-t="${t}">${TIPO_ALL[t]}</button>`).join("");
    $("pdTypes").onclick = (e) => { const b = e.target.closest("button"); if (b) { TYPE = b.dataset.t === TYPE ? "" : b.dataset.t; grid(); } };
    $("pdGrid").onclick = (e) => { const t = e.target.closest(".dex-tile"); if (t) { tab = "lv"; fS = SHINY; render(+t.dataset.id); $("pkDialog").showModal(); } };
    $("pdShiny").onclick = () => setShiny(!SHINY); $("pdShiny").setAttribute("aria-pressed", String(SHINY)); $("pdShiny").classList.toggle("on", SHINY);
    let h; $("pdQ").oninput = () => { clearTimeout(h); h = setTimeout(grid, 120); };
    const body = $("pkBody");
    body.onclick = (e) => {
      const g = e.target.closest("[data-go]"), a = e.target.closest("[data-act]"), t = e.target.closest("[data-tab]"), m = e.target.closest(".mvb[data-mv]"), pk = e.target.closest("[data-pick]");
      if (g) return render(+g.dataset.go);   // fS se mantiene al navegar por evoluciones o con ‹ ›
      if (a?.dataset.act === "close") return $("pkDialog").close();
      if (a?.dataset.act === "shiny") { fS = !fS; return render(+body.dataset.id); }
      if (a?.dataset.act === "anim") return play(a);
      if (a?.dataset.act === "can") { const open = $("pkCan").hidden; $("pkCan").hidden = !open; a.setAttribute("aria-expanded", String(open)); if (open) $("pkCanQ").focus(); return; }
      if (t) { tab = t.dataset.tab; return render(+body.dataset.id); }
      if (pk) { $("pkRes").innerHTML = verdict(+body.dataset.id, pk.dataset.pick); return; }
      if (m) openMove(m.dataset.mv);
    };
    body.oninput = (e) => { if (e.target.id === "pkCanQ") suggest(); };
    body.onkeydown = (e) => { if (e.key === "Enter" && e.target.id === "pkCanQ") { e.preventDefault(); $("pkSug").querySelector("[data-pick]")?.click(); } };
    grid();
  })();
}
const TIPO_ALL = { normal: "normal", fuego: "fuego", agua: "agua", planta: "planta", electrico: "eléctrico", hielo: "hielo", lucha: "lucha", veneno: "veneno", tierra: "tierra", volador: "volador",
  psiquico: "psíquico", bicho: "bicho", roca: "roca", fantasma: "fantasma", dragon: "dragón", siniestro: "siniestro", acero: "acero", hada: "hada" };

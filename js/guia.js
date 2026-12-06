import { $, byName, esc, sprite } from "./core.js";

// Pestaña Guía: la Guía Oficial de Pokémon Z (data/guia.json, generado con scripts/build_guia.py).
let secs = null, cur = 0;
const fold = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

// icono del Pokémon al que se refiere una línea: «20% Ralts (…)», «Ralts 20% (…)», «Ralts, nivel 11.»
function icon(t) {
  const m = t.match(/^(?:\d+%\s+)?([A-Za-zÀ-ÿ'’.:♀♂ -]{3,24}?)(?:\s+\d+%|,\s*nivel|\s*\(|:|\s*$)/);
  const id = m && (byName.get(m[1].toLowerCase().replace(/\s+z$/, "")) ?? byName.get(m[1].toLowerCase()));
  return id ? `<img class="gico" src="${sprite(id)}" alt="" width="32" height="32" loading="lazy" onerror="this.remove()">` : "";
}
// resalta el texto buscado sin expresiones regulares (fold conserva la longitud, así los índices valen para el original)
const mark = (t, q) => { const f = fold(t), k = fold(q); let o = "", i = 0, j; while ((j = f.indexOf(k, i)) >= 0) { o += esc(t.slice(i, j)) + "<mark>" + esc(t.slice(j, j + q.length)) + "</mark>"; i = j + q.length; } return o + esc(t.slice(i)); };
const para = (t, hl) => {
  const fight = t.startsWith("▸");
  const h = hl ? mark(fight ? t.slice(2) : t, hl) : esc(fight ? t.slice(2) : t);
  return `<p class="${fight ? "gficha" : ""}">${fight ? "" : icon(t)}${h}</p>`;
};

function showSection(i) {
  cur = i;
  const s = secs[i];
  $("guiaBody").innerHTML = `<h3>${esc(s.t)}</h3><p class="muted">${esc(s.g)} · págs. ${s.p[0]}${s.p[1] > s.p[0] ? "–" + s.p[1] : ""} de la guía</p>` + s.x.map((t) => para(t)).join("");
  $("guiaBody").scrollTop = 0;
  document.querySelectorAll("#guiaNav button").forEach((b) => b.classList.toggle("sel", +b.dataset.i === i));
}

function search(q) {
  q = q.trim();
  if (q.length < 2) return showSection(cur);
  const f = fold(q), out = [];
  for (const s of secs) {
    const hit = s.x.filter((t) => fold(t).includes(f));
    if (hit.length) out.push([s, hit]);
  }
  const n = out.reduce((a, [, h]) => a + h.length, 0);
  $("guiaBody").innerHTML = `<h3>Resultados para «${esc(q)}»</h3><p class="muted">${n} coincidencia${n === 1 ? "" : "s"} en ${out.length} sección${out.length === 1 ? "" : "es"}${n > 150 ? " (se muestran las primeras 150)" : ""}</p>` +
    (out.length ? "" : `<p>No hay nada con ese texto. Prueba con otro nombre.</p>`) +
    out.reduce((acc, [s, hit]) => {
      if (acc.n >= 150) return acc;
      const take = hit.slice(0, 150 - acc.n); acc.n += take.length;
      acc.h += `<h4><button type="button" class="glink" data-i="${s.id}">${esc(s.t)}</button> <small>${esc(s.g)}</small></h4>` + take.map((t) => para(t, q)).join("");
      return acc;
    }, { n: 0, h: "" }).h;
}

export async function loadGuia() {
  if (secs) return;
  $("guiaBody").innerHTML = `<p class="muted">Cargando la guía…</p>`;
  secs = await fetch("data/guia.json").then((r) => r.json()).catch(() => null);
  if (!secs) { secs = null; return ($("guiaBody").innerHTML = `<p class="muted">No se pudo cargar la guía.</p>`); }
  let g = "";
  $("guiaNav").innerHTML = secs.map((s) => {
    const head = s.g !== g ? `<h4>${esc(g = s.g)}</h4>` : "";
    return head + `<button type="button" data-i="${s.id}">${esc(s.t)}</button>`;
  }).join("");
  $("guiaNav").onclick = (e) => { const b = e.target.closest("button"); if (b) { $("guiaQ").value = ""; showSection(+b.dataset.i); } };
  $("guiaBody").onclick = (e) => { const b = e.target.closest(".glink"); if (b) { $("guiaQ").value = ""; showSection(+b.dataset.i); } };
  let t; $("guiaQ").oninput = () => { clearTimeout(t); t = setTimeout(() => search($("guiaQ").value), 150); };
  showSection(0);
}

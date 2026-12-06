import { $, byId, esc, itemTag, sprite } from "./core.js";

// ===================== Pokédex: selector por número =====================
// Cada input[data-dex] gana un botón que abre la Pokédex (1 → 1018, con sprites). Al elegir, escribe el nombre
// en el input y dispara "input", así los avisos y vistas previas de siempre siguen funcionando.
let target = null, built = false;

function build() {
  built = true;
  $("dexGrid").innerHTML = [...byId.values()].sort((a, b) => a.id - b.id).map((p) =>
    `<button type="button" class="dex-tile" data-id="${p.id}" data-q="${esc((p.es + " " + p.en).toLowerCase())} ${p.id}">
      <img src="${sprite(p.id)}" alt="" width="68" height="68" loading="lazy" onerror="this.style.visibility='hidden'">
      <b>Nº ${String(p.id).padStart(3, "0")}</b><span>${esc(p.es)}</span></button>`).join("");
  $("dexGrid").onclick = (e) => {
    const t = e.target.closest(".dex-tile");
    if (!t || !target) return;
    target.value = byId.get(+t.dataset.id).es;
    target.dispatchEvent(new Event("input", { bubbles: true }));
    $("dexDialog").close();
    target.focus();
  };
  $("dexSearch").oninput = () => {
    const q = $("dexSearch").value.trim().toLowerCase().replace(/^n?[º°.]*\s*0*(?=\d)/, "");   // "Nº 025", "025" y "25" valen igual
    let n = 0;
    for (const t of $("dexGrid").children) { const ok = !q || t.dataset.q.includes(q); t.hidden = !ok; n += ok; }
    $("dexCount").textContent = `${n} de ${byId.size}`;
    $("dexEmpty").hidden = n > 0;
  };
  $("dexClose").onclick = () => $("dexDialog").close();
}

export function openDex(input) {
  if (!built) build();
  target = input;
  $("dexSearch").value = ""; $("dexSearch").oninput();
  $("dexDialog").showModal();
  $("dexGrid").scrollTop = 0;
  $("dexSearch").focus();
}

export function wireDex() {
  document.querySelectorAll("input[data-dex]").forEach((inp) => {
    const wrap = document.createElement("div");
    wrap.className = "dexfield";
    inp.replaceWith(wrap);
    const b = document.createElement("button");
    b.type = "button"; b.className = "btn dexbtn"; b.setAttribute("aria-label", "Abrir la Pokédex");
    b.innerHTML = `${itemTag("poke-ball")}<span>Pokédex</span>`;
    b.onclick = () => openDex(inp);
    wrap.append(inp, b);
  });
}

// ===================== confirmación con la estética del juego (sustituye a confirm() de Windows) =====================
export function ask(msg, yes = "Aceptar") {
  const d = $("askDialog");
  $("askMsg").textContent = msg; $("askYes").textContent = yes;
  return new Promise((res) => {
    const done = (v) => { d.onclose = null; d.close(); res(v); };
    $("askYes").onclick = () => done(true);
    $("askNo").onclick = () => done(false);
    d.onclose = () => res(false);   // Esc o clic fuera
    d.showModal();
    $("askNo").focus();
  });
}

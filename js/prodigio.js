import { PRODIGY_SPOTS } from "./config.js";
import { $, S, byId, db, esc, toast } from "./core.js";

// ---- Don Prodigio: un intercambio por jugador y sitio (tabla prodigy_trades) ----
const nameOf = (uid) => S.players.find((p) => p.user_id === uid)?.profiles?.display_name || "???";
const field = (name, label) => `<label>${label}<input name="${name}" list="prodigyNames" maxlength="40" required autocomplete="off" /></label>`;

// las tarjetas se crean una sola vez: en cada recarga en vivo solo cambian los usos, nunca lo que se está escribiendo
function build(root) {
  root.innerHTML = `<datalist id="prodigyNames">${[...byId.values()].map((p) => `<option value="${esc(p.es)}"></option>`).join("")}</datalist>` +
    PRODIGY_SPOTS.map((s) => `<article class="card dp-spot" data-spot="${s.id}">
      <h3>${esc(s.zone)}</h3><p class="muted">${esc(s.how)}</p>
      <ul class="dp-uses"></ul>
      <form>
        <div class="form-row">${field("given", "Diste")}${field("received", "Recibiste")}</div>
        <div class="form-actions"><button type="submit" class="btn primary">Registrar</button></div>
      </form>
    </article>`).join("");
  root.onsubmit = save;
  root.onclick = remove;
}

export function renderProdigio() {
  const root = $("prodigyList");
  if (!root) return;
  if (!root.firstElementChild) build(root);
  root.querySelectorAll("[data-spot]").forEach((card) => {
    const rows = (S.prodigy || []).filter((r) => r.spot === card.dataset.spot);
    card.querySelector(".dp-uses").innerHTML = rows.map((r) => {
      const del = S.isAdmin || r.user_id === S.user?.id
        ? `<button type="button" class="btn ghost" data-del="${esc(r.user_id)}" aria-label="Borrar el registro de ${esc(nameOf(r.user_id))}">Borrar</button>` : "";
      return `<li><span><b>${esc(nameOf(r.user_id))}</b>: ${esc(r.given)} → ${esc(r.received)}</span>${del}</li>`;
    }).join("") || `<li class="muted">Nadie lo ha usado todavía.</li>`;
    card.querySelector("form").hidden = S.isAdmin || rows.some((r) => r.user_id === S.user?.id);
  });
}

async function save(e) {
  e.preventDefault();
  const form = e.target, btn = form.querySelector("[type=submit]");
  const given = form.elements.given.value.trim(), received = form.elements.received.value.trim();
  if (!given || !received) return toast("Rellena qué diste y qué recibiste.", true);
  const row = { user_id: S.user.id, spot: form.closest("[data-spot]").dataset.spot, given, received };
  btn.disabled = true;
  const { error } = await db.from("prodigy_trades").insert(row);
  btn.disabled = false;
  if (error) return toast(error.message, true);
  form.reset();
  S.prodigy = [...(S.prodigy || []).filter((r) => r.user_id !== row.user_id || r.spot !== row.spot), row];
  renderProdigio();
}

async function remove(e) {
  const b = e.target.closest("[data-del]");
  if (!b) return;
  const uid = b.dataset.del, spot = b.closest("[data-spot]").dataset.spot;
  if (!confirm(`¿Borrar el registro de ${nameOf(uid)}?`)) return;
  const { error } = await db.from("prodigy_trades").delete().eq("user_id", uid).eq("spot", spot);
  if (error) return toast(error.message, true);
  S.prodigy = (S.prodigy || []).filter((r) => r.user_id !== uid || r.spot !== spot);
  renderProdigio();
}

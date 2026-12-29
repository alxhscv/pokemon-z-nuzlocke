import { $, S, db, esc } from "./core.js";
import { closeMenu } from "./shell.js";
import { estadoVisible } from "./reportes-estado.js";

const KIND = { fallo: "Fallo", queja: "Queja", idea: "Idea" };
const isStaff = () => S.isAdmin || S.canToggleAdmin;   // solo adapta la interfaz; manda RLS (supabase/reportes.sql)

const say = (msg) => { $("repMsg").textContent = msg; };   // un toast quedaría tapado por el <dialog> modal

function fail(error) {
  console.error(error);
  const msg = ["42P01", "PGRST205"].includes(error.code) ? "Los reportes no están activados (falta ejecutar supabase/reportes.sql)"
    : error.code === "42501" ? "No se pudo: sin permiso, o ya tienes 20 reportes sin cerrar"
    : "No se pudo completar. Inténtalo otra vez.";
  say(msg);
  return msg;
}

function card(r, names, staff) {
  const { st, label } = estadoVisible(r.status, staff);
  const btn = (act, text) => `<button type="button" data-act="${act}">${text}</button>`;
  const open = r.status === "abierto" || r.status === "arreglado";
  return `<article class="rep" data-id="${esc(r.id)}" data-status="${esc(r.status)}">
    <span class="rep-st" data-st="${esc(st)}">${esc(label)}</span>
    <h4>${esc(r.title)}</h4>
    <small>${esc(KIND[r.kind] || r.kind)} · ${staff ? `${esc(names.get(r.user_id) || "Admin")} · ` : ""}${new Date(r.created_at).toLocaleDateString("es-ES")}${staff && r.tab ? ` · pestaña ${esc(r.tab)}` : ""}</small>
    <p>${esc(r.body)}</p>
    ${r.reply ? `<p><b>Respuesta:</b> ${esc(r.reply)}</p>` : ""}
    ${staff ? `<div class="rep-actions">
      <input maxlength="1000" value="${esc(r.reply)}" placeholder="Respuesta " aria-label="Respuesta">
      ${btn("responder", "Responder")}
      ${open ? btn("solucionado", "Aceptar como solucionado") + btn("descartado", "Descartar") : ""}
      ${r.status !== "abierto" ? btn("abierto", "Reabrir") : ""}
    </div>` : ""}
  </article>`;
}

async function load() {
  const staff = isStaff(), list = $("repList");
  $("repListTitle").textContent = staff ? "Todos los reportes" : "Mis reportes";
  let q = db.from("reports").select().order("created_at", { ascending: false });
  if (!staff) q = q.eq("user_id", S.user.id);
  const { data, error } = await q;
  if (error) return (list.textContent = fail(error));
  const names = new Map();
  if (staff && data.length) {
    const { data: profs, error: pErr } = await db.from("profiles").select("id, display_name").in("id", [...new Set(data.map((r) => r.user_id))]);
    if (pErr) data.forEach((r) => names.set(r.user_id, "?"));
    profs?.forEach((p) => names.set(p.id, p.display_name));
  }
  list.innerHTML = data.map((r) => card(r, names, staff)).join("") || "<p>Todavía no hay reportes.</p>";
}

export function wireReports() {
  $("menuReport").onclick = () => {
    closeMenu();
    $("repList").textContent = "Cargando…";
    say("");
    $("reportDialog").showModal();
    load();
  };
  $("reportClose").onclick = () => $("reportDialog").close();

  $("reportForm").onsubmit = async (e) => {
    e.preventDefault();
    const send = e.target.querySelector('[type="submit"], button:not([type])');
    if (send.disabled) return;
    const title = $("repTitle").value.trim(), body = $("repBody").value.trim();
    if (!title || !body) return say("Pon un título y explica qué pasa");
    send.disabled = true;
    const { error } = await db.from("reports").insert({ kind: $("repKind").value, title, body, tab: document.querySelector(".tab.active")?.dataset.tab });
    send.disabled = false;
    if (error) return fail(error);
    e.target.reset();
    say("Reporte enviado");
    load();
  };

  $("repList").onclick = async (e) => {
    const b = e.target.closest("button[data-act]");
    if (!b) return;
    const art = b.closest(".rep"), all = art.querySelectorAll("button");
    all.forEach((x) => (x.disabled = true));
    const reply = art.querySelector(".rep-actions input").value.trim() || null;
    const { data, error } = await db.from("reports").update(b.dataset.act === "responder" ? { reply } : { status: b.dataset.act, reply })
      .eq("id", art.dataset.id).eq("status", art.dataset.status).select("id");   // si otro lo cambió, no se pisa
    if (error) {
      all.forEach((x) => (x.disabled = false));
      return fail(error);
    }
    say(data.length ? "Guardado" : "No se guardó: el reporte había cambiado. Lista actualizada.");
    load();
  };
}

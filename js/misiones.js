import { MEDALS } from "./config.js";
import { $, S, confetti, db, esc, hasMedal, itemTag, medalImg, toast } from "./core.js";
import { reload } from "./data.js";
import { ask } from "./dex.js";
import { medalOf, openBoss, wireBoss } from "./jefes.js";
import { refreshTickets } from "./ruleta-locke.js";

// ===================== misiones =====================
// La recompensa vive en otra tabla (mission_rewards) con RLS: el servidor solo la entrega al completar la misión.
export const REWARD_ITEMS = [["poke-ball", "Poké Ball"], ["great-ball", "Super Ball"], ["ultra-ball", "Ultra Ball"], ["master-ball", "Master Ball"], ["premier-ball", "Honor Ball"], ["potion", "Poción"], ["revive", "Revivir"], ["rare-candy", "Caramelo Raro"], ["exp-share", "Repartir Exp."], ["lucky-egg", "Huevo Suerte"], ["tm-normal", "MT"], ["escape-rope", "Cuerda Huida"], ["sun-stone", "Piedra Solar"], ["old-amber", "Ámbar Viejo"], ["town-map", "Mapa"]];
export const LOCK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/></svg>`;
export let missions = [], rewards = new Map(), completions = [], votes = [], missionId = null;
let pendOpen = false;   // panel «Pendientes» abierto; sobrevive a renderMissions
let cpOnly = false;     // submenú «Checkpoints»
const isCp = (t) => /^Checkpoint \d/.test(t || "");   // puntos de reinicio (supabase/checkpoints.sql): se vota como un jefe, sin premio ni ticket
const bosses = new Map();   // título de misión → jefe (data/jefes.json, ver scripts/build_jefes.py)
export async function loadMissions() {
  if (!bosses.size) await fetch("data/jefes.json").then((r) => r.json()).then((l) => l.forEach((b) => bosses.set(b.k, b))).catch(() => {});
  const [m, r, c, v] = await Promise.all([
    db.from("missions").select("id,title,description").order("created_at"),
    db.from("mission_rewards").select("mission_id,reward_text,reward_item,reward_coins"),
    db.from("mission_completions").select("mission_id,user_id,status,decided_at"),
    db.from("mission_votes").select("mission_id,user_id,voter_id,approve"),
  ]);
  if (!S.user) return;
  if (m.error || c.error || v.error) return toast("No se pudieron cargar las misiones" + (v.error ? " (¿falta ejecutar supabase/tickets.sql?)" : ""), true);
  missions = m.data || []; rewards = new Map((r.data || []).map((x) => [x.mission_id, x])); completions = c.data || []; votes = v.data || [];
  renderMissions();
}
export function renderMissions() {
  // estado de MIS peticiones por misión: pending | approved | rejected; solo las aprobadas cuentan como completadas
  const sub = `<div class="msub" role="group" aria-label="Qué misiones ver">${[["", "Todas"], ["1", "Checkpoints"]].map(([v, t]) => `<button type="button" class="btn sm" data-cpview="${v}" aria-pressed="${cpOnly === !!v}">${t}</button>`).join("")}</div>`;
  const st = new Map(completions.filter((c) => c.user_id === S.user.id).map((c) => [c.mission_id, c.status]));
  const mine = new Set([...st].filter(([, s]) => s === "approved").map(([m]) => m));
  const total = missions.length;
  const pending = completions.filter((c) => c.status === "pending");
  const pendBtn = `<button type="button" class="btn" id="pendBtn" aria-expanded="${pendOpen}" aria-controls="mpend">Pendientes <span class="pend-badge">${pending.length}</span></button>`;
  $("missionsHead").innerHTML = sub + (S.isAdmin
    ? pendBtn + `<button type="button" class="btn primary" id="newMissionBtn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span>Nueva misión</span></button>`
    : `<div class="mprogress"><span><b>${mine.size}</b>/${total} completadas</span><div class="bar" role="progressbar" aria-label="Misiones completadas" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${mine.size}"><i style="width:${total ? (mine.size / total) * 100 : 0}%"></i></div></div>` + pendBtn);
  const nameOf = (uid) => S.players.find((p) => p.user_id === uid)?.profiles?.display_name || "???";
  const lis = pending.map((c) => {
    const m = missions.find((x) => x.id === c.mission_id); if (!m) return "";
    const vs = votes.filter((v) => v.mission_id === c.mission_id && v.user_id === c.user_id), a = `data-u="${esc(c.user_id)}"`;
    const mine = vs.find((v) => v.voter_id === S.user.id), yes = vs.filter((v) => v.approve).length, no = vs.length - yes;
    const btns = S.isAdmin ? `<button type="button" class="btn sm primary" data-ok="${esc(m.id)}" ${a}>Aceptar</button><button type="button" class="btn sm danger" data-no="${esc(m.id)}" ${a}>Rechazar</button>`
      : c.user_id === S.user.id ? `<span class="wait-tag">Esperando…</span><button type="button" class="btn sm" data-cancel="${esc(m.id)}">Cancelar petición</button>`
      : mine ? `<span class="${mine.approve ? "done-tag" : "no-tag"}">${mine.approve ? "Aceptaste" : "Rechazaste"}</span><button type="button" class="btn sm" data-unvote="${esc(m.id)}" ${a}>Deshacer</button>`
      : `<button type="button" class="btn sm primary" data-vote="${esc(m.id)}" ${a}>Aceptar</button><button type="button" class="btn sm danger" data-reject="${esc(m.id)}" ${a}>Rechazar</button>`;
    return `<li><span><b>${esc(nameOf(c.user_id))}</b> pide <b>${esc(m.title)}</b></span><span class="mreq-votes">${yes}/2 aceptan · ${no}/2 rechazan</span><span class="mreq-btns">${btns}</span></li>`;
  }).join("");
  // solo el admin: últimas aceptadas, para poder desaceptar una por error
  const okLis = !S.isAdmin ? "" : completions.filter((c) => c.status === "approved" && c.decided_at).sort((a, b) => b.decided_at.localeCompare(a.decided_at)).slice(0, 12).map((c) => {
    const m = missions.find((x) => x.id === c.mission_id); if (!m) return "";
    return `<li><span><b>${esc(nameOf(c.user_id))}</b> · <b>${esc(m.title)}</b></span><span class="mreq-votes">${esc(new Date(c.decided_at).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" }))}</span><span class="mreq-btns"><button type="button" class="btn sm danger" data-unok="${esc(m.id)}" data-u="${esc(c.user_id)}">Desaceptar</button></span></li>`;
  }).join("");
  const reqs = pendOpen ? `<section class="card mreqs" id="mpend"><h3>Pendientes de aceptar (${pending.length})</h3>${lis ? `<ul>${lis}</ul>` : `<p class="muted">No hay misiones pendientes.</p>`}${S.isAdmin ? `<h3 class="mreq-h2">Aceptadas recientemente</h3>${okLis ? `<ul>${okLis}</ul>` : `<p class="muted">Aún no has aceptado ninguna.</p>`}` : ""}</section>` : "";
  $("missionList").innerHTML = reqs + missions.filter((m) => !cpOnly || isCp(m.title)).map((m) => {
    const done = mine.has(m.id), rw = rewards.get(m.id), s = st.get(m.id);
    const n = completions.filter((c) => c.mission_id === m.id && c.status === "approved").length;
    const reward = rw
      ? `<span class="mrw open">${rw.reward_item ? itemTag(rw.reward_item) : ""}${esc(rw.reward_text)}</span>`
      : `<span class="mrw locked">${LOCK}Premio oculto hasta que te la acepten</span>`;
    const boss = bosses.get(m.title), mn = medalOf(m.title);
    const medal = mn ? `<span class="mrw medalrw" title="Al aceptarla recibes la Medalla ${mn}"><img src="${medalImg(MEDALS[mn - 1])}" alt="" width="20" height="20" onerror="this.style.visibility='hidden'">Medalla ${mn}</span>` : "";
    const ico = boss ? `<img src="${esc(boss.img)}" alt="" width="64" height="64" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'mfallback'}))">` : `<span class="mfallback"></span>`;
    const desc = (m.description || "").split(". Equipo:")[0];   // el equipo se ve en «Detalles»
    const action = S.isAdmin ? `<button type="button" class="btn ghost" data-edit="${esc(m.id)}">Editar</button>`
      : done ? `<span class="done-tag">Completada</span>`
      : s === "pending" ? `<span class="wait-tag">Pendiente</span><button type="button" class="btn ghost" data-cancel="${esc(m.id)}">Cancelar petición</button>`
      : `<button type="button" class="btn primary" data-done="${esc(m.id)}" data-retry="${s === "rejected" ? 1 : 0}">${s === "rejected" ? "Reintentar" : "Aceptar"}</button>`;
    if (isCp(m.title)) {
      const who = completions.filter((c) => c.mission_id === m.id && c.status === "approved").map((c) => nameOf(c.user_id));
      const start = m.title === "Checkpoint 1";   // inicio del juego: no se pide ni se vota
      return `<article class="mrow cp${done ? " done" : ""}">
      <div class="mtxt"><h3><b>CHECKPOINT</b> ${esc(m.title.replace(/\D/g, ""))}</h3><p>${esc(desc)}</p>
        <p class="mmeta">${start ? "Todos empiezan aquí" : who.length ? `Ya han llegado: ${esc(who.join(", "))}` : "Todavía no ha llegado nadie"}${s === "rejected" && !S.isAdmin ? `<span class="no-tag">Rechazada</span>` : ""}</p></div>
      ${S.isAdmin || start ? "" : `<div class="mbtns">${done ? `<span class="done-tag">Alcanzado</span>` : action}</div>`}
    </article>`;
    }
    return `<article class="mrow${done ? " done" : ""}${mn ? " gym" : ""}">
      <span class="mico">${ico}</span>
      <div class="mtxt"><h3>${esc(m.title)}</h3>${desc ? `<p class="muted">${esc(desc)}</p>` : ""}
        <p class="mmeta">${reward}${medal}<span class="muted">${n} jugador${n === 1 ? "" : "es"} la ${n === 1 ? "completó" : "completaron"}</span>${s === "rejected" && !S.isAdmin ? `<span class="no-tag">Rechazada</span>` : ""}</p></div>
      <div class="mbtns">${boss ? `<button type="button" class="btn" data-boss="${esc(m.title)}">Detalles</button>` : ""}${action}</div>
    </article>`;
  }).join("") || `<div class="empty-state">${itemTag("tm-normal")}<span>${cpOnly ? "Aún no hay checkpoints." : S.isAdmin ? "Aún no hay misiones. Crea la primera." : "No hay misiones por ahora."}</span></div>`;
}
// el jugador PIDE la misión; el premio llega cuando el admin la acepta (admin_decide_mission)
export async function completeMission(id, retry = false) {
  const m = missions.find((x) => x.id === id);
  if (!m || !(await ask(isCp(m.title) ? `¿Marcar «${m.title}»? Tienen que aceptarlo el admin o 2 jugadores.` : `¿Pedir la recompensa de «${m.title}»? La aceptará el admin o 2 jugadores y recibirás el premio (y tiradas de ruleta si es un jefe de la norma 22).`, "Pedir"))) return;
  const q = retry ? db.from("mission_completions").update({ status: "pending" }).eq("mission_id", id).eq("user_id", S.user.id)
                  : db.from("mission_completions").insert({ mission_id: id, user_id: S.user.id });
  const { error } = await q;
  if (error && error.code !== "23505") return toast(error.message, true);
  await loadMissions();
  toast("Petición enviada. Espera a que la acepte el admin o 2 jugadores.", false, true);
}
// un jugador acepta o rechaza la petición de otro; con 2 aceptaciones el servidor la aprueba (ticket + fichas) y con 2 rechazos la rechaza
export async function voteMission(mid, uid, ok = true) {
  const m = missions.find((x) => x.id === mid), t = m?.title || "la misión";
  if (!(await ask(ok ? `¿Confirmas que este jugador ha hecho «${t}»?` : `¿Rechazar la petición de «${t}»? Con 2 rechazos se le deniega.`, ok ? "Aceptar" : "Rechazar"))) return;
  const { data, error } = await db.rpc("vote_mission", { mid, uid, ok });
  if (error) return toast(error.message, true);
  await loadMissions(); refreshTickets();
  if (data.st === "approved") { toast(isCp(m?.title) ? "¡Checkpoint aceptado por 2 jugadores!" : "¡Misión aceptada por 2 jugadores! Recompensa entregada.", false, true); reload(); }   // la medalla la da el servidor
  else if (data.st === "rejected") toast("Petición rechazada por 2 jugadores.");
  else toast(`Voto registrado (${data.a}/2 aceptan · ${data.r}/2 rechazan). Puedes deshacerlo en Pendientes.`);
}
// quita mi voto mientras la petición siga pendiente
export async function unvoteMission(mid, uid) {
  const { error } = await db.rpc("unvote_mission", { mid, uid });
  if (error) return toast(error.message, true);
  await loadMissions(); toast("Voto retirado.");
}
// el jugador cancela su propia petición pendiente
export async function cancelMission(mid) {
  const m = missions.find((x) => x.id === mid);
  if (!(await ask(`¿Cancelar tu petición de «${m?.title || "esta misión"}»? Podrás volver a pedirla.`, "Cancelar petición"))) return;
  const { error } = await db.rpc("cancel_mission", { mid });
  if (error) return toast(error.message, true);
  await loadMissions(); toast("Petición cancelada.");
}
// el admin deshace una aceptación (vuelve a pendiente, se retiran ticket y fichas); si era un Regente, también se retira la medalla
export async function unapproveMission(mid, uid) {
  const m = missions.find((x) => x.id === mid), nm = S.players.find((p) => p.user_id === uid)?.profiles?.display_name || "el jugador";
  if (!(await ask(`¿Desaceptar «${m?.title || "la misión"}» de ${nm}? Vuelve a Pendientes${isCp(m?.title) ? "" : ` y se le retiran las fichas y el ticket${medalOf(m?.title) ? " y la medalla" : ""}`}.`, "Desaceptar"))) return;
  const { error } = await db.rpc("admin_unapprove_mission", { mid, uid });
  if (error) return toast(error.message, true);
  const n = medalOf(m?.title), pl = n && S.players.find((p) => p.user_id === uid);
  if (pl && hasMedal(pl.badges, n)) { const r = await db.from("players").update({ badges: (pl.badges || 0) & ~(1 << (n - 1)) }).eq("id", pl.id); if (r.error) toast("Desaceptada, pero no se pudo quitar la medalla: " + r.error.message, true); else reload(); }
  await loadMissions(); refreshTickets(); toast("Desaceptada: vuelve a Pendientes.");
}
export async function decideMission(mid, uid, approve) {
  const m = missions.find((x) => x.id === mid);
  if (!approve && !(await ask(`¿Rechazar la petición de «${m?.title || "esta misión"}»? El jugador podrá volver a pedirla.`, "Rechazar"))) return;
  const n = approve && medalOf(m?.title), has = () => n && hasMedal(S.players.find((p) => p.user_id === uid)?.badges, n), had = has();
  const { error } = await db.rpc("admin_decide_mission", { mid, uid, approve });
  if (error) return toast(error.message, true);
  await loadMissions(); refreshTickets();
  if (approve) await reload();
  const won = !had && has();   // la medalla de Regente la da el servidor (supabase/medallas_voto.sql)
  toast(approve ? `Petición aceptada.${isCp(m?.title) ? "" : " Fichas entregadas."}${won ? ` Medalla ${n} entregada.` : ""}` : "Petición rechazada.", false, approve);
  if (won) confetti();
}
export function openMission(m = null) {
  missionId = m?.id || null;
  const rw = m && rewards.get(m.id);
  $("missionTitle").textContent = m ? "Editar misión" : "Nueva misión";
  $("mTitle").value = m?.title || ""; $("mDesc").value = m?.description || "";
  $("mReward").value = rw?.reward_text || ""; $("mCoins").value = rw?.reward_coins ?? 10; $("mItem").value = rw?.reward_item || "";
  $("mDelete").classList.toggle("hidden", !m);
  $("missionDialog").showModal();
}
export async function saveMission() {
  const title = $("mTitle").value.trim(), reward = $("mReward").value.trim();
  if (!title || !reward) return toast("Falta el título o la recompensa de la misión.", true);
  const row = { title, description: $("mDesc").value.trim() || null };
  let id = missionId;
  if (id) { const { error } = await db.from("missions").update(row).eq("id", id); if (error) return toast(error.message, true); }
  else { const { data, error } = await db.from("missions").insert(row).select("id").single(); if (error) return toast(error.message, true); id = data.id; }
  const { error } = await db.from("mission_rewards").upsert({ mission_id: id, reward_text: reward, reward_item: $("mItem").value || null, reward_coins: Math.max(0, parseInt($("mCoins").value) || 0) });
  if (error) return toast(error.message, true);
  $("missionDialog").close(); toast("¡Misión guardada!", false, true);
  await loadMissions();
}
export async function deleteMission() {
  if (!missionId || !(await ask("¿Seguro que quieres borrar esta misión? Se pierden también las completadas y los tickets que dieron.", "Borrar"))) return;
  const { error } = await db.from("missions").delete().eq("id", missionId);
  if (error) return toast(error.message, true);
  $("missionDialog").close(); await loadMissions();
}

export function wireMissions() {
  wireBoss();
  $("missionForm").onsubmit = (e) => { e.preventDefault(); saveMission(); };
  $("mCancel").onclick = () => $("missionDialog").close();
  $("mDelete").onclick = deleteMission;
  $("mItem").innerHTML = `<option value="">Sin icono</option>` + REWARD_ITEMS.map(([v, n]) => `<option value="${v}">${n}</option>`).join("");
  $("missionList").onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.done) completeMission(b.dataset.done, b.dataset.retry === "1");
    if (b.dataset.boss) openBoss(bosses.get(b.dataset.boss));
    if (b.dataset.ok) decideMission(b.dataset.ok, b.dataset.u, true);
    if (b.dataset.no) decideMission(b.dataset.no, b.dataset.u, false);
    if (b.dataset.vote) voteMission(b.dataset.vote, b.dataset.u);
    if (b.dataset.reject) voteMission(b.dataset.reject, b.dataset.u, false);
    if (b.dataset.unvote) unvoteMission(b.dataset.unvote, b.dataset.u);
    if (b.dataset.cancel) cancelMission(b.dataset.cancel);
    if (b.dataset.unok) unapproveMission(b.dataset.unok, b.dataset.u);
    if (b.dataset.edit) openMission(missions.find((m) => m.id === b.dataset.edit));
  };
  $("missionsHead").onclick = (e) => {
    if (e.target.closest("#newMissionBtn")) openMission();
    const view = e.target.closest("[data-cpview]");
    if (view) { cpOnly = !!view.dataset.cpview; renderMissions(); $("missionsHead").querySelector(`[data-cpview="${view.dataset.cpview}"]`).focus(); }
    if (e.target.closest("#pendBtn")) { pendOpen = !pendOpen; renderMissions(); }
  };
}


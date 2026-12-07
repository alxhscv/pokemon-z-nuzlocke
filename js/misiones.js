import { MEDALS } from "./config.js";
import { $, S, confetti, db, esc, hasMedal, itemTag, medalImg, toast } from "./core.js";
import { reload } from "./data.js";
import { ask } from "./dex.js";
import { medalOf, openBoss, wireBoss } from "./jefes.js";

// ===================== misiones =====================
// La recompensa vive en otra tabla (mission_rewards) con RLS: el servidor solo la entrega al completar la misión.
export const REWARD_ITEMS = [["poke-ball", "Poké Ball"], ["great-ball", "Super Ball"], ["ultra-ball", "Ultra Ball"], ["master-ball", "Master Ball"], ["premier-ball", "Honor Ball"], ["potion", "Poción"], ["revive", "Revivir"], ["rare-candy", "Caramelo Raro"], ["exp-share", "Repartir Exp."], ["lucky-egg", "Huevo Suerte"], ["tm-normal", "MT"], ["escape-rope", "Cuerda Huida"], ["sun-stone", "Piedra Solar"], ["old-amber", "Ámbar Viejo"], ["town-map", "Mapa"]];
export const LOCK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/></svg>`;
export let missions = [], rewards = new Map(), completions = [], missionId = null;
const bosses = new Map();   // título de misión → jefe (data/jefes.json, ver scripts/build_jefes.py)
export async function loadMissions() {
  if (!bosses.size) await fetch("data/jefes.json").then((r) => r.json()).then((l) => l.forEach((b) => bosses.set(b.k, b))).catch(() => {});
  const [m, r, c] = await Promise.all([
    db.from("missions").select("id,title,description").order("created_at"),
    db.from("mission_rewards").select("mission_id,reward_text,reward_item,reward_coins"),
    db.from("mission_completions").select("mission_id,user_id,status"),
  ]);
  if (!S.user) return;
  if (m.error) return toast("No se pudieron cargar las misiones", true);
  missions = m.data || []; rewards = new Map((r.data || []).map((x) => [x.mission_id, x])); completions = c.data || [];
  renderMissions();
}
export function renderMissions() {
  // estado de MIS peticiones por misión: pending | approved | rejected; solo las aprobadas cuentan como completadas
  const st = new Map(completions.filter((c) => c.user_id === S.user.id).map((c) => [c.mission_id, c.status]));
  const mine = new Set([...st].filter(([, s]) => s === "approved").map(([m]) => m));
  const total = missions.length;
  const pending = completions.filter((c) => c.status === "pending");
  $("missionsHead").innerHTML = S.isAdmin
    ? `<button type="button" class="btn primary" id="newMissionBtn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span>Nueva misión</span></button>`
    : `<div class="mprogress"><span><b>${mine.size}</b>/${total} completadas</span><div class="bar" role="progressbar" aria-label="Misiones completadas" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${mine.size}"><i style="width:${total ? (mine.size / total) * 100 : 0}%"></i></div></div>`;
  const nameOf = (uid) => S.players.find((p) => p.user_id === uid)?.profiles?.display_name || "???";
  const reqs = S.isAdmin && pending.length ? `<section class="card mreqs"><h3>Peticiones pendientes (${pending.length})</h3><ul>${pending.map((c) => {
    const m = missions.find((x) => x.id === c.mission_id); if (!m) return "";
    return `<li><span><b>${esc(nameOf(c.user_id))}</b> pide <b>${esc(m.title)}</b></span><span class="mreq-btns"><button type="button" class="btn sm primary" data-ok="${esc(m.id)}" data-u="${esc(c.user_id)}">Aceptar</button><button type="button" class="btn sm danger" data-no="${esc(m.id)}" data-u="${esc(c.user_id)}">Rechazar</button></span></li>`;
  }).join("")}</ul></section>` : "";
  $("missionList").innerHTML = reqs + missions.map((m) => {
    const done = mine.has(m.id), rw = rewards.get(m.id), s = st.get(m.id);
    const n = completions.filter((c) => c.mission_id === m.id && c.status === "approved").length;
    const reward = rw
      ? `<span class="mrw open">${rw.reward_item ? itemTag(rw.reward_item) : ""}${esc(rw.reward_text)}</span>`
      : `<span class="mrw locked">${LOCK}Premio oculto hasta que te lo acepten</span>`;
    const boss = bosses.get(m.title), mn = medalOf(m.title);
    const medal = mn ? `<span class="mrw medalrw" title="Al aceptarla recibes la Medalla ${mn}"><img src="${medalImg(MEDALS[mn - 1])}" alt="" width="20" height="20" onerror="this.style.visibility='hidden'">Medalla ${mn}</span>` : "";
    const ico = boss ? `<img src="${esc(boss.img)}" alt="" width="64" height="64" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'mfallback'}))">` : `<span class="mfallback"></span>`;
    const action = S.isAdmin ? `<button type="button" class="btn ghost" data-edit="${esc(m.id)}">Editar</button>`
      : done ? `<span class="done-tag">Completada</span>`
      : s === "pending" ? `<span class="wait-tag">Pendiente</span>`
      : `<button type="button" class="btn primary" data-done="${esc(m.id)}" data-retry="${s === "rejected" ? 1 : 0}">${s === "rejected" ? "Reintentar" : "Aceptar"}</button>`;
    const desc = (m.description || "").split(". Equipo:")[0];   // el equipo se ve en «Detalles»
    return `<article class="mrow${done ? " done" : ""}${mn ? " gym" : ""}">
      <span class="mico">${ico}</span>
      <div class="mtxt"><h3>${esc(m.title)}</h3>${desc ? `<p class="muted">${esc(desc)}</p>` : ""}
        <p class="mmeta">${reward}${medal}<span class="muted">${n} jugador${n === 1 ? "" : "es"} la ${n === 1 ? "completó" : "completaron"}</span>${s === "rejected" && !S.isAdmin ? `<span class="no-tag">Rechazada</span>` : ""}</p></div>
      <div class="mbtns">${boss ? `<button type="button" class="btn" data-boss="${esc(m.title)}">Detalles</button>` : ""}${action}</div>
    </article>`;
  }).join("") || `<div class="empty-state">${itemTag("tm-normal")}<span>${S.isAdmin ? "Aún no hay misiones. Crea la primera." : "No hay misiones por ahora."}</span></div>`;
}
// el jugador PIDE la misión; el premio llega cuando el admin la acepta (admin_decide_mission)
export async function completeMission(id, retry = false) {
  const m = missions.find((x) => x.id === id);
  if (!m || !(await ask(`¿Pedir la recompensa de «${m.title}»? El admin la revisará y, si la acepta, recibirás el premio.`, "Pedir"))) return;
  const q = retry ? db.from("mission_completions").update({ status: "pending" }).eq("mission_id", id).eq("user_id", S.user.id)
                  : db.from("mission_completions").insert({ mission_id: id, user_id: S.user.id });
  const { error } = await q;
  if (error && error.code !== "23505") return toast(error.message, true);
  await loadMissions();
  toast("Petición enviada. Espera a que el admin la revise.", false, true);
}
// medalla del Regente derrotado, en la partida actual del jugador (el admin puede editar `players`, ver supabase/admin.sql); si ya la tenía no hace nada
async function grantMedal(m, uid) {
  const n = medalOf(m?.title), pl = n && S.players.find((p) => p.user_id === uid);
  if (!pl || hasMedal(pl.badges, n)) return null;
  const { error } = await db.from("players").update({ badges: (pl.badges || 0) | (1 << (n - 1)) }).eq("id", pl.id);
  if (error) { toast("Misión aceptada, pero no se pudo dar la medalla: " + error.message, true); return null; }
  return n;
}
export async function decideMission(mid, uid, approve) {
  const m = missions.find((x) => x.id === mid);
  if (!approve && !(await ask(`¿Rechazar la petición de «${m?.title || "esta misión"}»? El jugador podrá volver a pedirla.`, "Rechazar"))) return;
  const { error } = await db.rpc("admin_decide_mission", { mid, uid, approve });
  if (error) return toast(error.message, true);
  const n = approve ? await grantMedal(m, uid) : null;   // los Regentes dan además su medalla
  await loadMissions();
  toast(approve ? `Petición aceptada. Monedas entregadas.${n ? ` Medalla ${n} entregada.` : ""}` : "Petición rechazada.", false, approve);
  if (n) { confetti(); reload(); }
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
  if (!missionId || !(await ask("¿Seguro que quieres borrar esta misión? Se pierden también las completadas.", "Borrar"))) return;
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
    if (b.dataset.edit) openMission(missions.find((m) => m.id === b.dataset.edit));
  };
  $("missionsHead").onclick = (e) => { if (e.target.closest("#newMissionBtn")) openMission(); };
}


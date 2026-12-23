import { MEDALS, BANNERS } from "./config.js";
import { $, S, SVG, byName, avatarSrc, bannerHTML, bannerOf, byId, confetti, countMedals, db, emptyState, esc, hasMedal, isPhoto, medalImg, playerIcon, sprite, toast } from "./core.js";
import { presence } from "./presence.js";
import { medalsHTML, monCard, monCardRO, wireMons } from "./mons.js";
import { setBanner } from "./perfil.js";
import { ask } from "./dex.js";
import { reload } from "./data.js";
import { profileDrops, wipedText } from "./tickets.js";

// banner sin título fijo: muestra la frase del jugador (si la hay)

// Payos: todas las cuentas; clic en una abre su perfil
export function renderPayos() {
  renderPwRequests();
  $("friends").innerHTML = S.players.map((pl) => {
    const prof = pl.profiles || { display_name: "???", color: "#888" };
    const es = S.entries.filter((e) => e.user_id === pl.user_id);
    const dead = es.filter((e) => e.status === "dead").length;
    const team = es.filter((e) => e.status === "team");
    const chips = team.map((e) =>
      `<img src="${sprite(e.pokemon_id)}" width="40" height="40" alt="${esc(e.nickname || byId.get(e.pokemon_id)?.es || "")}" title="${esc(e.nickname || byId.get(e.pokemon_id)?.es || "")}" loading="lazy" onerror="this.style.display='none'">`).join("")
      || "";
    const slots = '<span class="slot" aria-hidden="true"></span>'.repeat(Math.max(0, 6 - team.length));
    const id = String((parseInt(String(pl.user_id).replace(/-/g, "").slice(0, 6), 16) || 0) % 100000).padStart(5, "0");   // nº de carnet derivado del usuario
    const first = es.map((e) => e.created_at).filter(Boolean).sort()[0];
    const since = first ? new Date(first).toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "2-digit" }) : "—";
    const av = avatarSrc(prof.avatar);
    const bigAv = av
      ? `<img class="favatar${isPhoto(prof.avatar) ? " photo" : ""}" src="${av}" alt="" loading="lazy" onerror="this.outerHTML='<span class=&quot;favatar dot-av&quot;></span>'">`
      : `<span class="favatar dot-av"></span>`;
    return `<div class="friend ${pl.user_id === S.user.id ? "me-card" : ""}" data-user="${pl.user_id}">
      <button type="button" class="friend-open" aria-label="Ver perfil de ${esc(prof.display_name)}"></button>
      ${bannerHTML(prof)}
      ${bigAv}
      <div class="fname"><span class="online-dot${presence.get(pl.user_id)?.online ? " on" : ""}" role="img" aria-label="${presence.get(pl.user_id)?.online ? "Conectado" : "Desconectado"}" title="${presence.get(pl.user_id)?.online ? "Conectado" : "Desconectado"}"></span>${esc(prof.display_name)}</div>
      <div class="idrow"><span>ID <b>${id}</b></span><span>Inicio <b>${since}</b></span></div>
      <div class="stats">
        <span class="alive"><b>${es.length - dead}</b> vivos</span>
        <span class="fallen"><b>${dead}</b> caídos</span>
      </div>
      <div class="medals-view">${medalsHTML(pl.badges)}</div>
      <div class="team">${chips}${slots}</div>
    </div>`;
  }).join("");
  $("friends").querySelectorAll(".friend").forEach((c) => (c.onclick = () => openPayo(c.dataset.user)));
}

// peticiones de cambio de contraseña (solo admin)
const FORGOT_WARN = "sin sesión: confirma que es esa persona";
// incluye el usuario de acceso: el nombre visible lo elige cada uno y puede no haber perfil en S.players
function pwName(r) {
  const nick = S.players.find((p) => p.user_id === r?.user_id)?.profiles?.display_name;
  return nick && r.username && nick.toLowerCase() !== r.username ? `${nick} (usuario ${r.username})` : nick || r?.username || "???";
}
function renderPwRequests() {
  const box = $("pwRequests"), list = S.isAdmin ? S.pwRequests : [];
  box.classList.toggle("hidden", !list.length);
  box.innerHTML = list.length ? `<h3>Peticiones de contraseña</h3><ul class="battle-list">${list.map((r) => `<li data-user="${r.user_id}">
    <b>${esc(pwName(r))}</b>${r.forgot ? ` <span class="muted">(${FORGOT_WARN})</span>` : ""}
    <span class="muted">${new Date(r.created_at).toLocaleString("es-ES")}</span>
    <button type="button" class="btn sm primary" data-ok="1">Aprobar</button>
    <button type="button" class="btn sm danger" data-ok="">Rechazar</button></li>`).join("")}</ul>` : "";
  box.querySelectorAll("button").forEach((b) => (b.onclick = () => resolvePassword(b.closest("li").dataset.user, !!b.dataset.ok)));
}
async function resolvePassword(uid, ok) {
  const r = S.pwRequests.find((x) => x.user_id === uid);
  if (!r) return;
  const verb = ok ? "Aprobar" : "Rechazar";
  if (!(await ask(`¿${verb} el cambio de clave de ${pwName(r)}?${ok && r.forgot ? ` Pedida ${FORGOT_WARN}.` : ""}`, verb))) return;
  const { error } = await db.rpc("admin_resolve_password", { uid, ok });
  if (error) toast(error.message, true);
  else toast(ok ? "Clave cambiada." : "Petición rechazada.", false, true);
  await reload();
}

export function openPayo(uid) {
  const pl = S.players.find((p) => p.user_id === uid);
  if (!pl) return;
  S.payoUid = uid;
  const admin = $("payoAdmin");
  admin.classList.toggle("hidden", !S.isAdmin);
  if (S.isAdmin) {
    const name = pl.profiles?.display_name || "";
    const pr = pl.profiles || {}, av = pr.avatar ? (isPhoto(pr.avatar) ? pr.avatar : (byId.get(+pr.avatar)?.n || "")) : "";
    admin.innerHTML = `<input id="payoRename" maxlength="20" value="${esc(name)}" aria-label="Nombre visible" placeholder="Nombre">
      <input id="payoMotto" maxlength="40" value="${esc(pr.motto || "")}" aria-label="Frase" placeholder="Frase">
      <input id="payoAvatar" value="${esc(av)}" aria-label="Avatar (nombre de Pokémon o URL)" placeholder="Avatar: Pokémon o URL">
      <button type="button" class="btn ghost" id="payoRenameBtn">Guardar perfil</button>
      <select id="payoBannerSel" aria-label="Banner">${BANNERS.map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join("")}</select>
      <input id="payoPass" type="text" minlength="6" maxlength="72" placeholder="Nueva clave" autocomplete="off" aria-label="Nueva clave del usuario">
      <button type="button" class="btn ghost" id="payoPassBtn">Cambiar clave</button>
      <button type="button" class="btn danger" id="payoDelBtn">Eliminar usuario</button>`;
    $("payoBannerSel").value = bannerOf(pl.profiles).id;
    $("payoBannerSel").onchange = (e) => setBanner(uid, e.target.value);
    $("payoRenameBtn").onclick = () => renamePlayer(uid);
    $("payoPassBtn").onclick = () => setPassword(uid);
    $("payoDelBtn").onclick = () => deletePlayer(uid);
  }
  fillPayo(pl);
  $("payoDialog").showModal();
}
// repinta el modal (también con cambios en vivo); el bloque admin no se toca para no perder lo escrito
export function refreshPayo() {
  if (!$("payoDialog").open || !S.payoUid) return;
  const pl = S.players.find((p) => p.user_id === S.payoUid);
  if (!pl) return $("payoDialog").close();   // la cuenta ya no existe
  fillPayo(pl);
}
export function fillPayo(pl) {
  const prof = pl.profiles || { display_name: "???" };
  const es = S.entries.filter((e) => e.user_id === pl.user_id);
  const sect = (icon, title, st) => {
    const arr = es.filter((e) => e.status === st);
    return `<h4>${icon} ${title} <span class="count">${arr.length}</span></h4>
      <div class="list">${arr.map(S.isAdmin ? monCard : monCardRO).join("") || emptyState(st)}</div>`;
  };
  $("payoName").innerHTML = `${playerIcon(prof)}${esc(prof.display_name)}`;
  $("payoBanner").innerHTML = bannerHTML(prof, "payo-banner");
  if (S.isAdmin) { $("payoMedals").innerHTML = medalTilesHTML(pl.badges); wireMedalTiles($("payoMedals"), pl); }
  else $("payoMedals").innerHTML = medalsHTML(pl.badges);
  $("payoBody").innerHTML = (S.wipes ? `<p class="muted">💀 ${wipedText(pl.user_id).replace("Te han", "Le han")}</p>` : "") + profileDrops(pl.user_id) + sect(SVG.team, "Equipo", "team") + sect(SVG.box, "Caja", "box") + sect(SVG.dead, "Cementerio", "dead");
  if (S.isAdmin) wireMons($("payoBody"));
}
// el admin edita nombre, frase y avatar de otro jugador (política profiles_admin de supabase/admin.sql)
export async function renamePlayer(uid) {
  const name = $("payoRename").value.trim();
  if (!name) return toast("¡Dime un nombre, entrenador!", true);
  const av = $("payoAvatar").value.trim(), pid = byName.get(av.toLowerCase());
  const avatar = /^https?:\/\//i.test(av) ? av : pid ? String(pid) : null;
  if (av && !avatar) return toast("Avatar: escribe el nombre de un Pokémon o una URL https://…", true);
  const { data, error } = await db.from("profiles").update({ display_name: name, motto: $("payoMotto").value.trim().slice(0, 40) || null, avatar }).eq("id", uid).select("id");
  if (error) return toast(error.message, true);
  if (!data?.length) return toast("No se guardó: falta la política admin de profiles (ejecuta supabase/admin.sql).", true);
  toast("¡Perfil actualizado!", false, true);
  await reload();
}
// el admin pone una clave nueva a un jugador (RPC admin_set_password); la clave se guarda con hash, no se puede volver a leer
export async function setPassword(uid) {
  const pass = $("payoPass").value;
  if (pass.length < 6) return toast("La clave necesita al menos 6 caracteres.", true);
  const name = S.players.find((p) => p.user_id === uid)?.profiles?.display_name || "este usuario";
  if (!(await ask(`¿Cambiar la clave de ${name} a «${pass}»? Anótala: no se podrá volver a ver.`, "Cambiar"))) return;
  const { error } = await db.rpc("admin_set_password", { uid, pass });
  if (error) return toast(error.message, true);
  $("payoPass").value = ""; toast("Clave cambiada.", false, true);
}
export async function deletePlayer(uid) {
  const name = S.players.find((p) => p.user_id === uid)?.profiles?.display_name || "este usuario";
  if (!(await ask(`¿Eliminar a ${name}? Se borran su cuenta y todos sus Pokémon. No se puede deshacer.`, "Eliminar"))) return;
  const { error } = await db.rpc("admin_delete_user", { uid });
  if (error) return toast(error.message, true);
  $("payoDialog").close();
  toast("Entrenador eliminado.", false, true);
  await reload();
}

// fichas de medalla seleccionables una a una (Perfil propio y, para el admin, las de cualquier payo)
export function medalTilesHTML(mask) {
  const tiles = MEDALS.map((m, k) => {
    const on = hasMedal(mask, k + 1);
    return `<button type="button" class="medal-tile ${on ? "on" : ""}" data-n="${k + 1}" aria-pressed="${on}" title="Medalla ${esc(m.name)}">
      <img src="${medalImg(m)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'"><span>${esc(m.name)}</span></button>`;
  }).join("");
  return `<div class="medals-head"><span class="medals-count"><b>${countMedals(mask)}</b>/${MEDALS.length}</span></div><div class="medal-grid">${tiles}</div>`;
}
export function wireMedalTiles(root, pl) {
  root.querySelectorAll(".medal-tile").forEach((b) => (b.onclick = () => toggleMedal(pl, +b.dataset.n, root)));
}
export function renderMedalsEdit() {
  if (!S.myPlayer) return;
  $("medalsEdit").innerHTML = `<h3>Medallas</h3>` + medalTilesHTML(S.myPlayer.badges);
  wireMedalTiles($("medalsEdit"), S.myPlayer);
}

export async function toggleMedal(pl, i, root) {
  const prev = pl.badges || 0, next = prev ^ (1 << (i - 1));
  const redraw = () => { renderMedalsEdit(); renderPayos(); refreshPayo(); };
  pl.badges = next;
  redraw();
  if (next > prev) {
    confetti();
    root.querySelector(`.medal-tile[data-n="${i}"]`)?.classList.add("just-on");
  }
  const { error } = await db.from("players").update({ badges: next }).eq("id", pl.id);
  if (error) { pl.badges = prev; redraw(); toast(error.message, true); }
}

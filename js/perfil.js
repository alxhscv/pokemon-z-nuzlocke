import { BANNERS, SKINS } from "./config.js";
import { $, BRAND, S, bannerCls, bannerImg, bannerOf, bannerVars, byId, byName, db, esc, isPhoto, sprite, toast } from "./core.js";
import { saveMotto } from "./api.js";
import { renderMedalsEdit } from "./payos.js";
import { fillHours } from "./presence.js";
import { applyThemeIcon } from "./shell.js";
import "./destino.js"; // botón del destino (se inicializa una sola vez)

// ===================== banners =====================
export function renderBannerGrid() {
  const grid = $("bannerGrid");
  if (!grid || !S.profile || S.isAdmin) return;
  const cur = bannerOf(S.profile).id;
  grid.innerHTML = BANNERS.map((b) => `<button type="button" role="radio" aria-checked="${b.id === cur}" class="btile banner ${bannerCls(b)}${b.id === cur ? " on" : ""}" data-b="${b.id}" style="${bannerVars(b)}" title="${esc(b.name)}">
    ${bannerImg(b)}
    <span class="bname">${esc(b.name)}</span></button>`).join("");
  grid.querySelectorAll(".btile").forEach((t) => (t.onclick = () => setBanner(S.user.id, t.dataset.b)));
}
export async function setBanner(uid, id) {
  const banner = id === BANNERS[0].id ? null : id;
  const { error } = await db.from("profiles").update({ banner }).eq("id", uid);
  if (error) return toast(error.message, true);
  if (uid === S.user.id) S.profile = { ...S.profile, banner };
  toast(`Banner: ${BANNERS.find((b) => b.id === id)?.name || "Clásico"}`, false, true);
}

// ===================== temas de la web =====================
const skinOf = () => document.documentElement.dataset.skin || "clasico";
export function applySkin(id) {
  const sk = SKINS.find((s) => s.id === id) || SKINS[0], d = document.documentElement;
  try {
    if (sk.id === "clasico") {
      localStorage.removeItem("skin"); localStorage.removeItem("skinMode");
      d.removeAttribute("data-skin"); d.setAttribute("data-theme", localStorage.getItem("theme") === "light" ? "light" : "dark");
    } else {
      localStorage.setItem("skin", sk.id); localStorage.setItem("skinMode", sk.mode);
      d.setAttribute("data-skin", sk.id); d.setAttribute("data-theme", sk.mode);
    }
  } catch (e) {}
  applyThemeIcon();
  markSkin(sk.id);
}

// selector de tema dentro de "Tu perfil": un botón abre un diálogo con una maqueta de cada tema (pintada con el CSS del propio tema)
const modeLabel = (s) => (s.mode === "auto" ? "Claro / oscuro" : s.mode === "dark" ? "Oscuro" : "Claro");
function markSkin(id) {
  const sk = SKINS.find((s) => s.id === id) || SKINS[0];
  if ($("skinName")) $("skinName").textContent = sk.name;
  document.querySelectorAll("#skinOpts .skin-opt").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.skin === sk.id)));
}
{
  const grid = $("skinOpts");
  if (grid) {
    // Clásico se previsualiza en oscuro (su modo por defecto); el resto, en el suyo
    grid.innerHTML = SKINS.map((s) => `<button type="button" class="skin-opt" data-skin="${esc(s.id)}" aria-pressed="false">
      <span class="sk-mock" data-skin="${esc(s.id)}" data-theme="${s.mode === "light" ? "light" : "dark"}" aria-hidden="true">
        <span class="sk-bar">PAYOLOCKE Z<i></i></span>
        <span class="sk-tabs"><b class="on"></b><b></b><b></b></span>
        <span class="sk-card"><b>Rayo</b><span>Nv. 32 · Ruta 1</span><em>Ver ficha</em><span class="sk-btn">Registrar</span></span>
        <span class="sk-bars"><i></i><i></i><i></i></span>
      </span>
      <span class="sk-name">${esc(s.name)}<small>${modeLabel(s)}</small></span></button>`).join("");
    grid.onclick = (e) => { const b = e.target.closest(".skin-opt"); if (b) applySkin(b.dataset.skin); };
    $("skinBtn").onclick = () => { markSkin(skinOf()); $("skinDialog").showModal(); };
    $("skinClose").onclick = () => $("skinDialog").close();
    markSkin(skinOf());
  }
}

// ===================== perfil =====================
export function fillProfile() {
  if (!S.profile) return;
  $("pName").value = S.profile.display_name;
  const av = S.profile.avatar;
  if (isPhoto(av)) { $("pAvatarUrl").value = av; $("pAvatar").value = ""; }
  else { $("pAvatar").value = av ? byId.get(+av)?.es || "" : ""; $("pAvatarUrl").value = ""; }
  $("pMotto").value = S.profile.motto || "";
  updateAvatarPreview();
  renderMedalsEdit();
  fillHours();
}
export function updateAvatarPreview() {
  const url = $("pAvatarUrl").value.trim();
  const id = byName.get($("pAvatar").value.trim().toLowerCase());
  if (url) $("avatarPreview").innerHTML = `<img class="photo" src="${esc(url)}" alt="" onerror="this.style.display='none'"><span>Avatar por URL</span>`;
  else if (id) $("avatarPreview").innerHTML = `<img src="${sprite(id)}" alt=""><span>${esc(byId.get(id).es)}</span>`;
  else $("avatarPreview").innerHTML = `<span>Sin avatar (se usará un punto rojo)</span>`;
}
export async function saveProfile() {
  const name = $("pName").value.trim();
  if (!name) return toast("¡Dime tu nombre, entrenador!", true);
  const url = $("pAvatarUrl").value.trim();
  const pid = byName.get($("pAvatar").value.trim().toLowerCase());
  const avatar = url || (pid ? String(pid) : null);
  const { error } = await db.from("profiles").update({ display_name: name, color: BRAND, avatar }).eq("id", S.user.id);
  if (error) return toast(error.message, true);
  const motto = $("pMotto").value.trim().slice(0, 40);
  if (motto !== (S.profile.motto || "")) {
    try { await saveMotto(motto); } catch (e) { return toast(e.message || "No se pudo guardar la frase", true); }
  }
  S.profile = { ...S.profile, display_name: name, color: BRAND, avatar, motto };
  toast("¡Perfil guardado!", false, true);
}

// el jugador cambia su propia clave: se comprueba la actual y luego Supabase Auth guarda la nueva (hash)
export async function changePassword() {
  const old = $("pwOld").value, n1 = $("pwNew").value, n2 = $("pwNew2").value;
  if (n1.length < 6) return toast("La clave nueva necesita al menos 6 caracteres.", true);
  if (n1 !== n2) return toast("Las dos claves nuevas no coinciden.", true);
  if (n1 === old) return toast("La clave nueva es igual a la actual.", true);
  const chk = await db.auth.signInWithPassword({ email: S.user.email, password: old });
  if (chk.error) return toast("La clave actual no es correcta.", true);
  const { error } = await db.auth.updateUser({ password: n1 });
  if (error) return toast(error.message, true);
  $("pwForm").reset(); toast("¡Clave cambiada!", false, true);
}

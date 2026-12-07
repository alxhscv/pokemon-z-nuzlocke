import { $, S, byId, dexNo, byName, db, esc, sprite, toast } from "./core.js";
import { reload } from "./data.js";
import { ask } from "./dex.js";
import { items } from "./info.js";

let dialogOwner = null, currentLoc = null;

// ===================== diálogo Pokémon =====================
export function openDialog(entry = null, presetRoute = null, owner = null) {
  if (entry && entry.user_id !== S.user.id && !S.isAdmin) return;   // no se editan Pokémon de otros
  $("entryTitle").textContent = entry ? "Editar Pokémon" : "Registrar Pokémon";
  $("fId").value = entry?.id || "";
  $("fPokemon").value = entry ? byId.get(entry.pokemon_id)?.es || "" : "";
  $("fNickname").value = entry?.nickname || "";
  dialogOwner = owner || S.myPlayer;   // dueño del Pokémon nuevo (el admin puede crearlo en cualquier columna)
  currentLoc = entry?.location || presetRoute || null;   // zona: de la ruta clicada o la que ya tenía
  $("fLevel").value = entry?.level || "";
  $("fNotes").value = entry?.notes || "";
  $("fShiny").checked = !!entry?.shiny;
  $("fItem").value = entry?.item || "";
  $("fAbility").value = entry?.ability || "";
  $("fNature").value = entry?.nature || "";
  fillItems();
  $("deleteBtn").classList.toggle("hidden", !entry);
  updatePreview();
  $("entryDialog").showModal();
}

let dexData = null;
async function fillItems() {   // lista de objetos y datos de habilidades por especie
  $("itemList").innerHTML = items().map((x) => `<option value="${esc(x)}">`).join("");
  dexData ??= await fetch("data/dex.json").then((r) => r.json()).catch(() => ({ s: {} }));
  fillAbilities();
}
function fillAbilities() {
  const s = dexData?.s[byName.get($("fPokemon").value.trim().toLowerCase())];
  $("abilityList").innerHTML = s ? [...(s.ab || []), ...(s.ha ? [s.ha] : [])].map((x) => `<option value="${esc(x)}">`).join("") : "";
}

export function updatePreview() {
  fillAbilities();
  const id = byName.get($("fPokemon").value.trim().toLowerCase());
  $("pokePreview").innerHTML = id
    ? `<img src="${sprite(id)}" alt=""><span>${esc(byId.get(id).es)} · Nº ${dexNo(id)}</span>`
    : `<span>Escribe un nombre de Pokémon válido</span>`;
}

export async function saveEntry() {
  const pid = byName.get($("fPokemon").value.trim().toLowerCase());
  if (!pid) return toast("Ese Pokémon no está en la Pokédex. Elige uno de la lista.", true);
  const row = {
    pokemon_id: pid,
    nickname: $("fNickname").value.trim() || null,
    location: currentLoc,
    level: parseInt($("fLevel").value) || null,
    notes: $("fNotes").value.trim() || null,
    shiny: $("fShiny").checked,
    item: $("fItem").value.trim() || null,
    ability: $("fAbility").value.trim() || null,
    nature: $("fNature").value || null,
    updated_at: new Date().toISOString(),
  };
  const id = $("fId").value;
  // nuevo Pokémon entra en la Caja; luego se mueve con los botones de la tarjeta
  const { error } = id
    ? await db.from("entries").update(row).eq("id", id)
    : await db.from("entries").insert({ ...row, run_id: S.run.id, player_id: dialogOwner.id, user_id: dialogOwner.user_id, status: "box" });
  if (error) return toast(error.message, true);
  $("entryDialog").close();
  if (!id) {
    const logo = document.querySelector(".topbar .logo");
    if (logo && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      logo.classList.remove("shake"); void logo.offsetWidth; logo.classList.add("shake");
    }
    toast(`¡Has capturado a ${byId.get(pid)?.es || "un Pokémon"}! Entra en la caja.`, false, true);
  }
}

export async function deleteEntry() {
  const id = $("fId").value;
  if (!id || !(await ask("¿Seguro que quieres soltar a este Pokémon? No se puede deshacer.", "Soltar"))) return;
  const { error } = await db.from("entries").delete().eq("id", id);
  if (error) return toast(error.message, true);
  $("entryDialog").close();
  await reload();
}

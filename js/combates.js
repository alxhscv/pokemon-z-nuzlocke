import { esc } from "./core.js";

// Combates importantes de Pokémon Z (fuente: fakedex.es/z/trainers). [nombre, rol, equipo]
const COMBATES = [
  ["Rivales", [
    ["Crisanto", "Rival", "Froakie / Chespin / Fennekin y evoluciones; final: Gallade, Wigglytuff, Gogoat, Goodra + inicial"],
    ["Melia", "Rival", "Flabébé → Floette, Musharna, Eevee + inicial; final: Golurk, Vaporeon, Lucario…"],
  ]],
  ["Regentes (medallas)", [
    ["1 · Canola", "Regente", "Croagunk, Meditite, Kricketune"],
    ["2 · Hisopo", "Regente", "Lampent, Misdreavus, Cofagrigus"],
    ["3 · F3", "Regente", "Porygon, Porygon2, Porygon-Z, Pincurchin"],
    ["4 · Zafra", "Regente", "Dachsbun, Alcremie, Vanilluxe, Gourmaus"],
    ["5 · Loto", "Regente", "Honchkrow, Clawitzer, Whiscash, Wailord"],
    ["6 · Belladona", "Regente", "Glimmora, Crobat, Scolipede, Tentacruel, Serdupla"],
    ["7 · Hibis", "Regente", "Sigilyph, Claydol, Starmie, Malamar, Fobeto"],
    ["8 · Anturia", "Regente", "Ninetales, Chi-Yu, Rapidash, Scovillain, Gothitelle"],
    ["9 · Rupico", "Regente", "Gigalith, Omastar, Arcanine, Diancie, Constellar"],
    ["10 · Cendera", "Regente", "Aurorus, Empoleon, Weavile, Baxcalibur, Glastrier, Freyjynx"],
    ["11 · Siempreviva", "Regente", "Krookodile, Muk, Mandibuzz, Spiritomb, Darkrai, Luvourne"],
    ["12 · Arrayan", "Regente", "Galvantula, Yanmega, Scolipede, Volcarona, Crustle, Flygon"],
  ]],
  ["Villanos", [
    ["Lysson", "Jefe Flare", "Mienshao, Honchkrow, Zebstrika, Pyroar, Gyarados"],
    ["Volus", "Portador", "Spiritomb, Arcanine, Lucario, Roserade, Togekiss, Garchomp, Giratina"],
    ["Ástor Zephir", "Rey", "Gyarados, Royaleon, Florges"],
    ["Núbila · Wolfram · Genos", "Alquimistas Azoth", "Bronzor, Ariados, Drapion… (Wolfram y Núbila repiten)"],
    ["Malvo", "Rey Sombrío / Eterno", "Aggron, Kommo-o, Scizor, Corviknight, Dragonite, Archaludon"],
    ["Mirra", "Clériga → Heraldo del Oro", "Salamence, Alakazam, Absol (+ Rotom, Milotic, Raikou)"],
  ]],
  ["Final", [
    ["Alca", "Entrenadora", "Darmanitan, Dragalge, Urshifu, Hydreigon, Spectrier, Grimmsnarl"],
    ["El Arma Definitiva", "Alca, fase final", "Xerneas, Yveltal, Zygarde, Auretosk"],
    ["Malvo del linaje Rojo", "Malvo", "Pikachu, Lapras, Snorlax, Venusaur, Blastoise, Charizard"],
  ]],
  ["Alto Mando", [
    ["Tileo", "Alto Caballero", "Turtonator, Sylveon, Cloyster, Bastiodon"],
    ["Drácena", "Alta Dama", "Togekiss, Gliscor, Garganacl, Snorlax"],
    ["Narciso", "Alto Caballero", "Zoroark, Clefable, Typhlosion, Gengar"],
    ["Malva", "Alta Dama", "Zanghoul, Drapion, Alakazam, Haxorus"],
    ["Cintia", "Entrenadora Prodigiosa", "Spiritomb, Roserade, Lucario, Togekiss, Garchomp"],
  ]],
  ["Alto Mando eterno (postgame)", [
    ["Tornasola", "Reina Eterna", "Landorus, Nidoqueen, Ursaluna, Garchomp, Torterra, Marolier"],
    ["Aure", "Rey Eterno", "Sunflora, Meowscarada, Electrode, Ludicolo, Sceptile, Sudrasil"],
    ["Primula", "Reina Eterna", "Stoutland, Royaleon, Bewear, Drampa, Ditto, Zanghoul"],
    ["Malvo", "Rey Eterno", "Aggron, Corviknight, Archaludon"],
  ]],
  ["Extras", [
    ["Merlot", "Capitán", "Gogoat, Kingler, Cherrilier"],
    ["Cornelio", "Maestro Monje", "Hariyama, Blaziken, Lucario"],
    ["AZ", "Hombre Errante", "Mamoswine, Relicanth, Torkoal, Sigilyph, Golurk, Melmetal"],
    ["Rosmarino", "Campanero", "Druddigon, Bronzong, Archeops, Latios, Crabominable, Entei"],
    ["EricLostie", "Cuentacuentos (el autor)", "Steelix, Delcatty, Alakazam, Crobat, Milotic, Volcarona"],
  ]],
];

const root = document.getElementById("combatesList");
if (root) root.innerHTML = COMBATES.map(([g, rows]) =>
  `<h4>${esc(g)}</h4><ul class="combates">${rows.map(([n, r, eq]) =>
    `<li><b>${esc(n)}</b> <span class="muted">${esc(r)}</span><br><small>${esc(eq)}</small></li>`).join("")}</ul>`).join("");

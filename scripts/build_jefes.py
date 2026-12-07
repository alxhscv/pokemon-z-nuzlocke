"""Genera data/jefes.json (detalles de las 37 misiones «Derrota a…») e img/jefes/*.png con los datos REALES de Fakedex.
Fakedex incrusta todo el juego en el HTML de https://www.fakedex.es/z/trainers (entrenadores, especies, movimientos, habilidades, objetos).
Una misión = un jefe; cada jefe tiene varios combates (revanchas, versiones, fases). Campos por jefe:
  k = título de la misión, n, r, img, fights[{l: etiqueta, it: objetos de cura, team[{id, lv, it, ab, na, mv[]}]}]
Necesita curl, Pillow y data/pokemon.json. Los títulos salen de supabase/missions_bosses.sql."""
import collections, io, json, os, re, subprocess, unicodedata, urllib.request
from PIL import Image

html = subprocess.run(["curl", "-s", "-m", "120", "https://www.fakedex.es/z/trainers"], capture_output=True).stdout.decode("utf8")
parts = re.findall(r'self\.__next_f\.push\(\[1,"(.*?)"\]\)</script>', html, re.S)
t = "".join(json.loads('"' + p + '"') for p in parts)
dec = json.JSONDecoder()
def arr(start): return dec.raw_decode(t[start:])[0]
trainers = arr(t.index('"trainers":[') + len('"trainers":'))
ttypes = {x["internalName"]: x for x in arr(t.index('"trainerTypes":[') + len('"trainerTypes":'))}
i = t.index('{"id":1,"name":"Bulbasaur"'); species = {x["id"]: x for x in arr(t.rfind('[{"id":', 0, i))}
by_internal = {x["internalName"]: x for x in species.values()}
def table(marker): i = t.index(marker); return {x["internalName"]: x for x in arr(t.rfind('":[{', 0, i) + 2)}
moves, abilities = table('"internalName":"ROCKSMASH"'), table('"internalName":"POISONTOUCH"')
items = {x["internalName"]: x for x in arr(t.index('"items":[{"id":859') + len('"items":'))}
NAT = {"HARDY": "Fuerte", "LONELY": "Huraña", "BRAVE": "Audaz", "ADAMANT": "Firme", "NAUGHTY": "Pícara", "BOLD": "Osada", "DOCILE": "Dócil", "RELAXED": "Plácida",
       "IMPISH": "Agrio", "LAX": "Floja", "TIMID": "Miedosa", "HASTY": "Activa", "SERIOUS": "Seria", "JOLLY": "Alegre", "NAIVE": "Ingenua", "MODEST": "Modesta",
       "MILD": "Afable", "QUIET": "Mansa", "BASHFUL": "Tímida", "RASH": "Alocada", "CALM": "Serena", "GENTLE": "Amable", "SASSY": "Grosera", "CAREFUL": "Cauta", "QUIRKY": "Rara"}
TIPO = {"NORMAL": "normal", "FIRE": "fuego", "WATER": "agua", "GRASS": "planta", "ELECTRIC": "electrico", "ICE": "hielo", "FIGHTING": "lucha", "POISON": "veneno", "GROUND": "tierra",
        "FLYING": "volador", "PSYCHIC": "psiquico", "BUG": "bicho", "ROCK": "roca", "GHOST": "fantasma", "DRAGON": "dragon", "DARK": "siniestro", "STEEL": "acero", "FAIRY": "hada"}
CAT = {"Physical": "Físico", "Special": "Especial", "Status": "Estado"}
pretty = lambda s: s.replace("_", " ").title()

pk = json.load(open("data/pokemon.json", encoding="utf8")); by_n = {p["n"]: p for p in pk}
def mon(p):
    sp = by_internal[p["species"]]; d = {"id": by_n[sp["id"]]["id"], "lv": p["level"]}
    if p.get("item"): d["it"] = items.get(p["item"], {}).get("name", pretty(p["item"]))
    if "abilityIndex" in p:   # 0-based sobre [habilidades normales…, oculta]
        lst = sp["abilities"] + ([sp["hiddenAbility"]] if sp.get("hiddenAbility") and sp["hiddenAbility"] != "$undefined" else [])
        if p["abilityIndex"] < len(lst): d["ab"] = abilities.get(lst[p["abilityIndex"]], {}).get("name", pretty(lst[p["abilityIndex"]]))
    if p.get("nature"): d["na"] = NAT.get(p["nature"], pretty(p["nature"]))
    if p.get("moves"): d["mv"] = p["moves"]   # nombres internos: el nombre y los datos salen de data/movimientos.json
    else:   # sin movimientos fijados el juego usa los 4 últimos que aprende por nivel (sin repetir)
        ls = []
        for m in sorted((m for m in sp.get("moves", []) if m["level"] <= p["level"]), key=lambda m: m["level"]):
            if m["move"] in ls: ls.remove(m["move"])
            ls.append(m["move"])
        if ls: d["mv"] = ls[-4:]
    return d

# Un combate (tipo de entrenador + versión) = una misión, en orden de aparición. Se descartan los aliados (*ALIAD*) y las versiones 2 y 3 (cambian según tu inicial).
BOSS = re.compile(r"^(CRISANTO(\d|FINAL)|MELIA(\d|FINAL)|LIDER\d+R?|LOTOFINAL|LYSSON|VOLUS|AZ[123]|ANGELINE|NUBILA\d|WOLFRAM\d|GENOS\d|ACTORMALVO|MALVO1|MALVOFINAL|MIRRA\d|ALCA1|ALCACADUCA|ALCAFINAL\d"
                  r"|PRIMULATORNASOLA|ALTOMANDO\d|ALTOMANDOF\d|CINTIA|MERLOT|GRANMONJE|ROSMARINO|ERIC|LANTO\d|OLIVIER2?|GINIA|URANO)$")
# orden: el de Fakedex (≈ historia); los pocos que vienen al principio de la lista se colocan a mano
ESPECIAL = {"ALCAFINAL1": (1, 0), "ALCAFINAL2": (1, 1), "ALCAFINAL3": (1, 2), "MALVOFINAL": (1, 3), "ALTOMANDOF4": (2, 473.5), "LYSSON": (0, 424), "OLIVIER2": (0, 411), "AZ1": (0, 238.5)}
def orden(i, x):
    if x["trainerType"] == "VOLUS" and x["version"] == 1: return (2, 442.5)
    return ESPECIAL.get(x["trainerType"], (0 if i < 430 else 2, i))
fights = sorted(((orden(i, x), x) for i, x in enumerate(trainers) if BOSS.match(x["trainerType"]) and x["version"] <= 1), key=lambda a: a[0])
fights = [x for _, x in fights]

NOMBRE = {"del linaje Rojo": "Malvo del linaje Rojo", "el Arma Definitiva": "El Arma Definitiva (Alca)", "Áster y Angeline": "Áster y Angeline"}
def titulo(x, veces, vistas):
    tp, nm = x["trainerType"], NOMBRE.get(x["name"], x["name"]); disp = ttypes[tp]["displayName"]
    if tp == "MIRRA4": nm, disp = "Mirra", x["name"]   # «Heraldo del Oro» es su rango, no su nombre
    m = re.match(r"LIDER(\d+)(R?)$", tp)
    if m: return f"Derrota a {nm} · Regente {m.group(1)}" + (" (revancha)" if m.group(2) else "")
    if tp in ("MALVOFINAL", "ALCAFINAL2"): return f"Derrota a {nm}"
    t = f"Derrota a {nm} · {disp}"
    if veces[nm] > 1: vistas[nm] = vistas.get(nm, 0) + 1; t += f" (combate {vistas[nm]})"
    return t

# Orden de las misiones: el del PDF «Orden combates importantes Pokemon Z Lockepasa» (58 combates). Los que no salen en el PDF (revanchas de Regentes,
# Olivier, Ginia, Volus, etc.) van detrás, en su orden de siempre. Los títulos («combate N») se calculan antes con el orden de aparición del juego.
ORDEN = """Crisanto · Rival (combate 1)|Melia · Rival (combate 1)|Canola · Regente 1|Núbila · Alquimista Azoth (combate 1)|Crisanto · Rival (combate 2)|Melia · Rival (combate 2)
|Hisopo · Regente 2|Malvo · Rey Sombrío (combate 1)|Mirra · Clérigo (combate 1)|Merlot · Capitán|Wolfram · Alquimista Azoth (combate 1)|F3 · Regente 3|Crisanto · Rival (combate 3)
|Núbila · Alquimista Azoth (combate 2)|Lanto · Monsieur (combate 1)|Mirra · Clérigo (combate 2)|Zafra · Regente 4|Melia · Rival (combate 3)|Alca · Entrenadora (combate 1)
|Loto · Regente 5|Crisanto · Rival (combate 4)|Genos · Alquimista Azoth|Wolfram · Alquimista Azoth (combate 2)|Belladona · Regente 6|Melia · Rival (combate 4)
|Lanto · Monsieur (combate 2)|Tileo · Alto Caballero|Drácena · Alta Dama|Narciso · Alto Caballero|Malva · Alta Dama|Áster Zephir · Rey|Áster y Angeline · Reyes
|Cintia · Entrenadora Prodigiosa|Hibis · Regente 7|Crisanto · Capitán (combate 5)|Anturia · Regente 8|AZ · Hombre Errante|Melia · Molinera (combate 5)|Rupico · Regente 9
|Cendera · Regente 10|Alca · Entrenadora (combate 2)|Primula y Tornasola · Antiguas Reinas|Siempreviva · Regente 11|Angeline · Entrenadora|Arrayan · Regente 12
|Lysson · Jefe Flare|Mirra · Clérigo (combate 3)|Mirra · Heraldo del Oro (combate 4)|Malvo · Rey Sombrío (combate 2)|Rosmarino · Campanero|Tornasola · Reina Eterna
|Aure · Rey Eterno|Primula · Reina Eterna|Malvo · Rey Eterno (combate 3)|Malvo del linaje Rojo|Alca · Entrenadora (combate final)""".replace(chr(10), "").split("|")
ORDEN = ["Derrota a " + o for o in ORDEN]

def tier(tp):
    if re.match(r"LIDER", tp): return "ultra-ball"
    if re.match(r"(CRISANTO|MELIA)", tp): return "premier-ball"
    if re.match(r"(ALTOMANDOF|ALCAFINAL|MALVOFINAL|ERIC|VOLUS)", tp): return "master-ball"
    return "great-ball"

os.makedirs("img/jefes", exist_ok=True)
def icon(tp):
    out = f"img/jefes/{tp}.png"
    if os.path.exists(out): return out
    try: raw = urllib.request.urlopen(urllib.request.Request(f"https://assets.fakedex.es/fakedex/z/sprites/Characters/trainer{int(ttypes[tp]['id']):03d}.png", headers={"User-Agent": "curl/8"}), timeout=30).read()
    except Exception: return None
    im = Image.open(io.BytesIO(raw)).convert("RGBA")
    if im.width > im.height * 1.5: im = im.crop((0, 0, im.height, im.height))
    if im.getbbox(): im = im.crop(im.getbbox())
    im.save(out, optimize=True); return out

out, filas, veces, vistas = [], [], collections.Counter(), {}
for x in fights: veces["Mirra" if x["trainerType"] == "MIRRA4" else NOMBRE.get(x["name"], x["name"])] += 1
q = lambda v: "'" + str(v).replace("'", "''") + "'"
for x in fights:
    title = titulo(x, veces, vistas); tp = x["trainerType"]
    nom = "Mirra" if tp == "MIRRA4" else NOMBRE.get(x["name"], x["name"])
    team = [mon(p) for p in x["pokemon"]]
    if tp in ("ALCAFINAL2", "ALCAFINAL3"):   # las 3 fases del combate final de Alca son UNA sola pelea: una misión con 3 fases
        out[-1]["fights"].append({"l": "Fase 2 · El Arma Definitiva" if tp == "ALCAFINAL2" else "Fase 3", "team": team}); continue
    img = icon(tp) or f"img/pokemon/{by_n[species[by_internal[x['pokemon'][0]['species']]['id']]['id']]['n']}.png"
    desc = f"{x['name'] if tp == 'MIRRA4' else ttypes[tp]['displayName']} · Nv. {max(p['lv'] for p in team)}"
    if tp == "ALCAFINAL1": title = "Derrota a Alca · Entrenadora (combate final)"
    out.append({"k": title, "n": nom, "r": desc, "img": img,
                "fights": [{"l": "Fase 1" if tp == "ALCAFINAL1" else "", **({"it": [items.get(i, {}).get("name", pretty(i)) for i in x["items"]]} if isinstance(x.get("items"), list) else {}), "team": team}]})
    filas.append(f"  ({q(title)}, {q(desc)}, '10 monedas', {q(tier(tp))}, 10)")
assert len({b["k"] for b in out}) == len(out), "títulos repetidos"
assert not [o for o in ORDEN if o not in {b["k"] for b in out}], "títulos del PDF que no existen: " + str([o for o in ORDEN if o not in {b["k"] for b in out}])
pos = lambda i: ORDEN.index(out[i]["k"]) if out[i]["k"] in ORDEN else len(ORDEN) + i
perm = sorted(range(len(out)), key=pos)
out = [out[i] for i in perm]; filas = [filas[i] for i in perm]
# movimientos (los 730 de Z): n nombre, t tipo, c categoría, p potencia, a precisión, pp, pr prioridad, e prob. de efecto, k contacto, d descripción
json.dump({k: {"n": m["name"], "t": TIPO.get(m["type"], m["type"].lower()), "c": CAT.get(m["category"], m["category"]), "p": m["basePower"], "a": m["accuracy"], "pp": m["pp"], "pr": m["priority"],
             "e": m["effectChance"], "k": "a" in m.get("flags", ""), "d": m.get("description", "")} for k, m in moves.items()},
          open("data/movimientos.json", "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
json.dump(out, open("data/jefes.json", "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
print(len(out), "jefes;", sum(len(b["fights"]) for b in out), "combates;", sum(len(f["team"]) for b in out for f in b["fights"]), "Pokémon;", len(os.listdir("img/jefes")), "iconos")

open("supabase/missions_bosses.sql", "w", encoding="utf8").write("""-- ============================================================
--  Misiones de jefes de Pokémon Z: UNA POR COMBATE, en el orden del PDF «Orden combates importantes» (los que no salen en él, al final).
--  GENERADO por scripts/build_jefes.py (no editar a mano). Ejecutar en Supabase → SQL Editor, DESPUÉS de missions.sql y missions_approval.sql.
--  Seguro de re-ejecutar y sin borrar lo que ya existe: elimina solo las «Derrota a…» que ya no están en la lista y nadie ha completado,
--  inserta las que falten y recoloca todas (también las ya completadas) con created_at, que es lo que ordena la web.
--  Cada una da 10 monedas (se ajusta desde Misiones como admin).
-- ============================================================
with src(ord, title, descr, rtext, ritem, rcoins) as (
  select row_number() over (), * from (values
""" + (",%s" % chr(10)).join(filas) + """
  ) v(title, descr, rtext, ritem, rcoins)
), del as (
  delete from public.missions m where m.title like 'Derrota a %'
    and not exists (select 1 from src where src.title = m.title)
    and not exists (select 1 from public.mission_completions c where c.mission_id = m.id)
), upd as (
  update public.missions m set created_at = now() - interval '1 day' + src.ord * interval '1 second'
  from src where m.title = src.title
), ins as (
  insert into public.missions (title, description, created_at)
  select title, descr, now() - interval '1 day' + ord * interval '1 second' from src
  where not exists (select 1 from public.missions m where m.title = src.title)
  returning id, title
)
insert into public.mission_rewards (mission_id, reward_text, reward_item, reward_coins)
select ins.id, src.rtext, src.ritem, src.rcoins from ins join src using (title)
on conflict (mission_id) do nothing;
""")

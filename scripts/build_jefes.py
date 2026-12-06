"""Genera data/jefes.json (detalles de las 37 misiones «Derrota a…») e img/jefes/*.png con los datos REALES de Fakedex.
Fakedex incrusta todo el juego en el HTML de https://www.fakedex.es/z/trainers (entrenadores, especies, movimientos, habilidades, objetos).
Una misión = un jefe; cada jefe tiene varios combates (revanchas, versiones, fases). Campos por jefe:
  k = título de la misión, n, r, img, fights[{l: etiqueta, it: objetos de cura, team[{id, lv, it, ab, na, mv[]}]}]
Necesita curl, Pillow y data/pokemon.json. Los títulos salen de supabase/missions_bosses.sql."""
import io, json, os, re, subprocess, unicodedata, urllib.request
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
pretty = lambda s: s.replace("_", " ").title()

pk = json.load(open("data/pokemon.json", encoding="utf8")); by_n = {p["n"]: p for p in pk}
def mon(p):
    sp = by_internal[p["species"]]; d = {"id": by_n[sp["id"]]["id"], "lv": p["level"]}
    if p.get("item"): d["it"] = items.get(p["item"], {}).get("name", pretty(p["item"]))
    if "abilityIndex" in p:   # 0-based sobre [habilidades normales…, oculta]
        lst = sp["abilities"] + ([sp["hiddenAbility"]] if sp.get("hiddenAbility") and sp["hiddenAbility"] != "$undefined" else [])
        if p["abilityIndex"] < len(lst): d["ab"] = abilities.get(lst[p["abilityIndex"]], {}).get("name", pretty(lst[p["abilityIndex"]]))
    if p.get("nature"): d["na"] = NAT.get(p["nature"], pretty(p["nature"]))
    if p.get("moves"): d["mv"] = [moves.get(m, {}).get("name", pretty(m)) for m in p["moves"]]
    return d

# misión → tipos de entrenador que la forman (expresión regular sobre trainerType) y nombre del jefe
def rules(title):
    n = re.match(r"Derrota a (.+?)(?: · (.+))?$", title).group(1)
    m = re.search(r"Regente (\d+)", title)
    if m: return rf"LIDER{m.group(1)}R?$" + ("|LOTOFINAL" if m.group(1) == "5" else "")
    return {"Crisanto": "^CRISANTO", "Melia": "^MELIA", "Lysson": "^LYSSON$", "Volus": "^VOLUS$", "Ástor Zephir": "^(AZ1|AZ2|ANGELINE)$", "Núbila · Wolfram · Genos": "^(NUBILA|WOLFRAM|GENOS)\d",
            "Mirra": "^MIRRA", "Alca": "^(ALCA1|ALCACADUCA|ALCAFINAL1|ALCAFINAL3)$", "El Arma Definitiva (Alca, fase final)": "^ALCAFINAL2$", "Malvo del linaje Rojo": "^MALVOFINAL$",
            "Tileo": "^ALTOMANDO1$", "Drácena": "^ALTOMANDO2$", "Narciso": "^ALTOMANDO3$", "Malva": "^ALTOMANDO4$", "Cintia": "^CINTIA$", "Tornasola": "^ALTOMANDOF1$", "Aure": "^ALTOMANDOF2$",
            "Primula": "^ALTOMANDOF3$", "Merlot": "^MERLOT$", "Cornelio": "^GRANMONJE$", "AZ": "^AZ3$", "Rosmarino": "^ROSMARINO$", "EricLostie": "^ERIC$"}.get(n) or ("^(ACTORMALVO|MALVO1)$" if "Sombr" in title else "^ALTOMANDOF4$")

def label(x):
    tp = x["trainerType"]; base = x["name"] if not x["name"].startswith(("del ", "el ")) else tp
    s = [base]
    num = re.search(r"(\d+)R?$", tp)
    if tp.endswith("R") and re.search(r"LIDER", tp): s.append("revancha")
    elif num and not tp.startswith("LIDER"): s.append(f"combate {num.group(1)}")
    if x["version"]: s.append(f"versión {x['version']}")
    return " · ".join(s)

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

sql = open("supabase/missions_bosses.sql", encoding="utf8").read()
out = []
for title, desc in re.findall(r"^\s+\('((?:[^']|'')*)', '((?:[^']|'')*)'", sql, re.M):
    title = title.replace("''", "'"); rx = re.compile(rules(title))
    hits = [x for x in trainers if rx.search(x["trainerType"]) and x["version"] <= 1]   # versión 2 y 3 = otros iniciales del jugador: solo se guarda la primera
    if not hits: print("SIN DATOS:", title); continue
    m = re.match(r"Derrota a (.+?)(?: · (.+))?$", title)
    hits.sort(key=lambda x: (x["pokemon"][0]["level"] if x["pokemon"] else 0, x["version"]))
    fights = [{"l": label(x), **({"it": [items.get(i, {}).get("name", pretty(i)) for i in x["items"]]} if isinstance(x.get("items"), list) else {}), "team": [mon(p) for p in x["pokemon"]]} for x in hits]
    img = next((icon(x["trainerType"]) for x in hits if icon(x["trainerType"])), None)
    out.append({"k": title, "n": m.group(1), "r": desc.split(". Equipo:")[0], "img": img or f"img/pokemon/{by_n[species[by_internal[hits[0]['pokemon'][0]['species']]['id']]['id']]['n']}.png", "fights": fights})
json.dump(out, open("data/jefes.json", "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
print(len(out), "jefes;", sum(len(b["fights"]) for b in out), "combates;", sum(len(f["team"]) for b in out for f in b["fights"]), "Pokémon;", len(os.listdir("img/jefes")), "iconos")

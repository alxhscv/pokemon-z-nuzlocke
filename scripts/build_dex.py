"""Genera data/dex.json (stats, habilidades, evoluciones y movimientos de las 1018 especies de Z) con datos REALES de Fakedex.
La página https://www.fakedex.es/z/pokemon/bulbasaur incrusta todo el juego: especies, movimientos, objetos y `tmMoves` (qué Pokémon aprende cada MT).
Salida: {"tm": {MOVIMIENTO: "MT14"}, "s": {id: {st, ab, ha, lv, eg, tu, tm, ev, ht, wt, ...}}}. Las claves de movimiento son nombres internos:
nombre y datos salen de data/movimientos.json (lo genera build_jefes.py). Necesita curl y data/pokemon.json."""
import json, re, subprocess

html = subprocess.run(["curl", "-s", "-m", "180", "https://www.fakedex.es/z/pokemon/bulbasaur"], capture_output=True).stdout.decode("utf8")
parts = re.findall(r'self\.__next_f\.push\(\[1,"(.*?)"\]\)</script>', html, re.S)
t = "".join(json.loads('"' + p + '"') for p in parts)
dec = json.JSONDecoder()
def arr(start): return dec.raw_decode(t[start:])[0]
i = t.index('{"id":1,"name":"Bulbasaur"'); species = arr(t.rfind('[{"id":', 0, i))
def table(marker): i = t.index(marker); return {x["internalName"]: x for x in arr(t.rfind('":[{', 0, i) + 2)}
abilities = table('"internalName":"POISONTOUCH"')
items = {x["internalName"]: x for x in arr(t.index('"items":[{"id":859') + len('"items":'))}
tmMoves = arr(t.index('"tmMoves":') + len('"tmMoves":'))
MOV = json.load(open("data/movimientos.json", encoding="utf8"))
pk = json.load(open("data/pokemon.json", encoding="utf8")); by_n = {p["n"]: p["id"] for p in pk}
ident = {s["internalName"]: by_n[s["id"]] for s in species}   # nombre interno → id de nuestra web

pretty = lambda s: s.replace("_", " ").title()
mvname = lambda k: MOV.get(k, {}).get("n", pretty(k))
itname = lambda k: items.get(k, {}).get("name", pretty(k))
EGG = {"Monster": "Monstruo", "Water1": "Agua 1", "Bug": "Bicho", "Flying": "Volador", "Field": "Campo", "Fairy": "Hada", "Grass": "Planta", "Humanlike": "Humanoide",
       "Water3": "Agua 3", "Mineral": "Mineral", "Amorphous": "Amorfo", "Water2": "Agua 2", "Ditto": "Ditto", "Dragon": "Dragón", "Undiscovered": "Desconocido"}
EVS = {"hp": "PS", "atk": "Ataque", "def": "Defensa", "spAtk": "At. Esp.", "spDef": "Def. Esp.", "spe": "Velocidad"}
def evo(e):
    m, p = e["method"], e["parameter"]
    return {"Level": f"Nv. {p}", "Item": f"con {itname(p)}", "ItemFemale": f"con {itname(p)} (hembra)", "Happiness": "con mucha amistad", "HappinessDay": "con amistad, de día",
            "HappinessNight": "con amistad, de noche", "DayHoldItem": f"de día, con {itname(p)} equipado", "HasMove": f"sabiendo {mvname(p)}",
            "AttackGreater": f"Nv. {p}, Ataque > Defensa", "DefenseGreater": f"Nv. {p}, Defensa > Ataque", "AtkDefEqual": f"Nv. {p}, Ataque = Defensa",
            "Silcoon": f"Nv. {p} (según personalidad)", "Cascoon": f"Nv. {p} (según personalidad)", "Ninjask": f"Nv. {p}", "Shedinja": f"Nv. {p}, con hueco y Poké Ball",
            "HasInParty": f"con {itname(p) if p in items else pretty(p)} en el equipo", "LevelFemale": f"Nv. {p} (hembra)", "LevelMale": f"Nv. {p} (macho)"}.get(m, pretty(m))

tm_of = {}   # internalName de especie → [movimientos MT]
for mv, lst in tmMoves.items():
    for sp in lst: tm_of.setdefault(sp, []).append(mv)
tm_name = {x["move"]: x["name"] for x in items.values() if x.get("move") not in (None, "$undefined") and re.match(r"(TM|HM|TR)\d", x["internalName"])}

out = {}
for s in species:
    b = s["baseStats"]
    hid = s.get("hiddenAbility"); hid = None if hid in (None, "$undefined", "") else hid
    out[ident[s["internalName"]]] = {
        "st": [b["hp"], b["atk"], b["def"], b["spAtk"], b["spDef"], b["spe"]],
        "ab": [abilities.get(a, {}).get("name", pretty(a)) for a in s["abilities"]],
        "ha": abilities.get(hid, {}).get("name", pretty(hid)) if hid else None,
        "lv": sorted(([m["level"], m["move"]] for m in s["moves"]), key=lambda x: x[0]),
        "eg": s["eggMoves"], "tu": s["tutorMoves"], "tm": sorted(tm_of.get(s["internalName"], [])),
        "ev": [[ident[e["target"]], evo(e)] for e in s["evolutions"] if e["target"] in ident],
        "ht": s["height"], "wt": s["weight"], "kd": s["kind"], "gr": s["growthRate"], "xp": s["baseEXP"], "cr": s["rareness"], "hp": s["happiness"],
        "gd": s["genderRate"], "eh": s["stepsToHatch"], "eggs": [EGG.get(c, c) for c in s["compatibility"]],
        "ef": ", ".join(f"+{v} {EVS[k]}" for k, v in s["effortPoints"].items() if v),
    }
json.dump({"tm": tm_name, "s": out}, open("data/dex.json", "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
bad = {m for d in out.values() for m in [x[1] for x in d["lv"]] + d["eg"] + d["tm"] if m not in MOV}
print(len(out), "especies,", len(tm_name), "MT; movimientos sin ficha:", sorted(bad)[:10], len(bad))

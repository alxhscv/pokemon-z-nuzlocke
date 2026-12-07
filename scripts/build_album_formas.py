#!/usr/bin/env python3
"""Genera data/album-formas.json (formas solo-Album) desde PokeAPI.
Uso: python scripts/build_album_formas.py [dir_cache]   (cache opcional)"""
import json, os, re, sys, time, urllib.request, urllib.error
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = sys.argv[1] if len(sys.argv) > 1 else None
API = "https://pokeapi.co/api/v2/"
SPR = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/%d.png"
TIPOS = {"normal":"normal","fire":"fuego","water":"agua","electric":"electrico","grass":"planta","ice":"hielo",
 "fighting":"lucha","poison":"veneno","ground":"tierra","flying":"volador","psychic":"psiquico","bug":"bicho",
 "rock":"roca","ghost":"fantasma","dragon":"dragon","dark":"siniestro","steel":"acero","fairy":"hada"}
# slug PokeAPI -> (sufijo es, sufijo en) para formas "otra"
OTRA = {
 "deoxys-attack":("Ataque","Attack"),"deoxys-defense":("Defensa","Defense"),"deoxys-speed":("Velocidad","Speed"),
 "wormadam-sandy":("Arena","Sandy Cloak"),"wormadam-trash":("Basura","Trash Cloak"),
 "shaymin-sky":("Cielo","Sky"),"giratina-origin":("Origen","Origin"),"dialga-origin":("Origen","Origin"),
 "palkia-origin":("Origen","Origin"),"rotom-heat":("Calor","Heat"),"rotom-wash":("Lavado","Wash"),
 "rotom-frost":("Frío","Frost"),"rotom-fan":("Ventilador","Fan"),"rotom-mow":("Corte","Mow"),
 "kyurem-black":("Negro","Black"),"kyurem-white":("Blanco","White"),"keldeo-resolute":("Brío","Resolute"),
 "meloetta-pirouette":("Pirueta","Pirouette"),"hoopa-unbound":("Desatado","Unbound"),
 "necrozma-dusk":("Melena Crepuscular","Dusk Mane"),"necrozma-dawn":("Alas del Alba","Dawn Wings"),
 "necrozma-ultra":("Ultra","Ultra"),"zacian-crowned":("Espada Suprema","Crowned Sword"),
 "zamazenta-crowned":("Escudo Supremo","Crowned Shield"),"eternatus-eternamax":("Eternamax","Eternamax"),
 "urshifu-rapid-strike":("Estilo Fluido","Rapid Strike"),"calyrex-ice":("Jinete Glacial","Ice Rider"),
 "calyrex-shadow":("Jinete Espectral","Shadow Rider"),"zygarde-complete":("Completo","Complete"),
 "lycanroc-midnight":("Nocturno","Midnight"),"lycanroc-dusk":("Crepuscular","Dusk"),
 "aegislash-blade":("Filo","Blade"),"darmanitan-zen":("Daruma","Zen Mode"),
 "darmanitan-galar-zen":("de Galar Daruma","Galarian Zen Mode"),"meowstic-female":("Hembra","Female"),
 "indeedee-female":("Hembra","Female"),"basculegion-female":("Hembra","Female"),
 "oinkologne-female":("Hembra","Female"),"ursaluna-bloodmoon":("Luna de Sangre","Bloodmoon"),
 "terapagos-terastal":("Teracristal","Terastal"),"terapagos-stellar":("Astral","Stellar"),
}
GMAX_X = {"urshifu-single-strike-gmax":(" (Estilo Brusco)"," (Single Strike)"),
 "urshifu-rapid-strike-gmax":(" (Estilo Fluido)"," (Rapid Strike)"),
 "toxtricity-low-key-gmax":(" (Grave)"," (Low Key)"),"toxtricity-amped-gmax":(" (Aguda)"," (Amped)")}
REG = {"alola":("de Alola","Alolan"),"galar":("de Galar","Galarian"),"hisui":("de Hisui","Hisuian"),"paldea":("de Paldea","Paldean")}
BREED = {"combat-breed":(" (Combatiente)"," (Combat Breed)"),"blaze-breed":(" (Ardiente)"," (Blaze Breed)"),
 "aqua-breed":(" (Acuático)"," (Aqua Breed)")}
MEGA_X = {"meowstic-male-mega":("Macho","Male"),"meowstic-female-mega":("Hembra","Female"),
 "magearna-original-mega":("Vetusta","Original Color"),"tatsugiri-curly-mega":("Curvada","Curly"),
 "tatsugiri-droopy-mega":("Lánguida","Droopy"),"tatsugiri-stretchy-mega":("Estirada","Stretchy")}
ORDEN = {"mega":0,"primal":1,"gmax":2,"regional":3,"otra":4}

def get(url, key):
    f = CACHE and os.path.join(CACHE, key + ".json")
    if f and os.path.exists(f):
        return json.load(open(f, encoding="utf8"))
    for i in range(4):
        try:
            d = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "album-build"}), timeout=30))
            break
        except Exception as e:
            if i == 3: raise
            time.sleep(2)
    if f:
        os.makedirs(CACHE, exist_ok=True); json.dump(d, open(f, "w", encoding="utf8"))
    time.sleep(0.15)
    return d

def sprite_ok(i):
    try:
        return urllib.request.urlopen(urllib.request.Request(SPR % i, method="HEAD"), timeout=30).status == 200
    except urllib.error.HTTPError:
        return False

def classify(name):
    """-> (form, texto es, texto en) o None. Texto: 'pre' = prefijo/sufijo ya montado en build()."""
    if "totem" in name: return None  # mismo sprite base que la normal en Álbum: duplicado
    if name in OTRA: return "otra", OTRA[name]
    m = re.search(r"-mega(-[xyz])?$", name)
    if m: return "mega", (m.group(1) or "").upper().replace("-", " ")
    if name.endswith("-primal"): return "primal", ""
    if name.endswith("-gmax"): return "gmax", GMAX_X.get(name, ("", ""))
    m = re.fullmatch(r"[a-z-]+?-(alola|galar|hisui|paldea)(?:-(combat-breed|blaze-breed|aqua-breed|standard))?", name)
    if m: return "regional", (m.group(1), m.group(2))
    return None

def main():
    lst = get(API + "pokemon?limit=2000", "list")["results"]
    out, skipped = [], []
    for r in lst:
        c = classify(r["name"])
        if not c: continue
        p = get(r["url"], r["name"])
        if p["id"] <= 10000: continue
        if not sprite_ok(p["id"]):
            skipped.append((r["name"], "sin sprite")); continue
        sp = get(p["species"]["url"], "sp-" + p["species"]["name"])
        bid = int(sp["species"]["url" if False else "id"]) if False else sp["id"]
        nm = {x["language"]["name"]: x["name"] for x in sp["names"]}
        es, en = nm.get("es", nm.get("en")), nm.get("en")
        form, x = c
        if form == "mega":
            xe, xn = MEGA_X.get(r["name"], (x.strip(), x.strip()))
            es, en = "Mega-" + es + (" " + xe if xe else ""), "Mega " + en + (" " + xn if xn else "")
        elif form == "primal":
            es, en = "Primal " + es, "Primal " + en
        elif form == "gmax":
            es, en = es + " Gigamax" + x[0], "Gigantamax " + en + x[1]
        elif form == "regional":
            reg, br = x
            es, en = es + " " + REG[reg][0], REG[reg][1] + " " + en
            if br in BREED: es, en = es + BREED[br][0], en + BREED[br][1]
        else:
            if x[0].startswith("de "): es, en = es + " " + x[0], en + " " + x[1]
            else: es, en = es + " " + x[0], en + " " + x[1]
        t = [TIPOS[s["type"]["name"]] for s in sorted(p["types"], key=lambda s: s["slot"])]
        out.append({"id": p["id"], "es": es, "en": en, "t": t, "form": form, "base": bid})
    out.sort(key=lambda e: (e["base"], ORDEN[e["form"]], e["id"]))
    for i, e in enumerate(out):
        d = {"id": e["id"], "n": 1044 + i}; d.update({k: e[k] for k in ("es", "en", "t", "form", "base")}); out[i] = d
    ids = [e["id"] for e in out]
    assert len(set(ids)) == len(ids) and all(t in TIPOS.values() for e in out for t in e["t"])
    with open(os.path.join(ROOT, "data", "album-formas.json"), "w", encoding="utf8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    from collections import Counter
    print(len(out), dict(Counter(e["form"] for e in out))); print("descartadas:", skipped)
    for k in OTRA:
        if not any(1 for r in lst if r["name"] == k): print("no existe en API:", k)

main()

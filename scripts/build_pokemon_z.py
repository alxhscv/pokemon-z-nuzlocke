"""Scrapea https://www.fakedex.es/z/pokemon (29 páginas) y regenera data/pokemon.json con el Pokédex de Z.
Campos: id = clave guardada en la BD (id nacional de PokéAPI si es oficial; 5000+nº para los fan-made),
n = número en la Pokédex de Z, s = id de sprite en PokéAPI (ausente en los fan-made), es/en = nombres, t = tipos de Z."""
import csv, html, json, re, subprocess, unicodedata

TIPO = {"el": "electrico", "ps": "psiquico", "dr": "dragon"}   # los acentos llegan rotos; 2 letras bastan
norm = lambda s: re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFD", s.lower().replace("♀", "f").replace("♂", "m")).encode("ascii", "ignore").decode())

site = []
for p in range(1, 30):
    h = subprocess.run(["curl", "-s", f"https://www.fakedex.es/z/pokemon?page={p}"], capture_output=True).stdout.decode("utf8")   # urllib recibe 403
    for m in re.finditer(r'href="/z/pokemon/([^"]+)"><div data-slot="card".*?</a>', h, re.S):
        c = m.group(0)
        site.append({"n": int(re.search(r'N\.[^0-9]*(\d+)', c).group(1)),
                     "name": html.unescape(re.search(r'<span class="[^"]*">([^<]+)</span><span class="[^"]*">N\.', c).group(1)),
                     "t": [TIPO.get(t.lower()[:2], t.lower()) for t in re.findall(r'data-slot="badge"[^>]*>([^<]+)<', c)]})

names = {}   # id oficial -> {7: es, 9: en}
for r in csv.DictReader(open("scripts/species_names.csv", encoding="utf8")):
    if r["local_language_id"] in ("7", "9"): names.setdefault(int(r["pokemon_species_id"]), {})[r["local_language_id"]] = r["name"]
by_name = {}
for i, d in names.items():
    for nm in d.values(): by_name.setdefault(norm(nm), i)

out, seen = [], set()
for s in sorted(site, key=lambda x: x["n"]):
    pid = {29: 29, 32: 32}.get(s["n"]) if norm(s["name"]) == "nidoran" else by_name.get(norm(s["name"]))   # Nidoran♀/♂ se llaman igual en el sitio
    if pid in seen: pid = None
    if pid:
        seen.add(pid)
        es = names[pid].get("7", s["name"])
        en = names[pid].get("9", s["name"])
        out.append({"id": pid, "n": s["n"], "s": pid, "es": es, "en": en, "t": s["t"]})
    else:
        out.append({"id": 5000 + s["n"], "n": s["n"], "es": s["name"], "en": s["name"], "t": s["t"]})
json.dump(out, open("data/pokemon.json", "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
print(len(out), "fan-made:", [d["es"] for d in out if "s" not in d])

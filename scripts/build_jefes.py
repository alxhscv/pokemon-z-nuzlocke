"""VERSIÓN REDUCIDA de data/jefes.json (detalles de jefes), sin datos de Fakedex:
usa las 37 misiones de supabase/missions_bosses.sql (título, rol y equipo en texto) y las casa con data/pokemon.json.
Solo da la lista de especies de cada jefe y, de icono, el sprite de la primera. Faltan nivel, objeto, habilidad, naturaleza y movimientos
(cuando Fakedex vuelva: ver «Pendiente» en el README). Campos por jefe: k = título de la misión, n, r, w, img, nota, team[{id, nm?}]."""
import json, re, unicodedata

norm = lambda s: re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFD", s.lower()).encode("ascii", "ignore").decode())
pk = json.load(open("data/pokemon.json", encoding="utf8"))
by = {}
for p in pk:
    for nm in (p["en"], p["es"]): by.setdefault(norm(nm), p)
sql = open("supabase/missions_bosses.sql", encoding="utf8").read()
out = []
for title, desc in re.findall(r"^\s+\('((?:[^']|'')*)', '((?:[^']|'')*)'", sql, re.M):
    title, desc = title.replace("''", "'"), desc.replace("''", "'")
    m = re.match(r"Derrota a (.+?)(?: · (.+))?$", title)
    n, r = m.group(1), m.group(2) or "Jefe"
    role, _, team = desc.partition(". Equipo: ")
    team_list, seen = [], set()
    for tok in re.split(r"[,/;+]|\by\b|→|…|\(|\)|:", re.sub(r"\b(evoluciones|final|inicial|repiten)\b", "", team)):
        p = by.get(norm(tok.strip()))
        if p and p["id"] not in seen: seen.add(p["id"]); team_list.append({"id": p["id"]})
    if not team_list: continue
    out.append({"k": title, "n": n, "r": role, "w": r if r != role else "", "img": f"img/pokemon/{by[norm(next(p for p in pk if p['id'] == team_list[0]['id'])['en'])]['n']}.png",
                "nota": team, "team": team_list})
json.dump(out, open("data/jefes.json", "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
print(len(out), "jefes;", sum(len(b["team"]) for b in out), "Pokémon")
for b in out[:3]: print(b["k"], [next(p for p in pk if p["id"] == t["id"])["es"] for t in b["team"]], b["img"])

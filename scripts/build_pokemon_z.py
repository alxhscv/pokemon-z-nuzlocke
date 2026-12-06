"""Scrapea https://www.fakedex.es/z/pokemon (29 páginas) -> y vuelca los tipos de Z en data/pokemon.json (solo quedan los 1018 de Z)."""
import json, re, subprocess, html
# los acentos llegan rotos; las 2 primeras letras bastan para identificar los casos con tilde
TIPO = {"el": "electrico", "ps": "psiquico", "dr": "dragon"}
out = []
for p in range(1, 30):
    # el sitio devuelve 403 al UA de urllib; curl pasa
    h = subprocess.run(["curl", "-s", f"https://www.fakedex.es/z/pokemon?page={p}"], capture_output=True).stdout.decode("utf8")
    for m in re.finditer(r'href="/z/pokemon/([^"]+)"><div data-slot="card".*?</a>', h, re.S):
        c = m.group(0)
        num = re.search(r'N\.[^0-9]*(\d+)', c)
        name = re.search(r'<span class="[^"]*">([^<]+)</span><span class="[^"]*">N\.', c)
        ts = re.findall(r'data-slot="badge"[^>]*>([^<]+)<', c)
        out.append({"id": int(num.group(1)), "slug": m.group(1), "en": html.unescape(name.group(1)), "t": [TIPO.get(t.lower()[:2], t.lower()) for t in ts]})
z = {d["id"]: d["t"] for d in out}
base = [d for d in json.load(open("data/pokemon.json", encoding="utf8")) if d["id"] in z]
for d in base:
    d["t"] = z[d["id"]]
json.dump(base, open("data/pokemon.json", "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
print(len(base))

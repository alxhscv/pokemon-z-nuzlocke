"""Genera data/info.json: objetos {nombre: [id de icono, descripción]} y habilidades {nombre: descripción} de Fakedex (desplegables, iconos y ventana de información)."""
import collections, io, json, os, re, subprocess, unicodedata, urllib.request
from PIL import Image

html = subprocess.run(["curl", "-s", "-m", "120", "https://www.fakedex.es/z/trainers"], capture_output=True).stdout.decode("utf8")
parts = re.findall(r'self\.__next_f\.push\(\[1,"(.*?)"\]\)</script>', html, re.S)
t = "".join(json.loads('"' + p + '"') for p in parts)
dec = json.JSONDecoder()
def arr(start): return dec.raw_decode(t[start:])[0]
items = arr(t.index('"items":[{"id":859') + len('"items":'))
def table(marker): i = t.index(marker); return arr(t.rfind('":[{', 0, i) + 2)
abil = table('"internalName":"POISONTOUCH"')
d = lambda x: "" if x.startswith("$") else x
out = {"i": {x["name"]: [x["id"], d(x.get("description", ""))] for x in items if x.get("name") and not x.get("excluded")},
       "a": {x["name"]: d(x.get("description", "")) for x in abil if x.get("name")}}
json.dump(out, open("data/info.json", "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
print(len(out["i"]), "objetos", len(out["a"]), "habilidades")

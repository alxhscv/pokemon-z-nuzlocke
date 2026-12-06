"""Baja el sprite de cada Pokémon de Z desde assets.fakedex.es y lo guarda en img/pokemon/<nº de Z>.png.
Fakedex sirve una tira de animación (frames cuadrados de lado = alto); nos quedamos con el primer frame.
Si falta el sprite de combate usa el icono (primer frame de 64x64)."""
import io, json, os, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

BASE = "https://assets.fakedex.es/fakedex/z/sprites/"
os.makedirs("img/pokemon", exist_ok=True)

def get(path):
    try:
        return urllib.request.urlopen(urllib.request.Request(BASE + path, headers={"User-Agent": "curl/8"}), timeout=30).read()
    except Exception:
        return None

def one(n):
    f = f"{n:03d}"
    for path, icon in ((f"Battlers/{f}.png", False), (f"Icons/icon{f}.png", True)):
        raw = get(path)
        if not raw: continue
        im = Image.open(io.BytesIO(raw)).convert("RGBA")
        im = im.crop((0, 0, im.height, im.height))
        if im.getbbox() is None: continue
        im = im.crop(im.getbbox())   # sin márgenes vacíos: todos llenan su casilla
        side = max(im.size); sq = Image.new("RGBA", (side, side)); sq.paste(im, ((side - im.width) // 2, side - im.height))
        sq.save(f"img/pokemon/{n}.png", optimize=True)
        return n, "icono" if icon else "ok"
    return n, "FALTA"

ns = [d["n"] for d in json.load(open("data/pokemon.json", encoding="utf8"))]
with ThreadPoolExecutor(12) as ex: res = list(ex.map(one, ns))
print({k: sum(1 for _, s in res if s == k) for k in ("ok", "icono", "FALTA")}, [n for n, s in res if s != "ok"])

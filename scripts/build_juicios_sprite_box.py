"""Genera data/juicios-sprite-box.json: por personaje/pose [W,H,x,y,w,h,cx,ux0,ux1] del primer fotograma de img/juicios/<k>/<pose>.*
(recuadro de píxeles opacos + ux0/ux1 = extremos horizontales en TODOS los fotogramas, para que un brazo que se mueve no se salga de la caja + cx = centro horizontal del cuerpo: centroide de la mitad inferior del recuadro, para que un brazo
extendido no descentre al personaje). No modifica los sprites. Uso: python scripts/build_juicios_sprite_box.py"""
import json, pathlib
from PIL import Image
R = pathlib.Path(__file__).resolve().parent.parent
out = {}
for d in sorted((R / "img/juicios").iterdir()):
    if not d.is_dir() or d.name == "bg": continue
    for pose in ("idle", "talk", "slam", "sweat", "shock"):
        f = next((p for e in ("webp", "gif", "png") for p in [d / f"{pose}.{e}"] if p.exists()), None)
        if not f: continue
        im = Image.open(f); im.seek(0); a = im.convert("RGBA").getchannel("A").point(lambda v: 255 if v > 8 else 0)
        bb = a.getbbox()
        if not bb: continue
        x0, y0, x1, y1 = bb; W, H = im.size
        low = a.crop((x0, (y0 + y1) // 2, x1, y1)); px = low.load(); sx = n = 0
        for yy in range(low.height):
            for xx in range(low.width):
                if px[xx, yy]: sx += xx; n += 1
        u0, u1 = x0, x1
        for i in range(1, getattr(im, "n_frames", 1)):
            im.seek(i); b = im.convert("RGBA").getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
            if b: u0, u1 = min(u0, b[0]), max(u1, b[2])
        cx = round(x0 + (sx / n if n else (x1 - x0) / 2), 1)
        out.setdefault(d.name, {})[pose] = [W, H, x0, y0, x1 - x0, y1 - y0, cx, u0, u1]
(R / "data/juicios-sprite-box.json").write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
print(sum(len(v) for v in out.values()), "poses")

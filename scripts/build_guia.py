"""Convierte la Guía Oficial de Pokémon Z (PDF) en data/guia.json para la pestaña Guía.
Uso: python scripts/build_guia.py "PDF/Guía Oficial de Pokémon Z.pdf"   (necesita pdftotext de poppler)
Salida: lista de secciones {id, g: grupo, t: título, p: [pág. inicio, pág. fin], x: [párrafos]}.
Los párrafos que empiezan por «▸» son fichas de combate (nivel, objeto, habilidad, naturaleza, movimientos)."""
import json, re, subprocess, sys

pdf = sys.argv[1]
txt = subprocess.run(["pdftotext", "-enc", "UTF-8", pdf, "-"], capture_output=True).stdout.decode("utf8")
pages = txt.split("\f")[:560]

# secciones fijas (índice del PDF) y troceo de la historia por pueblos/ciudades/bastiones/torres
FIJAS = [("Dudas frecuentes", 3, 5), ("Modos del juego", 6, 6), ("Historia", 7, 424), ("Postgame", 425, 430), ("Habitantes de Acrílico", 431, 432),
         ("Recetas de crafteo", 433, 436), ("MTs", 437, 440), ("Nidos Alfa", 441, 441), ("Pokémon legendarios", 442, 477),
         ("Megapiedras", 478, 482), ("Formas regionales y Fakemon", 483, 498), ("Ubicación de todos los Pokémon", 499, 548), ("Créditos", 549, 560)]
LUGAR = re.compile(r"^(PUEBLO|CIUDAD|BASTIÓN|BOSQUE|PANTANO|VIEJO|CATEDRAL|PALACIO|TORRE|FÁBRICA|GRUTA)\b")
clean = lambda s: re.sub(r"^\s*-?​", "", s).replace("​", "").replace("●", "").strip()

def paras(lines):
    """lines: líneas sueltas del PDF. Párrafo nuevo en cada viñeta (●) o línea en blanco."""
    out, cur = [], []
    def flush():
        if cur: out.extend(x for x in re.split(r"\s{2,}(?=[A-ZÁÉÍÓÚÑ0-9¡¿])", " ".join(cur)) if x); cur.clear()   # viñetas que el PDF junta en una línea van separadas por 2+ espacios
    for l in lines:
        raw = l.replace("​", "").strip()
        t = clean(l)
        if not t or re.fullmatch(r"[-+ ]{6,}", t): flush(); continue
        if re.match(r"\s*(-?​|●)", l): flush()   # en el texto crudo la viñeta llega como «-» + U+200B
        cur.append(t)
    flush()
    res = []   # fichas de combate: párrafos cortos en MAYÚSCULAS seguidos → una sola línea
    for t in out:
        if len(t) <= 60 and t == t.upper() and re.search("[A-ZÁÉÍÓÚÑ]", t) and not LUGAR.match(t) and not re.match(r"^(ZONA|-)", t):
            if res and res[-1].startswith("▸"): res[-1] += " · " + t
            else: res.append("▸ " + t)
        else: res.append(t)
    return res

POCAS = {"de", "la", "el", "los", "las", "del", "y", "en", "a"}
def titulo(t):
    w = t.lower().split()
    return " ".join(x if (k and x in POCAS) else x[:1].upper() + x[1:] for k, x in enumerate(w)).replace("(1º", "(1º").replace("º Medalla", "º medalla").replace("º Visita", "º visita")

def lineas(a, b):   # [(página, línea)] de las páginas a..b
    return [(n, l) for n in range(a, b + 1) for l in pages[n - 1].split("\n")]

secs = []
for g, a, b in FIJAS:
    if g == "Historia":
        L = lineas(a, b)
        cuts = [(0, "Inicio y primeros pasos")]
        for k, (n, l) in enumerate(L):
            l = clean(l)
            if k and 3 <= len(l) <= 60 and l == l.upper() and LUGAR.match(l) and "NIVEL" not in l and not l.endswith("ZONA 1"): cuts.append((k, titulo(l.rstrip(":"))))
        for c, (k0, tit) in enumerate(cuts):
            k1 = cuts[c + 1][0] if c + 1 < len(cuts) else len(L)
            seg = L[k0:k1]
            secs.append({"g": g, "t": tit, "p": [seg[0][0], seg[-1][0]], "x": paras([l for _, l in seg])})
    else:
        paso = 6 if b - a > 8 else 999
        for n0 in range(a, b + 1, paso):
            n1 = min(b, n0 + paso - 1)
            secs.append({"g": g, "t": g if paso == 999 else f"{g} · págs. {n0}-{n1}", "p": [n0, n1], "x": paras([l for _, l in lineas(n0, n1)])})
for i, s in enumerate(secs): s["id"] = i
json.dump(secs, open("data/guia.json", "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
print(len(secs), "secciones;", sum(len(s["x"]) for s in secs), "párrafos;", sum(len(" ".join(s["x"])) for s in secs) // 1024, "KB")

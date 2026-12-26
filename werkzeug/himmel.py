"""Himmel aus dem Foto EveningSkyHDRI037B (ambientCG, CC0) hochrechnen.   python3 werkzeug/himmel.py FOTO.jpg docs/welt/himmel.webp
Nur die obere Hälfte. Die Bildmitte ist die Richtung der Sonne, senkrecht v = (Höhe / 90°) ^ .7, damit am Horizont mehr Punkte liegen.
Das Foto hat die Sonne am Horizont, im Spiel steht sie auf 17°: Der helle Hof wird dorthin gezogen, dazu kommt feines Wolkendetail. """
import sys, numpy as np
from PIL import Image
B, H, HOCH = 4096, 768, 17.0
foto = np.asarray(Image.open(sys.argv[1]).convert('RGB'), np.float32)[:254] / 255.0
lin = foto ** 2.2
rng = np.random.default_rng(7)

def hole(bild, u, v):                      # bikubisch, u läuft um
    h, b = bild.shape[:2]; x = u * b - .5; y = np.clip(v * h - .5, 0, h - 1.001); x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int); fx = x - x0; fy = y - y0
    def w(t): return [((-t + 2) * t - 1) * t / 2, ((3 * t - 5) * t * t + 2) / 2, ((-3 * t + 4) * t + 1) * t / 2, (t - 1) * t * t / 2]
    aus = 0; wx = w(fx); wy = w(fy)
    for j in range(4):
        zeile = 0; yy = np.clip(y0 + j - 1, 0, h - 1)
        for i in range(4): zeile = zeile + bild[yy, (x0 + i - 1) % b] * (wx[i][..., None] if bild.ndim == 3 else wx[i])
        aus = aus + zeile * (wy[j][..., None] if bild.ndim == 3 else wy[j])
    return aus
def rausch(x, y, n, saat):                 # Gradientenrauschen, je Achse kachelnd
    g = np.random.default_rng(saat).uniform(0, 2 * np.pi, (n, n)); gx, gy = np.cos(g), np.sin(g)
    xi = np.floor(x).astype(int); yi = np.floor(y).astype(int); fx = x - xi; fy = y - yi; u = fx ** 3 * (fx * (fx * 6 - 15) + 10); w = fy ** 3 * (fy * (fy * 6 - 15) + 10)
    def p(i, j): return gx[(xi + i) % n, (yi + j) % n] * (fx - i) + gy[(xi + i) % n, (yi + j) % n] * (fy - j)
    return (p(0, 0) * (1 - u) + p(1, 0) * u) * (1 - w) + (p(0, 1) * (1 - u) + p(1, 1) * u) * w
def fbm(x, y, okt, saat):
    s = 0; a = 1; 
    for o in range(okt): s = s + a * rausch(x, y, 64, saat + o); x, y, a = 1.6 * x + 1.2 * y, -1.2 * x + 1.6 * y, a * .5
    return s
def weich(b, r):                           # grob weichzeichnen über Verkleinern
    h, w = b.shape[:2]; k = [np.asarray(Image.fromarray(b[..., c] if b.ndim == 3 else b).resize((max(4, w // r), max(3, h // r)), Image.BOX).resize((w, h), Image.BICUBIC)) for c in range(b.shape[2] if b.ndim == 3 else 1)]
    return np.stack(k, -1) if b.ndim == 3 else k[0]
def stufe(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

# Sonne aus dem Foto nehmen, die setzt himmel.js selbst
spalte = np.abs(np.arange(1024) - 512.5); w = stufe(46, 90, spalte)[None, :, None] * stufe(0, 1, np.ones((254, 1, 1), np.float32)); links, rechts = lin[:, 512 - 92:512 - 88].mean(1, keepdims=True), lin[:, 512 + 88:512 + 92].mean(1, keepdims=True)
mitte = stufe(-90, 90, np.arange(1024) - 512.5)[None, :, None]; hof = (links * (1 - mitte) + rechts * mitte); tief = stufe(205, 238, np.arange(254, dtype=np.float32))[:, None, None]
lin = (lin * (1 - tief) + (lin * w + hof * (1 - w)) * tief).astype(np.float32); foto = lin ** (1 / 2.2)
# Wolken vom klaren Himmel trennen: Abweichung vom üblichen Ton dieser Höhe
def mittel(b, r=230): h = np.stack([np.roll(b, k, 1) for k in range(-r, r + 1, 20)]); return weich(np.median(h, 0).astype(np.float32), 10)
hell = foto @ np.array([.2126, .7152, .0722], np.float32); warm = foto[..., 0] - foto[..., 2]; hoehe = np.linspace(90, 0, 254, dtype=np.float32)[:, None]
wolke = stufe(.035, .20, np.abs(warm - mittel(warm)) * 1.25 + np.abs(hell - mittel(hell)) * .35) * (1 - .9 * np.exp(-(spalte / 75)[None] ** 2) * stufe(60, 25, hoehe)); wolke = weich(wolke.astype(np.float32), 2)
g = np.clip(1 - wolke, .001, 1)[..., None]; klar = (weich((lin * g).astype(np.float32), 24) / np.maximum(weich(np.repeat(g, 3, 2).astype(np.float32), 24), .02)).astype(np.float32)

az = ((np.arange(B, dtype=np.float32) + .5) / B - .5) * 2 * np.pi
aus = np.zeros((H, B, 3), np.float32)
for y0 in range(0, H, 64):
    v = (np.arange(y0, min(H, y0 + 64), dtype=np.float32) + .5) / H; e = (1 - v) ** (1 / .7) * 90
    A, E = np.meshgrid(az, e); Er = np.radians(E)
    # Sonne von 1.2° auf 17° heben, seitlich auslaufend
    nah = np.exp(-(A / np.radians(34)) ** 2); hub = np.where(E < HOCH, E / HOCH * 1.2, 1.2 + (E - HOCH) * (90 - 1.2) / (90 - HOCH)); hub = hub * nah + E * (1 - nah)
    # Wolkenebene: perspektivisch richtige Rauschkoordinaten
    t = 1 / (np.sin(Er) + .26); X, Z = np.sin(A) * np.cos(Er) * t, np.cos(A) * np.cos(Er) * t
    n1 = fbm(X * 3.6 + 9, Z * 3.6 + 4, 6, 11); n2 = fbm(X * 3.6 + 31, Z * 3.6 + 17, 6, 41)
    d = np.radians(1.5) * (.35 + .65 * np.minimum(1, E / 25))
    ub = (A + n1 * d) / (2 * np.pi) + .5; vb = 1 - (hub + np.degrees(n2 * d * .7)) / 90
    foto_f = hole(lin, ub, vb); m = np.clip(hole(wolke, ub, vb), 0, 1); kl = hole(klar, A / (2 * np.pi) + .5, 1 - hub / 90)
    fein = fbm(X * 9, Z * 9 + 3, 6, 73); schatten = fein - fbm(X * 9, Z * 9 + 3 + .22, 6, 73)          # Licht von der Sonne her: einseitig heller
    rand = stufe(.18, .82, m + fein * .75 * (1 - np.abs(2 * m - 1)) + (n1 * .22) * stufe(.05, .4, m))
    farbe = kl + (foto_f - kl) * np.clip(rand / np.maximum(m, .12), 0, 1.2)[..., None] * stufe(0, .25, m)[..., None] + (foto_f - kl) * (1 - stufe(0, .25, m))[..., None]
    farbe = farbe * (1 + (schatten * .42 + fein * .22) * stufe(.1, .75, m))[..., None]
    # hauchdünne Schleier im Blau
    schl = stufe(.05, 1.0, fbm(X * 1.1 + Z * .5, Z * .35 + 6, 6, 97) + .25) * stufe(4, 16, E) * (1 - m); farbe += (schl * .055)[..., None] * np.array([1, .93, .86])
    # im Foto ist der Himmel um die Sonne leer: niedrige Wolkenbänke dazu, dunkel im Kern, am Rand durchleuchtet
    g = np.degrees(A); b1 = fbm(A * 3.0 + 5.3, E * .32 + 2.2 + np.sin(A * 3) * .25, 6, 131) + .28 * fein; decke = np.exp(-((E - 9.5) / 5.5) ** 2) * np.exp(-((g + 4) / 46) ** 2) + .8 * np.exp(-((E - 25) / 7) ** 2) * np.exp(-((g + 30) / 34) ** 2)
    m2 = stufe(-.04, .60, b1 + .30 * decke - .17) * stufe(.05, .5, decke); kern = stufe(.12, 1, m2); farbe = farbe * (1 + (m2 * (1 - kern) * .16)[..., None] * np.array([1.2, 1, .7])) * (1 - kern[..., None] * np.array([.40, .47, .44]) * (1 + .35 * np.clip(schatten, -1, 1))[..., None])
    aus[y0:y0 + len(v)] = farbe
aus = np.clip(aus, 0, 1)
im = Image.fromarray((aus ** (1 / 2.2) * 255 + rng.uniform(0, 1, aus.shape)).clip(0, 255).astype(np.uint8)); im.save(sys.argv[2], quality=int(sys.argv[3]) if len(sys.argv) > 3 else 82, method=6)

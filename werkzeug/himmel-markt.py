"""Himmel für den Nachtmarkt: tief hängende Regenwolken über einer Hafenstadt, von unten rosa und bernsteinfarben beschienen. Ganz gerechnet, kein Foto.
     python3 werkzeug/himmel-markt.py [docs/welten/markt/himmel.webp]
   Nur die obere Hälfte, Bildmitte = Richtung karte.sonne, Osten rechts davon, senkrecht v = (Höhe / 90°) ^ .7 von unten (wie himmel.py). """
import json, math, os, sys
import numpy as np
from PIL import Image
WURZEL = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); ZIEL = sys.argv[1] if len(sys.argv) > 1 else f'{WURZEL}/docs/welten/markt/himmel.webp'
B, H = 4096, 768; so = json.load(open(f'{WURZEL}/docs/welten/markt/karte.json'))['sonne']; NULL = math.atan2(so[0], -so[2])   # Kompass der Bildmitte, von Norden nach Osten
def rausch(x, y, saat, n=64):
    g = np.random.default_rng(saat).uniform(0, 2 * np.pi, (n, n)); gx, gy = np.cos(g).astype('f'), np.sin(g).astype('f'); xi, yi = np.floor(x).astype(int), np.floor(y).astype(int); fx, fy = x - xi, y - yi; u, w = fx ** 3 * (fx * (fx * 6 - 15) + 10), fy ** 3 * (fy * (fy * 6 - 15) + 10)
    p = lambda i, j: gx[(xi + i) % n, (yi + j) % n] * (fx - i) + gy[(xi + i) % n, (yi + j) % n] * (fy - j); return (p(0, 0) * (1 - u) + p(1, 0) * u) * (1 - w) + (p(0, 1) * (1 - u) + p(1, 1) * u) * w
def fbm(x, y, okt, saat, ab=.52):
    s, a = 0, 1.
    for o in range(okt): s = s + a * rausch(x, y, saat + o); x, y, a = 1.6 * x + 1.2 * y, -1.2 * x + 1.6 * y, a * ab
    return s
stufe = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
az = ((np.arange(B, dtype='f') + .5) / B - .5) * 2 * np.pi + NULL; aus = np.zeros((H, B, 3), 'f')
# Lichtglocken der Stadt: Kompass, Breite, Höhe, Farbe
GLOCKEN = [(-1.57, .55, 15, (.115, .042, .050)), (1.57, .60, 13, (.110, .058, .026)), (.35, .8, 10, (.050, .034, .034)), (2.7, .7, 12, (.036, .046, .060)), (-2.6, .5, 9, (.085, .046, .022))]
for y0 in range(0, H, 64):
    v = (np.arange(y0, min(H, y0 + 64), dtype='f') + .5) / H; e = (1 - v) ** (1 / .7) * 90; A, E = np.meshgrid(az, e); Er = np.radians(E); t = 1 / (np.sin(Er) + .34); X, Z = np.sin(A) * np.cos(Er) * t, np.cos(A) * np.cos(Er) * t
    wx, wz = fbm(X * .9 + 5, Z * .9 + 2, 3, 90, .4) * .32, fbm(X * .9 + 19, Z * .9 + 8, 3, 95, .4) * .32; n = fbm(X * 1.7 + wx + 9, Z * 1.7 + wz + 4, 7, 11, .46); f = fbm(X * 5 + wx * 2, Z * 5 + wz * 2, 6, 40, .5); fern = stufe(-2, 26, E)
    dick = .5 + n * 1.15 * (.35 + .65 * fern) + f * .30 * fern; bauch = f - fbm(X * 5 + wx * 2 + .2, Z * 5 + wz * 2 - .12, 6, 40, .5)
    glut = np.stack([.020 + .010 * np.exp(-E / 30), .022 + .008 * np.exp(-E / 28), .040 + .009 * np.exp(-E / 26)], -1)
    for w, b, h, c in GLOCKEN: d = (A - w + np.pi) % (2 * np.pi) - np.pi; glut = glut + (np.exp(-(d / b) ** 2) * np.exp(-E / h))[..., None] * np.array(c, 'f') + (np.exp(-(d / (b * 2)) ** 2) * np.exp(-E / (h * 3.2)))[..., None] * np.array(c, 'f') * .28
    k = (.42 + 1.05 * np.clip(dick, 0, 1.25) + bauch * .42 * (.3 + .7 * fern))[..., None]; loch = stufe(.30, .06, dick)[..., None] * stufe(8, 30, E)[..., None]        # Lücken: fast schwarzes Blau
    aus[y0:y0 + 64] = glut * np.clip(k, .25, 2) * (1 - loch * .75) + loch * np.array([.004, .006, .014], 'f')
aus = aus + (np.random.default_rng(3).random(aus.shape) - .5) * .0012; a = np.clip(aus, 0, 1); a = np.where(a > .0031308, 1.055 * a ** (1 / 2.4) - .055, a * 12.92); q = 90
while True:
    Image.fromarray((a * 255 + .5).astype('u1')).save(ZIEL, 'WEBP', quality=q, method=6)
    if os.path.getsize(ZIEL) < 330e3 or q < 50: break
    q -= 5
print(ZIEL, os.path.getsize(ZIEL) // 1000, 'kB, Güte', q)

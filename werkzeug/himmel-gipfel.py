"""Himmel der Gipfelstation: blaue Stunde aus dem Foto EveningSkyHDRI022B (ambientCG, CC0).
     python3 werkzeug/himmel-gipfel.py FOTO.jpg docs/welten/gipfel/himmel.webp [Güte]
   Nur die obere Hälfte, Bildmitte = Richtung von karte.sonne, senkrecht v = (Höhe / 90°) ^ .7. Der Grundton ist gerechnet (tiefblau, am Horizont ein rosa-oranger Rest),
   aus dem Foto kommen die Wolken; sie werden angehoben, damit das Abendrot über den Bergen steht, und mit Rauschen verfeinert. """
import sys, numpy as np
from PIL import Image
B, H = 4096, 768
lin = (np.asarray(Image.open(sys.argv[1]).convert('RGB'), np.float32)[:254] / 255.) ** 2.2; rng = np.random.default_rng(7)
def hole(bild, u, v):
    h, b = bild.shape[:2]; x = u * b - .5; y = np.clip(v * h - .5, 0, h - 1.001); x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int); fx, fy = x - x0, y - y0; w = lambda t: [((-t + 2) * t - 1) * t / 2, ((3 * t - 5) * t * t + 2) / 2, ((-3 * t + 4) * t + 1) * t / 2, (t - 1) * t * t / 2]; aus = 0; wx, wy = w(fx), w(fy)
    for j in range(4): aus = aus + sum(bild[np.clip(y0 + j - 1, 0, h - 1), (x0 + i - 1) % b] * wx[i][..., None] for i in range(4)) * wy[j][..., None]
    return aus
def rausch(x, y, saat, n=64):
    g = np.random.default_rng(saat).uniform(0, 2 * np.pi, (n, n)); gx, gy = np.cos(g), np.sin(g); xi, yi = np.floor(x).astype(int), np.floor(y).astype(int); fx, fy = x - xi, y - yi; u, w = (t ** 3 * (t * (t * 6 - 15) + 10) for t in (fx, fy)); p = lambda i, j: gx[(xi + i) % n, (yi + j) % n] * (fx - i) + gy[(xi + i) % n, (yi + j) % n] * (fy - j)
    return (p(0, 0) * (1 - u) + p(1, 0) * u) * (1 - w) + (p(0, 1) * (1 - u) + p(1, 1) * u) * w
def fbm(x, y, okt, saat):
    s, a = 0, 1
    for o in range(okt): s = s + a * rausch(x, y, saat + o); x, y, a = 1.6 * x + 1.2 * y, -1.2 * x + 1.6 * y, a * .5
    return s
def stufe(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def weich(b, rx, ry):
    h, w = b.shape[:2]; f = lambda c, W, H_, art: np.asarray(Image.fromarray(c).resize((W, H_), art)); q = np.concatenate([b[:, -w // 4:], b, b[:, :w // 4]], 1); return np.stack([f(f(q[..., c].astype('f'), q.shape[1] // rx, max(3, h // ry), Image.BOX), q.shape[1], h, Image.BICUBIC) for c in range(3)], -1)[:, w // 4:w // 4 + w]
klar = np.maximum(weich(lin, 40, 14), .01); rest = np.clip(lin / klar, .35, 2.6)      # Wolken als Abweichung vom weichen Grundton
def verlauf(e, stuetzen): x = [s[0] for s in stuetzen]; return np.stack([np.interp(e, x, [s[1][c] for s in stuetzen]) for c in range(3)], -1)
GLUT = [(0, (.95, .40, .10)), (3, (.90, .34, .11)), (6, (.68, .25, .14)), (9.5, (.40, .175, .185)), (13.5, (.185, .135, .225)), (19, (.090, .120, .245)), (32, (.042, .085, .215)), (60, (.022, .050, .145)), (90, (.015, .036, .112))]
KALT = [(0, (.070, .085, .150)), (4, (.082, .092, .165)), (9, (.088, .096, .185)), (14, (.066, .096, .196)), (22, (.046, .083, .194)), (35, (.036, .068, .172)), (60, (.022, .048, .135)), (90, (.018, .040, .118))]
az = ((np.arange(B, dtype='f') + .5) / B - .5) * 2 * np.pi; aus = np.zeros((H, B, 3), 'f')
for y0 in range(0, H, 64):
    v = (np.arange(y0, min(H, y0 + 64), dtype='f') + .5) / H; e = (1 - v) ** (1 / .7) * 90; A, E = np.meshgrid(az, e); Er = np.radians(E); t = 1 / (np.sin(Er) + .22); X, Z = np.sin(A) * np.cos(Er) * t, np.cos(A) * np.cos(Er) * t
    n1, n2, fein = fbm(X * 3.4 + 9, Z * 3.4 + 4, 6, 11), fbm(X * 3.4 + 31, Z * 3.4 + 17, 6, 41), fbm(X * 8, Z * 8 + 3, 6, 73); hub = np.where(E < 14, E * .62, 8.7 + (E - 14) * (81.3 / 76)); d = np.radians(1.3) * (.3 + .7 * np.minimum(1, E / 25))
    f = hole(rest, (A + n1 * d) / (2 * np.pi) + .5, 1 - np.clip(hub + np.degrees(n2 * d * .6), 0, 90) / 90); m = f.mean(-1, keepdims=True); f = np.clip(m + (f - m) * (.9 - .7 * stufe(12, 30, E))[..., None], .25, 3)
    nah = np.exp(-(A / np.radians(50)) ** 2)[..., None]; g = verlauf(E, KALT) * (1 - nah) + verlauf(E, GLUT) * nah; wolke = np.clip(np.abs(m - 1) * 2.2, 0, 1); f = 1 + (f - 1) * 1.15 * (1 - .4 * stufe(40, 80, E))[..., None]; c = g * np.clip(f * (1 + fein[..., None] * .5 * wolke), .2, 3)
    # Schleier und schmale, von unten angeleuchtete Wolkenbänke im Abendrot
    b = fbm(A * 2.6 + 5.3, E * .42 + 2.2 + np.sin(A * 3) * .3, 6, 131) + .22 * fein; lage = np.exp(-((E - 12.5) / 5.) ** 2) * np.exp(-((A - .12) / .75) ** 2) + .7 * np.exp(-((E - 7) / 3.) ** 2) * np.exp(-((A + .45) / .5) ** 2); k = stufe(.0, .55, b + .30 * lage - .12) * stufe(.05, .5, lage); kern = stufe(.25, 1, k)[..., None]
    c = c * (1 + (k[..., None] * (1 - kern)) * np.array([.75, .45, .25])) * (1 - kern * np.array([.42, .46, .36])); aus[y0:y0 + len(v)] = c
im = np.clip(aus * 1.25, 0, 1) ** (1 / 2.2); Image.fromarray((im * 255 + rng.uniform(0, 1, im.shape)).clip(0, 255).astype('u1')).save(sys.argv[2], quality=int(sys.argv[3]) if len(sys.argv) > 3 else 80, method=6)

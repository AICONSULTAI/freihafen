"""Himmel des Palmenhauses: klarer Morgen mit flachen Wolken aus dem Foto DaySkyHDRI026B (ambientCG, CC0).
     python3 werkzeug/himmel-palmen.py FOTO.jpg docs/welten/palmen/himmel.webp [Güte]
   Nur die obere Hälfte, Bildmitte = Richtung der Sonne, senkrecht v = (Höhe / 90°) ^ .7. Die Sonnenscheibe fliegt heraus (setzt himmel.js), der Horizont wird warm und dunstig,
   Wolkenränder bekommen feines Rauschen, weil das Foto nur 1024 Punkte breit ist. """
import sys, numpy as np
from PIL import Image
B, H = 4096, 768; lin = (np.asarray(Image.open(sys.argv[1]).convert('RGB'), np.float32) / 255.) ** 2.2; lin = lin[:lin.shape[0] // 2 - 12]; h0 = lin.shape[0]
def hole(bild, u, v):
    h, b = bild.shape[:2]; x = u * b - .5; y = np.clip(v - .5, 0, h - 1.001); x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int); fx, fy = x - x0, y - y0; w = lambda t: [((-t + 2) * t - 1) * t / 2, ((3 * t - 5) * t * t + 2) / 2, ((-3 * t + 4) * t + 1) * t / 2, (t - 1) * t * t / 2]; aus = 0; wx, wy = w(fx), w(fy)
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
# Sonne suchen und durch den Ton ihrer Umgebung ersetzen
m = lin.sum(-1); sy, sx = np.unravel_index(m[:, 300:724].argmax(), (h0, 424)); sx += 300; yy, xx = np.mgrid[0:h0, 0:1024]; ho = (256 - yy) / 512 * np.pi; d = np.hypot((xx - sx) * np.cos(ho), yy - sy); ring = lin[(d > 26) & (d < 34)].mean(0); print('Sonne im Foto', sx, sy, 'Höhe', round(90 - sy / 512 * 180, 1))
w = stufe(10, 44, d)[..., None]; lin = np.roll(lin * w + ring * (1 - w), 512 - sx, 1); tief = lin[h0 - 60:h0 - 6].mean(0); tief = np.stack([np.convolve(np.r_[tief[-120:, c], tief[:, c], tief[:120, c]], np.hanning(161) / np.hanning(161).sum(), 'same')[120:-120] for c in range(3)], -1); q = stufe(h0 - 34, h0 - 8, np.arange(h0))[:, None, None]; lin = (lin * (1 - q) + tief[None] * q).astype('f')      # Bäume und Streifen am Horizont weg
az = ((np.arange(B, dtype='f') + .5) / B - .5) * 2 * np.pi; aus = np.zeros((H, B, 3), 'f')
for y0 in range(0, H, 64):
    v = (np.arange(y0, min(H, y0 + 64), dtype='f') + .5) / H; e = (1 - v) ** (1 / .7) * 90; A, E = np.meshgrid(az, e); Er = np.radians(E); t = 1 / (np.sin(Er) + .16); X, Z = np.sin(A) * np.cos(Er) * t, np.cos(A) * np.cos(Er) * t
    n1, n2, fein = fbm(X * 4 + 9, Z * 4 + 4, 6, 11), fbm(X * 4 + 31, Z * 4 + 17, 6, 41), fbm(X * 11, Z * 11 + 3, 5, 73); g = np.radians(.9) * (.25 + .75 * np.minimum(1, E / 25)); u = (A + n1 * g / np.maximum(.25, np.cos(Er))) / (2 * np.pi) + .5; p = (90 - np.maximum(E, 2.6) - np.degrees(n2 * g)) / 180 * 512
    c = np.clip(hole(lin, u, p), 0, None); grau_ = c @ np.array([.3, .59, .11], 'f'); zur = np.cos(A) * np.cos(Er) * np.cos(np.radians(36)) + np.sin(Er) * np.sin(np.radians(36)); hof = np.clip(zur, 0, 1)[..., None]; wolke = (stufe(.62, .92, c[..., 0] / np.maximum(c[..., 2], .02)) * stufe(3, 9, E))[..., None] * (1 - hof ** 10); c = c * (1 + wolke * .34 * fein[..., None]) * (1 - .42 * hof ** 7)
    blau = 1 - wolke; c = (grau_[..., None] + (c - grau_[..., None]) * (1 + .22 * blau)) * np.array([1.12, 1.06, .96]) * (1.75 - .35 * wolke) + np.array([.012, .026, .052])
    dunst = np.exp(-E / 11.)[..., None]; warm = np.array([.98, .80, .56]) * (.62 + .55 * hof ** 3) ; kalt = np.array([.66, .74, .78]) * .78; c = c * (1 - .82 * dunst) + (kalt * (1 - hof ** 1.5) + warm * hof ** 1.5) * .82 * dunst; c = c + hof ** 9 * np.array([.42, .31, .17]) * .55 + hof ** 60 * np.array([.5, .42, .28]) * .5; aus[y0:y0 + len(v)] = c
aus = np.clip(aus, 0, 1) ** (1 / 2.2); aus = aus + np.random.default_rng(7).normal(0, .003, aus.shape[:2])[..., None]
Image.fromarray((np.clip(aus, 0, 1) * 255 + .5).astype('u1')).save(sys.argv[2], quality=int(sys.argv[3]) if len(sys.argv) > 3 else 82, method=6)
import os; print(os.path.getsize(sys.argv[2]) // 1000, 'kB')

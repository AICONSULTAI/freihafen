"""Welt „Gipfelstation“: Netz, Texturen und gebackenes Licht aus docs/welten/gipfel/karte.json.
     $QUELLEN/bake/venv/bin/python werkzeug/gipfel.py [--groesse 1024 --strahlen 12]
   Kalt gegen warm: blauer Himmel und Schnee, dazu die Lampen aus karte.stimmung.lampen (dieselbe Liste wie im Spiel). """
from weltbau import *
import weltbau
K = start('gipfel'); KARTE = ORT.karte; WAND, GOND, LAMPE = KARTE['waende'], KARTE['gondeln'], KARTE['stimmung']['lampen']
SONNE = v3(*KARTE['sonne']); GLUT_AZ = math.atan2(SONNE[0], -SONNE[2])

# ---------------------------------------------------------------- Rauschen und Netze
_G = np.random.default_rng(3).random((32, 32, 32)).astype('f8')
def rau(p, f=1., saat=0, okt=3):
    """Wertrauschen im Raum, etwa 0 … 1, Mittel .5."""
    p = np.asarray(p, 'f8') * f + saat * 7.31; s = 0; g = 0
    for o in range(okt):
        i = np.floor(p).astype(int); t = p - i; t = t * t * (3 - 2 * t); a, b = i & 31, (i + 1) & 31; x, y, z = t[..., 0], t[..., 1], t[..., 2]; h = lambda u, v, w: _G[(u[..., 0], v[..., 1], w[..., 2])]
        v = ((h(a, a, a) * (1 - x) + h(b, a, a) * x) * (1 - y) + (h(a, b, a) * (1 - x) + h(b, b, a) * x) * y) * (1 - z) + ((h(a, a, b) * (1 - x) + h(b, a, b) * x) * (1 - y) + (h(a, b, b) * (1 - x) + h(b, b, b) * x) * y) * z
        s = s + v * .5 ** o; g += .5 ** o; p = p * 2.03 + 5.7
    return s / g
def rau2(x, z, f=1., saat=0, okt=3): x, z = np.broadcast_arrays(np.asarray(x, 'f8'), np.asarray(z, 'f8')); return rau(np.stack([x, np.full(x.shape, saat * 3.17), z], -1), f, saat, okt)
def netz(stoff, P, farbe=None, m=None, uv=None, dichte=None, maske=None, N=None, wende=False, um=None):
    """Glatte Fläche aus einem Punktraster [i nach oben, j nach rechts, 3], von außen gesehen. maske [i-1, j-1] = welche Felder bleiben."""
    P = np.asarray(P, 'f8'); a, b = P.shape[:2]
    if N is None: N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0)); N = N / np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9); N = -N if wende else N
    sj = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=-1).mean(0))]; si = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=-1).mean(1))]; lj, li = sj / max(sj[-1], 1e-6), si / max(si[-1], 1e-6)
    if uv is None: k = m or STOFF[stoff]['m'] or 1; o = um or (W.random(), W.random()); uv = np.stack(np.broadcast_arrays(sj[None] / k + o[0], -si[:, None] / k + o[1]), -1)
    L = np.stack(np.broadcast_arrays(lj[None], 1 - li[:, None]), -1); d = dichte or Z.dichte; ins = -1 if stoff.endswith('_fern') else insel(max(b, sj[-1] * d), max(a, si[-1] * d)); f = np.broadcast_to(np.asarray(Z.ton if farbe is None else farbe, 'f8'), P.shape); e = lambda q: (lambda s: np.stack(s[::-1] if wende else s, 2).reshape(-1, 4, q.shape[-1]))([q[:-1, :-1], q[:-1, 1:], q[1:, 1:], q[1:, :-1]])
    w = slice(None) if maske is None else np.asarray(maske).ravel()
    if maske is None or w.any(): gib(stoff, e(P)[w], e(uv)[w], e(f)[w], e(N)[w], e(L)[w], ins)
    return ins
def drehkoerper(stoff, profil, n=14, farbe=None, dichte=None, m=None):
    """Um die Hochachse gedreht; profil [(r, y)] außen von unten nach oben."""
    w = np.arange(n + 1) * math.tau / n; r, y = np.array(profil, 'f8').T; netz(stoff, np.stack([r[:, None] * np.cos(w), np.repeat(y[:, None], n + 1, 1), -r[:, None] * np.sin(w)], -1), farbe, m, dichte=dichte)
def ohren(p):
    """Vieleck (gegen den Uhrzeiger) in Dreiecke."""
    i, aus = list(range(len(p))), []; k = lambda a, b, c: (p[b][0] - p[a][0]) * (p[c][1] - p[a][1]) - (p[b][1] - p[a][1]) * (p[c][0] - p[a][0])
    while len(i) > 3:
        for q in range(len(i)):
            a, b, c = i[q - 1], i[q], i[(q + 1) % len(i)]
            if k(a, b, c) > 1e-9 and not any(k(a, b, d) >= 0 and k(b, c, d) >= 0 and k(c, a, d) >= 0 for d in i if d not in (a, b, c)): aus.append((a, b, c)); i.pop(q); break
        else: break
    return aus + [tuple(i[:3])]
def prisma(stoff, p, z0, z1, farbe=None, deckel='sn', glatt=False, dichte=None, stehend=False, stoff2=None, farbe2=None, ohne=(), dichte2=None):
    """Vieleck p [(x, y)] gegen den Uhrzeiger, von +z gesehen, zwischen z0 und z1 gezogen. ohne: weggelassene Kanten."""
    n = len(p); d = dichte or Z.dichte; m = STOFF[stoff]['m'] or 1; q = np.array(p, 'f8'); e = np.roll(q, -1, 0) - q; l = np.linalg.norm(e, axis=1); no = np.stack([e[:, 1], -e[:, 0]], 1) / np.maximum(l, 1e-9)[:, None]; g = np.r_[0, np.cumsum(l)]; ins = insel((z1 - z0) * d, g[-1] * d) if not stoff.endswith('_fern') else -1; F, U, C, L = [], [], [], []
    for i in range(n):
        if i in ohne or l[i] < 1e-6: continue
        j = (i + 1) % n; na, nb = (no[i - 1] + no[i], no[i] + no[j]) if glatt else (no[i], no[i]); na, nb = na / max(np.linalg.norm(na), 1e-9), nb / max(np.linalg.norm(nb), 1e-9); h0, h1 = g[i], g[i + 1]
        F.append([(*q[i], z1), (*q[i], z0), (*q[j], z0), (*q[j], z1)]); C.append([(*na, 0), (*na, 0), (*nb, 0), (*nb, 0)]); U.append([(z, -h) if not stehend else (h, z) for z, h in ((-z1 / m, h0 / m), (-z0 / m, h0 / m), (-z0 / m, h1 / m), (-z1 / m, h1 / m))]); L.append([(0, 1 - h0 / g[-1]), (1, 1 - h0 / g[-1]), (1, 1 - h1 / g[-1]), (0, 1 - h1 / g[-1])])
    if F: gib(stoff, F, U, farbe, C, L, ins)
    st = stoff2 or stoff; m = STOFF[st]['m'] or 1; T = ohren(p); lo, hi = q.min(0), q.max(0); d = dichte2 or d
    for s in deckel:
        z, v = (z1, 1) if s == 's' else (z0, -1); ins = insel(max(2, (hi[0] - lo[0]) * d), max(2, (hi[1] - lo[1]) * d)) if not st.endswith('_fern') else -1; T2 = [t if v > 0 else t[::-1] for t in T]
        gib(st, [[(*q[i], z) for i in t] for t in T2], [[(q[i][1] / m, v * q[i][0] / m) if stehend else (v * q[i][0] / m, -q[i][1] / m) for i in t] for t in T2], farbe2 or farbe, None, [[((q[i][0] - lo[0]) / (hi[0] - lo[0]), 1 - (q[i][1] - lo[1]) / (hi[1] - lo[1])) for i in t] for t in T2], ins)
def leiste(O, U, V, u0, u1, v0, v1, t, stoff, farbe=None, vor=0., dichte=None, ohne=''):
    """Flacher Kasten auf einer Fläche: O, U, V wie platte, u/v in Metern, t dick nach außen."""
    U, V = v3(*U), v3(*V); U /= np.linalg.norm(U); V /= np.linalg.norm(V); N = np.cross(U, V); a = v3(*O) + U * u0 + V * v0 + N * vor; b, h = U * (u1 - u0), V * (v1 - v0); q = N * t
    platte(stoff, a + q, b, h, farbe, dichte=dichte)
    for s, o, u, v in (('u', a, b, q), ('o', a + h + q, b, -q), ('l', a, q, h), ('r', a + b + q, -q, h)):
        if s not in ohne: platte(stoff, o, u, v, farbe, dichte=dichte)
def saum(l, r, teile, offen0=False, offen1=False):
    """Stützstellen entlang einer Kante mit feinen Schritten am Rand → (Lage, Abstand zum Rand)."""
    r = min(r, l / 2 * .98); s = np.unique(np.round(np.r_[0 if offen0 else [0, .06 * r, .3 * r, r], np.linspace(r, l - r, max(2, teile + 1)), l if offen1 else [l - r, l - .3 * r, l - .06 * r, l]], 4)); a = np.where(offen0, 9e9, s); b = np.where(offen1, 9e9, l - s); return s, np.minimum(a, b)
def kissen(O, U, V, dicke, r=.3, offen='', teile=(4, 4), stoff='schnee', farbe=None, wulst=.35, saat=1, unruhe=.35, dichte=None):
    """Schneelage mit runden Rändern auf einem Parallelogramm (U × V zeigt nach oben). offen: Kanten ohne Rundung aus l r u o."""
    O, U, V = v3(*O), v3(*U), v3(*V); lu, lv = np.linalg.norm(U), np.linalg.norm(V); u, du = saum(lu, r, teile[0], 'l' in offen, 'r' in offen); v, dv = saum(lv, r, teile[1], 'u' in offen, 'o' in offen); eu, ev = U / lu, V / lv
    P = O + u[None, :, None] * eu + v[:, None, None] * ev; f = lambda d: np.sqrt(np.clip(1 - (1 - np.clip(d / r, 0, 1)) ** 2, 0, 1)); g = f(du)[None] * f(dv)[:, None]; w = P @ Z.M[:3, :3].T + Z.M[:3, 3]; n = 1 + unruhe * (rau(w, .55, saat) - .5) * 2
    aus = wulst * dicke * np.sin(np.clip(g, 0, 1) * math.pi) * .8; a = np.where(u < lu / 2, -1, 1) * (du < r) , np.where(v < lv / 2, -1, 1) * (dv < r)
    P = P + (aus * a[0][None])[..., None] * eu + (aus * a[1][:, None])[..., None] * ev; P[..., 1] += g * dicke * n; netz(stoff, P, farbe, dichte=dichte)
def haube(b, t, y, dicke=.07, x=0, z=0, r=.12, **o): kissen((x - b / 2, y, z + t / 2), (b, 0, 0), (0, 0, -t), dicke, min(r, b * .45, t * .45), teile=(max(1, round(b / 1.2)), max(1, round(t / 1.2))), dichte=o.pop('dichte', 8), **o)
def stab(stoff, a, b, r, farbe=None, n=5, dichte=6): rohr(stoff, a, b, r, n, farbe, dichte=dichte)

# ---------------------------------------------------------------- Texturen
def stoffbild(name, hell=1., satt=1., rau_=None, rauf=1., metall=0., ton=(1, 1, 1), ng=512, kontrast=1., g=1024):
    t = tex_einfach(name, hell, satt, rau_, rauf, metall, g, ton)
    if kontrast != 1: a = feld(t['farbe']); m = a.mean((0, 1)); t['farbe'] = als(m + (a - m) * kontrast)
    t['normal'] = t['normal'].resize((ng, ng), Image.LANCZOS); t['orm'] = t['orm'].resize((256, 256), Image.LANCZOS); return t
def normal_aus(h, k): gy, gx = np.roll(h, -1, 0) - np.roll(h, 1, 0), np.roll(h, -1, 1) - np.roll(h, 1, 1); n = np.stack([-gx * k, gy * k, np.ones_like(h)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)
def kachelbar(h, b, zellen, saat, okt=3):
    """Rauschen ohne Naht."""
    n = rauschen(h, b, zellen, saat, okt); x = np.linspace(0, 1, b)[None]; y = np.linspace(0, 1, h)[:, None]; n = n * x + np.roll(n, b // 2, 1) * (1 - x) if 0 else n; f = lambda t: np.clip(np.minimum(t, 1 - t) * 8, 0, 1); q = np.roll(n, (h // 2, b // 2), (0, 1)); w = f(x) * f(y); return n * w + q * (1 - w)
def tex_schnee():
    a = grau(feld(bild('Snow010A'))); b = grau(feld(bild('Snow007A'))); g = kachelbar(1024, 1024, 5, 4); a = .865 + (a - a.mean()) * 1.1 + (b - b.mean()) * .5 + (g - .5) * .05; funkel = (np.random.default_rng(1).random((1024, 1024)) > .999) * .05; n = feld(bild('Snow010A', 'NormalGL')) * 2 - 1; n2 = normal_aus(kachelbar(1024, 1024, 26, 8, 2), 26); n[..., :2] = n[..., :2] * 1.5 + n2[..., :2] * .6; n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return dict(farbe=als(np.clip(a + funkel, 0, .96)[..., None] * np.array([.975, .99, 1.0], 'f')), normal=als(n * .5 + .5), orm=orm(.74 + (g - .5) * .3 - funkel * 2).resize((512, 512), Image.LANCZOS))
SPUR = {}
def tex_spur():
    """Spuren im Schnee: Raupe, Fußstapfen, Skier. Farbe, Deckkraft und Relief."""
    H = np.zeros((1024, 1024), 'f'); A = np.zeros((1024, 1024), 'f'); r = random.Random(6); y0 = 0
    def feldrand(h, b): x = np.linspace(0, 1, b)[None]; y = np.linspace(0, 1, h)[:, None]; return np.clip(np.minimum(x, 1 - x) * 7, 0, 1) * np.clip(np.minimum(y, 1 - y) * 14, 0, 1)
    # Raupe: 9 m x 3.4 m, zwei Ketten mit Querstegen, dazwischen Cord der Fräse
    h, b = 384, 1024; y, x = np.mgrid[0:h, 0:b]; yy = y / h; kette = np.clip(1 - np.abs(np.abs(yy - .5) - .30) * 7.5, 0, 1); kette = np.clip(kette * 2.5, 0, 1); steg = .5 + .5 * np.sign(np.sin(x / b * math.tau * 46)); cord = .5 + .5 * np.sin(yy * math.tau * 34); n = rauschen(h, b, 40, 2); H[:h] = kette * (-.5 + .45 * steg) + (1 - kette) * (cord * .35 - .2) + (n - .5) * .5; A[:h] = feldrand(h, b) * np.clip(.35 + .7 * kette + (rauschen(h, b, 9, 5) - .5) * 1.6, 0, 1); SPUR['raupe'] = (0, 0, 1, h / 1024, 9., 3.4)
    # Stapfen: 6 m x 1.5 m
    h1 = 256; im = Image.new('L', (b, h1), 0); d = ImageDraw.Draw(im)
    for q in range(3):
        for i in range(9): X, Y = 50 + i * 112 + r.uniform(-14, 14) + q * 30, 45 + q * 78 + (18 if i % 2 else -18) + r.uniform(-8, 8); w = r.uniform(-4, 4); d.ellipse((X - 26, Y - 11 + w, X + 12, Y + 11 + w), fill=255); d.ellipse((X + 8, Y - 9, X + 32, Y + 9), fill=235)
    f = feld(im.filter(ImageFilter.GaussianBlur(3))); rand = feld(im.filter(ImageFilter.GaussianBlur(9))); H[h:h + h1] = rand * .5 - f * 1.4 + (rauschen(h1, b, 60, 7) - .5) * .3; A[h:h + h1] = np.clip(rand * 2.2, 0, 1); SPUR['stapfen'] = (0, h / 1024, 1, (h + h1) / 1024, 6., 1.5)
    # Skispuren 10 m x 1 m
    h2 = 128; y = np.linspace(0, 1, h2)[:, None]; x = np.linspace(0, 1, b)[None]; m = .5 + .10 * np.sin(x * 5) ; s = sum(np.clip(1 - np.abs(y - m - q) * 22, 0, 1) for q in (-.13, .13)); s2 = sum(np.clip(1 - np.abs(y - .55 + .12 * np.sin(x * 4 + 1) - q) * 22, 0, 1) for q in (-.12, .14)) * .7; s = np.maximum(s, s2); H[h + h1:h + h1 + h2] = -s; A[h + h1:h + h1 + h2] = np.clip(s * 1.5, 0, 1) * np.clip(np.minimum(x, 1 - x) * 6, 0, 1); SPUR['ski'] = (0, (h + h1) / 1024, 1, (h + h1 + h2) / 1024, 10., 1.)
    # Dreck, Öl und Wasser auf dem Hallenboden
    h3 = 256; o = h + h1 + h2; yy, xx = np.mgrid[-1:1:h3 * 1j, -1:1:256j]; fl = np.clip((1 - np.hypot(xx, yy)) * 1.4 + (rauschen(h3, 256, 5, 21) - .62) * 2.6, 0, .8); A[o:o + h3, :256] = fl; SPUR['oel'] = (0, o / 1024, .25, 1, 2.4, 2.4)
    A[:o] *= .8; c = np.ones((1024, 1024, 3), 'f') * np.array([.84, .875, .92], 'f') * (1 + .14 * np.clip(H, -1, .6))[..., None]; c[o:o + h3, :256] = .05; H[o:] = 0; f = np.concatenate([np.clip(c, 0, 1), A[..., None]], -1); return dict(farbe=als(f), normal=als(normal_aus(H, 2.6) * .5 + .5))
def tex_lack():
    a = grau(feld(bild('PaintedMetal012'))); a = np.clip(a / np.percentile(a, 60), 0, 1.06); n = kachelbar(1024, 1024, 4, 4, 3); f = feld(als(rauschen(24, 1024, 140, 9, 4)).resize((1024, 1024), Image.BICUBIC)); a = ((.80 + .2 * a) * (.92 + .12 * n) * (.94 + .1 * f))[..., None]; l = np.clip((f * .7 + n * .3 - .62) * 5, 0, .5)[..., None]
    return dict(farbe=als(a * np.array([1, .99, .97], 'f') * (1 - l) + a * np.array([.66, .5, .4], 'f') * l).resize((512, 512), Image.LANCZOS), normal=bild('PaintedMetal012', 'NormalGL', 512), orm=orm(.42 + (1 - a[..., 0]) * .7 + .25 * l[..., 0]).resize((256, 256)))
def tex_fenster():
    """512²: vier Felder (Vorhang, Stube, Werkstatt, Glut), leuchten von selbst."""
    b = 256; F = np.zeros((512, 512, 3), 'f'); y, x = np.mgrid[0:1:b * 1j, 0:1:b * 1j]; n = rauschen(b, b, 6, 3)
    warm = np.array([1., .56, .20]) * (.55 + .55 * np.exp(-((x - .5) ** 2 + (y - .35) ** 2) * 5) + .15 * (n - .5))[..., None]; falten = .72 + .28 * np.sin(x * 60 + np.sin(y * 4) * 2); vor = np.clip((np.abs(x - .5) - (.20 + .16 * y ** 2)) * 30, 0, 1); F[:b, :b] = warm * (1 - vor[..., None] * (1 - np.array([.62, .42, .34]) * falten[..., None]))
    s = Image.new('L', (b, b), 255); d = ImageDraw.Draw(s); d.polygon([(100, 78), (156, 78), (178, 120), (78, 120)], fill=120); d.line((128, 0, 128, 78), fill=60, width=3); d.rectangle((0, 196, 256, 256), fill=70); d.ellipse((30, 168, 62, 200), fill=60); d.rectangle((190, 150, 212, 200), fill=60); d.rectangle((194, 138, 206, 152), fill=60); F[:b, b:] = warm * feld(s.filter(ImageFilter.GaussianBlur(1.5)))[..., None] * 1.05
    F[b:, :b] = np.array([.98, .70, .38]) * (.42 + .4 * y + .25 * (n - .5))[..., None]
    g = rauschen(b, b, 5, 9, 4); fl = np.clip((g - .15 - (1 - y) * .55) * 3.2, 0, 1)[..., None]; F[b:, b:] = np.array([1., .34, .06]) * fl + np.array([.5, .3, .1]) * fl ** 3 + np.array([.12, .02, .0])
    return dict(farbe=Image.new('RGB', (8, 8), (10, 8, 6)), leuchtet=als(F))
FENSTER = dict(vorhang=(.004, .004, .496, .496), stube=(.504, .004, .996, .496), werk=(.004, .504, .496, .996), glut=(.504, .504, .996, .996))
SERIF = '/usr/share/fonts/truetype/crosextra/Caladea-Bold.ttf'
def tex_schrift():
    """2048² mit Alpha: alle Schilder, erfundene Namen, dazu Kacheln, Flaschen, Schaltpult."""
    b = Image.new('RGBA', (2048, 2048), (0, 0, 0, 0)); d = ImageDraw.Draw(b); r = random.Random(8); we, gr, sw = (238, 232, 216, 255), (24, 62, 52, 255), (20, 20, 22, 255)
    orte, lage_ = {}, [4, 4, 0]                              # Reihen: Name, Breite, Höhe
    for reihe in ((('station', 1500, 200), ('bahn', 500, 200)), (('schneefink', 1200, 230), ('werkstatt', 800, 150)), (('plan', 760, 480), ('kacheln', 384, 512), ('tafel', 330, 430), ('plakat', 300, 420), ('uhr', 220, 220)), (('flaschen', 1024, 440), ('talfahrt', 440, 260), ('absturz', 300, 200)), (('verleih', 700, 150), ('pult', 512, 190), ('streif', 512, 64)), (*((f'weg{i}', 420, 84) for i in (1, 2, 3)), *((f'nr{i}', 130, 130) for i in range(4)))):
        for n_, w_, h_ in reihe: orte[n_] = (lage_[0], lage_[1]); lage_[0] += w_ + 8
        lage_[:2] = [4, lage_[1] + max(q[2] for q in reihe) + 8]
    def platz(name, w, h, bm, hm): x, y = orte[name]; ZEICHEN[name] = (x / 2048, y / 2048, (x + w) / 2048, (y + h) / 2048, bm, hm); return x, y
    def text(x, y, w, h, t, f, s='ExtraBold', a='mm'):
        g = int(h); hol = lambda g: ImageFont.truetype(SERIF, g) if s == 'Serif' else schriftart(g, s)
        while g > 6 and hol(g).getbbox(t)[2] > w: g -= 2
        d.text((x + (w / 2 if a[0] == 'm' else 0), y + h / 2), t, font=hol(g), fill=f, anchor=a)
    def berg(x, y, s, f): d.polygon([(x, y + s), (x + s * .62, y), (x + s * .86, y + s * .36), (x + s * 1.0, y + s * .2), (x + s * 1.6, y + s)], fill=f); d.polygon([(x + s * .62, y), (x + s * .80, y + s * .29), (x + s * .68, y + s * .24), (x + s * .58, y + s * .36), (x + s * .44, y + s * .27)], fill=(0, 0, 0, 0))
    x, y = platz('station', 1500, 200, 9., 1.2); d.rounded_rectangle((x, y, x + 1499, y + 199), 12, fill=gr, outline=we, width=8); text(x + 40, y + 6, 1060, 180, 'GIPFELSTATION', we, 'Black'); text(x + 1130, y + 14, 340, 170, '2 900 m', (236, 178, 74, 255), 'Bold')
    x, y = platz('bahn', 500, 200, 1.5, .6); berg(x + 6, y + 22, 100, we); text(x + 180, y + 20, 316, 100, 'GIPFEL', we, 'Black', 'lm'); text(x + 180, y + 104, 316, 80, 'BAHN', we, 'Medium', 'lm')
    x, y = platz('schneefink', 1200, 230, 4.7, .9); d.rounded_rectangle((x, y, x + 1199, y + 229), 30, fill=(74, 45, 26, 255), outline=(222, 184, 116, 255), width=9); text(x + 250, y + 14, 900, 70, 'Berggasthaus', (232, 206, 156, 255), 'Serif'); text(x + 250, y + 74, 900, 140, 'Schneefink', (246, 226, 180, 255), 'Serif')
    d.ellipse((x + 70, y + 76, x + 180, y + 166), fill=(236, 226, 204, 255)); d.ellipse((x + 142, y + 48, x + 202, y + 108), fill=(128, 134, 142, 255)); d.polygon([(x + 198, y + 70), (x + 226, y + 80), (x + 198, y + 90)], fill=(224, 170, 60, 255)); d.polygon([(x + 84, y + 100), (x + 30, y + 160), (x + 110, y + 150)], fill=(60, 48, 42, 255)); d.pieslice((x + 74, y + 84, x + 168, y + 166), 180, 300, fill=(150, 96, 56, 255)); d.ellipse((x + 176, y + 66, x + 186, y + 76), fill=sw); d.line((x + 122, y + 164, x + 116, y + 196), fill=(60, 40, 30, 255), width=6); d.line((x + 142, y + 162, x + 146, y + 196), fill=(60, 40, 30, 255), width=6)
    x, y = platz('werkstatt', 800, 150, 4.2, .79); d.rectangle((x, y, x + 799, y + 149), fill=(222, 168, 40, 255)); d.rectangle((x + 8, y + 8, x + 791, y + 141), outline=sw, width=6); text(x + 30, y, 740, 146, 'WERKSTATT', sw, 'Black')
    x, y = platz('verleih', 700, 150, 3.2, .69); d.rounded_rectangle((x, y, x + 699, y + 149), 10, fill=(150, 40, 32, 255), outline=we, width=6); text(x + 30, y, 640, 146, 'SKIVERLEIH', we, 'Black')
    x, y = platz('talfahrt', 440, 260, 1.5, .89); d.rectangle((x, y, x + 439, y + 259), fill=(238, 232, 216, 255), outline=(160, 40, 34, 255), width=12); text(x + 24, y + 24, 392, 60, 'LETZTE TALFAHRT', (160, 40, 34, 255), 'Black'); text(x + 24, y + 78, 392, 120, '16:30', sw, 'Black'); text(x + 24, y + 200, 392, 36, 'Danach zu Fuß. Gute Nacht.', sw, 'Medium')
    x, y = platz('plan', 760, 480, 2.4, 1.52); d.rectangle((x, y, x + 759, y + 479), fill=(120, 158, 190, 255)); r2 = np.random.default_rng(4)
    for i, f in enumerate(((168, 192, 212, 255), (206, 220, 232, 255), (236, 240, 244, 255))): p = [(x + j * 38, y + 60 + i * 90 + int(120 * r2.random()) * (1 if j % 2 else 0)) for j in range(21)]; d.polygon([(x, y + 479), *[(min(a, x + 759), c) for a, c in p], (x + 759, y + 479)], fill=f)
    for f, sx in (((200, 40, 36, 255), 300), ((40, 90, 170, 255), 420), ((20, 20, 22, 255), 520), ((40, 90, 170, 255), 220)): p = [(x + sx + 60 * math.sin(i * .9 + sx) + (sx - 380) * i / 9, y + 150 + i * 32) for i in range(10)]; d.line(p, fill=f, width=7, joint='curve')
    d.line((x + 380, y + 120, x + 330, y + 450), fill=sw, width=3); d.rectangle((x, y, x + 759, y + 60), fill=gr); text(x + 20, y, 720, 58, 'PISTENPLAN  GIPFELBAHN', we, 'Bold'); d.rectangle((x, y, x + 759, y + 479), outline=(70, 60, 50, 255), width=8)
    for name, t, z in (('weg1', 'Schneefink-Hütte', '2 min'), ('weg2', 'Talstation', '3 h 20'), ('weg3', 'Nordgrat', 'gesperrt')): x, y = platz(name, 420, 84, 1.0, .2); d.polygon([(x, y), (x + 380, y), (x + 419, y + 42), (x + 380, y + 83), (x, y + 83)], fill=(226, 176, 44, 255)); text(x + 14, y, 240, 82, t, sw, 'Bold', 'lm'); text(x + 262, y, 104, 82, z, sw, 'Medium', 'lm')
    for i, f in enumerate(((196, 38, 34, 255), (40, 92, 172, 255), (232, 176, 40, 255), (40, 92, 172, 255))): x, y = platz(f'nr{i}', 130, 130, .42, .42); d.ellipse((x, y, x + 129, y + 129), fill=we); d.ellipse((x + 9, y + 9, x + 120, y + 120), fill=sw); text(x + 20, y + 14, 90, 100, str((7, 12, 3, 9)[i]), we, 'Black')
    x, y = platz('absturz', 300, 200, .75, .5); d.rectangle((x, y, x + 299, y + 199), fill=(232, 180, 36, 255), outline=sw, width=8); d.polygon([(x + 150, y + 16), (x + 218, y + 130), (x + 82, y + 130)], outline=sw, fill=(232, 180, 36, 255), width=10); text(x + 130, y + 46, 40, 80, '!', sw, 'Black'); text(x + 16, y + 136, 268, 50, 'ABSTURZGEFAHR', sw, 'Black')
    x, y = platz('tafel', 330, 430, .82, 1.07); d.rectangle((x, y, x + 329, y + 429), fill=(38, 44, 42, 255), outline=(120, 84, 50, 255), width=16); kr = (226, 226, 214, 255); text(x + 30, y + 26, 270, 54, 'Heute', kr, 'Serif')
    for i, (t, p) in enumerate((('Erbsensuppe', '7'), ('Kaspressknödel', '9'), ('Käsespätzle', '12'), ('Kaiserschmarrn', '11'), ('Jagatee', '6'), ('Strudel', '5'))): text(x + 32, y + 92 + i * 50, 210, 34, t, kr, 'Serif', 'lm'); text(x + 262, y + 92 + i * 50, 40, 34, p, kr, 'Serif', 'lm')
    x, y = platz('kacheln', 384, 512, 1.5, 2.0)
    for i in range(6):
        for j in range(8): q = r.uniform(.82, 1.12); a, c = x + i * 64, y + j * 64; d.rectangle((a, c, a + 63, c + 63), fill=(196, 188, 168, 255)); d.rounded_rectangle((a + 2, c + 2, a + 61, c + 61), 5, fill=tuple(int(v * q) for v in (44, 92, 70)) + (255,)); d.ellipse((a + 14, c + 14, a + 49, c + 49), outline=tuple(int(v * q) for v in (92, 148, 112)) + (255,), width=4); d.line((a + 6, c + 5, a + 57, c + 5), fill=(120, 170, 140, 255), width=2)
    x, y = platz('flaschen', 1024, 440, 4.2, 1.8); d.rectangle((x, y, x + 1023, y + 439), fill=(46, 28, 17, 255))
    for j in range(3):
        c = y + 138 + j * 146; i = x + 14
        while i < x + 1000:
            w = r.randrange(20, 34); h = r.randrange(70, 112); f = r.choice(((38, 74, 44), (96, 48, 22), (178, 138, 66), (120, 26, 24), (190, 190, 176), (40, 52, 66))); d.rounded_rectangle((i, c - h * .68, i + w, c), 5, fill=f + (255,)); d.rectangle((i + w * .34, c - h, i + w * .66, c - h * .6), fill=f + (255,)); d.rectangle((i + 2, c - h * .46, i + w - 2, c - h * .16), fill=r.choice(((226, 214, 182), (206, 184, 128), (236, 236, 226))) + (255,)); d.line((i + 5, c - h * .62, i + 5, c - 5), fill=tuple(min(255, v + 70) for v in f) + (255,), width=3); i += w + r.randrange(3, 14)
        d.rectangle((x, c, x + 1023, c + 14), fill=(118, 78, 44, 255)); d.rectangle((x, c + 14, x + 1023, c + 22), fill=(24, 14, 8, 255))
    x, y = platz('pult', 512, 190, 1.5, .55); d.rectangle((x, y, x + 511, y + 189), fill=(112, 124, 118, 255))
    for i in range(3): d.ellipse((x + 20 + i * 92, y + 16, x + 96 + i * 92, y + 92), fill=(232, 228, 210, 255), outline=sw, width=5); w = 2.4 + i * .7; d.line((x + 58 + i * 92, y + 60, x + 58 + i * 92 + 28 * math.cos(w), y + 60 - 28 * math.sin(w)), fill=(180, 30, 26, 255), width=4)
    for i in range(8): d.ellipse((x + 24 + i * 34, y + 118, x + 46 + i * 34, y + 140), fill=((60, 170, 84, 255), (214, 60, 44, 255), (232, 180, 50, 255), (210, 210, 200, 255))[i % 4], outline=sw, width=2); d.rectangle((x + 22 + i * 34, y + 152, x + 48 + i * 34, y + 162), fill=we)
    d.ellipse((x + 330, y + 30, x + 460, y + 160), fill=(226, 176, 44, 255)); d.ellipse((x + 350, y + 50, x + 440, y + 140), fill=(186, 30, 26, 255)); text(x + 356, y + 70, 78, 50, 'HALT', we, 'Black')
    x, y = platz('uhr', 220, 220, 1.1, 1.1); d.ellipse((x, y, x + 219, y + 219), fill=sw); d.ellipse((x + 10, y + 10, x + 209, y + 209), fill=(240, 236, 222, 255))
    for i in range(12): c, s = math.cos(i * math.pi / 6), math.sin(i * math.pi / 6); d.line((x + 110 + c * 78, y + 110 + s * 78, x + 110 + c * 94, y + 110 + s * 94), fill=sw, width=8 if i % 3 == 0 else 4)
    d.line((x + 110, y + 110, x + 150, y + 142), fill=sw, width=9); d.line((x + 110, y + 110, x + 98, y + 34), fill=sw, width=6)
    x, y = platz('streif', 512, 64, 2.4, .3); m = Image.new('RGBA', (512, 64), (212, 160, 34, 255)); e = ImageDraw.Draw(m); [e.polygon([(i * 64, 64), (i * 64 + 32, 64), (i * 64 + 96, 0), (i * 64 + 64, 0)], fill=sw) for i in range(-1, 9)]; b.paste(m, (x, y))
    x, y = platz('plakat', 300, 420, .8, 1.12); d.rectangle((x, y, x + 299, y + 419), fill=(238, 206, 150, 255)); d.rectangle((x + 10, y + 10, x + 289, y + 300), fill=(222, 120, 62, 255)); d.ellipse((x + 180, y + 40, x + 250, y + 110), fill=(250, 220, 150, 255)); d.polygon([(x + 10, y + 300), (x + 120, y + 90), (x + 180, y + 190), (x + 220, y + 150), (x + 289, y + 260), (x + 289, y + 300)], fill=(44, 66, 104, 255)); d.polygon([(x + 120, y + 90), (x + 152, y + 144), (x + 126, y + 160), (x + 96, y + 136)], fill=we); d.polygon([(x + 10, y + 300), (x + 289, y + 226), (x + 289, y + 300)], fill=we); text(x + 16, y + 310, 268, 60, 'WINTERLUFT', (44, 66, 104, 255), 'Black'); text(x + 16, y + 366, 268, 40, 'auf 2 900 Metern', (44, 66, 104, 255), 'Medium')
    a = feld(b); n = rauschen(2048, 2048, 60, 3, 4)[..., None]; a[..., :3] *= .84 + .3 * n; a[..., 3] *= np.clip((rauschen(2048, 2048, 220, 5, 3) - .22) * 12, .55, 1); return dict(farbe=als(a))
def panorama():
    """Bergpanorama aus einem Höhenfeld; dauert eine halbe Minute, deshalb zwischengespeichert."""
    z = f'{ORT.zw}/pano_{hashlib.md5(open(__file__).read().split("# PANO")[1].encode()).hexdigest()[:8]}.npz'
    if not os.path.exists(z): c, g = bergpanorama(GLUT_AZ); np.savez_compressed(z, c=c, g=g); sag('Panorama gerechnet')
    a = np.load(z); return a['c'], a['g']
# PANO
PANO_OBEN, PANO_UNTEN = 12., -27.
def bergpanorama(glut_az, B=4096, unten=-27., oben=12., H=512, N=3072, gross=44000.):
    """→ (Bild linear [H, B, 3], Grat je Spalte in Grad). Spalte 0 … B = Azimut −180° … 180°, 0 = Norden (−z), positiv nach Osten."""
    ax = (np.arange(N, dtype='f') / N - .5) * gross; X, Z = np.meshgrid(ax, ax)                # x Osten, z Süden, Meter
    def rausch(x, y, saat):                                                                                            # Wertrauschen mit Ableitung
        g = np.random.default_rng(saat).random((256, 256)).astype('f'); xi, yi = np.floor(x), np.floor(y); fx, fy = x - xi, y - yi; xi, yi = xi.astype('i4') & 255, yi.astype('i4') & 255; x1, y1 = (xi + 1) & 255, (yi + 1) & 255
        ux, uy = fx * fx * fx * (fx * (fx * 6 - 15) + 10), fy * fy * fy * (fy * (fy * 6 - 15) + 10); dx, dy = 30 * fx * fx * (fx * (fx - 2) + 1), 30 * fy * fy * (fy * (fy - 2) + 1)
        a, b, c, d = g[yi, xi], g[yi, x1], g[y1, xi], g[y1, x1]; k1, k2, k4 = b - a, c - a, a - b - c + d
        return a + k1 * ux + k2 * uy + k4 * ux * uy, dx * (k1 + k4 * uy), dy * (k2 + k4 * ux)
    def berge(x, y, okt, saat, f0):
        s = np.zeros_like(x); gx = np.zeros_like(x); gy = np.zeros_like(x); a = 1.; x, y = x * f0, y * f0; summe = 0
        for o in range(okt):
            n, dx, dy = rausch(x, y, saat + o); v = n * 2 - 1; q = np.sqrt(v * v + .03); ri = 1.17 - q; vz = -v / q * 2; gx += a * dx * vz * .55; gy += a * dy * vz * .55; s += a * ri / (1 + .42 * (gx * gx + gy * gy)); summe += a; a *= .5
            x, y = 1.6 * x - 1.2 * y + 3.7, 1.2 * x + 1.6 * y + 9.1
        return s / summe
    R = np.hypot(X, Z); v1 = rausch(X / 5200 + 3, Z / 5200 + 8, 71)[0] - .5; v2 = rausch(X / 5200 + 40, Z / 5200 + 21, 72)[0] - .5
    m = berge(X + v1 * 2400, Z + v2 * 2400, 11, 5, 1 / 6800.); grob = rausch(X / 9000 + 7, Z / 9000 + 2, 90)[0]
    lo, hi = np.percentile(m, [2, 99.8]); m = np.clip((m - lo) / (hi - lo), 0, 1.15); weit = np.clip((R - 1500) / 9000, 0, 1); h = -1650 + (1750 + 1500 * weit * (.4 + 1.2 * grob)) * m ** 1.15 + 250 * (grob - .5)
    # Tal nach Norden, leicht gewunden, mit breiter Sohle; Mulde um die Station
    t = Z * -1; mitte = 900 * np.sin(t / 5200) + 500 * np.sin(t / 2300 + 1) - 300; w1, w2 = (rausch(X / 1500 + 90, Z / 1500 + 13, 95)[0] - .5), (rausch(X / 520 + 17, Z / 520 + 63, 96)[0] - .5); breit = 650 + .04 * np.clip(t, 0, 2e4) + 700 * w1; q = np.clip((np.abs(X - mitte) - breit + 420 * w2) / (4200 + 2600 * w1), 0, 1); q = q * q * (3 - 2 * q); tal = -1700 + .012 * np.clip(t, 0, 3e4) + 60 * grob
    offen = np.clip((t + 600) / 1500, 0, 1) * np.clip((17500 - t) / 5000, 0, 1); offen = offen * offen * (3 - 2 * offen); h = h * (1 - offen * (1 - q)) + tal * offen * (1 - q)
    nah = np.clip(1 - R / 4200, 0, 1); h = h - nah * 700
    dg = gross / N; hy, hx = np.gradient(h, dg); ny = 1 / np.sqrt(1 + hx * hx + hy * hy); nx, nz = -hx * ny, -hy * ny
    fein = rausch(X / 60, Z / 60, 33)[0] - .5; felsig = berge(X, Z, 7, 60, 1 / 900.)
    # abtasten
    az = (np.arange(B) + .5) / B * math.tau - math.pi; sx, sz = np.sin(az), -np.cos(az); el = np.radians(oben + (unten - oben) * (np.arange(H) + .5) / H); rad = np.geomspace(700, gross * .497, 2200).astype('f'); auge = 0.
    def hole(F, x, z): u = (x / gross + .5) * N; w = (z / gross + .5) * N; u0 = np.clip(np.floor(u).astype('i4'), 0, N - 2); w0 = np.clip(np.floor(w).astype('i4'), 0, N - 2); fu, fw = np.clip(u - u0, 0, 1), np.clip(w - w0, 0, 1); return (F[w0, u0] * (1 - fu) + F[w0, u0 + 1] * fu) * (1 - fw) + (F[w0 + 1, u0] * (1 - fu) + F[w0 + 1, u0 + 1] * fu) * fw
    W = np.stack([np.arctan2(hole(h, sx * q_, sz * q_) - auge - q_ * q_ / 1.7e7, q_) for q_ in rad]); M = np.maximum.accumulate(W, 0); grat = M[-1]
    k = np.stack([np.searchsorted(M[:, i], el, side='left') for i in range(B)], 1); luft = k >= len(rad); k = np.clip(k, 1, len(rad) - 1); i = np.arange(B)[None]; m0, m1 = W[k - 1, i], W[k, i]; f = np.clip((el[:, None] - m0) / np.maximum(m1 - m0, 1e-6), 0, 1); q_ = rad[k - 1] * (1 - f) + rad[k] * f; px, pz = sx * q_, sz * q_
    n = np.stack([hole(nx, px, pz), hole(ny, px, pz), hole(nz, px, pz)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); hh = hole(h, px, pz); fe = hole(fein, px, pz); fg = hole(felsig, px, pz)
    e = math.radians(5.); g = np.array([math.sin(glut_az) * math.cos(e), math.sin(e), -math.cos(glut_az) * math.cos(e)]); gl = np.clip((n @ g + .12) / 1.12, 0, 1)
    schnee = np.clip((n[..., 1] - .66 + fe * .14 + (fg - .4) * .22 + np.clip((hh + 700) / 2600, -.35, .08)) * 7, 0, 1); wald = np.clip((-900 - hh + fe * 300) / 260, 0, 1)
    kerbe = np.clip(.55 + 1.2 * (fg - .35), .35, 1.15)
    alb = np.array([.10, .105, .125])[None, None] * (.75 + .6 * fg)[..., None]; alb = alb * (1 - schnee[..., None]) + np.array([.80, .86, .95]) * schnee[..., None]; alb = alb * (1 - wald[..., None]) + (np.array([.018, .026, .03]) * (1 + fe[..., None]) + schnee[..., None] * .06) * wald[..., None]
    himmel = np.array([.060, .108, .245]) * (.42 + .58 * n[..., 1:2]) + np.array([.07, .06, .11]) * np.clip(-(n @ np.array([-g[0], 0, -g[2]])), 0, 1)[..., None] * .35
    gluht = np.array([.95, .36, .23]) * (gl * np.clip((hh + 700) / 1300, .04, 1.2) * kerbe)[..., None] * .62; c = alb * (himmel + gluht)
    # Lichter im Tal: Straßen und Orte
    lichter = []; R2 = np.random.default_rng(5)
    for ort in range(26):
        d = 2600 + 15000 * R2.random() ** 1.2; x0 = 900 * math.sin(d / 5200) + 500 * math.sin(d / 2300 + 1) - 300 + (R2.random() - .5) * (1100 + .07 * d); g0 = 60 + 330 * R2.random() ** 2
        for _ in range(int(14 + 90 * R2.random() ** 2)): lichter.append((x0 + R2.normal() * g0 * 1.6, -d + R2.normal() * g0, R2.random()))
    for d in np.arange(2400, 14000, 95.): lichter.append((900 * math.sin(d / 5200) + 500 * math.sin(d / 2300 + 1) - 300 + 260 * math.sin(d / 900), -d, .15 + .2 * R2.random()))
    L = np.zeros((H, B, 3), 'f'); fl = []
    for x, z, w in lichter:
        d = math.hypot(x, z); a = math.atan2(x, -z); y = float(hole(h, np.array([x]), np.array([z]))[0]) + 8; ee = math.degrees(math.atan2(y - d * d / 1.7e7, d)); u = (a + math.pi) / math.tau * B; v_ = (oben - ee) / (oben - unten) * H; iu, iv = int(u) % B, int(v_)
        if y > -1350 or not 1 < iv < H - 2 or abs(q_[iv, iu] - d) > .25 * d: continue
        ton = np.array([1., .62, .27]) if w < .8 else np.array([1., .86, .66]); s = (.5 + 1.6 * w * w) * (5200 / (d + 2200)); fl.append((u, v_, ton * s))
    for u, v_, s in fl:
        iu, iv = int(u), int(v_)
        for dy in range(-3, 4):
            for dx in range(-3, 4):
                if 0 <= iv + dy < H: r2 = (iu + dx + .5 - u) ** 2 + ((iv + dy + .5 - v_) * 1.) ** 2; L[iv + dy, (iu + dx) % B] += s * (math.exp(-r2 / .5) * .9 + .05 * math.exp(-r2 / 6))
    # Luft: mit der Entfernung blau, zur Glut hin rötlich
    zu = np.cos(az - glut_az)[None, :, None] * .5 + .5; dunst = np.array([.060, .090, .165]) * (1 - zu ** 5) + np.array([.15, .10, .15]) * zu ** 5; tief = np.exp(-np.clip(hh + 1600, 0, 9e3) / 900)[..., None]; k_ = 1 - np.exp(-q_[..., None] / 30000 * (1 + 1.6 * tief)); c = c * (1 - k_) + dunst * k_ + L * (1 - .6 * k_)
    # über dem Grat die Farbe des Grats weiterziehen, sonst entstehen dunkle Säume
    for y in range(H - 2, -1, -1): m_ = luft[y]; c[y][m_] = c[y + 1][m_]
    return c.astype('f'), np.degrees(grat)
# PANO

# ---------------------------------------------------------------- Schnee, Fels, Umgebung
HAUS = [(-10.2, 10.2, -7.2, 6.2), (-25.8, -13.4, 7.8, 18.2), (13.4, 25.8, 7.8, 18.2), (-25.3, -13.9, 1.6, 7.8), (13.9, 25.3, 1.6, 7.8), (-2.7, 2.7, 12.3, 15.7)]    # Grundrisse ohne Schnee: Halle, Gasthaus, Garage, Terrasse, Platte, Hütte
def abstand(x, z):
    d = np.full(np.broadcast(x, z).shape, 9e9)
    for a, b, c, e in HAUS: d = np.minimum(d, np.hypot(np.maximum(np.maximum(a - x, x - b), 0), np.maximum(np.maximum(c - z, z - e), 0)))
    return d
def boden_y(x, z): return (rau2(x, z, .22, 5, 2) - .5) * .11 + (rau2(x, z, .9, 6, 2) - .5) * .035 - .012
def stuetz(lo, hi, fest, weite):
    p = sorted({lo, hi, *(f for f in fest if lo < f < hi)}); return np.concatenate([np.linspace(a, b, max(1, math.ceil((b - a) / weite)) + 1)[:-1] for a, b in zip(p[:-1], p[1:])] + [[hi]])
def schneeboden():
    X, T = stuetz(-31, 31, [v for h in HAUS for v in h[:2]], .95), stuetz(-21.5, 21.8, [v for h in HAUS for v in h[2:]], .95); mx, mz = (X[1:] + X[:-1]) / 2, (T[1:] + T[:-1]) / 2; frei = np.ones((len(mz), len(mx)), bool)
    for a, b, c, e in HAUS: frei &= ~((mz[:, None] > c) & (mz[:, None] < e) & (mx[None] > a) & (mx[None] < b))
    x, z = np.meshgrid(X, T); P = np.stack([x, boden_y(x, z), z], -1)[::-1]; t = .90 + .14 * rau2(x, z, .16, 9, 2) - .10 * np.exp(-abstand(x, z) / .8); tritt = np.clip(1 - np.minimum(np.abs(x - .0) / 5, 1) - .0, 0, 1) * (z < -7) + np.exp(-((np.abs(x) - 11.8) / 1.5) ** 2) * (z > 6) * .7; t = t - .06 * tritt; f = np.stack([t * (1 + .0 * t), t, t * 1.0], -1)[::-1]
    Z.ab = 'alle'; netz('boden_schnee', P, np.clip(f, 0, 1), dichte=17, uv=np.stack([P[..., 0] / 5, P[..., 2] / 5], -1), maske=frei[::-1]); return
def wehe(a, b, h=.3, w=.7, innen=1, n0=None, stoff='schnee', schritt=.9):
    """Angewehter Schnee an einer Wand von a nach b (x, z); die Wehe liegt rechts der Laufrichtung (innen=1) oder links."""
    a, b = np.array(a, 'f8'), np.array(b, 'f8'); r = b - a; l = np.linalg.norm(r); r /= l; q = np.array([-r[1], r[0]]) * innen; n = max(2, round(l / schritt)); s = np.linspace(0, l, n + 1); ww, hh = [], []
    p = a + s[:, None] * r; k = rau2(p[:, 0], p[:, 1], .5, 11, 2); ende = np.clip(np.minimum(s, l - s) / .8, .12, 1); H, B = h * (.45 + 1.1 * k) * ende, w * (.55 + .9 * k) * (.4 + .6 * ende); P = []
    for u, v in ((1, -.05), (.72, .06), (.45, .24), (.2, .55), (0, 1.)): c = p + (q * v)[None] * B[:, None]; P.append([c[:, 0], u * H - .03, c[:, 1]])
    P = np.transpose(np.array(P)[::-1], (0, 2, 1)); netz(stoff, P, dichte=9, wende=innen < 0)
def wall(k):
    """Schneewall: oben rund, an den Seiten steil, mit Brocken vom Räumen."""
    X, H, T = k['b'] / 2, k['h'], k['t'] / 2; u, v = np.array([-1.06, -.98, -.86, -.62, -.34, 0, .34, .62, .86, .98, 1.06]), np.array([-1.12, -.99, -.86, -.62, -.3, 0, .3, .62, .86, .99, 1.12]); x, z = np.meshgrid(u, v[::-1]); d = 1 - np.maximum(np.abs(x) ** 3.2 * .98, 0); e = np.clip(1 - np.abs(x) ** 5, 0, 1) ** .45 * np.clip(1 - np.abs(z) ** 3.2, 0, 1) ** .55
    P = np.stack([x * X, e * H * 1.02, z * T], -1); w = P @ Z.M[:3, :3].T + Z.M[:3, 3]; P[..., 1] += (rau(w, 1.3, 3) - .5) * .34 * e - .04; P[..., 0] += (rau(w, 1.1, 4) - .5) * .25 * (1 - e); P[..., 2] += (rau(w, 1.1, 5) - .5) * .2 * (1 - e); netz('schnee', P, (.96, .97, .98), dichte=15)
    r = random.Random(int(k['x'] * 97 + k['z'] * 13))
    for _ in range(7): s = r.uniform(.07, .17); a = r.choice((-1, 1)); klumpen('schnee', (r.uniform(-X, X), s * .4, a * (T + r.uniform(.0, .28))), (s, s * .8, s), r.random() * 9, 1, .5)
WUERFEL = [((1, 0, 0), (0, 0, -1), (0, 1, 0)), ((-1, 0, 0), (0, 0, 1), (0, 1, 0)), ((0, 0, 1), (1, 0, 0), (0, 1, 0)), ((0, 0, -1), (-1, 0, 0), (0, 1, 0)), ((0, 1, 0), (1, 0, 0), (0, 0, -1))]     # Seite, rechts, oben
def klumpen(stoff, mitte, r, saat=0., teile=2, stark=.3, f=1.2, farbe=None, dichte=6, m=None):
    g = np.linspace(-1, 1, teile + 2)
    for s, u, v in WUERFEL: a, b = np.meshgrid(g, g); d = v3(*s) + a[..., None] * v3(*u) + b[..., None] * v3(*v); d /= np.linalg.norm(d, axis=-1, keepdims=True); netz(stoff, v3(*mitte) + d * v3(*r) * (1 - stark + 2 * stark * rau(d + saat, f, 2, 2))[..., None], farbe, m, dichte=dichte)
def felsform(d, X, H, T, saat, w0, okt=4, kante=5.):
    """Richtung d → Punkt eines kantigen Brockens, der den Kasten X, H, T ausfüllt (H oben, unten offen)."""
    q = 1 / np.power(np.abs(d[..., 0]) ** kante + np.abs(np.maximum(d[..., 1], 0)) ** kante + np.abs(d[..., 2]) ** kante, 1 / kante); p = d * q[..., None] * v3(X, H, T); w = p + saat * 3.7; n = rau(w, .75, 1, okt); g = np.abs(rau(w * [1, 2.3, 1], .55, 7, 2) - .5) * 2; ein = .70 + .36 * n - .10 * np.clip(.35 - g, 0, 1); oben = np.clip(p[..., 1] / H, 0, 1); return p * np.stack([ein * (1 - .16 * oben), .80 + .24 * n, ein * (1 - .16 * oben)], -1)
def fels(k, teile=None):
    X, H, T = k['b'] / 2, k['h'], k['t'] / 2; saat = k['x'] * .31 + k['z'] * .17; n = teile or (13 if H > 1.4 else 8); g = np.linspace(-1, 1, n + 1); g = np.sign(g) * np.abs(g) ** .9
    for s, u, v in WUERFEL:
        a, b = np.meshgrid(g, g if s[1] else np.linspace(-.12, 1, n + 1)); d = v3(*s) + a[..., None] * v3(*u) + b[..., None] * v3(*v); P = felsform(d, X * 1.04, H * 1.02, T * 1.04, saat, 0); q = P / 3.2; uv = np.stack([q @ v3(*u), -(q @ v3(*v))], -1) + saat; netz('fels', P, dichte=13, uv=uv)
        S_ = felsform(d, X * 1.04, H * 1.02, T * 1.04, saat, 0, 1, 4.); N = np.cross(np.gradient(S_, axis=1), np.gradient(S_, axis=0)); N /= np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9); w = S_ @ Z.M[:3, :3].T + Z.M[:3, 3]; t = np.clip((N[..., 1] - .60 + (rau(w, 1.5, 8) - .5) * .9) * .6, -.14, .16); S_ = S_ + N * t[..., None] * .5; S_[..., 1] += t * .75; f = (t[:-1, :-1] > -.03) | (t[1:, 1:] > -.03) | (t[1:, :-1] > -.03) | (t[:-1, 1:] > -.03)
        if s[1] >= 0: netz('schnee', S_, dichte=11, maske=f)
    kr = [(X * 1.02, 0), (0, T * 1.02), (-X * 1.02, 0), (0, -T * 1.02)]; w = np.linspace(0, math.tau, 17); r = 1 + .25 * (rau2(np.cos(w) * 2 + saat, np.sin(w) * 2, 1, 4) - .5); r[-1] = r[0]; P = [np.stack([np.cos(w) * X * a * r, 0 * w + y, -np.sin(w) * T * a * r], -1) for a, y in ((1.42, -.03), (1.2, .05), (1.02, .19), (.8, .3))]; netz('schnee', np.array(P), dichte=9)
def randwaende():
    """Schneewände im Westen und Osten, wie von der Fräse geschnitten, dahinter läuft der Hang weiter."""
    for s in (-1, 1):
        Z.ab = 'west' if s < 0 else 'ost'; t = stuetz(-21.6, 22.4, [], .85); h = np.interp(t, [-21.6, -20.4, -17, -11, -8, -1, 1, 9, 12, 20, 22.4], [.5, 1.7, 2.75, 2.9, 3.25, 3.2, 2.95, 2.9, 3.4, 3.6, 3.9]) * (.93 + .14 * rau2(t, 0 * t + s, .35, 2)); P = []
        for u, v in ((-.12, 0), (0, .1), (.10, .32), (.17, .55), (.22, .78), (.36, .93), (.75, 1.0), (1.6, 1.02), (2.8, .84)): n = rau(np.stack([t, 0 * t + v * h * 1.4, 0 * t + s * 5 + u], -1), .85, 3, 3) - .5; x = 30.06 + u + n * (.34 if .05 < v < .9 else .12) * 1.1; P.append(np.stack([s * x, v * h + (n * .3 if v > .9 else 0) - .04 * (v == 0), t], -1))
        c = np.interp(np.arange(9), [0, 2, 5, 8], [.86, .9, 1, 1])[:, None, None] * np.array([.97, .985, 1.]); netz('schnee', np.array(P), np.broadcast_to(c, (9, len(t), 3)), dichte=12, wende=s < 0)
def felswand():
    Z.ab = 'mitte'; x = stuetz(-32, 32, [], .95); v = np.linspace(0, 1, 11); h = np.interp(x, [-32, -25, -19, -12.6, -6, 0, 6, 12.6, 19, 25, 32], [6.5, 8, 8.4, 9.8, 9, 8.8, 9.4, 10.4, 9, 8, 6.5]); X, V = np.meshgrid(x, v); Y = V * h[None] - .1
    def flaeche(okt, rauh): p = np.stack([X, Y * 1.0, 0 * X], -1); n = rau(p, .32, 5, okt) - .5; b = rau(p * [.55, 1.9, 1], .5, 6, 2) - .5; k = np.abs(rau(p * [1.5, .5, 1], .35, 12, 2) - .5); return 21.32 + V * 1.25 - n * 1.9 * rauh * (.35 + .65 * np.clip(V * 4, 0, 1)) + b * .9 * rauh - .5 * np.clip(.16 - k, 0, 1) * 4 * rauh
    zf = np.maximum(flaeche(4, 1.), 20.98 + .0 * V); P = np.stack([X, Y, zf], -1); netz('fels', P, dichte=9, uv=np.stack([X / 4.2, -Y / 4.2], -1), wende=True)
    zs = np.maximum(flaeche(1, .8), 21.02); S_ = np.stack([X, Y, zs], -1); N = -np.cross(np.gradient(S_, axis=1), np.gradient(S_, axis=0)); N /= np.linalg.norm(N, axis=-1, keepdims=True); k = rau(np.stack([X, Y * 2.2, 0 * X], -1), .42, 15, 3); t = np.clip((N[..., 1] - .06 + (k - .56) * 2.4) * .8, -.3, .32) + np.clip((V - .9) * 6, 0, .5); S_ = S_ + N * t[..., None] * .8; S_[..., 1] += t * .3; S_[..., 2] = np.maximum(S_[..., 2], 20.9); netz('schnee', S_, dichte=8, wende=True, maske=(np.maximum(np.maximum(t[1:, 1:], t[:-1, :-1]), np.maximum(t[1:, :-1], t[:-1, 1:])) > -.05))
    for a, b in ((-31, -21.5), (-19.5, -11), (-10, -1), (1, 10), (11, 18), (22, 31)): wehe((a, 21.15), (b, 21.15), .55, 1.0, -1)
H_N = ([0, .6, 1.6, 3.5, 7, 14, 28, 55, 100, 200], [0, -.12, -1.1, -4., -9.5, -17, -27, -40, -56, -82]); H_S = ([0, 3, 8, 16, 30, 48, 80, 120, 200], [7.6, 9.2, 11, 15, 24, 33, 22, -8, -70]); H_W = ([0, 3, 8, 16, 30, 55, 100, 200], [1.6, 2.6, 1.4, -2.4, -10, -23, -44, -84])
def hang(x, z, d, nx, nz):
    """Höhe des Geländes draußen: Norden bricht ab, Süden steigt zum Gipfel, Osten und Westen fallen sanft."""
    wn, ws, ww = np.maximum(-nz, 0) ** 2, np.maximum(nz, 0) ** 2, nx * nx; sued = np.interp(d, *H_S); f = .42 + .58 * np.exp(-((x + 13) / 34.) ** 2) + .16 * np.exp(-((x - 46) / 22.) ** 2); sued = np.where(sued > 8, 8 + (sued - 8) * f, sued); y = wn * np.interp(d, *H_N) + ws * sued + ww * np.interp(d, *H_W)
    a = .10 * np.minimum(d, 60) ** .9; return y + a * ((rau2(x, z, .045, 31, 4) - .5) * 1.9 + (rau2(x, z, .16, 33, 3) - .5) * .5)
def umland():
    X, T0_, T1, r = 31.6, -21.45, 24., 3.; basis, no = [], []
    for (x0, z0), (x1, z1), (nx, nz) in (((X, T0_ + r), (X, T1 - r), (1, 0)), ((X - r, T1), (-X + r, T1), (0, 1)), ((-X, T1 - r), (-X, T0_ + r), (-1, 0)), ((-X + r, T0_), (X - r, T0_), (0, -1))):
        l = math.dist((x0, z0), (x1, z1)); n = round(l / 2.2)
        for i in range(n + 1): basis.append((x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n)); no.append((nx, nz))
        ex, ez = x1 - nx * r, z1 - nz * r; w0 = math.atan2(nz, nx)
        for i in range(1, 7): w = w0 + math.pi / 2 * i / 7; basis.append((ex + r * math.cos(w), ez + r * math.sin(w))); no.append((math.cos(w), math.sin(w)))
    basis.append(basis[0]); no.append(no[0]); B_, N_ = np.array(basis), np.array(no); d = np.array([0, .6, 1.5, 3, 5, 8, 12, 18, 26, 36, 50, 70, 100, 145, 200.])[:, None]; x, z = B_[None, :, 0] + N_[None, :, 0] * d, B_[None, :, 1] + N_[None, :, 1] * d; y = hang(x, z, d, N_[None, :, 0], N_[None, :, 1]); P = np.stack([x, y, z], -1)
    Z.ab = 'fern'; netz('schnee', P, (.95, .97, 1.), m=9, dichte=1.3); n = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0)); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    k = rau2(x, z, .10, 41, 4) + np.where(d < 3, -.6, 0); t = np.clip((k - .53 + (.80 - n[..., 1]) * .55) * 1.0, -.2, .35); s = np.minimum(d * .22, 7.); Q = P + n * (t * s)[..., None]; Q[..., 1] += (rau2(x, z, .5, 44, 2) - .5) * np.minimum(d * .10, 2.2); f = np.maximum(np.maximum(t[1:, 1:], t[:-1, :-1]), np.maximum(t[1:, :-1], t[:-1, 1:])) > 0; netz('fels', Q, (.9, .92, 1.), m=8, dichte=1.3, maske=f)
def berge():
    c, g = panorama(); B = 1024; a = (np.arange(B + 1)) / B; az = a * math.tau - math.pi; i = np.clip((a * len(g)).astype(int), 0, len(g) - 1); oben = np.array([g[max(0, k - 3):k + 4].max() for k in i]) + .10; R = 430.; e = lambda el: R * np.tan(np.radians(el)); u = lambda el: (PANO_OBEN - el) / (PANO_OBEN - PANO_UNTEN)
    P = np.stack([np.stack([np.sin(az) * R, np.broadcast_to(e(h), az.shape) + 1.7, -np.cos(az) * R], -1) for h in (np.full(B + 1, PANO_UNTEN + .2), oben)]); uv = np.stack([np.stack([a, np.full(B + 1, u(PANO_UNTEN + .2))], -1), np.stack([a, u(oben)], -1)]); netz('berge_fern', P, (0, 0, 0), uv=uv)
def tex_berge():
    c, _ = panorama(); return dict(leuchtet=als(np.where(c > .0031308, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055, c * 12.92)))
def spur(name, x, z, dreh, gr=1., farbe=(1, 1, 1), y=.016, n=(8, 3)):
    u0, v0, u1, v1, b, h = SPUR_MASS[name]; b, h = b * gr, h * gr; a, c = np.meshgrid(np.linspace(-.5, .5, n[0] + 1), np.linspace(-.5, .5, n[1] + 1)); co, si = math.cos(dreh), math.sin(dreh); X, T = x + a * b * co - c * h * si, z - a * b * si - c * h * co; P = np.stack([X, boden_y(X, T) + y if y < .1 else 0 * X + y - .1, T], -1); netz('boden_spur', P, farbe, uv=np.stack([u0 + (a + .5) * (u1 - u0), v1 - (c + .5) * (v1 - v0)], -1), dichte=9)
SPUR_MASS = dict(raupe=(0, 0, 1, .375, 9., 3.4), stapfen=(0, .375, 1, .625, 6., 1.5), ski=(0, .625, 1, .75, 10., 1.), oel=(0, .75, .25, 1, 2.4, 2.4))

# ---------------------------------------------------------------- Farben und Wände
STAHL, DUNKEL, ROT, GELB, BLAU, CREME, GRUEN, LADEN = (.16, .20, .20), (.035, .037, .04), farbe('#a02a22'), farbe('#d39a22'), farbe('#2a6090'), (.80, .77, .68), farbe('#3f6f5c'), farbe('#2f5a44')
BALKEN, HELLHOLZ, ALTHOLZ, INNENHOLZ = (.42, .30, .21), (.78, .60, .42), (.72, .66, .60), (1., .86, .70)
def wandbau(w, aussen, innen, rahmen=('holz', BALKEN), dichte=11):
    """Wand aus karte.waende. Lagen [(von, bis, Stoff, Farbe, stehend)]; jede Seite ist eine Lichtinsel, Texturen laufen in Weltmaßen durch."""
    lx = abs(w['x1'] - w['x0']) > .01; a0, a1, fest = (w['x0'], w['x1'], w['z0']) if lx else (w['z0'], w['z1'], w['x0']); H, D = w['h'], w['d'] / 2; frei = [l[:4] for l in w['loecher']]; P = lambda a, y, n: (a, y, fest + n) if lx else (fest + n, y, a)
    def pl(st, O, U, V, f, d=8):
        O, U, V = v3(*O), v3(*U), v3(*V)
        if not lx: O, U = O + U, -U
        q = lambda t: v3(t[0], t[1], t[2]) if lx else v3(t[2], t[1], t[0]); platte(st, q(O) + (v3(0, 0, fest) if lx else v3(fest, 0, 0)), q(U), q(V), f, dichte=d)
    def trage(st, X, Y, n, v, re, f, steh, ins, l0, l1, h0=0., h1=None):
        m = STOFF[st]['m']; h1 = h1 or H; a, b = (X if re > 0 else X[::-1]); q = [(a, Y[0]), (b, Y[0]), (b, Y[1]), (a, Y[1])]; dreck = lambda y: .70 + .30 * min(1, y / .55); gib(st, [[P(x, y, n) for x, y in q]], [[(y / m, re * x / m) if steh else (re * x / m, -y / m) for x, y in q]], [[np.array(f) * dreck(y) for x, y in q]], L=[[((re * x - l0) / (l1 - l0), 1 - (y - h0) / (h1 - h0)) for x, y in q]], ins=ins)
    for v in (1, -1):
        lagen = innen if v == w['innen'] else aussen; re = 1 if (v > 0) == lx else -1; ins = insel((a1 - a0) * dichte, H * dichte); xs = sorted({a0, a1, *(q for f in frei for q in f[:2])}); ys = sorted({0, H, min(.55, H), *(l[0] for l in lagen), *(min(H, l[1]) for l in lagen), *(q for f in frei for q in f[2:])}); l0, l1 = sorted((re * a0, re * a1))
        for i in range(len(xs) - 1):
            for y0, y1 in zip(ys[:-1], ys[1:]):
                mx, my = (xs[i] + xs[i + 1]) / 2, (y0 + y1) / 2
                if any(p < mx < q and u < my < o for p, q, u, o in frei): continue
                st, f, steh = next(l[2:] for l in lagen if l[0] <= my <= l[1]); trage(st, (xs[i], xs[i + 1]), (y0, y1), v * D, v, re, f, steh, ins, l0, l1)
    for s, a in ((1, a1), (-1, a0)):
        for y0, y1, st, f, steh in aussen: y1 = min(y1, H); m = STOFF[st]['m']; pl(st, (a, y0, s * D), (0, 0, -2 * s * D), (0, y1 - y0, 0), f)
    st, f = rahmen
    for p, q, u, o in frei:
        g = tuple(x * .85 for x in f); pl(st, (p, u, D), (0, 0, -2 * D), (0, o - u, 0), g); pl(st, (q, u, -D), (0, 0, 2 * D), (0, o - u, 0), g); pl(st, (p, o, -D), (q - p, 0, 0), (0, 0, 2 * D), g)
        if u > 0: pl(st, (p, u, D), (q - p, 0, 0), (0, 0, -2 * D), f)
        for v in (1, -1):                                    # Zargen, flach auf der Wand
            z0, z1 = sorted((v * D, v * (D + .035)))
            for A, B_ in (((p - .13, u - (.10 if u > 0 else 0), z0), (p, o + .13, z1)), ((q, u - (.10 if u > 0 else 0), z0), (q + .13, o + .13, z1)), ((p, o, z0), (q, o + .13, z1)), *([((p, u - .10, z0), (q, u, z1))] if u > 0 else [])):
                a, b = P(*A), P(*B_); a, b = np.minimum(a, b), np.maximum(a, b); hin = ('n' if v > 0 else 's') if lx else ('w' if v > 0 else 'e'); kasten(st, tuple(a), tuple(b), f, hin, dichte=7)
def satteldach(z0, z1, w, yt, yf, dicke=.4, stoff='bretter', farbe=ALTHOLZ, brett=.24, x=0, teile=8, saat=3, zapfen=True):
    """First entlang z bei x, halbe Breite w; Untersicht, Ortgang, Traufe, Schnee."""
    L = z1 - z0
    for s in (1, -1):
        E = v3(x + s * w, yt, z0); S_ = v3(-s * w, yf - yt, 0); q = v3(0, 0, L); n = np.cross(S_, q) * s; n /= np.linalg.norm(n); t = n * .16
        platte(stoff, E, *((q, S_) if s > 0 else (S_, q)), tuple(c * .8 for c in farbe), dichte=7); platte('schnee', E + t, *((S_, q) if s > 0 else (q, S_)), dichte=2)
        platte('holz', *((E + q, -q) if s > 0 else (E, q)), t * 1.0 + v3(0, .05, 0), BALKEN, dichte=8)
        for z, r in ((z0, -1), (z1, 1)): a, b = E + v3(0, 0, z - z0), E + S_ + v3(0, 0, z - z0); d = v3(0, -brett + .10, 0); O, U = (a, b - a) if s * r < 0 else (b, a - b); platte('holz', O + d + v3(0, 0, .02 * r), U, v3(0, brett + .1, 0), BALKEN, dichte=9); platte('holz', (b if s * r < 0 else a) + d - v3(0, 0, .05 * r), -U, v3(0, brett + .1, 0), BALKEN, dichte=3)
        kissen(E + t, *((S_, q) if s > 0 else (q, S_)), dicke, .42, 'r' if s > 0 else 'o', ((3, teile) if s > 0 else (teile, 3)), saat=saat, unruhe=.45, dichte=5)
        if zapfen:
            r = random.Random(saat * 5 + s); z = z0 + .3
            while z < z1 - .2: l = r.uniform(.12, .5) * (1.2 if r.random() < .2 else 1); rohr('eis', E + v3(0, .02, z - z0), E + v3(0, -l, z - z0), .022 + l * .035, 4, (1, 1, 1), .002, dichte=3); z += r.uniform(.12, .7) * (4 if r.random() < .12 else 1)
FENSTERLICHT = 34.                                        # Watt je m² Scheibe, reichlich, damit der Schein auf dem Schnee liegt
def fenster(O, U, V, feld_, sprossen=(1, 1), rahmen=CREME, laeden=None, sims=True, staerke=1.):
    """Leuchtendes Fenster auf einer geschlossenen Wand."""
    O, U, V = v3(*O), v3(*U), v3(*V); w, h = np.linalg.norm(U), np.linalg.norm(V); N = np.cross(U, V) / w / h; platte('fenster_leuchtet', O + N * .03, U, V, (staerke,) * 3, FENSTER[feld_]); a = dict(stoff='holz', farbe=rahmen, dichte=5); q = .06
    D = Z.M[:3, :3]; LAMPEN.append(dict(art='flaeche', ort=tuple(D @ (O + U / 2 + V / 2 + N * .14) + Z.M[:3, 3]), watt=FENSTERLICHT * w * h * staerke, farbe=(1., .52, .19), masse=(w * .9, h * .9), ziel=tuple(D @ (N - v3(0, .55, 0)))))
    leiste(O, U, V, -q, .02, -q, h + q, .07, **a); leiste(O, U, V, w - .02, w + q, -q, h + q, .07, **a); leiste(O, U, V, .02, w - .02, -q, .02, .07, **a); leiste(O, U, V, .02, w - .02, h - .02, h + q, .07, **a)
    for i in range(sprossen[0]): x = w * (i + 1) / (sprossen[0] + 1); leiste(O, U, V, x - .025, x + .025, 0, h, .055, ohne='uo', **a)
    for i in range(sprossen[1]): y = h * (i + 1) / (sprossen[1] + 1); leiste(O, U, V, 0, w, y - .02, y + .02, .05, ohne='lr', **a)
    if sims: leiste(O, U, V, -.12, w + .12, -.13, -.06, .13, 'holz', rahmen, dichte=5); P = O + U / w * -.1 + V / h * -.06; kissen(P + N * .13, U / w * (w + .2), -N * .13, .06, .05, teile=(1, 1), dichte=8)
    if laeden is not None:
        for x0, x1 in ((-q - .02 - w / 2, -q - .02), (w + q + .02, w + q + .02 + w / 2)):
            leiste(O, U, V, x0, x1, -.05, h + .05, .035, 'lack', laeden, dichte=7)
            for y in (.12, h - .2): leiste(O, U, V, x0 + .04, x1 - .04, y, y + .08, .02, 'lack', tuple(c * .7 for c in laeden), vor=.035, dichte=4)
def stufen(k, stoff, wange, ton, tw, kante=None, n=14, offen=False):
    """Treppe auf der Rampe: steigt entlang +x, die Rampe trifft die Stufen in der Mitte."""
    L, H, B = k['b'], k['h'], k['t'] / 2; a = L / 2; t, h = L / n, H / n; m = STOFF[wange]['m'] or 1
    for i in range(n):
        x, y = -a + i * t, i * h + h * .5; y1 = min(y, H); y0 = max(0, y - h)
        platte(stoff, (x, y0, -B + .04), (0, 0, 2 * B - .08), (0, y1 - y0, 0), tuple(c * .7 for c in ton), dichte=8); platte(stoff, (x - .02, y1, B - .04), (t + .02, 0, 0), (0, 0, -2 * B + .08), ton, dichte=11)
        if kante: platte('lack', (x - .021, y1 - .035, -B + .04), (0, 0, 2 * B - .08), (0, .036, 0), kante, dichte=3)
        if stoff != 'stahl': kissen((x + t * .35, y1 - .005, B - .06), (t * .6, 0, 0), (0, 0, -2 * B + .12), .03, .1, teile=(1, 3), dichte=6, saat=i, unruhe=1.)
    for v in (1, -1):
        P = [(-a, 0), (a, 0), (a, H + .06), (-a, .06)]; P = P if v > 0 else P[::-1]; ins = insel(L * 9, H * 9); gib(wange, [[(x, y, v * (B - .001)) for x, y in P]], [[(x / m, -y / m) for x, y in P]], tw, L=[[((x + a) / L, 1 - y / (H + .07)) for x, y in P]], ins=ins); z0, z1 = sorted((v * B, v * (B - .05))); q = v3(L, H, 0); q /= np.linalg.norm(q)
        balken(stoff if stoff != 'stahl' else 'lack', (-a, .05, v * (B - .025)), (a, H + .05, v * (B - .025)), .06, tuple(c * .8 for c in tw) if stoff != 'stahl' else tw, .22)
    platte(wange, (a, 0, B), (0, 0, -2 * B), (0, H, 0), tw, dichte=6)

# ---------------------------------------------------------------- Lampen
def birne(x, y, z, r=.06, h=None, n=6): drehkoerper('lampe_leuchtet', [(.004, y - (h or r)), (r * .8, y - (h or r) * .6), (r, y), (r * .7, y + (h or r) * .7), (.004, y + (h or r))], n)
def leuchte(l):
    (x, y, z), s = l['ort'], l['staerke']
    if abs(y - 3.55) < .01: return
    Z.ab = 'west' if x < -10.5 else 'ost' if x > 10.5 else 'mitte'
    with ort(x, 0, z):
        if y in (5.0, 4.1): o = 5.62 if y == 5 else 4.6; stab('lack', (0, o, 0), (0, y + .3, 0), .012, DUNKEL, 4); drehkoerper('lack', [(.07, y + .3), (.10, y + .14), (.29, y + .02)][::-1], 12, GRUEN, 6); drehkoerper('lack', [(.05, y + .28), (.27, y + .021)], 12, (.8, .78, .7), 6); birne(0, y + .06, 0, .09, .1)
        elif y in (4.75, 3.75, 2.45) or z == 16.2:         # Schwanenhals an der Wand
            v = -1 if z != 16.2 and y != 3.75 else 1; quer = y == 3.75; q = (lambda a, b: (a, b, 0)) if quer else (lambda a, b: (0, b, a * (1 if z in (16.2, 18.75) else -1))); t = -.55 if y != 3.75 else -.0
            c = [(-.52, .1), (-.5, .42), (-.25, .56), (0, .40)] if not quer else [(.52, .1), (.5, .42), (.25, .56), (0, .40)]
            for a, b in zip(c[:-1], c[1:]): stab('lack', q(a[0], y + a[1]), q(b[0], y + b[1]), .02, DUNKEL)
            drehkoerper('lack', [(.24, y + .06), (.10, y + .28), (.03, y + .42)], 12, LADEN if y != 4.75 else STAHL, 7); drehkoerper('lack', [(.05, y + .27), (.225, y + .061)], 12, (.8, .78, .7), 6); birne(0, y + .09, 0, .08, .1)
        elif l['farbe'][2] < .3 and s in (2, 2.4): drehkoerper('lampe_leuchtet', [(.004, 2.36), (.13, 2.38), (.15, 2.46)], 10)
        else:                                                # kleine Stubenlampe an der Decke
            o = 2.6 if z < 7.5 else 2.75; stab('lack', (0, o, 0), (0, y + .13, 0), .012, DUNKEL, 4)
            if x < -10.5: drehkoerper('lack', [(.19, y - .02), (.13, y + .10), (.05, y + .16)], 10, farbe('#8a3b22'), 7); birne(0, y, 0, .06, .08)
            else: drehkoerper('lack', [(.13, y + .06), (.13, y + .12), (.03, y + .15)], 8, STAHL, 6); birne(0, y, 0, .07, .1, 8)
def laterne(k):
    H = k['h']; drehkoerper('lack', [(.16, 0), (.15, .28), (.075, .36), (.06, 3.18), (.09, 3.22), (.16, 3.28)], 8, DUNKEL, 7); drehkoerper('lampe_leuchtet', [(.10, 3.32), (.15, 3.40), (.16, 3.66), (.11, 3.74)], 8)
    for i in range(4): w = i * math.pi / 2 + .4; stab('lack', (.165 * math.cos(w), 3.28, .165 * math.sin(w)), (.14 * math.cos(w), 3.78, .14 * math.sin(w)), .012, DUNKEL, 4, 4)
    drehkoerper('lack', [(.25, 3.74), (.20, 3.80), (.05, 3.92), (.02, 3.98)], 8, DUNKEL, 7); drehkoerper('schnee', [(.245, 3.755), (.235, 3.84), (.13, 3.95), (.004, 4.0)], 8, dichte=12); drehkoerper('schnee', [(.52, -.03), (.34, .06), (.15, .17), (.05, .2)], 9, dichte=9)
    if k['x'] < -20 and k['z'] < 0:
        for i, n in enumerate(('weg1', 'weg2', 'weg3')): y = 2.62 - i * .23; O, U = ((-.02, y, .10), (1.0, 0, 0)); schild(n, O, U, (0, .2, 0), dichte=8); platte('lack', (.98, y, .095), (-1.0, 0, 0), (0, .2, 0), (.13, .12, .11), dichte=4)
    if abs(k['x']) < 9 and k['z'] < -15: schild('absturz', (-.36, 1.75, .19), (.72, 0, 0), (0, .48, 0), dichte=12); platte('lack', (.36, 1.75, .185), (-.72, 0, 0), (0, .48, 0), STAHL, dichte=4)

# ---------------------------------------------------------------- Halle mit Umlenkrad
def bodenflaeche(stoff, x0, x1, z0, z1, y, ton=(1, 1, 1), dichte=12, teil=2.4, quer=False):
    ins = insel((x1 - x0) * dichte, (z1 - z0) * dichte); m = STOFF[stoff]['m']; xs, zs = np.linspace(x0, x1, max(1, round((x1 - x0) / teil)) + 1), np.linspace(z0, z1, max(1, round((z1 - z0) / teil)) + 1); F, U, C, L = [], [], [], []
    for a, b in zip(xs[:-1], xs[1:]):
        for c, e in zip(zs[:-1], zs[1:]): q = ((a, e), (b, e), (b, c), (a, c)); F.append([(p, y, r) for p, r in q]); U.append([(r / m, p / m) if quer else (p / m, r / m) for p, r in q]); C.append([np.array(ton) * (.82 + .3 * float(rau2(p, r, .45, 17, 2))) for p, r in q]); L.append([((p - x0) / (x1 - x0), (r - z0) / (z1 - z0)) for p, r in q])
    gib(stoff, F, U, np.clip(C, 0, 1), None, L, ins)
def halle():
    Z.ab = 'mitte'; Z.dichte = 10; aussen = [(0, 1.05, 'beton', (.74, .74, .74), False), (1.05, 6.4, 'bretter', ALTHOLZ, True)]; innen = [(0, 1.3, 'beton', (.92, .92, .90), False), (1.3, 6.4, 'bretter', INNENHOLZ, True)]
    for w in WAND:
        if w['art'] != 'hallenwand': continue
        Z.ab = 'mitte'; wandbau(w, aussen, innen, ('lack', STAHL))
    for z, v in ((-7.2, 'n'), (-6.8, 's')): platte('bretter', (7, 5.2, z) if v == 'n' else (-7, 5.2, z), (-14, 0, 0) if v == 'n' else (14, 0, 0), (0, 1.2, 0), ALTHOLZ if v == 'n' else INNENHOLZ, uv=np.array([[5.2 / 2.4, 0], [5.2 / 2.4, 14 / 2.4], [6.4 / 2.4, 14 / 2.4], [6.4 / 2.4, 0]]), dichte=11)
    kasten('lack', (-7.0, 5.02, -7.24), (7.0, 5.24, -6.76), ROT, '', dichte=8); [kasten('lack', (s * 6.99 - .09, 0, -7.24), (s * 6.99 + .09, 5.02, -6.76), ROT, 'uo', dichte=8) for s in (-1, 1)]
    for s in (-1, 1):                                        # Sockelkante, Eckbretter
        kasten('beton', (min(s * 10.2, s * 10.26), .95, -7.26), (max(s * 10.2, s * 10.26), 1.08, 6.26), (.8, .8, .8), 'w' if s > 0 else 'e', dichte=6)
        for z in (-7.2, 6.2): a, b = sorted((s * 10.23, s * 10.05)); kasten('holz', (a, 1.08, z - .03 if z < 0 else z - .16), (b, 6.5, z + .16 if z < 0 else z + .03), BALKEN, 'uo', dichte=6)
        schild('streif', (s * 6.88, .5, -7.245), (-.0 if 0 else -.22, 0, 0), (0, 1.0, 0)) if 0 else None
    platte('bretter', (-9.8, 6.39, -6.8), (19.6, 0, 0), (0, 0, 12.6), (.80, .68, .56), dichte=6)
    Z.dichte = 8
    for z in (-6.2, -3.4, -.6, 2.2, 5.2):                       # Binder
        for y, h in ((5.66, .16), (6.28, .16)): balken('lack', (-9.8, y, z), (9.8, y, z), .14, STAHL, h)
        n = 14
        for i in range(n): a, b = -9.8 + 19.6 * i / n, -9.8 + 19.6 * (i + 1) / n; stab('lack', (a, 5.7 if i % 2 else 6.24, z), (b, 6.24 if i % 2 else 5.7, z), .035, STAHL, 4, 4)
        for s in (-1, 1): balken('lack', (s * 9.72, 1.3 if z in (-6.2,) else 2.85 if z > 1 else 3.2, z), (s * 9.72, 5.66, z), .14, STAHL)
    bodenflaeche('beton', -9.8, 9.8, -7.25, 6.25, .008, (.80, .80, .82), 13); [bodenflaeche('beton', *sorted((s * 9.8, s * 10.25)), -5.6, -2.9, .008, (.7, .7, .72), 12) for s in (-1, 1)]
    x, z = np.meshgrid(np.linspace(-6.8, 6.8, 19), np.linspace(-4.2, -7.9, 7)); y = .045 + .10 * (rau2(x, z, .5, 21, 3) - .62) - np.interp(z, [-7.9, -7.0, -4.2], [.03, .0, .11]) + .05 * np.abs(x / 7) ** 3; netz('schnee', np.stack([x, y, z], -1), dichte=11)
    with ort(0, 0, 0):                                       # Satteldach mit Giebeln
        satteldach(-8.9, 7.5, 11.1, 6.52, 9.0, .5, teile=9, saat=2)
        for z0, z1, d in ((-7.2, -7.0, 'n'), (6.0, 6.2, 's')): prisma('bretter', [(-10.2, 6.4), (10.2, 6.4), (10.2, 6.7), (0, 8.98), (-10.2, 6.7)], z0, z1, ALTHOLZ, d, stehend=True, dichte=9, ohne=(0, 1, 2, 3, 4))
        for x in (-7.4, -3.7, 0, 3.7, 7.4): y = 6.52 + (11.1 - abs(x)) / 11.1 * 2.48 - .14; balken('holz', (x, y, -8.8), (x, y, -7.1), .16, BALKEN, .22); balken('holz', (x, y, 6.1), (x, y, 7.4), .16, BALKEN, .22)
    leiste((4.5, 5.32, -7.2), (-1, 0, 0), (0, 1, 0), -.05, 9.05, -.05, 1.05, .05, 'lack', STAHL, dichte=5); schild('station', (4.5, 5.32, -7.256), (-9., 0, 0), (0, 1.0, 0), dichte=12)
    schild('uhr', (.62, 6.95, -7.21), (-1.24, 0, 0), (0, 1.24, 0), dichte=12)
    [schild('bahn', (x + 1.0, 3.6, -7.21), (-2.0, 0, 0), (0, .8, 0), dichte=10) for x in (-8.4, 8.4)]
    for x, n in ((-8.5, 'absturz'), (8.5, 'talfahrt')): schild(n, (x + .7, 1.7, -7.212), (-1.4, 0, 0), (0, .85, 0), dichte=12)
    schild('talfahrt', (1.95, 1.35, 6.212), (1.3, 0, 0), (0, .77, 0), dichte=12); schild('plan', (-4.35, 1.2, 6.212), (2.2, 0, 0), (0, 1.4, 0), dichte=12); schild('bahn', (-1.2, 3.2, 6.212), (2.4, 0, 0), (0, .96, 0), dichte=9)
    for s in (-1, 1): fenster((s * 6.1 - .8, 3.6, 6.2), (1.6, 0, 0), (0, 1.3, 0), 'werk', (2, 1), BALKEN)
    for s in (-1, 1):                                        # Außenseiten: leuchtende Oberlichter, Pistenplan, Schilder
        for z in (-1.4, 1.2): O, U = ((10.2, 3.5, z + .8), (0, 0, -1.6)) if s > 0 else ((-10.2, 3.5, z - .8), (0, 0, 1.6)); fenster(O, U, (0, 1.5, 0), 'werk', (2, 1), BALKEN)
        O, U = ((10.212, 1.25, 1.6), (0, 0, -2.3)) if s > 0 else ((-10.212, 1.25, -.7), (0, 0, 2.3)); schild('plan', O, U, (0, 1.45, 0), dichte=12)
        O, U = ((10.212, 2.95, -3.5), (0, 0, -1.5)) if s > 0 else ((-10.212, 2.95, -5.0), (0, 0, 1.5)); schild('bahn', O, U, (0, .6, 0), dichte=8)
    [schild('plakat', (x, 1.25, 5.788), (-.85, 0, 0), (0, 1.19, 0), dichte=10) for x in (9.4,)]; [schild('plakat', (-9.788, 1.4, z), (0, 0, -.85) if 0 else (0, 0, -.85), (0, 1.19, 0), dichte=10) for z in ()]
    # Galerie
    Z.dichte = 9; platte('stahl', (-9.8, 2.8, 5.8), (19.6, 0, 0), (0, 0, -2.8), (.72, .74, .76), dichte=12); platte('blech', (-9.8, 2.6, 3.0), (19.6, 0, 0), (0, 0, 2.8), (.62, .64, .66), dichte=8); kasten('lack', (-9.8, 2.58, 2.95), (9.8, 2.83, 3.02), ROT, 's', dichte=8)
    for x in np.arange(-9.0, 9.1, 1.5): kasten('lack', (x - .05, 2.46, 3.02), (x + .05, 2.6, 5.8), STAHL, 'ons', dichte=4)
    for s in (-1, 1): bodenflaeche('stahl', *sorted((s * 9.8, s * 10.22)), 3.4, 5.5, 2.802, (.7, .72, .74), 10)
def bruestung(k, f, stoff='lack', griff=STAHL, schnee=True):
    """Geschlossenes Geländer aus Blechfeldern mit Handlauf."""
    q = k['t'] > k['b']; L, H = max(k['b'], k['t']) / 2, k['h']
    with ort(dreh=math.pi / 2 if q else 0):
        n = max(1, round(2 * L / 1.5)); d = 2 * L / n
        for i in range(n + 1): x = -L + i * d; kasten('lack', (max(-L, x - .03), 0, -.045), (min(L, x + .03), H - .04, .045), griff, 'uo', dichte=5)
        for v in (1, -1): welle(stoff, (-L, .08, .025) if v > 0 else (L, .08, -.025), (2 * L * v, 0, 0), (0, H - .2, 0), max(4, round(2 * L / .22)), .03, lambda s, u: (s * 2 * L / 2.2, -u * .4), f, 9, licht=1) if stoff == 'lack' else None
        kasten('lack', (-L, H - .06, -.05), (L, H, .05), griff, '', dichte=6); kasten('lack', (-L, .03, -.04), (L, .09, .04), griff, '', dichte=5)
        if schnee: haube(2 * L, .13, H - .005, .075, r=.05)
def drehkoerper_an(o, prof, f):
    with ort(*o): drehkoerper('lack', prof, 10, f, 6)
def schraube(p, n, r=.032, h=.022, f=(.20, .20, .20)): p, n = v3(*p), v3(*n); rohr('lack', p, p + n / np.linalg.norm(n) * h, r, 6, f, deckel=True, dichte=4)
RADROT, GUSS, BLANK = farbe('#6f2a22'), (.10, .105, .10), (.34, .33, .31)
def umlenkrad():
    """Rad aus Stahlprofilen mit Futter und Laschen, geschraubter Nabe, Getriebe mit Motor, Kupplung und Rohren."""
    Z.ab = 'mitte'; Z.dichte = 10
    with ort(0, 0, -.6):
        n = 48; w = np.arange(n + 1) * math.tau / n
        def kranz(f, prof, **o): r, y = np.array(prof).T; netz('lack', np.stack([r[:, None] * np.cos(w), np.repeat(y[:, None], n + 1, 1), -r[:, None] * np.sin(w)], -1), f, N=None, **o)
        dunkler = lambda f, v: tuple(c * v for c in f)
        kranz(RADROT, [(2.94, 3.74), (3.06, 3.74), (3.085, 3.765), (3.085, 3.80), (3.0, 3.84)], dichte=9); kranz((.045, .045, .05), [(3.0, 3.84), (2.96, 3.865), (2.945, 3.90), (2.96, 3.935), (3.0, 3.96)], dichte=6); kranz(RADROT, [(3.0, 3.96), (3.085, 4.0), (3.085, 4.035), (3.06, 4.06), (2.94, 4.06)], dichte=9)
        kranz(dunkler(RADROT, .8), [(2.94, 4.06), (2.70, 4.06), (2.70, 4.035), (2.88, 4.035), (2.88, 3.765), (2.70, 3.765), (2.70, 3.74), (2.94, 3.74)], dichte=9)      # innen offenes U-Profil
        kranz(dunkler(RADROT, .75), [(1.66, 3.80), (1.66, 3.98), (1.60, 3.98), (1.60, 3.80), (1.66, 3.80)], dichte=6)
        for i in range(6):
            with ort(dreh=i * math.pi / 3):
                k2 = dunkler(RADROT, .72); prisma('lack', [(.5, 3.74), (2.88, 3.80), (2.88, 4.0), (.5, 4.05)], -.02, .02, k2, 'sn')
                for y0, y1 in ((4.035, 3.985), (3.72, 3.785)): prisma('lack', [(.46, y0), (2.80, y1), (2.80, y1 + .03), (.46, y0 + .03)], -.12, .12, RADROT, 'sn', dichte=9)
                for x in (1.05, 2.15): kasten('lack', (x - .012, 3.79, -.11), (x + .012, 4.0, .11), k2, 'ou', dichte=4)
                for v, y in ((1, 4.074), (-1, 3.728)):                     # Knotenbleche am Kranz mit Schrauben
                    q = [(2.42, .12), (2.72, .42), (2.93, .42), (2.93, -.42), (2.72, -.42), (2.42, -.12)][::v]
                    for t in ((0, 1, 2, 3), (0, 3, 4, 5)): e = [q[m] for m in t]; gib('lack', [[(a, y, b) for a, b in e]], [[(a / 2.2, b / 2.2) for a, b in e]], dunkler(RADROT, .9), None, [[((a - 2.42) / .51, (b + .42) / .84) for a, b in e]], insel(6, 9))
                    for a, b in ((2.84, -.33), (2.84, .33), (2.62, 0)): schraube((a, y, b), (0, v, 0), f=BLANK)
        drehkoerper('lack', [(.36, 3.5), (.62, 3.52), (.62, 3.70), (.50, 3.72), (.50, 4.10), (.62, 4.12), (.62, 4.18), (.42, 4.20), (.40, 4.34), (.30, 4.40), (.02, 4.42)], 24, GUSS, 9)
        for i in range(12): a = (i + .5) * math.tau / 12; schraube((.54 * math.cos(a), 4.178, .54 * math.sin(a)), (0, 1, 0), .035, .03, BLANK); schraube((.55 * math.cos(a), 3.52, .55 * math.sin(a)), (0, -1, 0), .035, .03, BLANK)
        drehkoerper('beton', [(.45, 1.1), (.45, 1.42)], 16, (.62, .62, .60)); drehkoerper('lack', [(.45, 1.42), (.45, 1.50), (.30, 1.52), (.285, 1.60), (.285, 3.18), (.30, 3.24), (.43, 3.26), (.43, 3.5)], 20, dunkler(GELB, .62), 9)
        for i in range(8):
            a = i * math.tau / 8; schraube((.385 * math.cos(a), 1.505, .385 * math.sin(a)), (0, 1, 0), .03, .03, BLANK)
            if i % 2 == 0:
                with ort(dreh=a + math.pi / 8): prisma('lack', [(.27, 1.51), (.42, 1.51), (.27, 1.95)], -.015, .015, dunkler(GELB, .5), 'sn', dichte=5); prisma('lack', [(.27, 3.25), (.27, 2.9), (.41, 3.25)], -.015, .015, dunkler(GELB, .5), 'sn', dichte=5)
        for y in (2.0, 2.9): rohr('lack', (0, y - .05, 0), (0, y + .05, 0), .30, 20, GUSS, dichte=6)
        # Antrieb auf Betonsockel und Stahlrahmen
        kasten('beton', (-1.15, 0, -1.7), (1.15, .36, 1.7), (.66, .66, .64), 'u', dichte=12); g1, g2 = (dunkler(farbe('#3a5a4c'), v) for v in (.9, .62))
        for x in (-.80, .80): kasten('lack', (x - .09, .36, -1.62), (x + .09, .46, 1.62), GUSS, 'u', dichte=6); [schraube((x, .46, z), (0, 1, 0), .035, .03, BLANK) for z in (-1.52, .5, 1.5)]
        prisma('lack', [(-.86, .46), (.86, .46), (.90, .54), (.90, .74), (-.90, .74), (-.90, .54)], -1.45, .12, g1, 'sn', dichte=11); prisma('lack', [(-.90, .81), (.90, .81), (.90, .92), (.74, 1.06), (-.74, 1.06), (-.90, .92)], -1.45, .12, g1, 'sn', dichte=11); kasten('lack', (-.97, .74, -1.52), (.97, .81, .19), g2, '', dichte=8)
        for s in (-1, 1):
            for z in np.arange(-1.36, .1, .28): schraube((s * .935, .81, z), (0, 1, 0), .026, .025, BLANK)
            for z in (-1.12, -.66, -.2): prisma('lack', [(s * .90, .48), (s * .965, .48), (s * .965, .74), (s * .90, .74)][::s], z - .02, z + .02, g2, 'sn', dichte=5)
        for z in (-1.0, -.2): drehkoerper_an((.52, 1.06, z), [(.11, 0), (.11, .03), (.05, .04), (.05, .12), (.004, .13)], GUSS)
        kasten('lack', (-.72, 1.058, -1.15), (-.5, 1.085, -.45), g2, 'u', dichte=8)
        rohr('lack', (0, .78, .12), (0, .78, .20), .30, 18, GUSS, deckel=True); rohr('lack', (0, .78, .20), (0, .78, .46), .20, 16, dunkler(GELB, .7), dichte=8)      # Kupplung unter gelbem Schutz
        m1, m2 = (.075, .10, .135), (.05, .065, .09); rohr('lack', (0, .78, .54), (0, .78, .46), .345, 18, m2, deckel=True); rohr('lack', (0, .78, .54), (0, .78, 1.36), .285, 18, m1); rohr('lack', (0, .78, 1.30), (0, .78, 1.44), .335, 18, m2, r2=.30, deckel=True)
        for i in range(18):                                    # Kühlrippen längs
            a = (i + .5) * math.tau / 18; c, d = math.cos(a), math.sin(a)
            if d < -.8: continue
            u = v3(-d, c, 0) * .010; q0, q1 = v3(c, d, 0) * .28, v3(c, d, 0) * .335; o = v3(0, .78, 1.30); l = (0, 0, -.76)
            platte('lack', o + q1 - u, u * 2, l, m1, dichte=4); platte('lack', o + q0 - u, q1 - q0, l, m2, dichte=3); platte('lack', o + q1 + u, q0 - q1, l, m2, dichte=3)
        kasten('lack', (-.16, 1.09, .72), (.16, 1.24, 1.06), m1, 'u', dichte=8); kasten('lack', (-.34, .46, .62), (.34, .52, 1.26), GUSS, 'u', dichte=6)
        for a, b in (((.16, 1.16, .9), (.52, 1.16, .9)), ((.52, 1.16, .9), (.98, .62, .9)), ((.98, .62, .9), (.98, .06, .9))): stab('lack', a, b, .025, (.05, .05, .055), 7, 5)
        for s in (-1, 1): O, U = ((-1.15 - .004, .10, -1.7), (0, 0, 3.4)) if s < 0 else ((1.154, .10, 1.7), (0, 0, -3.4)); schild('streif', O, U, (0, .2, 0), dichte=5)
        schild('streif', (1.15, .10, -1.704), (-2.3, 0, 0), (0, .2, 0), dichte=5); schild('streif', (-1.15, .10, 1.704), (2.3, 0, 0), (0, .2, 0), dichte=5)
        w = np.linspace(math.pi, math.tau, 17); [rohr('lack', (3.0 * math.cos(a), 3.9, -3.0 * math.sin(a)), (3.0 * math.cos(b), 3.9, -3.0 * math.sin(b)), .03, 5, DUNKEL, dichte=4) for a, b in zip(w[:-1], w[1:])]
    for x in (-3, 3):
        for a, b in zip(SEIL[:-1], SEIL[1:]): rohr('lack', (x, *a), (x, *b), .03, 5, DUNKEL, dichte=2)
        kasten('lack', (x - .08, 4.22, -7.3), (x + .08, 4.36, -4.4), STAHL, dichte=6); [balken('lack', (x, 4.3, z), (x, 5.1, -7.0), .08, STAHL) for z in (-7.05, -5.2)]
        for z in (-4.6, -5.0, -5.4): rohr('lack', (x - .05, 4.06 + max(0, -4.9 - z) * .3, z), (x + .05, 4.06 + max(0, -4.9 - z) * .3, z), .13, 12, GELB, deckel=True); rohr('lack', (x + .05, 4.06 + max(0, -4.9 - z) * .3, z), (x - .05, 4.06 + max(0, -4.9 - z) * .3, z), .13, 12, GELB, deckel=True)
SEIL = [(3.9, -.6), (3.9, -4.9), (8.05, -17.3)]
def seil_y(z): return float(np.interp(-z, [.6, 4.9, 17.3], [3.9, 3.9, 8.05]))

# ---------------------------------------------------------------- Kabinen und Stützen
def kabine(g, i, fern=False):
    """4.4 lang, 2.5 breit, beidseits Türöffnung; Maße wie die Körper in der Karte."""
    f = dict(rot=ROT, gelb=GELB, blau=BLAU)[g['farbe']]; L, B, H, S_, T = 2.2, 1.25, 2.75, 1.02, 1.0; du = tuple(c * .55 for c in f); Z.ab = 'west' if g['x'] < -11 else 'ost' if g['x'] > 11 else 'mitte'; Z.dichte = 12; offen = g.get('offen'); grau_ = (.30, .32, .33)
    with ort(g['x'], g['y'], g['z'], g['dreh']):
        platte('stahl', (-L + .1, .122, B - .1), (2 * L - .2, 0, 0), (0, 0, -2 * B + .2), (.55, .57, .6)); kasten('lack', (-L, .02, -B), (L, .12, B), DUNKEL, '', dichte=6)
        def feld_(x0, x1, v):                                # Brüstung unten: gewölbt, mit Streifen
            for in_ in (0, 1):
                y = [.12, .2, .5, .84, S_]; a = [B - .05, B, B + .015, B, B - .015]; a = a if not in_ else [B - .12] * 5; P = np.array([[(x, yy, v * q) for x in (x0, x1)] for yy, q in zip(y, a)]); netz('lack', P, f if not in_ else CREME, wende=(v < 0) != bool(in_), dichte=10)
        for v in (1, -1):
            for x0, x1 in (((-L + .02, -T), (T, L - .02)) if offen else ((-L + .02, L - .02),)): feld_(x0, x1, v); z0, z1 = sorted((v * (B - .13), v * (B + .02))); kasten('lack', (x0, S_ - .03, z0), (x1, S_ + .03, z1), grau_, 'u', dichte=6); z0, z1 = sorted((v * (B + .012), v * (B + .022))); kasten('lack', (x0, .62, z0), (x1, .72, z1), CREME, 'n' if v > 0 else 's', dichte=6)
            for u in (1, -1):
                z0, z1 = sorted((v * (B - .12), v * B)); a, b = sorted((u * T, u * (T + .14))); kasten('lack', (a, .12, z0), (b, H - .28, z1), CREME, 'uo', dichte=7)
                a, b = sorted((u * L, u * (L - .2))); z0, z1 = sorted((v * B, v * (B - .2))); kasten('lack', (a, S_, z0), (b, H - .28, z1), CREME, 'uo', dichte=7)
            z0, z1 = sorted((v * (B - .12), v * (B + .01))); kasten('lack', (-L, H - .42, z0), (L, H - .26, z1), f, 'o', dichte=8)
            nz = v * (B + .024); x = -1.62; U = .36 * v; schild(f'nr{i}', (x - U / 2, .34, nz), (U, 0, 0), (0, .36, 0), dichte=14); schild('bahn', (1.6 - v * .5, .36, nz), (1.0 * v, 0, 0), (0, .4, 0), dichte=12)
            if offen: kasten('lack', (-T - 0, .12, min(v * (B - .1), v * B)), (T, .15, max(v * (B - .1), v * B)), (.45, .45, .44), 'u', dichte=6)
        for u in (1, -1):                                    # Stirnseiten
            for in_ in (0, 1): y = [.12, .2, .5, .84, S_]; a = [L - .05, L, L + .015, L, L - .015] if not in_ else [L - .12] * 5; P = np.array([[(u * q, yy, z) for z in (-B + .02, B - .02)] for yy, q in zip(y, a)]); netz('lack', P, f if not in_ else CREME, wende=(u > 0) != bool(in_), dichte=10)
            a, b = sorted((u * (L - .13), u * (L + .02))); kasten('lack', (a, S_ - .03, -B), (b, S_ + .03, B), grau_, 'u', dichte=6); a, b = sorted((u * (L - .12), u * (L + .01))); kasten('lack', (a, H - .42, -B), (b, H - .26, B), f, 'o', dichte=8)
            a, b = sorted((u * (L + .012), u * (L + .022))); kasten('lack', (a, .62, -B), (b, .72, B), CREME, 'w' if u > 0 else 'e', dichte=6)
            a, b = sorted((u * (L + .02), u * (L + .10))); [kasten('lack', (a, .2, z - .25), (b, .34, z + .25), DUNKEL, '', dichte=6) for z in (-.7, .7)]
        if offen: [kasten('lack', (min(u * (L - .12), u * (L - .5)), .5, -B + .14), (max(u * (L - .12), u * (L - .5)), .56, B - .14), (.36, .22, .12), 'e' if u > 0 else 'w', dichte=8) for u in (1, -1)]
        else:                                                # die ferne Kabine hat Scheiben
            for v in (1, -1): platte('scheibe_glas', (-v * L, S_, v * (B - .04)), (v * 2 * L, 0, 0), (0, H - .3 - S_, 0), uv=(0, 0, 1, 1), dichte=3); platte('scheibe_glas', (v * (L - .04), S_, v * B), (0, 0, -v * 2 * B), (0, H - .3 - S_, 0), uv=(0, 0, 1, 1), dichte=3)
        platte('lack', (-L + .1, H - .28, -B + .1), (2 * L - .2, 0, 0), (0, 0, 2 * B - .2), CREME, dichte=11); y = [(0, .0), (.02, .1), (.14, .2), (.45, .27), (.9, .30)]
        for v in (1, -1): netz('lack', np.array([[(x, H - .28 + h, v * (B + .03 - r)) for x in (-L - .02, L + .02)] for r, h in y]), CREME, wende=v < 0, dichte=8)
        for u in (1, -1): prisma_ende(u * (L + .02), [(B + .03 - r, H - .28 + h) for r, h in y], u, CREME)
        platte('lack', (-L, H + .02, .35), (2 * L, 0, 0), (0, 0, -.7), CREME, dichte=5); kissen((-L + .05, H - .06, B - .1), (2 * L - .1, 0, 0), (0, 0, -2 * B + .2), .30, .45, teile=(3, 2), saat=i, dichte=7)
        if g['z'] < 0 and g['x'] in (-3, 3): ys = seil_y(g['z']) - g['y']; gehaenge(H, ys)
        else:                                                # abgestellt: auf Kufen, Gehänge abgenommen
            for v in (1, -1): kasten('holz', (-1.7, -.0, v * .8 - .09), (1.7, .03, v * .8 + .09), BALKEN, dichte=4)
            gehaenge(H, H + .75, kurz=True)
def prisma_ende(x, prof, u, f):
    p = [(z, y) for z, y in prof] + [(-z, y) for z, y in prof[::-1]]; P = [(x, y, z) for z, y in p]; T = [(0, i, i + 1) for i in range(1, len(P) - 1)]; T = [t[::-1] for t in T] if u > 0 else T; q = lambda t: [((P[i][2] + 1.3) / 2.6, 1 - (P[i][1] - 2.4) / .4) for i in t]; ins = insel(26, 6)
    w = np.cross(v3(*P[T[0][1]]) - v3(*P[T[0][0]]), v3(*P[T[0][2]]) - v3(*P[T[0][0]])); T = T if w[0] * u > 0 else [t[::-1] for t in T]; gib('lack', [[P[i] for i in t] for t in T], [[(P[i][2] / 2.2, P[i][1] / 2.2) for i in t] for t in T], f, L=[q(t) for t in T], ins=ins)
def gehaenge(H, ys, kurz=False):
    for s in (-1, 1): balken('lack', (s * .75, H - .1, 0), (s * .12, min(ys, H + .8), 0), .09, STAHL)
    kasten('lack', (-.8, H - .1, -.14), (.8, H - .0, .14), STAHL, dichte=5)
    if not kurz: balken('lack', (0, H + .55, 0), (0, ys + .05, 0), .11, STAHL); kasten('lack', (-.55, ys + .02, -.07), (.55, ys + .16, .07), GELB, dichte=6); [rohr('lack', (x, ys + .1, -.12), (x, ys + .1, .12), .1, 10, DUNKEL, deckel=True, dichte=6) for x in (-.42, -.15, .15, .42)]
def stuetze():
    """Gittermast am Abgrund; unter 2.4 m bleiben nur die Beine, dort läuft man hindurch."""
    Z.ab = 'mitte'; Z.dichte = 9; f = (.30, .36, .34); E = [(-1.7, -18.9), (1.7, -18.9), (1.7, -15.7), (-1.7, -15.7)]
    for x, z in E:
        kasten('beton', (x - .4, -.05, z - .4), (x + .4, .6, z + .4), (.75, .75, .75), 'u'); haube(.8, .8, .6, .11, x, z, .2)
        with ort(x, 0, z): kasten('lack', (-.17, .6, -.17), (.17, 9.05, .17), f, 'u', dichte=8); kasten('lack', (-.26, .6, -.26), (.26, .66, .26), STAHL, 'u', dichte=6)
    for i in range(4):
        (a, b), (c, d) = E[i], E[(i + 1) % 4]
        for y0, y1 in ((2.5, 4.6), (4.6, 6.7), (6.7, 8.8)): stab('lack', (a, y0, b), (c, y1, d), .05, f, 5); stab('lack', (c, y0, d), (a, y1, b), .05, f, 5); balken('lack', (a, y0, b), (c, y0, d), .10, f)
        balken('lack', (a, 8.98, b), (c, 8.98, d), .16, f); haube(abs(c - a) + .3 if abs(c - a) > 1 else .3, abs(d - b) + .3 if abs(d - b) > 1 else .3, 9.05, .1, (a + c) / 2, (b + d) / 2, .12)
    for z in (-18.0, -16.6): balken('lack', (-4.0, 7.35, z), (4.0, 7.35, z), .22, f, .36, True)
    kasten('lack', (-4.0, 7.5, -18.1), (4.0, 7.56, -16.5), f, dichte=5); haube(7.6, 1.3, 7.56, .16, 0, -17.3, .25)
    for x in (-3, 3):
        s = .337; balken('lack', (x, 7.26, -15.95), (x, 7.72, -17.3), .1, STAHL, .2); balken('lack', (x, 7.72, -17.3), (x, 7.1, -18.65), .1, STAHL, .2); [balken('lack', (x, 7.5, z), (x, 7.85, z), .1, STAHL) for z in (-16.7, -17.9)]
        for i in range(6): z = -16.1 - i * .48; y = 8.05 + min(0, (-17.3 - z)) * s - .16 - max(0, -17.3 - z) * .5; rohr('lack', (x - .06, y, z), (x + .06, y, z), .15, 12, GELB, deckel=True); rohr('lack', (x + .06, y, z), (x - .06, y, z), .15, 12, GELB, deckel=True)
    stab('lack', (0, 9.0, -17.3), (0, 10.4, -17.3), .03, STAHL); birne(0, 10.4, -17.3, .09)
def talwaerts():
    """Seile, zweite und dritte Stütze, Kabinen auf dem Weg ins Tal."""
    Z.ab = 'alle'; f = (.10, .12, .13); P = [(8.05, -17.3), (None, -92.), (None, -185.)]; hoehen = [8.05, float(hang(np.array(0.), np.array(-92.), np.array(70.5), np.array(0.), np.array(-1.))) + 17, float(hang(np.array(0.), np.array(-185.), np.array(163.5), np.array(0.), np.array(-1.))) + 17]; z = [-17.3, -92, -185, -520]; hoehen.append(hoehen[-1] - 235)
    def y(t): i = int(np.searchsorted([-v for v in z], -t)) ; i = min(max(i, 1), 3); u = (t - z[i - 1]) / (z[i] - z[i - 1]); return hoehen[i - 1] * (1 - u) + hoehen[i] * u - 4 * u * (1 - u) * (1.6, 2.4, 14)[i - 1]
    for x in (-3, 3): p = np.r_[np.linspace(-17.3, -92, 9), np.linspace(-92, -185, 7)[1:], np.linspace(-185, -520, 8)[1:]]; [rohr('lack_fern', (x, y(a), a), (x, y(b), b), .035 if a > -90 else .06, 4, (.02, .022, .026)) for a, b in zip(p[:-1], p[1:])]
    for i in (1, 2):
        Y, zz = hoehen[i], z[i]
        for sx in (-1, 1):
            for sz in (-1, 1): balken('lack_fern', (sx * 1.9, Y - 20, zz + sz * 1.9), (sx * .8, Y + .6, zz + sz * .8), .3, f)
        for k in range(5): q0, q1 = 1.9 - 1.1 * k / 5, 1.9 - 1.1 * (k + 1) / 5; a, b = Y - 20 + k * 4.1, Y - 20 + (k + 1) * 4.1; [balken('lack_fern', (s * q0, a, zz + v * q0), (-s * q1, b, zz + v * q1), .13, f) for s in (-1, 1) for v in (-1, 1)]
        balken('lack_fern', (-4, Y - .5, zz), (4, Y - .5, zz), .4, f, .6, True); birne(0, Y + 1.2, zz, .22)
    for x, t, c in ((3, -46., ROT), (-3, -74., GELB), (3, -132., BLAU), (-3, -205., ROT), (3, -290, GELB)):
        Y = y(t) - 4.2; c = tuple(v * .5 for v in c); kasten('lack_fern', (x - 1.25, Y, t - 2.2), (x + 1.25, Y + 1.0, t + 2.2), c); kasten('lack_fern', (x - 1.25, Y + 2.2, t - 2.2), (x + 1.25, Y + 2.7, t + 2.2), c); kasten('fenster_leuchtet', (x - 1.15, Y + 1.0, t - 2.1), (x + 1.15, Y + 2.2, t + 2.1), None, 'ou', FENSTER['werk'], 1); kasten('lack_fern', (x - 1.1, Y + 2.7, t - 2.0), (x + 1.1, Y + 2.9, t + 2.0), (.55, .62, .75)); balken('lack_fern', (x, Y + 2.8, t), (x, Y + 4.2, t), .14, f)
        for v in (-1, 1): [kasten('lack_fern', (x + v * 1.2 - .06, Y + 1, t + q - .06), (x + v * 1.2 + .06, Y + 2.2, t + q + .06), c) for q in (-2.14, -.7, .7, 2.14)]

# ---------------------------------------------------------------- Gasthaus, Garage, Hütte
PUTZ = (.94, .91, .84)
def gasthaus():
    Z.ab = 'west'; Z.dichte = 10; H = 5.6; x = -19.6
    aussen = [(0, .5, 'beton', (.50, .49, .47), False), (.5, 2.7, 'putz', PUTZ, False), (2.7, H, 'block', (.95, .84, .72), False)]; innen = [(0, 1.05, 'bretter', INNENHOLZ, True), (1.05, H, 'putz', (1., .93, .80), False)]
    for w in WAND:
        if w['art'] == 'hauswand': wandbau(w, aussen, innen, ('holz', HELLHOLZ), 12)
    for z0, z1, d in ((7.8, 8.0, 'n'), (18.0, 18.2, 's')): prisma('block', [(x - 6.2, H), (x + 6.2, H), (x + 6.2, 5.62), (x, 8.08), (x - 6.2, 5.62)], z0, z1, (.95, .84, .72), d, ohne=(0, 1, 2, 3, 4), dichte=10)
    satteldach(5.0, 19.4, 7.5, 5.1, 8.1, .55, 'bretter', HELLHOLZ, x=x, teile=8, saat=5)
    for a in (-25.8, -13.4):                                 # Eckbretter am Putz
        for z in (7.8, 18.2): q, t = (.03 if a > -20 else -.03), (.03 if z > 10 else -.03); kasten('holz', (min(a + q, a - q * 8), .5, min(z + t, z - t * 8)), (max(a + q, a - q * 8), 2.72, max(z + t, z - t * 8)), BALKEN, 'uo', dichte=8)
    for u in (-6.9, -3.5, 0, 3.5, 6.9): y = 5.1 + (7.5 - abs(u)) * .4 - .13; balken('holz', (x + u, y, 5.05), (x + u, y, 7.85), .18, BALKEN, .24)
    for u in (-6.0, 6.0): balken('holz', (x + u, 4.2, 7.7), (x + u, 5.35, 5.7), .14, BALKEN, .18)
    # Obergeschoss: helle Fenster, Balkontür
    for u in (-4.5, 4.5): fenster((x + u + .6, 3.65, 7.8), (-1.2, 0, 0), (0, 1.2, 0), 'vorhang' if u > 0 else 'stube', laeden=LADEN)
    fenster((x + .55, 2.95, 7.8), (-1.1, 0, 0), (0, 1.95, 0), 'stube', (1, 2), HELLHOLZ, sims=False); fenster((x + .5, 5.95, 7.8), (-1., 0, 0), (0, .95, 0), 'vorhang', laeden=LADEN)
    schild('tafel', (-17.4, 1.15, 7.788), (-.82, 0, 0), (0, 1.07, 0), dichte=12)
    for z in (10.2, 15.0): fenster((-13.4, 3.6, z + .6), (0, 0, -1.2), (0, 1.2, 0), 'vorhang', laeden=LADEN)
    for z in (9.6, 14.6): fenster((-25.8, 3.6, z - .6), (0, 0, 1.2), (0, 1.2, 0), 'stube', laeden=LADEN)
    for u in (-3.6, 0, 3.6): fenster((x + u - .55, 3.6, 18.2), (1.1, 0, 0), (0, 1.1, 0), 'vorhang', laeden=LADEN)
    fenster((x + 2.6, 1.1, 18.2), (1.3, 0, 0), (0, 1.1, 0), 'stube', laeden=LADEN)
    for a, b, c, d in (((-24.6 + .0, 1.02), 'z', 8, -1), ):   # Läden an den offenen Fenstern
        for x0, x1 in ((-25.3, -24.55), (-22.05, -21.3)): leiste((x1, .98, 7.8), (-1, 0, 0), (0, 1, 0), 0, x1 - x0, 0, 1.2, .04, 'lack', LADEN)
    for z0, z1 in ((8.75, 9.45), (11.95, 12.65)): leiste((-13.4, .98, z1), (0, 0, -1), (0, 1, 0), 0, z1 - z0, 0, 1.2, .04, 'lack', LADEN)
    schild('plakat', (-13.388, 1.2, 17.6), (0, 0, -.85), (0, 1.19, 0), dichte=10)
    # Stube
    bodenflaeche('dielen', -25.4, -13.8, 8.2, 17.8, .008, (.95, .90, .84), 14); [bodenflaeche('dielen', *q, .008, (.8, .76, .7), 10) for q in ((-20.9, -18.4, 7.8, 8.25), (-13.85, -13.4, 13.6, 16.2), (-25.8, -25.35, 10.2, 12.6))]
    platte('bretter', (-25.4, 2.745, 8.2), (11.6, 0, 0), (0, 0, 9.6), (1., .84, .66), dichte=8)
    for z in np.arange(8.9, 17.8, 1.48): kasten('holz', (-25.4, 2.56, z - .09), (-13.8, 2.75, z + .09), BALKEN, 'oew', dichte=7)
    kasten('holz', (-19.7, 2.44, 8.2), (-19.5, 2.62, 17.8), BALKEN, 'ons', dichte=7)
    for z in (9.4, 13.0): schild('plakat', (-25.388, 1.35, z + .4) if 0 else (-25.388, 1.35, z + .4), (0, 0, -.8), (0, 1.0, 0), dichte=8)
    schild('plan', (-17.5, 1.2, 17.788), (-2.1, 0, 0), (0, 1.33, 0), dichte=10); schild('uhr', (-13.812, 1.75, 12.4), (0, 0, .6), (0, .6, 0), dichte=8)
    ding('geweih', .95, .85, .55, (.95, .9, .82), -19.4, 1.62, 17.55, math.pi)
def ofen(k):
    X, H, T = k['b'] / 2, k['h'], k['t'] / 2; Z.dichte = 13; q = (.10, .22, .165)
    kasten('beton', (-X, 0, -T), (X, .28, T), (.62, .58, .52), 'u'); kasten('lack', (-X + .1, .28, -T + .1), (X - .1, 1.55, T - .1), q, 'uo'); kasten('beton', (-X, 1.5, -T), (X, 1.62, T), (.7, .66, .58), ''); kasten('lack', (-X + .28, 1.62, -T + .28), (X - .28, H - .08, T - .28), q, 'uo'); kasten('beton', (-X + .2, H - .1, -T + .2), (X - .2, H, T - .2), (.7, .66, .58), ''); kasten('lack', (-.2, H, -.2), (.2, 2.75, .2), DUNKEL, 'uo')
    z = ZEICHEN['kacheln']; u, v = lambda a: z[0] + (z[2] - z[0]) * a, lambda a: z[1] + (z[3] - z[1]) * a
    for w in range(4):
        with ort(dreh=w * math.pi / 2): platte('schrift', (-X + .1, .28, T - .096), (2 * X - .2, 0, 0), (0, 1.22, 0), (1, 1, 1), (u(0), v(0), u(1), v(.625))); platte('schrift', (-X + .28, 1.62, T - .276), (2 * X - .56, 0, 0), (0, .5, 0), (1, 1, 1), (u(0), v(.625), u(.667), v(.875)))
    kasten('lack', (X - .1, .42, -.34), (X - .02, 1.02, .34), DUNKEL, 'w'); platte('fenster_leuchtet', (X - .015, .5, .26), (0, 0, -.52), (0, .44, 0), (1, 1, 1), FENSTER['glut']); LAMPEN.append(dict(art='flaeche', ort=tuple((Z.M @ [X + .05, .72, 0, 1])[:3]), watt=26, farbe=(1., .36, .08), masse=(.5, .4), ziel=(1, 0, 0)))
def theke(k):
    X, H, T = k['b'] / 2, k['h'], k['t'] / 2; Z.dichte = 13; kasten('bretter', (-X + .05, 0, -T + .06), (X - .05, H - .06, T - .05), (.86, .68, .5), 'uo'); kasten('holz', (-X, H - .06, -T), (X, H, T), HELLHOLZ, '')
    for i in range(6): x = -X + .06 + i * (2 * X - .24) / 5; kasten('holz', (x, .08, -T + .03), (x + .12, H - .06, -T + .06), BALKEN, 's', dichte=8)
    rohr('lack', (-X, .18, -T - .06), (X, .18, -T - .06), .022, 6, GELB)
    for i, x in enumerate((-1.5, -1.38, -1.2, .4, .55, 1.7)): drehkoerper('scheibe_glas', [(.03, H), (.042, H + .13)], 8, dichte=8); rohr('lack', (x, H, .05 * (i % 3)), (x, H + .11, .05 * (i % 3)), .034, 8, (.55, .33, .08) if i % 2 else (.7, .68, .6), .04, True)
    drehkoerper('lack', [(.05, H), (.05, H + .3), (.03, H + .34)], 10, GELB); ding('bierfass', .42, .5, .42, (1, 1, 1), 1.1, H, 0, .4)
def regal(k):
    X, H, T = k['b'] / 2, k['h'], k['t'] / 2; Z.dichte = 12; kasten('holz', (-X, 0, -T), (X, H, T), BALKEN, 'us'); schild('flaschen', (X - .06, .24, -T - .012), (-2 * X + .12, 0, 0), (0, H - .32, 0), dichte=13)
def tisch(k): ding('tisch', k['b'], k['h'], k['t'], (1., .92, .82)); rohr('lack', (.2, k['h'], .1), (.2, k['h'] + .12, .1), .035, 8, (.6, .36, .1), deckel=True); rohr('lack', (-.3, k['h'], -.12), (-.3, k['h'] + .05, -.12), .11, 12, CREME, .13, True)
def bank(k):
    q = k['t'] > k['b']; L, B = max(k['b'], k['t']) / 2, min(k['b'], k['t']) / 2
    with ort(dreh=math.pi / 2 if q else 0): kasten('holz', (-L, k['h'] - .06, -B), (L, k['h'], B), HELLHOLZ, ''); [kasten('holz', (x - .05, 0, -B + .04), (x + .05, k['h'] - .06, B - .04), BALKEN, 'uo') for x in (-L + .25, L - .25)]
def biertisch(k): ding('picknick', k['t'], k['h'], k['b'], (.92, .88, .84), dreh=math.pi / 2); haube(k['b'] - .05, .72, k['h'] - .01, .09, 0, 0, .12, saat=int(k['x'])); [haube(k['b'] - .1, .24, .45, .06, 0, s * (k['t'] / 2 - .16), .08) for s in (-1, 1)]
def terrasse(k):
    X, H, T = k['b'] / 2, k['h'], k['t'] / 2; x, z = k['x'], k['z']
    with ort(-x, 0, -z): bodenflaeche('dielen', x - X, x + X, z - T, z + T, H, (.62, .60, .58), 13)
    kasten('holz', (-X, 0, -T), (X, H - .04, T), BALKEN, 'uos', dichte=9); kasten('holz', (-X - .03, H - .06, -T - .03), (X + .03, H + .006, -T + .1), BALKEN, 'u', dichte=8)
    a, b = np.meshgrid(np.linspace(-X + .05, X - .05, 15), np.linspace(T - .1, -T + .06, 9)); w = rau2(a + x, b + z, .55, 23, 3); weg_ = np.exp(-(a / 1.3) ** 2); y = H + (w - .47) * .42 - .13 * weg_ - np.where((np.abs(a) > X - .1) | (np.abs(b) > T - .15), .05, 0); netz('schnee', np.stack([a, np.minimum(y, H + .10), b], -1), dichte=10)
def platte_(k):
    X, H, T = k['b'] / 2, k['h'], k['t'] / 2; x, z = k['x'], k['z']
    with ort(-x, 0, -z): bodenflaeche('beton', x - X, x + X, z - T, z + T, H, (.66, .67, .70), 12)
    kasten('beton', (-X, 0, -T), (X, H, T), (.6, .6, .6), 'uos', dichte=9); [schild('streif', (X - .1 - i * 2.4, .02, -T - .006), (-2.3, 0, 0), (0, .26, 0)) for i in range(4)]
    a, b = np.meshgrid(np.linspace(-X + .05, X - .05, 15), np.linspace(T - .1, -T + .06, 9)); w = rau2(a + x, b + z, .5, 24, 3); y = H + (w - .52) * .42 - .13 * np.exp(-(a / 1.4) ** 2) - np.where((np.abs(a) > X - .1) | (np.abs(b) > T - .15), .05, 0); netz('schnee', np.stack([a, np.minimum(y, H + .10), b], -1), dichte=10)
def brett(k, holz=True):
    """Geländer aus Brettern (Gasthaus)."""
    q = k['t'] > k['b']; L, H = max(k['b'], k['t']) / 2, k['h']; Z.dichte = 11
    with ort(dreh=math.pi / 2 if q else 0):
        n = max(2, round(2 * L / .19)); d = 2 * L / n; r = random.Random(int(k['x'] * 31 + k['z'] * 7))
        for v in (1, -1): ins = insel(2 * L * 11, H * 11); X = [(-L + i * d + .008, -L + (i + 1) * d - .008) for i in range(n)]; X = X if v > 0 else [(b, a) for a, b in X]; h = [H - .09 for _ in X]; c = [np.array(HELLHOLZ) * r.uniform(.62, .95) for _ in X]; gib('bretter', [[(a, .05, v * .025), (b, .05, v * .025), (b, y, v * .025), (a, y, v * .025)] for (a, b), y in zip(X, h)], [[(.02 + i * .37, a / 2.4), (.02 + i * .37, b / 2.4), (y / 2.4 + i * .37, b / 2.4), (y / 2.4 + i * .37, a / 2.4)] for i, ((a, b), y) in enumerate(zip(X, h))], np.array(c), L=[[((v * a + L) / 2 / L, 1 - .05 / H), ((v * b + L) / 2 / L, 1 - .05 / H), ((v * b + L) / 2 / L, 1 - y / H), ((v * a + L) / 2 / L, 1 - y / H)] for (a, b), y in zip(X, h)], ins=ins)
        platte('holz', (-L, .05, -.02), (2 * L, 0, 0), (0, H - .14, 0), (.12, .09, .07), dichte=3); platte('holz', (L, .05, .02), (-2 * L, 0, 0), (0, H - .14, 0), (.12, .09, .07), dichte=3)
        for y0, y1, t in ((.12, .24, .05), (H - .10, H, .07)): kasten('holz', (-L, y0, -t), (L, y1, t), BALKEN, '', dichte=8)
        haube(2 * L, .15, H - .005, .085, r=.06)
def deck(k, holz):
    X, H, T = k['b'] / 2, k['h'], k['t'] / 2; x, z = k['x'], k['z']; Z.dichte = 9
    with ort(-x, -k['y'], -z): bodenflaeche('dielen' if holz else 'stahl', x - X, x + X, z - T, z + T, k['y'] + H + (.001 if T < 1.2 else 0), (.70, .66, .62) if holz else (.72, .74, .76), 11, quer=holz)
    platte('bretter' if holz else 'blech', (-X, 0, -T), (2 * X, 0, 0), (0, 0, 2 * T), (.85, .70, .54) if holz else (.62, .64, .66), dichte=8); kasten('holz' if holz else 'lack', (-X, -.03, -T - .005), (X, H + .02, T + .005), BALKEN if holz else GELB, 'ou', dichte=8)
    if T < 1.2:
        for a in np.arange(-X + .6, X, 1.6): kasten('holz' if holz else 'lack', (a - .06, -.16, -T + .05), (a + .06, 0, T - .02), BALKEN if holz else STAHL, 'o', dichte=5)
        s = 1 if x > 0 else -1; a, b = np.meshgrid(np.linspace(-X + .1, X - .1, 19), np.array([.98, .84, .66, .45]) * T * 1.0); w = rau2(a + x, b + z, .7, 27, 2); netz('schnee', np.stack([a, H + (w - .35) * .25 * np.array([[1.], [1.], [.7], [0]]) - np.array([[.0], [.0], [.02], [.06]]), b if 0 else -b], -1)[::-1], dichte=8)
def pfosten(k): X, T, H = k['b'] / 2, k['t'] / 2, k['h']; f = BALKEN if k['art'] == 'holzpfosten' else STAHL; st = 'holz' if k['art'] == 'holzpfosten' else 'lack'; kasten(st, (-X, 0, -T), (X, H, T), f, 'uo', dichte=9); kasten(st, (-X - .05, 0, -T - .05), (X + .05, .12, T + .05), tuple(c * .8 for c in f), 'u', dichte=7); [balken(st, (s * .1, H - .5, 0), (s * .5, H - .02, 0), .09, f) for s in (-1, 1)]
def lichterkette():
    """Birnen unter der Balkonkante und quer über die Terrasse."""
    Z.ab = 'west'; P = [(x, 2.50, 5.50) for x in np.linspace(-25.4, -13.6, 5)]
    for a, b in zip(P[:-1], P[1:]):
        q = [(a[0] + (b[0] - a[0]) * t, a[1] - .62 * t * (1 - t), a[2]) for t in np.linspace(0, 1, 7)]
        for i, (c, d) in enumerate(zip(q[:-1], q[1:])): stab('lack', c, d, .008, DUNKEL, 3, 2); birne(c[0], c[1] - .05, c[2], .035, .05, 5)
def garage():
    Z.ab = 'ost'; Z.dichte = 10; ton = (.42, .56, .60); aussen = [(0, .62, 'beton', (.70, .70, .70), False), (.62, 4.9, 'blech', ton, False)]; innen = [(0, 1.25, 'beton', (.92, .92, .9), False), (1.25, 4.9, 'blech', (.90, .88, .82), False)]
    for w in WAND:
        if w['art'] == 'garagenwand': wandbau(w, aussen, innen, ('lack', STAHL), 11)
    for a, b in (((13.2, 4.72, 7.6), (26.0, 5.1, 7.85)), ((13.2, 4.72, 18.15), (26.0, 5.1, 18.4)), ((13.2, 4.72, 7.85), (13.45, 5.1, 18.15)), ((25.75, 4.72, 7.85), (26.0, 5.1, 18.15))): kasten('lack', a, b, STAHL, '', dichte=7)
    kissen((13.15, 5.08, 18.45), (12.9, 0, 0), (0, 0, -10.9), .62, .5, teile=(5, 5), saat=8, unruhe=.35, dichte=4)
    r = random.Random(4); z = 7.9
    while z < 18: l = r.uniform(.12, .5); rohr('eis', (13.18, 4.76, z), (13.18, 4.74 - l, z), .02 + l * .03, 4, (1, 1, 1), .002, dichte=3); z += r.uniform(.15, .9)
    x = 13.8
    while x < 25.6: l = r.uniform(.12, .45); rohr('eis', (x, 4.76, 7.58), (x, 4.74 - l, 7.58), .02 + l * .03, 4, (1, 1, 1), .002, dichte=3); x += r.uniform(.15, .9)
    for x in (15.4, 19.6, 23.4): fenster((x + .95, 3.55, 7.8), (-1.9, 0, 0), (0, .8, 0), 'werk', (3, 0), STAHL)
    for z in (9.4, 13.2, 16.6): fenster((25.8, 3.3, z + .8), (0, 0, -1.6), (0, .8, 0), 'werk', (2, 0), STAHL)
    fenster((13.4, 3.5, 15.7), (0, 0, 1.6), (0, .8, 0), 'werk', (2, 0), STAHL); [fenster((x - .8, 2.6, 18.2), (1.6, 0, 0), (0, .9, 0), 'werk', (2, 0), STAHL) for x in (16.5, 22.5)]
    for z in (9.8, 14.4): a, b = (z - .16, z) if z < 12 else (z, z + .16); kasten('lack', (13.36, 0, a), (13.84, 3.5, b), GELB, 'u', dichte=8); schild('streif', (13.355, .0, a), (0, 0, .16), (0, .16, 0)) if 0 else None
    kasten('lack', (13.34, 3.4, 9.64), (13.86, 3.56, 14.56), GELB, '', dichte=8); rohr('blech', (14.15, 3.95, 9.7), (14.15, 3.95, 14.5), .30, 14, (.8, .8, .78), deckel=True); kasten('blech', (13.80, 3.42, 9.75), (13.84, 3.8, 14.45), (.7, .7, .68), 'w', dichte=6)
    schild('absturz', (13.39, 1.6, 8.5), (0, 0, .9), (0, .6, 0), dichte=10)
    # innen
    bodenflaeche('beton', 13.8, 25.4, 8.2, 17.8, .008, (.70, .70, .70), 13); [bodenflaeche('beton', *q, .008, (.6, .6, .6), 10) for q in ((18.4, 20.9, 7.8, 8.25), (13.4, 13.85, 9.8, 14.4), (25.35, 25.8, 14.2, 16.6))]
    platte('blech', (13.8, 4.595, 8.2), (11.6, 0, 0), (0, 0, 9.6), (.85, .85, .82), dichte=7)
    for x in (15.6, 18.0, 20.4, 22.8, 25.0): balken('lack', (x, 4.46, 8.2), (x, 4.46, 17.8), .14, STAHL, .26); [balken('lack', (x, 1.25, z), (x, 4.4, z), .12, STAHL) for z in (8.27, 17.73)]
    schild('plan', (18.4, 1.9, 8.212), (-1.8, 0, 0) if 0 else (1.8, 0, 0), (0, 1.14, 0), dichte=8) if 0 else None
    schild('absturz', (24.9, 1.7, 17.788) if 0 else (16.9, 1.7, 17.788), (-.75, 0, 0), (0, .5, 0), dichte=8); schild('plakat', (25.388, 1.4, 11.8), (0, 0, .8), (0, 1.12, 0), dichte=8)
def raupe(k):
    """Pistenraupe, Front zeigt nach −x zum Tor."""
    Z.dichte = 13; gu = (.045, .045, .05); r = ROT
    for s in (-1, 1):                                        # Ketten
        z0, z1 = sorted((s * .62, s * 1.33)); w = np.linspace(math.pi / 2, 3 * math.pi / 2, 9); p = [(-1.55 + .43 * math.cos(a), .45 + .43 * math.sin(a)) for a in w] + [(1.75 - .43 * math.cos(a), .45 - .43 * math.sin(a)) for a in w[:]]
        prisma('lack', p, z0, z1, gu, 'sn', True, dichte=10)
        g = np.array(p + p[:1]); q = np.r_[0, np.cumsum(np.linalg.norm(np.diff(g, axis=0), axis=1))]
        for u in np.arange(.05, q[-1], .24):                 # Stege
            i = int(np.searchsorted(q, u) - 1); d = g[i + 1] - g[i]; l = np.linalg.norm(d); c = g[i] + d * (u - q[i]) / l; d = d / l; n = np.array([d[1], -d[0]]); a, b = c - d * .035, c + d * .035; P = [a + n * .0, b, b + n * .045, a + n * .045]; platte('lack', (*(a + n * .045), z1), (0, 0, z0 - z1), (*(b - a), 0), (.30, .31, .32), dichte=3); platte('lack', (*a, z1), (0, 0, z0 - z1), (*(n * .045), 0), (.2, .2, .21), dichte=2); platte('lack', (*(b + n * .045), z1), (0, 0, z0 - z1), (*(-n * .045), 0), (.2, .2, .21), dichte=2)
        for x in np.linspace(-1.5, 1.7, 5):
            for v in (0, 1): zz = z1 if s > 0 else z0; rohr('lack', (x, .42, zz - s * .1), (x, .42, zz + s * .012), .31, 14, (.62, .60, .55) if 0 else (.13, .13, .14), deckel=True) if v == 0 else rohr('lack', (x, .42, zz), (x, .42, zz + s * .03), .13, 10, r, deckel=True)
    kasten('lack', (-1.7, .35, -.62), (2.0, .95, .62), DUNKEL, 'u'); kasten('lack', (-1.75, .92, -1.33), (2.1, 1.12, 1.33), DUNKEL, '')          # Rahmen
    prisma('lack', [(-1.95, 1.10), (2.05, 1.10), (2.05, 1.62), (.55, 1.62), (.35, 1.40), (-1.55, 1.40), (-1.95, 1.28)], -1.30, 1.30, r, 'sn')
    prisma('lack', [(-1.70, 1.40), (.42, 1.40), (.52, 2.62), (-.95, 2.62)], -1.02, 1.02, r, 'sn', dichte=12); prisma('lack', [(-1.12, 2.60), (.60, 2.60), (.58, 2.72), (-.95, 2.74)], -1.08, 1.08, CREME, 'sn')     # Kabine, Dach
    sch = (.045, .06, .075); V = v3(.602, .98, 0); platte('scheibe', (-1.645, 1.52, -.92), (0, 0, 1.84), V, sch, dichte=10)                                                                                                    # Scheiben, dunkel und glatt
    for s in (-1, 1): P = [(-1.45, 1.52), (.32, 1.52), (.38, 2.48), (-.86, 2.48)]; gib('scheibe', [[(x, y, s * 1.026) for x, y in (P if s > 0 else P[::-1])]], [[(0, 0)] * 4], sch, L=[[((x + 1.45) / 1.9, 1 - (y - 1.52)) for x, y in (P if s > 0 else P[::-1])]], ins=insel(20, 11)); kasten('lack', (-.42, 1.48, min(s * 1.02, s * 1.045)), (-.34, 2.52, max(s * 1.02, s * 1.045)), r, 'n' if s > 0 else 's', dichte=6)
    platte('scheibe', (.49, 1.7, .8), (0, 0, -1.6), (.06, .8, 0), sch, dichte=8)
    for z in (-.02, ): stab('lack', (-1.62, 1.50, z), (-1.2, 2.2, z + .3), .012, DUNKEL, 4)
    for z in (-1.12, 1.12): kasten('lack', (-1.99, 1.12, z - .13), (-1.90, 1.30, z + .13), DUNKEL, 'e'); platte('fenster_leuchtet', (-1.995, 1.14, z - .1), (0, 0, .2), (0, .13, 0), (1, 1, 1), FENSTER['werk'])
    for z in (-.7, -.25, .25, .7): kasten('lack', (-1.02, 2.74, z - .1), (-.92, 2.86, z + .1), DUNKEL, 'u'); platte('fenster_leuchtet', (-1.025, 2.755, z - .08), (0, 0, .16), (0, .09, 0), (1, 1, 1), FENSTER['werk'])
    rohr('lack', (.3, 2.72, .7), (.3, 2.88, .7), .07, 10, (.95, .42, .05), deckel=True); rohr('lack', (.75, 1.6, -1.0), (.75, 2.55, -1.0), .06, 8, STAHL); kasten('lack', (.75, 1.62, -.85), (1.95, 2.0, .95), DUNKEL, 'u'); [kasten('lack', (.62 + i * .001, 1.70 + i * .08, -.8), (.75, 1.74 + i * .08, .9), STAHL, 'e', dichte=4) for i in range(3)]
    schild('bahn', (.55, 1.20, 1.306), (1.2, 0, 0), (0, .38, 0), dichte=12); schild('bahn', (1.75, 1.20, -1.306), (-1.2, 0, 0), (0, .38, 0), dichte=12); schild('nr2', (-1.35, 1.14, 1.306), (.24, 0, 0), (0, .24, 0), dichte=12)
    # Schild vorn, Fräse hinten
    w = np.linspace(-.75, .75, 7); a = [(-2.28 - .26 * math.cos(q) + .12, .52 + .52 * math.sin(q) / math.sin(.75)) for q in w]; vorn = np.array([[(x, y + .02, z) for z in (-1.34, 1.34)] for x, y in a]); netz('lack', vorn[:, ::-1] if 0 else vorn, GELB, dichte=11); netz('lack', vorn + [.07, 0, 0], tuple(c * .6 for c in GELB), wende=True, dichte=8); kasten('lack', (a[-1][0] - .02, a[-1][1], -1.34), (a[-1][0] + .1, a[-1][1] + .06, 1.34), GELB, ''); kasten('lack', (-2.42, .0, -1.34), (-2.28, .06, 1.34), STAHL, 'u')
    for z in (-1.34, 1.30): kasten('lack', (-2.44, .03, z), (-2.18, 1.06, z + .04), GELB, 'u')
    for z in (-.4, .4): balken('lack', (-2.25, .55, z), (-1.6, .5, z), .14, STAHL); balken('lack', (-2.3, .95, z), (-1.7, .75, z), .07, (.7, .7, .7))
    prisma('lack', [(2.15, .10), (2.78, .06), (2.80, .30), (2.62, .55), (2.22, .60)], -1.34, 1.34, STAHL, 'sn'); [balken('lack', (2.0, .7, z), (2.35, .45, z), .12, GELB) for z in (-.5, .5)]; haube(1.6, 1.5, 2.70, .05, -.2, 0, .2)
def huette(k):
    X, T = k['b'] / 2, k['t'] / 2; Z.dichte = 12; Z.ab = 'mitte'; f = (1., .88, .74); prisma('block', [(-T, 0), (T, 0), (T, 2.62), (0, 3.62), (-T, 2.62)], -X, X, f, '', dichte=11, ohne=(0, 2, 3)) if 0 else None
    for z, r in ((T, 1), (-T, -1)): O, U = ((-X, .0, z), (2 * X, 0, 0)) if r > 0 else ((X, .0, z), (-2 * X, 0, 0)); platte('block', O, U, (0, 2.75, 0), f)
    for s in (1, -1):
        P = [(s * X, 0, s * T), (s * X, 0, -s * T), (s * X, 2.62, -s * T), (s * X, 3.72, 0), (s * X, 2.62, s * T)]; ins = insel(3.4 * 12, 3.8 * 12); gib('block', [[P[a] for a in t] for t in ((0, 1, 2), (0, 2, 4), (4, 2, 3))], [[(-s * P[a][2] / 2.4, -P[a][1] / 2.4) for a in t] for t in ((0, 1, 2), (0, 2, 4), (4, 2, 3))], f, L=[[(.5 - s * P[a][2] / 3.4, 1 - P[a][1] / 3.8) for a in t] for t in ((0, 1, 2), (0, 2, 4), (4, 2, 3))], ins=ins)
        for z in (T, -T): kasten('holz', (min(s * X, s * (X + .06)) - (.12 if s > 0 else -.0), 0, z - .09), (max(s * X, s * (X + .06)) + (.12 if s < 0 else 0), 2.7, z + .09), BALKEN, 'u', dichte=8)
    with ort(dreh=math.pi / 2): satteldach(-X - .45, X + .45, T + .5, 2.42, 3.86, .42, teile=4, saat=9, farbe=HELLHOLZ)
    schild('verleih', (1.75, 1.93, -T - .055), (-3.5, 0, 0), (0, .72, 0), dichte=12); platte('holz', (1.8, 1.9, -T - .045), (-3.6, 0, 0), (0, .78, 0), BALKEN)
    fenster((1.0, .95, -T), (-2.0, 0, 0), (0, .82, 0), 'stube', (2, 0), HELLHOLZ); kasten('holz', (-1.3, .80, -T - .34), (1.3, .86, -T), HELLHOLZ, 's'); haube(2.6, .3, .86, .05, 0, -T - .18, .08)
    leiste((-.5, .05, T), (1, 0, 0), (0, 1, 0), -.1, 1.1, 0, 2.12, .06, 'holz', BALKEN); leiste((-.5, .05, T + .02), (1, 0, 0), (0, 1, 0), 0, 1., 0, 2.02, .06, 'bretter', (.55, .72, .60)); fenster((-2.05, 1.1, T), (1.0, 0, 0), (0, .9, 0), 'vorhang', laeden=None)
    for s in (1, -1): fenster((s * X, 1.15, s * .5), (0, 0, -s * 1.), (0, .85, 0), 'vorhang', laeden=LADEN)
    ding('schlitten', .62, .34, 1.35, (1, .95, .9), 1.75, 1.0, T + .13, 0) if 0 else None; schild('plakat', (.95, 1.0, T + .012), (.8, 0, 0), (0, 1.12, 0), dichte=9)

# ---------------------------------------------------------------- Kleinteile
def frei(k): return k['y'] < .5 and not (abs(k['x']) < 10 and -7 < k['z'] < 6) and not (13.6 < abs(k['x']) < 25.6 and 8 < k['z'] < 18)     # liegt Schnee drauf?
def kiste(k):
    X, H, T = k['b'] / 2, k['h'], k['t'] / 2; Z.dichte = 13; w = random.Random(int(k['x'] * 71 + k['z'] * 7)); h = .62 + .3 * w.random(); ton, r = (h, h * .9, h * .78), (h * .62, h * .5, h * .4); e = .024
    kasten('bretter', (-X + e, .1, -T + e), (X - e, H - e, T - e), ton, 'u'); [kasten('holz', (x - .05, 0, -T), (x + .05, .1, T), r, 'o', dichte=8) for x in (-X + .05, 0, X - .05)]
    for s in (1, -1):
        for y in (.1, H - .1): kasten('holz', (-X, y, min(s * T, s * (T - e))), (X, y + .1, max(s * T, s * (T - e))), r, 'n' if s > 0 else 's', dichte=9); kasten('holz', (min(s * X, s * (X - e)), y, -T + e), (max(s * X, s * (X - e)), y + .1, T - e), r, ('w' if s > 0 else 'e') + 'ns', dichte=9)
        for x in (-X, X - .1): kasten('holz', (x, .2, min(s * T, s * (T - e))), (x + .1, H - .1, max(s * T, s * (T - e))), r, 'ou' + ('n' if s > 0 else 's'), dichte=9)
        for z in (-T + e, T - .1 - e): kasten('holz', (min(s * X, s * (X - e)), .2, z), (max(s * X, s * (X - e)), H - .1, z + .1), r, 'ou' + ('w' if s > 0 else 'e'), dichte=9)
    if frei(k): haube(2 * X - .04, 2 * T - .04, H - .01, .12, r=.2, dichte=12)
def fass(k): ding('fass', k['b'], k['h'], k['t'], random.Random(int(k['x'] * 50 + k['z'] * 9)).choice(((1, 1, 1), (.9, .8, .7), (.7, .85, 1.))), dreh=k['x'])
def trommel(k):
    """Seiltrommel, stehend (Achse z) oder liegend."""
    lie = k.get('liegt'); R = (k['b'] if lie else k['h']) / 2; D = k['h'] if lie else k['t']; Z.dichte = 11; M = np.eye(4)
    if lie: pass
    else: M[:3, :3] = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]]).T; M[:3, 3] = (0, R, -D / 2)     # Hochachse nach +z kippen
    alt = Z.M; Z.M = Z.M @ M; h = .09
    for y in (0, D - h): drehkoerper('holz', [(R, y), (R, y + h)], 26, BALKEN); [drehkoerper('bretter', p, 26, (.78, .68, .56)) for p in ([(.02, y), (R, y)], [(R, y + h), (.02, y + h)])]
    drehkoerper('lack', [(R * .74 + .018 * (i % 2), h + (D - 2 * h) * i / 18) for i in range(19)], 26, (.085, .085, .09)); drehkoerper('lack', [(.12, D), (.12, D + .012), (.01, D + .012)], 10, STAHL)
    for i in range(6): w = i * math.pi / 3; a = v3(math.cos(w), 0, math.sin(w)); [rohr('lack', a * R * .5 + [0, y, 0], a * R * .5 + [0, y + d, 0], .03, 6, STAHL, deckel=True) for y, d in ((D, .02), (0, -.012))]
    Z.M = alt
    if lie: haube(1.02, 1.02, k['h'] - .01, .11, r=.4)
    else: kissen((-.55, 2 * R - .16, D / 2 + .02), (1.1, 0, 0), (0, 0, -h - .04), .22, .2, teile=(3, 1)); kissen((-.55, 2 * R - .16, -D / 2 + h + .02), (1.1, 0, 0), (0, 0, -h - .04), .22, .2, teile=(3, 1)); [kasten('holz', (s * .75 - .14, 0, -D / 2), (s * .75 + .14, .22, D / 2), BALKEN, 'u') for s in (-1, 1)]
def barriere(k):
    L, H, B = k['b'], k['h'], k['t']; Z.dichte = 13; p = [(-B / 2, 0), (B / 2, 0), (B / 2, .10), (B / 2 - .12, .30), (.10, H), (-.10, H), (-B / 2 + .12, .30), (-B / 2, .10)]; m = 5
    with ort(dreh=math.pi / 2): [prisma('beton', p, -L / 2 + L * i / m, -L / 2 + L * (i + 1) / m, (.80, .80, .78) if i % 2 else tuple(min(1, c * 1.5) for c in ROT), ('n' if i == 0 else '') + ('s' if i == m - 1 else ''), ohne=(0,)) for i in range(m)]
    haube(L, .26, H - .01, .10, r=.1)
def schneemobil(k):
    """Motorschlitten, fährt nach +x."""
    Z.dichte = 14; f = farbe('#c8641e'); g = (.05, .05, .055)
    prisma('lack', [(-1.42, .14), (-1.25, .02), (.15, .02), (.42, .22), (.30, .40), (-1.30, .40)], -.21, .21, g, 'sn', True)
    for i in range(16): x = -1.3 + i * .1; kasten('lack', (x, -.0, -.23), (x + .035, .03, .23), (.02, .02, .02), dichte=3)
    prisma('lack', [(-1.40, .36), (.35, .36), (.35, .50), (-1.44, .52)], -.30, .30, tuple(c * .8 for c in f), 'sn'); prisma('lack', [(-1.38, .50), (-.05, .50), (.02, .74), (-.30, .72), (-.92, .72), (-1.05, .84), (-1.38, .82)], -.20, .20, g, 'sn', True)      # Tunnel, Sitz
    x = np.array([.0, .18, .5, .85, 1.15, 1.32]); b = np.array([.24, .38, .42, .38, .28, .10]); o = np.array([.84, .92, .86, .74, .58, .44]); w = np.linspace(-1, 1, 9); P = np.stack([np.repeat(x[:, None], 9, 1), .40 + (o - .40)[:, None] * np.sqrt(np.clip(1 - np.abs(w) ** 3, 0, 1))[None], b[:, None] * w[None]], -1); netz('lack', P, f)                                       # Haube
    u = np.stack([np.repeat(x[:, None], 2, 1), np.full((6, 2), .40), np.stack([-b, b], 1)], -1); netz('lack', u, g, wende=True)
    kasten('lack', (1.24, .46, -.10), (1.345, .56, .10), g, 'w'); platte('fenster_leuchtet', (1.348, .47, .09), (0, 0, -.18), (0, .08, 0), (1, 1, 1), FENSTER['werk'])
    for v in (1, -1): netz('scheibe', np.array([[(.42, .84, -.26), (.42, .84, 0), (.42, .84, .26)], [(.22, 1.18, -.17), (.24, 1.20, 0), (.22, 1.18, .17)]])[:, ::v], (.10, .13, .15), wende=False)
    stab('lack', (.10, .84, 0), (-.10, 1.02, 0), .025, g); stab('lack', (-.10, 1.02, -.34), (-.10, 1.02, .34), .02, g); [stab('lack', (-.10, 1.02, s * .22), (-.10, 1.02, s * .36), .03, (.02, .02, .02), 6) for s in (-1, 1)]
    for s in (-1, 1):
        prisma('lack', [(.10, .0), (1.05, .0), (1.38, .16), (1.42, .22), (1.34, .20), (1.03, .05), (.10, .05)], s * .46 - .07, s * .46 + .07, (.85, .85, .82), 'sn'); stab('lack', (.62, .06, s * .46), (.55, .52, s * .28), .03, STAHL); stab('lack', (.60, .12, s * .46), (.85, .46, s * .12), .02, STAHL); kasten('lack', (-1.0, .30, min(s * .3, s * .46)), (.3, .34, max(s * .3, s * .46)), g)
    kasten('lack', (-1.42, .84, -.24), (-1.10, .88, .24), STAHL); haube(.7, .34, .73, .07, -.62, 0, .1); haube(.5, .42, .84, .05, .55, 0, .15)
def skistaender(k):
    X, H, T = k['b'] / 2, k['h'], k['t'] / 2; r = random.Random(3); Z.dichte = 20
    for y, z in ((.14, -.28), (.92, .06)): balken('holz', (-X, y, z), (X, y, z), .08, BALKEN, .1)
    for x in (-X + .1, 0, X - .1): balken('holz', (x, 0, -T + .04), (x, 1.05, .10), .08, BALKEN); balken('holz', (x, 0, T - .03), (x, .98, .06), .07, BALKEN)
    haube(2 * X, .15, .97, .06, 0, .06, .05); fs = [farbe(c) for c in ('#b5322a', '#2d5f9a', '#d8a024', '#e6e2d8', '#2f6b52', '#c65a1e', '#26282c')]; x = -X + .22
    while x < X - .2:
        f = r.choice(fs); g = r.choice(fs); l = r.uniform(1.55, 1.78); n = r.uniform(-.05, .05)
        for d in (-.055, .055):
            a, b = v3(x + d, .03, -.40), v3(x + d + n, l * .93, .135); m = a + (b - a) * .62; q = v3(0, .06, .10); balken('lack', a, m, .085, f, .016); balken('lack', m, b, .085, g, .016); balken('lack', b, b + q * [1, 1, -.2], .075, g, .014)
        kasten('lack', (x - .09, .72, -.17), (x + .09, .80, -.10), (.04, .04, .045), dichte=5)
        if r.random() < .6: stab('lack', (x + .15, .03, -.36), (x + .13, 1.18, .10), .010, r.choice(fs), 5); drehkoerper('lack', [(.045, .10), (.045, .11), (.01, .12)], 6, g) if 0 else None
        x += r.uniform(.28, .46)
def holzstapel(k): ding('holz', k['b'], k['h'], k['t'], (1, .95, .9)); haube(k['b'] - .15, k['t'] - .1, k['h'] - .06, .16, r=.25, dichte=10)
def kreuz(k):
    H = k['h']; f = (.52, .40, .30); Z.dichte = 12; kasten('holz', (-.13, 0, -.13), (.13, H, .13), f, 'u'); kasten('holz', (-.85, H - 1.12, -.10), (.85, H - .88, .10), f, ''); haube(1.7, .2, H - .885, .09, r=.08); haube(.26, .26, H - .01, .09, r=.1); kasten('lack', (-.24, .0, -.24), (.24, .5, .24), STAHL, 'u'); [stab('lack', (s * .8, H - 1.0, 0), (s * 1.5, .1, .4), .012, STAHL, 4, 3) for s in (-1, 1)]; schild('bahn', (-.35, H - 1.10, .104), (.7, 0, 0), (0, .2, 0)) if 0 else None
def gelaender(k):
    X, H = k['b'] / 2, k['h']; Z.dichte = 9; r = random.Random(int(k['x']))
    for x in (-X + .02, -X + 2, -X + 4): kasten('holz', (x - .06, 0, -.06), (x + .06, H, .06), BALKEN, 'u'); haube(.17, .17, H, .08, x, 0, .07)
    for y in (H - .14, .68, .40, .13): d = r.uniform(-.018, .018); balken('holz', (-X, y + d, .075), (X, y - d, .075), .04, (.55, .42, .32), .17); haube(2 * X, .07, y + .08, .045, 0, .075, .03) if y > .6 else None
def schaltschrank(k):
    X, H, T = k['b'] / 2, k['h'], k['t'] / 2; Z.dichte = 13
    if not k.get('pult'): kasten('lack', (-X, 0, -T), (X, .12, T), DUNKEL, 'u'); ding('schaltkasten', k['b'], H - .1, k['t'], (1, 1, 1), y=.1, dreh=math.pi); return
    prisma_quer = [(-T, 0), (T, 0), (T, .78), (-T, H)]; f = GRUEN
    with ort(dreh=math.pi / 2): prisma('lack', [(-T + .05, 0), (T - .05, 0), (T - .02, .72), (T, .80), (-T, H), (-T, .72)], -X, X, f, 'sn')
    a = v3(0, H - .8, -2 * T); l = np.linalg.norm(a); n = v3(0, 2 * T, H - .8) / l; schild('pult', v3(-X + .05, .80, T) + a * .06 + n * .006, (2 * X - .1, 0, 0), a * .88, dichte=16); kasten('lack', (-X, .0, -T + .02), (X, .1, T - .02), DUNKEL, 'u')
def werkbank(k): ding('werkbank', k['b'], k['h'], k['t'], (1, 1, 1), dreh=math.pi)
def spind(k): ding('spind', k['b'], k['h'], k['t'], (1, 1, 1), dreh=math.pi)
def nichts(k): pass
BAU = {**dict.fromkeys(('hallenwand', 'hallendach', 'galerie', 'radkranz', 'radspeiche', 'antrieb', 'antriebswelle', 'gondel', 'haengegondel', 'mast', 'mastfuss', 'hauswand', 'garagenwand', 'garagendach', 'hausdecke', 'schneewand', 'felswand', 'unsichtbar'), nichts),
    'stahltreppe': lambda k: stufen(k, 'stahl', 'blech', (.78, .80, .82), (.50, .54, .56), GELB), 'holztreppe': lambda k: stufen(k, 'dielen', 'bretter', (.70, .66, .62), ALTHOLZ), 'stahlstuetze': pfosten, 'holzpfosten': pfosten, 'bruestung': lambda k: bruestung(k, ROT, schnee=False), 'schaltschrank': schaltschrank, 'kiste': kiste, 'fass': fass,
    'balkon': lambda k: deck(k, True), 'laufsteg': lambda k: deck(k, False), 'balkonbrett': brett, 'gitterbrett': lambda k: bruestung(k, (.42, .56, .60)), 'terrassenbrett': brett, 'barriere': barriere, 'terrasse': terrasse, 'platte': platte_, 'ofen': ofen, 'theke': theke, 'regal': regal, 'tisch': tisch, 'bank': bank, 'biertisch': biertisch,
    'raupe': raupe, 'werkbank': werkbank, 'spind': spind, 'kabeltrommel': trommel, 'fels': fels, 'kreuz': kreuz, 'schneewall': wall, 'schneemobil': schneemobil, 'huette': huette, 'holzstapel': holzstapel, 'skistaender': skistaender, 'laterne': laterne, 'gelaender': gelaender}

def baue():
    schild_ = tex_schrift(); STOFF['schrift']['t'] = lambda: schild_                # füllt ZEICHEN, muss vor dem Bauen laufen
    schneeboden(); randwaende(); felswand(); umland(); berge(); halle(); umlenkrad(); [kabine(g, i) for i, g in enumerate(GOND)]; stuetze(); talwaerts(); gasthaus(); garage(); lichterkette()
    for k in K:
        Z.dichte = 12
        with ort(k['x'], k['y'], k['z'], k['dreh'], ab='west' if k['x'] < -10.5 else 'ost' if k['x'] > 10.5 else 'mitte'): BAU[k['art']](k)
    for l in LAMPE: leuchte(l); LAMPEN.append(dict(art='punkt', ort=tuple(l['ort']), watt=4 * math.pi * l['staerke'], farbe=tuple(l['farbe']), groesse=.09))
    # Schilder am Balkon und Laufsteg
    Z.ab = 'west'; leiste((-17.2, 2.82, 5.60), (-1, 0, 0), (0, 1, 0), -.04, 4.84, -.04, .95, .05, 'holz', BALKEN); schild('schneefink', (-17.2, 2.82, 5.543), (-4.8, 0, 0), (0, .92, 0), dichte=13)
    Z.ab = 'ost'; leiste((21.8, 2.86, 5.58), (-1, 0, 0), (0, 1, 0), -.04, 4.44, -.04, .84, .05, 'lack', STAHL); schild('werkstatt', (21.8, 2.86, 5.523), (-4.4, 0, 0), (0, .80, 0), dichte=13)
    # Wehen an den Wänden
    for ab, a, b, h, w, s in (('mitte', (-7, -7.24), (-10.25, -7.24), .34, .8, 1), ('mitte', (10.25, -7.24), (7, -7.24), .34, .8, 1), ('west', (-10.22, -2.6), (-10.22, 6.2), .30, .7, 1), ('ost', (10.22, 6.2), (10.22, -2.6), .30, .7, 1), ('mitte', (-10.1, 6.22), (-2.0, 6.22), .32, .7, 1), ('mitte', (2.0, 6.22), (10.1, 6.22), .32, .7, 1),
        ('west', (-13.38, 13.3), (-13.38, 7.9), .28, .6, 1) if 0 else ('west', (-13.38, 7.9), (-13.38, 13.3), .28, .6, -1), ('west', (-13.38, 16.4), (-13.38, 18.2), .3, .6, -1), ('ost', (13.38, 14.6), (13.38, 18.2), .32, .6, 1), ('west', (-25.6, 18.22), (-13.4, 18.22), .30, .6, 1), ('ost', (13.4, 18.22), (25.6, 18.22), .3, .6, 1), ('west', (-25.82, 12.8), (-25.82, 18.2), .3, .6, 1), ('ost', (25.82, 7.9), (25.82, 14.0), .28, .6, -1),
        ('west', (-13.95, 1.58), (-25.3, 1.58), .22, .55, 1), ('ost', (25.3, 1.58), (13.95, 1.58), .22, .55, 1), ('mitte', (2.72, 12.28), (-2.72, 12.28), .26, .55, 1), ('mitte', (-2.72, 15.72), (-.7, 15.72), .3, .6, 1), ('mitte', (.7, 15.72), (2.72, 15.72), .3, .6, 1), ('mitte', (-2.72, 12.3), (-2.72, 15.7), .3, .6, 1), ('mitte', (2.72, 15.7), (2.72, 12.3), .3, .6, 1)): Z.ab = ab; wehe(a, b, h, w, s)
    Z.ab = 'alle'
    for a in (('raupe', 7.6, -12.2, 1.2), ('raupe', 11.8, -2.4, 1.5), ('raupe', 11.7, 5.5, 1.62), ('raupe', 11.6, 12.8, 1.35), ('ski', -7.5, -11.5, .5), ('ski', -13, -17, .15), ('ski', 4.5, 9.0, .1), ('ski', -5, 19.0, -.05), ('stapfen', -11.6, -1.0, 1.4), ('stapfen', -11.7, 9.2, 1.7), ('stapfen', -18.5, -.6, .2), ('stapfen', -21, -9.8, -.6), ('stapfen', 0.4, -10.8, 1.5), ('stapfen', 20, -.8, .1), ('stapfen', 22.5, -13.4, .5), ('stapfen', 4.6, 19.0, .1), ('stapfen', -5.2, 13.4, 1.3), ('stapfen', -28, 6, 1.5), ('stapfen', 28, -4, 1.6), ('stapfen', -14, 20, .05), ('oel', 3.4, 1.6, .4, 1, (1, 1, 1), .125), ('oel', 21.5, 10.4, 1, 1.2, (1, 1, 1), .125), ('oel', -5.2, -1.2, 2, .8, (1, 1, 1), .125)): spur(*a)
    schlecht = {k['art'] for k in K} - set(BAU); assert not schlecht, schlecht

STOFF.update({
    'boden_schnee': dict(m=5, t=tex_schnee, guete=74), 'schnee': dict(m=3.6, t='boden_schnee'), 'boden_spur': dict(m=0, t=tex_spur, blend=True, rau=.9, guete=70), 'eis': dict(m=0, farbe=(.62, .74, .86, 1), rau=.18),
    'fels': dict(m=3.2, t=lambda: stoffbild('Rock032', 1.05, .5, rauf=1.0, ton=(1, .98, .97), kontrast=1.25)), 'bretter': dict(m=2.4, t=lambda: stoffbild('Planks023A', 1.45, .9, kontrast=1.1)), 'dielen': dict(m=2.3, t=lambda: stoffbild('Planks034A', 1.12, .85)), 'holz': dict(m=1.5, t=lambda: stoffbild('Wood049', 1.35, .85, rau_=.72)),
    'block': dict(m=2.5, t=lambda: stoffbild('WoodSiding013', 1.15, 1.05)), 'putz': dict(m=3, t=lambda: stoffbild('PaintedPlaster017', 1.16, .8, g=512)), 'beton': dict(m=2.8, t=lambda: stoffbild('Concrete020', 1.2, .4, rauf=1.05)), 'blech': dict(m=2.2, t=lambda: stoffbild('CorrugatedSteel005', 1.2, .4, rau_=.5, g=512)),
    'stahl': dict(m=1.0, t=lambda: stoffbild('DiamondPlate004', 1.45, .3, rau_=.55, metall=.1)), 'lack': dict(m=2.2, t=tex_lack), 'scheibe': dict(m=0, rau=.10), 'schrift': dict(m=0, t=tex_schrift, blend=True, rau=.6), 'dinge': dict(m=0, t='dinge'),
    'scheibe_glas': dict(m=0, farbe=(.35, .42, .46, .35), rau=.12, blend=True, beide=True), 'fenster_leuchtet': dict(m=0, t=tex_fenster, staerke=2.4, leuchtet=(1, 1, 1), rau=.4), 'lampe_leuchtet': dict(m=0, farbe=(1, .8, .5, 1), leuchtet=(1, .62, .26), staerke=9.), 'berge_fern': dict(m=0, t=tex_berge), 'lack_fern': dict(m=2.2, t='lack')})
KEIN_LICHT.update({'schrift', 'boden_spur', 'scheibe_glas', 'lampe_leuchtet', 'fenster_leuchtet', 'eis'}); EINER.update({'eis', 'fels', 'schrift', 'boden_spur', 'scheibe_glas', 'fenster_leuchtet', 'lampe_leuchtet', 'scheibe', 'putz', 'block', 'beton', 'blech', 'stahl', 'dielen'})
MODELLE.update(werkbank=dict(q='9634d6a8', n=3600, dreh=0, feld=(0, 0, 768), l=14, satt=.9), picknick=dict(q='56cd826c', n=400, dreh=0, feld=(768, 0, 512), l=13, satt=.8), tisch=dict(q='e53a5ef2', n=400, dreh=0, feld=(1280, 0, 512), l=14), holz=dict(q='3f4205a3', n=1500, dreh=0, feld=(0, 768, 640), l=14, satt=.9), schaltkasten=dict(q='383a234d', n=900, dreh=0, feld=(640, 768, 512), l=14),
    spind=dict(q='6ab96c76', n=900, dreh=0, feld=(1152, 768, 512), l=13), fass=dict(q='6a6a7ece', n=420, dreh=0, feld=(1664, 768, 384), l=13), geweih=dict(q='46aa0dc4', n=1300, dreh=0, feld=(1792, 0, 256), l=12, felder={'Antlers_001': (0, 0, .5, .5), 'Skull_001': (.5, 0, .5, .5), 'Teeth_001': (0, .5, .5, .5)}), bierfass=dict(q='4189da71', n=420, dreh=0, feld=(1664, 1152, 256), l=14))
# Blaue Stunde: Himmel tiefblau, tief im Nordnordwesten ein weicher rosa Streifen
LICHT.update(sonne=.42, farbe=(1., .52, .46), winkel=26., himmel=.62, zenit=(.105, .185, .46), horizont=(.19, .24, .42), glut=(.62, .27, .22), boden=(.55, .60, .68), bodenhoehe=-90., abprall=5)
EXTRA_LIZENZEN.append(dict(datei='welten/gipfel/himmel.webp', titel='EveningSkyHDRI022B', urheber='ambientCG (Lennart Demes)', url='https://ambientcg.com/view?id=EveningSkyHDRI022B', lizenz='CC0 1.0', geaendert='Grundton neu gerechnet, Wolken angehoben und verfeinert, umgerechnet'))
if ORT.ziel != ORT.welt: weltbau.lizenzen = lambda: None                     # Probelauf mit --ziel: docs/ bleibt unberührt
if __name__ == '__main__': fertige(baue)

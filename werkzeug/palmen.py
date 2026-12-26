"""Welt „Palmenhaus“: Netz, Texturen und Licht aus docs/welten/palmen/karte.json. Aufruf und Schalter siehe weltbau.py.
   Teile: Laubatlas aus einzelnen Blättern, Pflanzen, Gusseisen und Glas, Stein und Fels, Gärtnerei, Park draußen. """
from weltbau import *
K = start('palmen'); SONNE = v3(*ORT.karte['sonne']); R_ = random.Random(21); TAU = math.tau
TRAUF, SCHIFF, GAL = 5.4, 8.4, 3.
def zu(a=1., b=None): return R_.random() * a if b is None else a + R_.random() * (b - a)
def ein(v): v = np.asarray(v, 'f8'); return v / max(np.linalg.norm(v), 1e-9)
def misch(a, b, t): return tuple(x + (y - x) * t for x, y in zip(a, b))

# ---------------------------------------------------------------- Laubatlas
def oeffnung(name): return np.asarray(Image.open(f'{ORT.acg}/{name}_1K-JPG_{name}_1K-JPG_Opacity.jpg').convert('L').resize((1024, 1024), Image.LANCZOS)).astype('f') / 255
BLATT = {}
def blaetter(name, quer=False, hell=1., satt=1., ton=(1, 1, 1), n=99):
    """Einzelne Blätter eines Satzes ausschneiden: Stiel links, Spitze rechts. quer: Blätter liegen in der Vorlage schon waagerecht."""
    s = (name, hell, satt, ton)
    if s in BLATT: return BLATT[s]
    f = feld(bild(name, g=1024)); m = grau(f)[..., None]; f = np.clip((m + (f - m) * satt) * hell * np.array(ton, 'f'), 0, 1); a = oeffnung(name); k = np.asarray(Image.fromarray((a * 255).astype('u1')).resize((128, 128), Image.BOX)) > 60; aus, da = [], np.zeros_like(k)
    for y, x in zip(*np.nonzero(k)):
        if da[y, x]: continue
        st, l = [(y, x)], []; da[y, x] = True
        while st:
            p = st.pop(); l.append(p)
            for d in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                q = (p[0] + d[0], p[1] + d[1])
                if 0 <= q[0] < 128 and 0 <= q[1] < 128 and k[q] and not da[q]: da[q] = True; st.append(q)
        if len(l) < 25: continue
        l = np.array(l); y0, x0 = np.maximum(l.min(0) * 8 - 8, 0); y1, x1 = np.minimum(l.max(0) * 8 + 16, 1024); b = als(np.concatenate([f[y0:y1, x0:x1], a[y0:y1, x0:x1, None]], -1)); aus.append(b if quer else b.transpose(Image.ROTATE_270))
    aus = sorted(aus, key=lambda b: -b.width)[:n]; BLATT[s] = aus; return aus
class Blattwerk:
    """Kleine Leinwand mit Alpha. lege() setzt ein Blatt mit dem Stiel auf (x, y), Winkel im Bild gegen den Uhrzeiger, darunter ein weicher Schatten."""
    def __init__(s, b, h): s.b = Image.new('RGBA', (b, h), (0, 0, 0, 0))
    def lege(s, bl, x, y, w, lang, breit=1., hell=1., ton=(1, 1, 1), schatten=.45):
        f = lang / bl.width; q = bl.resize((max(2, int(lang)), max(2, int(bl.height * f * breit))), Image.LANCZOS); a = np.asarray(q).astype('f') / 255; a[..., :3] *= hell * np.array(ton, 'f'); q = als(a); W_, H_ = q.size; g = Image.new('RGBA', (2 * W_ + 4, 2 * max(W_, H_) + 4), (0, 0, 0, 0)); g.paste(q, (W_ + 2, g.height // 2 - H_ // 2)); g = g.rotate(math.degrees(w), Image.BICUBIC)
        k = g.getbbox()
        if not k: return
        g = g.crop(k); ox, oy = int(round(x - (W_ + 2) + k[0])), int(round(y - (H_ and max(W_, H_) + 2) + k[1])); B, H = s.b.size; s_ = Image.new('RGBA', (B, H), (0, 0, 0, 0)); s_.paste(g, (ox, oy))
        if schatten:
            sa = np.asarray(s_.split()[3].filter(ImageFilter.GaussianBlur(5))).astype('f') / 255 * schatten; u = np.asarray(s.b).astype('f'); u[..., :3] *= (1 - sa)[..., None]; s.b = Image.fromarray(u.astype('u1'))
        s.b.alpha_composite(s_)
    def stiel(s, P, d0, d1, f, hell=1.):
        d = ImageDraw.Draw(s.b); n = len(P)
        for i in range(n - 1): w = d0 + (d1 - d0) * i / n; d.line([tuple(P[i]), tuple(P[i + 1])], fill=(*[int(255 * min(1, c * hell)) for c in f], 255), width=max(1, int(round(w)))); d.line([(P[i][0], P[i][1] - w * .25), (P[i + 1][0], P[i + 1][1] - w * .25)], fill=(*[int(255 * min(1, c * hell * 1.3)) for c in f], 255), width=max(1, int(w * .35)))

def wedel(b, h, saat, hell=1., gelb=.12, braun=.1, n=84, trocken=False):
    """Fiederwedel: Rippe in der Mitte, Fiedern beidseitig, zur Spitze kürzer und flacher."""
    r = random.Random(saat); q = Blattwerk(b, h); m = h / 2; bl = blaetter('Foliage001', hell=2.0, satt=.85, ton=(1.05, 1., .8)); bl = [x for x in bl if x.height < 90][:7]; rippe = (.42, .40, .22) if not trocken else (.42, .31, .19); x0 = b * .10
    for dunkel in (True, False):
        for i in range(n):
            t = (i + r.random() * .6) / n; x = x0 + (b * .985 - x0) * t; l = h * .66 * min(1, .45 + t * 3.4) * (1 - .55 * max(0, (t - .55) / .45) ** 1.6) * (.9 + .2 * r.random()); w = math.radians(62 - 36 * t + r.gauss(0, 4))
            for s in (1, -1):
                if (i + (s > 0)) % 2 == dunkel: continue
                k = (.62 if dunkel else 1.) * (.82 + .3 * r.random()) * hell; to = (1, 1, 1); z = r.random()
                if trocken: to = misch((1.35, .92, .62), (1.05, .74, .5), z); k *= .75
                elif z < gelb: to = (1.35, 1.08, .55)
                elif z < gelb + braun: to = (1.2, .82, .5); k *= .8
                q.lege(r.choice(bl), x, m + r.gauss(0, 1), s * (w + (r.gauss(0, .12) if trocken else 0)), min(l * (1. if not trocken else .5 + .5 * r.random()), (b - x) / max(.2, math.cos(w)) * .98 + 6), 1.9, k, to, .3)
    q.stiel([(x, m) for x in np.linspace(0, b * .97, 24)], h * .034, 2, rippe, hell); return q.b
def farnwedel(b, h, saat, hell=1.):
    r = random.Random(saat); q = Blattwerk(b, h); m = h / 2; n = 52; bl = blaetter('LeafSet013', hell=1.45, satt=.95, ton=(.85, 1.05, .75))[:4]
    for i in range(n):
        t = i / n; x = b * (.07 + .90 * t); l = h * .53 * math.sin(math.pi * min(1, .16 + t * .86)) ** .8 * (1 - .15 * t) + 6
        for s in (1, -1): q.lege(r.choice(bl), x, m, s * math.radians(76 - 30 * t + r.gauss(0, 3)), l, 1.15, hell * (.75 + .4 * r.random()) * (1.15 if s > 0 else .92), schatten=.25)
    q.stiel([(x, m) for x in np.linspace(0, b * .97, 20)], h * .035, 2, (.34, .36, .16)); return q.b
def grossblatt(b, h, satz, saat, hell, ton, risse=0, satt=.9, schlitze=0, welche=0):
    """Ein großes Blatt aus einem kleinen Vorbild, mit Rissen (Banane) oder Schlitzen (Monstera)."""
    r = random.Random(saat); bl = blaetter(satz, satz in ('LeafSet023',), hell, satt, ton)[welche].resize((b - 6, h - 6), Image.LANCZOS); g = Image.new('RGBA', (b, h), (0, 0, 0, 0)); g.paste(bl, (3, 3)); a = Image.new('L', (b, h), 0); d = ImageDraw.Draw(a); m = h / 2
    for i in range(risse):
        t = .18 + .74 * (i + r.random() * .7) / risse; s = r.choice((1, -1)); x = b * t; e = r.choice((.12, .25, .5, .75)); w = 3 + 14 * r.random(); d.polygon([(x + h * .22 * e, m + s * m * e), (x + h * .55 - w, m + s * m * 1.1), (x + h * .55 + w, m + s * m * 1.1)], fill=255)
    for i in range(schlitze):
        t = .2 + .66 * (i // 2) / max(1, schlitze // 2 - 1); s = 1 if i % 2 else -1; x = b * t; e = .38; w = b * .036; d.polygon([(x, m + s * m * e), (x + b * .10 - w, m + s * m * 1.1), (x + b * .10 + w, m + s * m * 1.1)], fill=255); d.ellipse((x - w * .6, m + s * m * e - w * .6, x + w * .6, m + s * m * e + w * .6), fill=255)
    f = np.asarray(g).astype('f') / 255; f[..., 3] *= 1 - np.asarray(a.filter(ImageFilter.GaussianBlur(1))).astype('f') / 255; yy, xx = np.mgrid[0:h, 0:b]; rip = np.sin((xx / b * 60 + np.abs(yy - m) / m * -9)) * .5 + .5; f[..., :3] *= (.90 + .14 * rip * (np.abs(yy - m) > 5))[..., None]; mitte = np.clip(1 - np.abs(yy - m) / (3 + 6 * (1 - xx / b)), 0, 1)[..., None]; f[..., :3] = f[..., :3] * (1 - mitte * .6) + mitte * .6 * np.array([.62, .68, .35]); return als(f)
def strauss(b, h, saat, teile, n, r0=.12, von=.16, bis=.34, blueten=None):
    """Büschel: Blätter strahlen aus der Mitte, außen größer sichtbar, innen dunkel. teile = [(Blätterliste, hell, ton)]"""
    r = random.Random(saat); q = Blattwerk(b, h); g = min(b, h)
    for i in range(n):
        t = i / n; w = i * 2.399 + r.gauss(0, .3); d = (1 - t) ** .75 * (.5 - bis * .8); x, y = b / 2 + math.cos(w) * d * b, h / 2 - math.sin(w) * d * h; l, hell, ton = r.choice(teile); lg, w = g * (von + (bis - von) * r.random()), w + r.gauss(0, .55); x, y = x - math.cos(w) * lg * .45 * t, y + math.sin(w) * lg * .45 * t; q.lege(r.choice(l), x, y, w, lg, 1., hell * (.55 + .5 * t + .2 * r.random()), ton, .5)
    if blueten: blueten(q, r)
    return q.b
def ranke(b, h, saat, dicht=46):
    r = random.Random(saat); q = Blattwerk(b, h); m = h / 2; X = np.linspace(4, b * .95, 40); Y = m + np.sin(X / b * 9 + saat) * h * .10 + np.sin(X / b * 23) * h * .05; q.stiel(list(zip(X, Y)), 6, 2, (.30, .24, .14)); bl = blaetter('LeafSet029', True, 1.05, .95, (.92, 1, .85))[:6] + blaetter('LeafSet023', True, .85, .9, (.8, 1, .8))[:2]
    for i in range(dicht): t = (i + r.random()) / dicht; x = b * .95 * t; y = np.interp(x, X, Y); q.lege(r.choice(bl), x, y, r.gauss(-.2, .5) + (1 if i % 2 else -1) * 1.0, h * (.44 - .16 * t) * (.8 + .4 * r.random()), 1, .7 + .45 * r.random(), schatten=.4)
    return q.b
def faecher(g, saat):
    r = random.Random(saat); q = Blattwerk(g, g); bl = [x for x in blaetter('Foliage001', hell=1.9, satt=.9, ton=(1., 1., .8)) if x.height < 90][:7]; c = (g * .5, g * .60); q.stiel([(g * .5, g * .995), c], 9, 7, (.42, .44, .22))
    for lage_ in (0, 1):
        for i in range(30): w = math.radians(-28 + 236 * (i + .5 * lage_) / 29.5); l = g * (.56 if math.sin(w) > .3 else .47) * (.92 + .1 * r.random()); q.lege(r.choice(bl), *c, w, min(l, (g * .5 - 4) / max(.01, abs(math.cos(w))), (g * .6 - 4) / max(.01, math.sin(w)) if w > 0 and math.sin(w) > 0 else 9e9), 1.9, .62 + .28 * lage_ + .16 * r.random(), schatten=.35)
    return q.b
def grasbusch(b, h, saat):
    r = random.Random(saat); q = Blattwerk(b, h); bl = [x for x in blaetter('Foliage001', hell=1.9, satt=.9) if x.height < 90][:7] + blaetter('Foliage008', True, 1.5, .8)[:4]
    for i in range(46): t = i / 46; w = math.pi / 2 + r.gauss(0, .5); l = h * (.95 - .35 * abs(w - 1.57)) * (.6 + .4 * r.random()); q.lege(r.choice(bl), b / 2 + r.gauss(0, b * .07), h - 3, w, l, 1.3, .5 + .5 * t + .2 * r.random(), misch((1, 1, 1), (1.3, 1.05, .6), r.random() ** 3), .3)
    return q.b
def bougain(q, r):
    bl = blaetter('LeafSet018', hell=1.5, satt=0.)
    for i in range(120):
        w, d = r.random() * TAU, abs(r.gauss(0, .26)); x, y = q.b.width * (.5 + math.cos(w) * d), q.b.height * (.5 + math.sin(w) * d); t = misch((1.05, .16, .52), (1.1, .34, .72), r.random())
        for k in range(3): q.lege(r.choice(bl), x, y, r.random() * 1 + k * 2.1, 26 + 14 * r.random(), 1.1, .75 + .35 * i / 120, t, .22)
def orangen(q, r):
    for i in range(9):
        w, d = r.random() * TAU, .1 + .26 * r.random(); x, y, g = q.b.width * (.5 + math.cos(w) * d), q.b.height * (.5 + math.sin(w) * d), 25; yy, xx = np.mgrid[-1:1:50j, -1:1:50j]; rr = np.hypot(xx, yy); li = np.clip(.55 - .35 * yy - .25 * xx, .25, 1.1); a = np.zeros((50, 50, 4), 'f'); a[..., :3] = li[..., None] * np.array([1., .50, .06]); a[..., 3] = np.clip((1 - rr) * 14, 0, 1); q.b.alpha_composite(als(a), (int(x - 25), int(y - 25)))
FELD = dict(wedel1=(0, 0, 1400, 316), wedel2=(0, 322, 1400, 316), faecher=(1408, 0, 640, 640), duerr=(0, 644, 1000, 236), farn=(1008, 644, 1036, 236), banane=(0, 888, 1000, 280), gras=(1008, 888, 560, 280), taro=(1576, 888, 468, 280), efeu=(0, 1180, 480, 480), busch=(488, 1180, 480, 480), bougain=(976, 1180, 480, 480), orange=(1464, 1180, 480, 480),
            ranke1=(0, 1668, 1000, 180), ranke2=(0, 1856, 1000, 180), monstera=(1008, 1668, 376, 376), seerose=(1392, 1668, 184, 184), bluete=(1392, 1860, 184, 184), farnbusch=(1584, 1668, 460, 376))
def laubatlas():
    z = f"{ORT.zw}/laub_{hashlib.md5(open(__file__).read().split('# ---------------------------------------------------------------- Laubatlas')[1].split('# ----')[0].encode()).hexdigest()[:8]}.png"
    [TEXTUREN.add(n) for n in ('Foliage001', 'Foliage008', 'FlowerSet001', 'LeafSet004', 'LeafSet013', 'LeafSet017', 'LeafSet018', 'LeafSet020', 'LeafSet022', 'LeafSet023', 'LeafSet029')]
    if os.path.exists(z): return Image.open(z).convert('RGBA')
    b = Image.new('RGBA', (2048, 2048), (0, 0, 0, 0)); setz = lambda n, q: b.paste(q.crop((0, 0, FELD[n][2], FELD[n][3])), FELD[n][:2]); g = lambda n: FELD[n][2:]
    setz('wedel1', wedel(*g('wedel1'), 1, 1.0, .06, .02)); setz('wedel2', wedel(*g('wedel2'), 2, .95, .25, .16)); setz('duerr', wedel(*g('duerr'), 3, 1., n=64, trocken=True)); setz('farn', farnwedel(*g('farn'), 4)); setz('faecher', faecher(640, 5)); setz('gras', grasbusch(*g('gras'), 6))
    setz('banane', grossblatt(*g('banane'), 'LeafSet022', 7, 1.0, (.92, 1.02, .70), risse=9, welche=1)); setz('taro', grossblatt(*g('taro'), 'LeafSet023', 8, .92, (.80, 1., .80), welche=0)); setz('monstera', grossblatt(*g('monstera'), 'LeafSet023', 9, .72, (.72, 1., .78), schlitze=10, welche=1))
    glanz, rund, herz = blaetter('LeafSet022', hell=.95, satt=.9, ton=(.85, 1, .8))[:5], blaetter('LeafSet018', hell=.75, satt=.85, ton=(.8, 1, .75)), blaetter('LeafSet004', hell=1.7, satt=.8, ton=(.95, 1, .9)); ef = blaetter('LeafSet017', hell=.92, satt=1.35, ton=(.78, 1, .62)) + blaetter('LeafSet029', True, .85, .9)[:4]
    setz('busch', strauss(480, 480, 10, [(glanz, 1, (1, 1, 1)), (rund, 1, (1, 1, 1)), (herz, 1, (1, 1, 1))], 90)); setz('efeu', strauss(480, 480, 11, [(ef, 1, (1, 1, 1))], 150, von=.12, bis=.22)); setz('bougain', strauss(480, 480, 12, [(rund, .9, (1, 1, 1))], 60, von=.12, bis=.2, blueten=bougain)); setz('orange', strauss(480, 480, 13, [(glanz, .8, (.8, 1, .85)), (herz, .9, (.9, 1, .9))], 95, von=.15, bis=.27, blueten=orangen))
    setz('ranke1', ranke(1000, 180, 14)); setz('ranke2', ranke(1000, 180, 15, 34)); fr = farnwedel(460, 120, 16); q = Blattwerk(460, 376); r = random.Random(17)
    for i in range(20): w = math.pi / 2 + (i / 19 - .5) * 3.0 * (1 if i % 2 else .8); q.lege(fr, 230, 340, w, 216 if abs(w - 1.57) > .9 else 320 * (.8 + .2 * r.random()), 1, .6 + .02 * i + .15 * r.random(), schatten=.4)
    setz('farnbusch', q.b); q = Blattwerk(184, 184); l = herz[0].resize((176, 176), Image.LANCZOS); a = np.asarray(l).astype('f') / 255; a[..., :3] *= np.array([1.05, 1.1, .75]); g_ = Image.new('RGBA', (184, 184), (0, 0, 0, 0)); g_.paste(als(a), (4, 4)); setz('seerose', g_)
    q = Blattwerk(184, 184); bl = blaetter('LeafSet018', hell=1.4, satt=0.)
    for ring, (n, l, h) in enumerate(((9, 88, .8), (8, 66, .95), (6, 44, 1.08))): [q.lege(r.choice(bl), 92, 92, i * TAU / n + ring * .3, l, .9, h, (1, .72 + .1 * ring, .84), .3) for i in range(n)]
    d = ImageDraw.Draw(q.b); d.ellipse((80, 80, 104, 104), fill=(236, 190, 60, 255)); setz('bluete', q.b); b.save(z); return b
def ausfuellen(b):
    """Farbe unter den durchsichtigen Stellen aus den Nachbarn holen, sonst bekommen Blätter dunkle Ränder."""
    f = np.asarray(b).astype('f') / 255; a = f[..., 3:]; c = f[..., :3] * a; w = a.copy(); H, B = a.shape[:2]; aus, da = c / np.maximum(w, 1e-4), w > .5
    for g in (2, 4, 8, 16, 32): k = lambda x, m: np.stack([np.asarray(Image.fromarray(x[..., i]).resize((B // g, H // g), Image.BOX).resize((B, H), Image.BILINEAR)) for i in range(m)], -1); cw, ww = k(c, 3), k(w, 1); n = cw / np.maximum(ww, 1e-4); aus = np.where(da, aus, np.where(ww > .004, n, aus)); da = da | (ww > .02)
    return als(np.concatenate([aus, a], -1))
ATLAS = {}
def tex_laub():
    b = laubatlas(); f = np.asarray(ausfuellen(b)).astype('f') / 255; f[..., 3] = np.round(np.clip(f[..., 3] * 1.25, 0, 1) * 6) / 6; return dict(farbe=als(f), orm=orm(np.full((8, 8), .52, 'f')))
def umrisse():
    """Zu jedem Feld: Ausdehnung der Deckung entlang der Länge (Streifen) und ein Achteck darum (Karten)."""
    a = np.asarray(laubatlas())[..., 3]
    for n, (x, y, b, h) in FELD.items():
        q = a[y:y + h, x:x + b] > 90; yy, xx = np.nonzero(q); d = [(math.cos(i * TAU / 8), math.sin(i * TAU / 8)) for i in range(8)]; s = [(xx / b * c + yy / h * e).max() + .004 for c, e in d]; e = []
        for i in range(8): A = np.array([d[i], d[(i + 1) % 8]]); e.append(np.linalg.solve(A, [s[i], s[(i + 1) % 8]]))
        ATLAS[n] = dict(q=q, acht=np.clip(np.array(e), 0, 1))
def grenze(name, n):
    """Je Abschnitt (n + 1 Stützstellen) Breite oben und unten in Anteilen der halben Feldhöhe."""
    s = (name, n)
    if s not in ATLAS:
        q = ATLAS[name]['q']; h, b = q.shape; o, u = [], []
        for i in range(n): t = q[:, b * i // n:max(b * i // n + 1, b * (i + 1) // n)].any(1); w = np.flatnonzero(t); o.append((h / 2 - w[0]) / (h / 2) if len(w) else 0); u.append((w[-1] + 1 - h / 2) / (h / 2) if len(w) else 0)
        f = lambda l: np.array([l[0]] + [max(l[i - 1], l[i]) for i in range(1, n)] + [l[-1]]); ATLAS[s] = (np.clip(f(o), .04, 1), np.clip(f(u), .04, 1))
    return ATLAS[s]

# ---------------------------------------------------------------- Laub ins Netz
def sonnig(stoff, P, uv, L, ins, farbe, weich=.62):
    """Blattflächen zeigen beim Backen immer zur Sonne: Gegenlicht scheint durch, von unten sieht man die beschienene Seite."""
    P = np.asarray(P, 'f8'); uv = np.asarray(uv, 'f8'); L = np.asarray(L, 'f8'); so = Z.M[:3, :3].T @ SONNE; f = np.asarray(farbe, 'f8'); f = np.broadcast_to(f, P.shape).copy()
    n = np.cross(P[:, 1] - P[:, 0], P[:, -1] - P[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); w = n @ so < 0; P[w] = P[w][:, ::-1]; uv[w] = uv[w][:, ::-1]; L[w] = L[w][:, ::-1]; f[w] = f[w][:, ::-1]; n[w] *= -1; N = n * (1 - weich) + so * weich; N /= np.linalg.norm(N, axis=1, keepdims=True); gib(stoff, P, uv, f, np.repeat(N[:, None], P.shape[1], 1), L, ins)
def streif(name, C, seite, breite, farbe=(1, 1, 1), falte=.25, hoch=None, licht=9., spitze=1.):
    """Wedel oder Ranke entlang der Punkte C, seite = Querrichtung je Punkt, falte hebt (+) oder senkt (−) die Ränder. farbe am Stiel, spitze = Faktor zum Ende hin."""
    C = np.asarray(C, 'f8'); n = len(C) - 1; S_ = np.asarray(seite, 'f8'); S_ = np.broadcast_to(S_, C.shape) if S_.ndim == 1 else S_; tan = np.gradient(C, axis=0); H_ = np.cross(S_, tan); H_ /= np.maximum(np.linalg.norm(H_, axis=1, keepdims=True), 1e-9); H_[H_[:, 1] < 0] *= -1; o, u = grenze(name, n); x, y, b, h = FELD[name]; hb = breite / 2; A = C + (S_ * hb + H_ * falte * hb) * o[:, None]; B_ = C + (-S_ * hb + H_ * falte * hb) * u[:, None]
    s = np.linspace(0, 1, n + 1); U = (x + s * b) / 2048; vm, vo, vu = np.full(n + 1, (y + h / 2) / 2048), (y + h / 2 - o * h / 2) / 2048, (y + h / 2 + u * h / 2) / 2048; P, T, L, F = [], [], [], []; f = np.asarray(farbe, 'f8')
    for i in range(n):
        g0, g1 = f * (1 + (spitze - 1) * s[i]), f * (1 + (spitze - 1) * s[i + 1])
        for R1, v1, l1 in ((A, vo, 1.), (B_, vu, 0.)): P.append([C[i], C[i + 1], R1[i + 1], R1[i]]); T.append([(U[i], vm[i]), (U[i + 1], vm[i + 1]), (U[i + 1], v1[i + 1]), (U[i], v1[i])]); L.append([(s[i], .5), (s[i + 1], .5), (s[i + 1], l1), (s[i], l1)]); F.append([g0, g1, g1, g0])
    l = np.linalg.norm(np.diff(C, axis=0), axis=1).sum(); sonnig('laub', P, T, L, insel(max(6, l * licht), max(3, breite * licht * .7)), F)
def bogenlinie(P0, richtung, hoch, lang, fall, n=6, dreh=0.):
    """Punkte eines Wedels: startet im Winkel hoch, neigt sich entlang der Länge um fall (rad)."""
    P = [v3(*P0)]; w = hoch
    for i in range(n): P.append(P[-1] + v3(math.sin(richtung + dreh * i / n) * math.cos(w), math.sin(w), math.cos(richtung + dreh * i / n) * math.cos(w)) * lang / n); w -= fall / n * (.5 + i / max(1, n - 1))
    return np.array(P), v3(math.cos(richtung), 0, -math.sin(richtung))
def blattkarte(name, M_, U, V, farbe=(1, 1, 1), licht=6., biegung=0.):
    """Einzelne Karte um den Punkt M_: U = halbe Breite, V = halbe Höhe (Vektoren), auf das Achteck beschnitten."""
    M_, U, V = v3(*M_), v3(*U), v3(*V)
    if name in ('efeu', 'busch', 'bougain', 'farnbusch', 'gras', 'seerose'):
        x, y, b, h = FELD[name]; c = np.array([[-1, -1], [1, -1], [1, 1], [-1, 1]], 'f8') * (.93 if h > 300 and b == h else 1.); P = M_ + c[:, :1] * U + c[:, 1:] * V; uv = np.array([[(x + (u * .5 + .5) * b) / 2048, (y + (.5 - v * .5) * h) / 2048] for u, v in c]); sonnig('laub', [P], [uv], [VOLL], insel(max(3, 2 * np.linalg.norm(U) * licht), max(3, 2 * np.linalg.norm(V) * licht)), farbe); return
    a = ATLAS[name]['acht']; x, y, b, h = FELD[name]; k = a * 2 - 1; P = M_ + k[:, :1] * U - k[:, 1:] * V
    if biegung: P = P + ein(np.cross(U, V)) * (-(k ** 2).sum(1) * biegung)[:, None]
    uv = (np.array([x, y]) + a * [b, h]) / 2048; I = [(0, 1, 2, 3), (0, 3, 4, 7), (7, 4, 5, 6)]; ins = insel(max(3, 2 * np.linalg.norm(U) * licht), max(3, 2 * np.linalg.norm(V) * licht)); sonnig('laub', P[np.array(I)], uv[np.array(I)], a[np.array(I)], ins, np.broadcast_to(np.asarray(farbe, 'f8'), (3, 4, 3)))

GRUEN = (.74, .90, .70)
def krone(x, y, z, n=18, lang=3., breit=.95, saat=0, alt=4, hoch=(1.35, -.35), art=('wedel1', 'wedel2'), farbe=GRUEN, seg=5, fall=1.25):
    """Palmkrone: junge Wedel steil in der Mitte, alte hängend außen, darunter dürre am Stamm."""
    r = random.Random(saat)
    for i in range(n):
        t = i / max(1, n - 1); w = i * 2.399 + r.gauss(0, .12); h = hoch[0] + (hoch[1] - hoch[0]) * t ** .8 + r.gauss(0, .06); l = lang * (.78 + .22 * math.sin(math.pi * min(1, .25 + t * .8))) * r.uniform(.92, 1.06); C, S_ = bogenlinie((x + math.sin(w) * .10, y + .1 * (1 - t), z + math.cos(w) * .10), w, h, l, fall * r.uniform(.8, 1.2) * (.75 + .5 * t), seg, r.gauss(0, .15)); d = r.uniform(.86, 1.) * (1 - .12 * t); streif(art[1] if t > .72 and r.random() < .7 else art[0], C, S_, breit * r.uniform(.92, 1.08), tuple(np.array(farbe) * d), .34 - .55 * t, spitze=1.05)
    for i in range(alt): w = r.random() * TAU; C, S_ = bogenlinie((x + math.sin(w) * .16, y - .1, z + math.cos(w) * .16), w, -.75 - .3 * r.random(), lang * r.uniform(.5, .68), .75, 4); streif('duerr', C, S_, breit * .75, (.9, .86, .8), -.3)
def farn(x, y, z, r0=.7, n=9, saat=0, hoch=.95, farbe=(1, 1, 1), art='farn', breit=.23, fall=1.5, seg=None):
    r = random.Random(saat); seg = seg or (3 if r0 < .8 else 4)
    for i in range(n): w = i * TAU / n + r.gauss(0, .2); C, S_ = bogenlinie((x, y, z), w, hoch + r.gauss(0, .15), r0 * r.uniform(.8, 1.15), fall, seg); streif(art, C, S_, breit * r0 / .7 * r.uniform(.9, 1.1), tuple(np.array(farbe) * [.68, .84, .72] * r.uniform(.75, 1.)), .1, licht=8)
def tuff(x, z, g=.4, y=0., saat=0, art='gras', farbe=(.95, 1, .85)):
    r = random.Random(saat); w = r.random() * 3
    for i in range(2): c, s = math.cos(w + i * 1.6), math.sin(w + i * 1.6); blattkarte(art, (x, y + g * .5 - .02, z), (c * g * .9, 0, s * g * .9), (s * .1 * g, g * .5, -c * .1 * g), farbe)
def grossblatter(x, y, z, art, n, lang, breit, saat, hoch=1.05, stiel=.55, farbe=(1, 1, 1), fall=1.1, dicke=.018):
    """Staude mit großen Blättern auf Stielen: Banane, Taro, Monstera."""
    r = random.Random(saat)
    for i in range(n):
        w = i * 2.399 + r.gauss(0, .2); h = hoch + r.gauss(0, .16); st = lang * stiel * r.uniform(.7, 1.15); a = v3(x, y, z); e = a + v3(math.sin(w) * math.cos(h), math.sin(h), math.cos(w) * math.cos(h)) * st
        if dicke: balken('laub', a, e, dicke, None) if False else STIEL(a, e, dicke)
        C, S_ = bogenlinie(e, w, h - .35, lang * r.uniform(.85, 1.1), fall, 4); streif(art, C, S_, breit * r.uniform(.9, 1.1), tuple(np.array(farbe) * r.uniform(.8, 1.)), .22, licht=8)
def STIEL(a, e, d):
    """Blattstiel: drei schmale Flächen mit Rippenfarbe aus dem Atlas."""
    x, y, b, h = FELD['wedel1']; u = ((x + 4) / 2048, (y + h / 2 - 3) / 2048, (x + 90) / 2048, (y + h / 2 + 3) / 2048); X, Y = achsen(e - a); k = [X * math.cos(w) * d + Y * math.sin(w) * d for w in (0, TAU / 3, 2 * TAU / 3)]
    sonnig('laub', [[a + k[i], a + k[(i + 1) % 3], e + k[(i + 1) % 3] * .6, e + k[i] * .6] for i in range(3)], [[(u[0], u[1]), (u[0], u[3]), (u[2], u[3]), (u[2], u[1])]] * 3, [[(0, 1), (1, 1), (1, 0), (0, 0)]] * 3, insel(3, max(3, np.linalg.norm(e - a) * 5)), (.9, .95, .8))
def haenge(x, y, z, lang, saat=0, breit=.34, farbe=(1, 1, 1), quer=None):
    """Hängende Ranke von (x, y, z) abwärts."""
    r = random.Random(saat); n = max(2, round(lang / .7)); w = r.random() * TAU if quer is None else quer; C = [(x + r.gauss(0, .05) * i, y - lang * i / n, z + r.gauss(0, .05) * i) for i in range(n + 1)]; streif(r.choice(('ranke1', 'ranke2')), C, (math.cos(w), 0, math.sin(w)), breit, tuple(np.array(farbe) * [.66, .80, .66]), .0, licht=7)
def bewuchs(O, U, V, n, saat, art='efeu', g=.55, ab=.05, farbe=(1, 1, 1)):
    """Kletterpflanze auf einer Fläche O + u U + v V: Triebe wachsen vom unteren Rand schräg nach oben, die Karten überlappen und werden nach oben kleiner. n Karten insgesamt."""
    r = random.Random(saat); O, U, V = v3(*O), v3(*U), v3(*V); N = ein(np.cross(U, V)); a, b = ein(U), ein(V); lu, lv = np.linalg.norm(U), np.linalg.norm(V); rest = n
    while rest > 0:
        u, v, w = r.random() * lu, r.random() * .1, r.gauss(0, .3); hoch_ = lv * r.uniform(.25, 1.) ** .8; q = g * r.uniform(.9, 1.2)
        while v < hoch_ and rest > 0:
            k = q * (1.05 - .55 * v / max(lv, .1)); d = r.random() * TAU; c, s_ = math.cos(d) * k, math.sin(d) * k; u = min(lu, max(0, u)); blattkarte(art, O + a * u + b * min(v, lv) + N * (ab + r.random() * .08), a * c + b * s_ + N * r.gauss(0, .07) * k, -a * s_ + b * c + N * r.gauss(0, .07) * k, tuple(np.array(farbe) * [.72, .86, .66] * r.uniform(.62, 1.) * (.82 + .18 * v / max(lv, .1))), 6, .10); rest -= 1; w += r.gauss(0, .35) - .2 * w; v += k * .85 * math.cos(w) + .02; u += k * .85 * math.sin(w)

# ---------------------------------------------------------------- Texturen
GIT = dict(gelaender=(0, 0, 400, 400), fachwerk=(408, 0, 300, 200), konsole=(712, 0, 300, 300), fries=(0, 408, 500, 96), kamm=(512, 408, 500, 96), bogen=(408, 208, 300, 190))
def tex_gitter():
    """1024x512 mit Alpha: gusseiserner Zierrat, einmal gezeichnet, Farbe kommt aus den Ecken."""
    s = 4; b = Image.new('L', (1024 * s, 512 * s), 0); d = ImageDraw.Draw(b); y0 = x0 = 0
    def li(P, w): d.line([((x0 + x) * s, (y0 + y) * s) for x, y in P], fill=255, width=int(w * s), joint='curve'); [d.ellipse(((x0 + x - w / 2) * s, (y0 + y - w / 2) * s, (x0 + x + w / 2) * s, (y0 + y + w / 2) * s), fill=255) for x, y in (P[0], P[-1])]
    def ring(x, y, r, w): d.ellipse(((x0 + x - r) * s, (y0 + y - r) * s, (x0 + x + r) * s, (y0 + y + r) * s), outline=255, width=int(w * s))
    def punkt(x, y, r): d.ellipse(((x0 + x - r) * s, (y0 + y - r) * s, (x0 + x + r) * s, (y0 + y + r) * s), fill=255)
    def bogen(x, y, r, a, e, w): li([(x + r * math.cos(t), y - r * math.sin(t)) for t in np.linspace(math.radians(a), math.radians(e), 24)], w)
    def schnecke(x, y, r, a, dreh, w, um=1.4): li([(x + r * (1 - .78 * t) * math.cos(math.radians(a) + dreh * t * um * TAU), y - r * (1 - .78 * t) * math.sin(math.radians(a) + dreh * t * um * TAU)) for t in np.linspace(0, 1, 40)], w); q = math.radians(a) + dreh * um * TAU; punkt(x + r * .22 * math.cos(q), y - r * .22 * math.sin(q), w * 1.1)
    x0, y0, B, H = GIT['gelaender']                               # 1 m x 1 m, läuft waagerecht weiter
    li([(0, 372), (400, 372)], 16); li([(0, 300), (400, 300)], 9); li([(0, 96), (400, 96)], 9); li([(0, 12), (400, 12)], 22)
    for i in range(4): x = 50 + i * 100; li([(x, 12), (x, 390)], 11); ring(x + 50 if i < 3 else 400, 54, 32, 8); ring(x + 50 if i < 3 else 0, 336, 26, 7)
    for i in range(4):
        x = 50 + i * 100; ring((x + 50) % 400, 198, 40, 8); [schnecke((x + 50 * q) % 401, 150, 34, 90, -q, 7, .9) for q in (.55,)]; [schnecke((x + 50 * q) % 401, 246, 34, 270, q, 7, .9) for q in (.55,)]; punkt((x + 50) % 400, 198, 13); li([((x + 50) % 400, 96), ((x + 50) % 400, 160)], 7); li([((x + 50) % 400, 238), ((x + 50) % 400, 300)], 7)
    x0, y0, B, H = GIT['fachwerk']; li([(0, 6), (300, 6)], 12); li([(0, 194), (300, 194)], 12)
    for i in range(2): x = 75 + 150 * i; ring(x, 100, 70, 11); ring(x, 100, 30, 9); [li([(x + 30 * math.cos(w), 100 + 30 * math.sin(w)), (x + 70 * math.cos(w), 100 + 70 * math.sin(w))], 9) for w in (.785, 2.356, 3.927, 5.498)]; li([((x + 75) % 300, 6), ((x + 75) % 300, 194)], 11)
    li([(0, 6), (0, 194)], 14)
    x0, y0, B, H = GIT['konsole']; li([(8, 0), (8, 292)], 16); li([(0, 8), (292, 8)], 16); li([(10 + 280 * (1 - math.cos(t)), 290 - 280 * math.sin(t)) for t in np.linspace(0, math.pi / 2, 30)], 14); schnecke(92, 92, 66, 200, 1, 11, 1.2); ring(44, 200, 22, 8); ring(200, 44, 22, 8); punkt(44, 200, 8); punkt(200, 44, 8)
    x0, y0, B, H = GIT['fries']; li([(0, 7), (500, 7)], 14)
    for i in range(5): x = 50 + i * 100; ring(x, 48, 32, 8); punkt(x, 48, 12); bogen(x + 50 if i < 4 else 500, 14, 26, 180, 360, 8); li([(x, 80), (x, 90)], 9); punkt(x, 88, 7)
    bogen(0, 14, 26, 180, 360, 8)
    x0, y0, B, H = GIT['kamm']; li([(0, 90), (500, 90)], 12)
    for i in range(5): x = 50 + i * 100; li([(x, 90), (x, 22)], 9); d.polygon([((x0 + x - 13) * s, (y0 + 30) * s), ((x0 + x) * s, (y0 + 2) * s), ((x0 + x + 13) * s, (y0 + 30) * s)], fill=255); schnecke(x - 25, 60, 24, 0, 1, 7, .8); schnecke(x + 25, 60, 24, 180, -1, 7, .8)
    x0, y0, B, H = GIT['bogen']; li([(0, 6), (300, 6)], 12); li([(6 + 144 * (1 - math.cos(t)), 188 - 176 * math.sin(t)) for t in np.linspace(0, math.pi, 50)], 12); [ring(x, 34, 22, 8) for x in (34, 266)]; bogen(150, 188, 70, 0, 180, 9); [li([(150 + 70 * math.cos(w), 188 - 70 * math.sin(w)), (150 + 146 * math.cos(w), 188 - 172 * math.sin(w))], 9) for w in (.785, 1.571, 2.356)]
    a = np.asarray(b.resize((1024, 512), Image.BOX)).astype('f') / 255; w = np.asarray(Image.fromarray((a * 255).astype('u1')).filter(ImageFilter.GaussianBlur(2))).astype('f') / 255; gy, gx = np.gradient(w); h = np.clip(.86 - gy * 2.2 - gx * 1.2, .45, 1.) * (.88 + .16 * rauschen(512, 1024, 40, 3)); rost = np.clip((rauschen(512, 1024, 26, 9, 4) - .56) * 7, 0, .8)[..., None]
    f = np.repeat(h[..., None], 3, -1); f = f * (1 - rost) + rost * np.array([.42, .24, .14]); f = np.asarray(ausfuellen(als(np.concatenate([f, a[..., None]], -1)))).astype('f') / 255; return dict(farbe=als(f), orm=orm(np.full((8, 8), .55, 'f')))
def tex_glas():
    """4 x 4 Scheiben: 0 bis 7 klar mit Schmutz und Algen am Rand, 8 bis 10 zerbrochen, 11 bis 15 blind (gekalkt)."""
    g = 1024; q = 256; aus = np.zeros((g, g, 4), 'f'); r = np.random.default_rng(5); yy, xx = np.mgrid[0:q, 0:q] / (q - 1); rand = np.minimum.reduce([xx, 1 - xx, yy, 1 - yy]); n1, n2, n3 = rauschen(g, g, 10, 4, 5), rauschen(g, g, 34, 5, 4), feld(als(rauschen(48, g, 150, 6, 3)).resize((g, g), Image.BICUBIC))
    for i in range(16):
        a, b, c = (n[i // 4 * q:i // 4 * q + q, i % 4 * q:i % 4 * q + q] for n in (n1, n2, n3)); alge = np.clip((.13 - rand + (a - .5) * .28) * 7, 0, 1) * np.clip(.45 + yy * .8, 0, 1); staub = .035 + .11 * np.clip(c * 1.5 - .4, 0, 1) + .08 * np.clip(b - .45, 0, 1); al = np.clip(staub + alge * .75, 0, .95); f = np.array([.80, .85, .78]) * (1 - alge[..., None]) + np.array([.17, .25, .09]) * alge[..., None]
        if i >= 11: k = np.clip(.90 - .5 * np.clip((b * .5 + c * .5 - .60) * 5, 0, 1), .5, .95); al = np.maximum(al, k); hell = (.34 + .26 * a + .16 * c)[..., None]; f = np.array([.97, 1.02, .90]) * hell * (1 - alge[..., None] * .85) + np.array([.13, .18, .07]) * alge[..., None] * .85; lauf = np.clip((c - .55) * 4, 0, .5)[..., None] * yy[..., None]; f = f * (1 - lauf) + np.array([.22, .27, .15]) * lauf
        if 8 <= i <= 10:
            m = Image.new('L', (q, q), 255); d = ImageDraw.Draw(m); mx, my = r.uniform(.35, .65) * q, r.uniform(.3, .6) * q; n = 13; P = [(mx + math.cos(w) * l, my + math.sin(w) * l) for w, l in ((j * TAU / n, q * r.uniform(.22, .62)) for j in range(n))]; d.polygon(P, fill=0); [d.line([p, (p[0] + (p[0] - mx) * .5, p[1] + (p[1] - my) * .5)], fill=140, width=1) for p in P[::2]]; loch = np.asarray(m).astype('f') / 255; k = np.clip(np.abs(np.gradient(loch)[0]) + np.abs(np.gradient(loch)[1]), 0, 1); al = al * loch + k * .5; f = f * (1 - k[..., None] * .6) + k[..., None] * .6
        aus[i // 4 * q:i // 4 * q + q, i % 4 * q:i % 4 * q + q] = np.concatenate([np.clip(f, 0, 1), al[..., None]], -1)
    return dict(farbe=als(aus))
def tex_zeichen():
    """2048 x 1024 mit Alpha: Moos, Laubstreu, Risse, Bodengitter, Scherben, Schilder, Schriftzug."""
    b = Image.new('RGBA', (2048, 1024), (0, 0, 0, 0)); d = ImageDraw.Draw(b); ort_ = [4, 4, 0]; r = random.Random(3)
    def platz(name, w, h, bm, hm):
        if ort_[0] + w > 2044: ort_[0], ort_[1], ort_[2] = 4, ort_[1] + ort_[2] + 6, 0
        x, y = ort_[0], ort_[1]; assert y + h <= 1024, name; ort_[0] += w + 6; ort_[2] = max(ort_[2], h); ZEICHEN[name] = (x / 2048, y / 1024, (x + w) / 2048, (y + h) / 1024, bm, hm); return x, y
    def fleck(h, w, saat, schwelle=.5, kante=5): yy, xx = np.mgrid[-1:1:h * 1j, -1:1:w * 1j]; return np.clip((rauschen(h, w, 5, saat, 5) - schwelle + .55 * (1 - np.maximum(np.abs(xx), np.abs(yy)) ** 2 * 1.25) - .28) * kante, 0, 1)
    moos, erde = feld(bild('Moss001', g=512)) * np.array([.75, .95, .5]), feld(bild('Ground023', g=512))
    for i, (w, h) in enumerate(((420, 420), (420, 300), (420, 300))): x, y = platz(f'moos{i}', w, h, 2.2, 2.2 * h / w); a = fleck(h, w, 30 + i, .5, 4) * (.55 + .45 * rauschen(h, w, 60, i, 3)); b.paste(als(np.concatenate([moos[:h, :w] * (.75 + .4 * rauschen(h, w, 20, 50 + i)[..., None]), a[..., None]], -1)), (x, y))
    alt = blaetter('LeafSet008', True, .9, .85) + blaetter('LeafSet012', True, .8, .8) + blaetter('LeafSet006', True, .9, .8); [TEXTUREN.add(n) for n in ('LeafSet006', 'LeafSet008', 'LeafSet012')]
    for i, (w, h, n) in enumerate(((420, 420, 95), (420, 200, 60))):
        q = Blattwerk(w, h)
        for _ in range(n): q.lege(r.choice(alt), w * (.5 + r.gauss(0, .17)), h * (.5 + r.gauss(0, .17)), r.random() * TAU, 34 + 26 * r.random(), 1, .6 + .5 * r.random(), schatten=.35)
        x, y = platz(f'streu{i}', w, h, 1.9, 1.9 * h / w); b.paste(q.b, (x, y))
    x, y = platz('rost', 330, 190, 1.2, .69); g = Image.new('RGBA', (330, 190), (14, 14, 13, 255)); e = ImageDraw.Draw(g); e.rectangle((0, 0, 329, 189), outline=(74, 82, 74, 255), width=9)
    for i in range(6):
        for j in range(3): cx, cy = 34 + i * 52, 38 + j * 57; e.ellipse((cx - 24, cy - 24, cx + 24, cy + 24), outline=(80, 88, 80, 255), width=6); e.ellipse((cx - 8, cy - 8, cx + 8, cy + 8), fill=(80, 88, 80, 255)); e.line((cx - 24, cy, cx + 24, cy), fill=(80, 88, 80, 255), width=5); e.line((cx, cy - 27, cx, cy + 27), fill=(80, 88, 80, 255), width=5)
    b.paste(g.filter(ImageFilter.GaussianBlur(.6)), (x, y))
    x, y = platz('scherben', 300, 220, 1.3, .95); g = Image.new('RGBA', (300, 220), (0, 0, 0, 0)); e = ImageDraw.Draw(g)
    for _ in range(46): cx, cy, s = 150 + r.gauss(0, 62), 110 + r.gauss(0, 44), 5 + 20 * r.random() ** 2; w = r.random() * TAU; P = [(cx + math.cos(w + k * 2.1 + r.random()) * s * r.uniform(.5, 1), cy + math.sin(w + k * 2.1 + r.random()) * s * r.uniform(.5, 1)) for k in range(3)]; h = r.randrange(130, 215); e.polygon(P, fill=(h, h + 14, h + 6, 130), outline=(235, 245, 238, 230))
    b.paste(g, (x, y))
    x, y = platz('riss', 420, 120, 2.4, .7); P = [(4, 60)]
    while P[-1][0] < 410: P.append((P[-1][0] + 8 + r.random() * 18, min(110, max(8, P[-1][1] + r.gauss(0, 9)))))
    g = Image.new('RGBA', (420, 120), (0, 0, 0, 0)); e = ImageDraw.Draw(g); e.line(P, fill=(20, 18, 14, 210), width=3); [e.line([p, (p[0] + r.gauss(0, 26), p[1] + r.gauss(0, 34))], fill=(20, 18, 14, 170), width=2) for p in P[2::4]]; b.paste(g.filter(ImageFilter.GaussianBlur(.5)), (x, y))
    def text(x, y, w, h, t, f, s='SemiBold', m='mm'):
        g = h
        while g > 6 and schriftart(g, s).getbbox(t)[2] > w: g -= 1
        d.text((x + (w / 2 if m[0] == 'm' else 0), y + h / 2), t, font=schriftart(g, s), fill=f, anchor=m)
    x, y = platz('haus', 860, 120, 6.6, .92)
    for i, c in enumerate('PALMENHAUS'): text(x + 6 + i * 85, y, 80, 118, c, (52, 78, 60, 255), 'Black')
    x, y = platz('jahr', 230, 120, 1.76, .92); text(x, y, 230, 112, '1884', (52, 78, 60, 255), 'Black')
    for n, t1, t2 in (('schild0', 'Phoenix canariensis', 'Kanarische Dattelpalme'), ('schild1', 'Musa basjoo', 'Faserbanane'), ('schild2', 'Dicksonia antarctica', 'Baumfarn'), ('schild3', 'Nymphaea alba', 'Seerose')): x, y = platz(n, 200, 78, .26, .10); d.rounded_rectangle((x, y, x + 199, y + 77), 7, fill=(232, 230, 214, 255), outline=(40, 52, 42, 255), width=3); text(x + 10, y + 10, 180, 30, t1, (30, 40, 32, 255), 'Bold'); text(x + 10, y + 42, 180, 24, t2, (30, 40, 32, 255))
    x, y = platz('verbot', 260, 150, .62, .36); d.rounded_rectangle((x, y, x + 259, y + 149), 12, fill=(38, 74, 54, 255), outline=(230, 228, 214, 255), width=6); [text(x + 16, y + 18 + i * 38, 228, 34, t, (236, 234, 220, 255), 'Bold') for i, t in enumerate(('Das Betreten', 'der Beete ist', 'untersagt'))]
    for n, t in (('gaertnerei', 'GÄRTNEREI'), ('farnhaus', 'FARNHAUS')): x, y = platz(n, 330, 78, 1.5, .35); d.rounded_rectangle((x, y, x + 329, y + 77), 10, fill=(38, 74, 54, 255), outline=(230, 228, 214, 255), width=5); text(x + 20, y + 8, 290, 60, t, (236, 234, 220, 255), 'ExtraBold')
    b = feld(ausfuellen(b)); b[..., 3] = np.round(b[..., 3] * 12) / 12; return dict(farbe=als(b))
def tex_ton():
    """Heller matter Grund für Tontöpfe, Säcke, Körbe; die Farbe kommt aus den Ecken."""
    a = grau(feld(bild('Concrete034', g=256))); a = np.clip(.80 + (a - a.mean()) * 1.2, .3, 1)[..., None] * np.array([1, .98, .95]); return dict(farbe=als(a), normal=bild('Concrete034', 'NormalGL', 256), orm=orm(np.full((8, 8), .88, 'f')))
def tex_dickicht():
    """Kachelnde dunkle Blattwand für das Innere von Gebüsch und Hecken."""
    g = 512; r = random.Random(8); q = Blattwerk(g, g); bl = blaetter('LeafSet022', hell=.95, satt=.9, ton=(.85, 1, .8))[:4] + blaetter('LeafSet018', hell=.75, satt=.85, ton=(.8, 1, .75)) + blaetter('LeafSet004', hell=1.7, satt=.8, ton=(.95, 1, .9)); q.b = Image.new('RGBA', (g, g), (16, 24, 10, 255))
    for i in range(520):
        x, y, w, l, h, t = r.random() * g, r.random() * g, -math.pi / 2 + r.gauss(0, .8), 58 + 34 * r.random(), .30 + .7 * (i / 520) ** 1.2, r.choice(bl)
        for ox in (-g, 0, g):
            for oy in (-g, 0, g):
                if -100 < x + ox < g + 100 and -100 < y + oy < g + 100: q.lege(t, x + ox, y + oy, w, l, 1, h, schatten=0)
    f = np.asarray(q.b.convert('RGB')).astype('f') / 255; h = np.asarray(Image.fromarray((grau(f) * 255).astype('u1')).filter(ImageFilter.GaussianBlur(2))).astype('f') / 255; gy, gx = np.roll(h, -1, 0) - np.roll(h, 1, 0), np.roll(h, -1, 1) - np.roll(h, 1, 1); n = np.stack([-gx * 5, gy * 5, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); return dict(farbe=als(f), normal=als(n * .5 + .5), orm=orm(np.full((8, 8), .6, 'f')))
def tex_rinde():
    """Palmstamm: Faserrinde mit Blattnarben als Ringe, 1 m hoch, einmal um den Stamm."""
    g = 512; a = feld(bild('Bark012', g=g)); m = grau(a)[..., None]; a = (m + (a - m) * .55) * 1.05; yy, xx = np.mgrid[0:g, 0:g] / g; w = rauschen(g, g, 6, 9, 3) - .5; k = 5; p = (yy * k + .16 * np.sin(xx * TAU) + .10 * np.sin(xx * TAU * 3 + 1) + .05 * np.sin(xx * TAU * 7)) % 1; h = np.where(p < .86, .25 + .75 * p / .86, .25 + .75 * (1 - p) / .14); h = h * .7 + .3 * rauschen(g, g, 24, 12, 3); a = a * (.52 + .60 * h)[..., None]; n = feld(bild('Bark012', 'NormalGL', g)); gy = np.roll(h, -2, 0) - np.roll(h, 2, 0); n[..., 1] = np.clip(n[..., 1] + gy * .30, 0, 1); return dict(farbe=als(a), normal=als(n), orm=orm(np.clip(.95 - .1 * h, 0, 1)))
def tex_park():
    """2048 x 1024 mit Alpha: vier Bäume und ein Waldrand im Morgendunst (nur Kulisse)."""
    z = f'{ORT.zw}/park_3.png'
    stufig = lambda b: als(np.concatenate([feld(b)[..., :3], np.round(feld(b)[..., 3:] * 4) / 4], -1))
    if os.path.exists(z): return dict(farbe=stufig(Image.open(z).convert('RGBA')))
    r = random.Random(4); aus = Image.new('RGBA', (2048, 1024), (0, 0, 0, 0)); bl = [x.resize((48, max(8, 48 * x.height // x.width))) for x in blaetter('LeafSet018', hell=.70, satt=.75, ton=(.9, 1, .75)) + blaetter('LeafSet016', hell=.72, satt=.8)[:3]]; [TEXTUREN.add(n) for n in ('LeafSet016',)]
    def baum(b, h, saat, hell, ton, form, n=1700):
        r = random.Random(saat); q = Image.new('RGBA', (b, h), (0, 0, 0, 0)); d = ImageDraw.Draw(q); mx = b / 2
        d.polygon([(mx - b * .028, h), (mx - b * .013, h * .42), (mx + b * .013, h * .42), (mx + b * .032, h)], fill=(62, 54, 42, 255)); [d.line([(mx, h * r.uniform(.5, .68)), (mx + s * b * r.uniform(.12, .32), h * r.uniform(.28, .48))], fill=(58, 50, 40, 255), width=max(2, int(b * .010))) for s in (1, -1, 1, -1, 1, -1)]
        ball = [(form(r.random() * TAU, r.random() ** .5), r.uniform(.09, .15)) for _ in range(26)]
        P = []
        for _ in range(n): (cx, cy), g = r.choice(ball); w = r.random() * TAU; e = r.random() ** .5; P.append((cx + math.cos(w) * e * g, cy + math.sin(w) * e * g * b / h, math.cos(w) * e * .5 - math.sin(w) * e * .5, e))
        P.sort(key=lambda p: p[2] * .6 + r.random() * .9)
        for x, y, li, e in P: l = r.choice(bl); s = b * r.uniform(.030, .052); t = l.resize((max(3, int(s)), max(2, int(s * l.height / l.width * 1.1))), Image.BILINEAR).rotate(r.random() * 360, Image.BICUBIC, expand=True); a = np.asarray(t).astype('f') / 255; a[..., :3] *= hell * (.55 + .5 * (li + .5)) * np.array(ton, 'f'); q.alpha_composite(als(a), (int(max(0, min(b - t.width, x * b - t.width / 2))), int(max(0, min(h - t.height, y * h - t.height / 2)))))
        return q
    rund = lambda w, e: (.5 + math.cos(w) * e * .34, .33 + math.sin(w) * e * .23); hoch_ = lambda w, e: (.5 + math.cos(w) * e * .30 * (1 - .5 * max(0, -math.sin(w) * e)), .42 + math.sin(w) * e * .32); breit = lambda w, e: (.5 + math.cos(w) * e * .38, .36 + math.sin(w) * e * .20)
    for i, (b, h, f, t) in enumerate(((500, 560, rund, (1, 1, 1)), (420, 560, hoch_, (.85, .95, .85)), (560, 560, breit, (1.08, 1.05, .8)), (420, 560, hoch_, (1, 1.02, .9)))): aus.paste(baum(b, h, 40 + i, .9, t, f), ((0, 508, 936, 1504)[i], 0))
    wald = Image.new('RGBA', (2048, 440), (0, 0, 0, 0))
    for i in range(34): f = r.choice((rund, hoch_, breit)); h = r.randrange(250, 420); b = int(h * r.uniform(.7, 1.05)); q = baum(b, h, 90 + i, .7, (r.uniform(.8, 1.05), 1, r.uniform(.8, .95)), f, 620); x = int(i / 34 * 2048 + r.gauss(0, 20)) - b // 2; [wald.alpha_composite(q.crop((max(0, -(x + o)), 0, min(b, 2048 - x - o), h)), (max(0, x + o), 440 - h + 14 if False else 440 - h)) for o in (-2048, 0, 2048) if x + o < 2048 and x + o + b > 0]
    e = ImageDraw.Draw(wald); k = np.asarray(wald).copy(); u = np.clip((np.mgrid[0:440, 0:2048][0] - 330) / 60 + (rauschen(440, 2048, 60, 5, 3) - .5) * 2, 0, 1); k[..., :3] = (k[..., :3] * (1 - u[..., None]) + np.array([44, 58, 30]) * u[..., None]).astype('u1'); k[..., 3] = np.maximum(k[..., 3], (u * 255).astype('u1')); aus.paste(Image.fromarray(k), (0, 576)); aus = ausfuellen(aus); aus.save(z); return dict(farbe=stufig(aus))

def fein(*a, **k):
    """Wie tex_einfach, aber Relief und Rauheit in halber Größe: spart ein Drittel der Datei."""
    t = tex_einfach(*a, **k); t['normal'] = t['normal'].resize((512, 512), Image.LANCZOS); t['orm'] = t['orm'].resize((256, 256), Image.LANCZOS); return t
EISEN, GRUENEISEN, DUNKEL = (.80, .86, .78), (.26, .40, .30), (.10, .13, .11); SAND = (.98, .96, .92); TERRA = (.86, .43, .27)
STOFF.update({
    'boden_platten': dict(m=3.4, t=lambda: fein('Tiles116', 1.30, .55, rauf=1.0, ton=(1.04, 1, .92)), guete=68), 'boden_terrasse': dict(m=3.0, t=lambda: fein('Tiles098', .95, .55, rauf=1.0, ton=(1.05, 1, .92)), guete=68), 'boden_zeichen': dict(m=0, t='zeichen', blend=True, rau=.85),
    'sandstein': dict(m=2.6, t=lambda: fein('Bricks063', 1.38, .52, rauf=1.0, ton=(1.08, 1.02, .90)), guete=68), 'bruchstein': dict(m=2.2, t=lambda: tex_einfach('Bricks084', .92, .75, rauf=1.05, g=512, ton=(1, .98, .92))), 'fels': dict(m=3.2, t=lambda: fein('Rock044', 1.02, .7, rauf=1.05), guete=68),
    'eisen': dict(m=1.9, t=lambda: tex_einfach('PaintedMetal010', 1.0, .85, rau=.5, g=512)), 'holz': dict(m=1.7, t=lambda: tex_einfach('Planks037A', 1.75, .7, rauf=1.0, g=512)), 'erde': dict(m=1.8, t=lambda: tex_einfach('Ground023', 1.0, .9, rauf=1.05, g=512)), 'ton': dict(m=.8, t=tex_ton),
    'rinde': dict(m=1., t=tex_rinde), 'dickicht': dict(m=1.5, t=tex_dickicht), 'laub': dict(m=0, t=tex_laub, maske=True, beide=True, lochschatten=.86, guete=68), 'gitter': dict(m=0, t=tex_gitter, maske=True, beide=True, lochschatten=1.), 'dinge': dict(m=0, t='dinge', guete=66),
    'schrift': dict(m=0, t='zeichen', blend=True, rau=.6), 'scheibe_glas': dict(m=0, t=tex_glas, blend=True, beide=True, rau=.22, guete=62, lochschatten=.86), 'wasser_glas': dict(m=0, farbe=(.022, .050, .028, .90), blend=True, rau=.04),
    'park_fern': dict(m=0, t=tex_park, maske=True, beide=True, rau=1., guete=42), 'rasen_fern': dict(m=4., t=lambda: dict(farbe=tex_einfach('Ground037', 1.05, .8, g=256, ton=(.92, 1, .72))['farbe']), rau=1.), 'villa_fern': dict(m=0, t=lambda: dict(farbe=villa_bild()), rau=1.), 'stein_fern': dict(m=5., farbe=(1, 1, 1, 1), rau=1., beide=True),
}); STOFF['zeichen'] = dict(m=0, t=tex_zeichen)
KEIN_LICHT.update({'schrift', 'boden_zeichen', 'scheibe_glas', 'wasser_glas'})
EINER.update({'scheibe_glas', 'boden_zeichen', 'schrift', 'dinge', 'fels', 'ton', 'erde', 'rinde', 'wasser_glas', 'bruchstein'})
def villa_bild():
    """Fassade der Villa: Putz, Fensterachsen, Gesims, Schieferdach. 512 x 256, Haus in den oberen drei Vierteln, unten Dachkachel."""
    b = Image.new('RGB', (512, 256), (206, 190, 158)); d = ImageDraw.Draw(b); [d.rectangle((0, y, 512, y + 4), fill=(228, 216, 188)) for y in (0, 62, 126)]; d.rectangle((0, 176, 512, 192), fill=(150, 138, 116))
    for j, (y, h) in enumerate(((14, 38), (76, 42), (138, 38))):
        for i in range(8): x = 18 + i * 64; d.rectangle((x - 4, y - 4, x + 32, y + h + 4), fill=(226, 214, 188)); d.rectangle((x, y, x + 28, y + h), fill=(66, 76, 80) if (i * 5 + j * 3) % 4 else (120, 132, 132)); d.line((x + 14, y, x + 14, y + h), fill=(220, 212, 192), width=2); d.line((x, y + h // 2, x + 28, y + h // 2), fill=(220, 212, 192), width=2)
    for y in range(196, 256, 8): [d.rectangle((x + (y // 8 % 2) * 6, y, x + 10 + (y // 8 % 2) * 6, y + 6), fill=tuple(int(c * q) for c in (92, 98, 102)) if True else 0) for x in range(-12, 512, 12) for q in (R_.uniform(.8, 1.1),)]
    return b
MODELLE.update({
    'maedchen': dict(q='71edd9ef', n=2300, dreh=0, feld=(0, 0, 768), l=22, satt=.5, hell=1.45), 'loewe': dict(q='62662d27', n=1900, dreh=0, feld=(776, 0, 640), l=18, satt=.8, hell=1.0), 'vase': dict(q='9dda1c50', n=800, dreh=0, feld=(1424, 0, 512), l=16, satt=.9, hell=1.0),
    'urne': dict(q='c0c7f5fa', n=700, dreh=0, feld=(0, 776, 512), l=16, satt=.7, hell=1.0, weg='Flow'), 'karre': dict(q='2be2971d', n=1100, dreh=0, feld=(520, 776, 512), l=18), 'kanne': dict(q='41218e5e', n=200, dreh=0, feld=(1040, 776, 320), l=20), 'bank': dict(q='2ee2bc87', n=720, dreh=0, feld=(1368, 776, 400), l=14, hell=1.3),
    'pumpe': dict(q='5212c56e', n=900, dreh=0, feld=(0, 1296, 384), l=16), 'kessel': dict(q='376cab2e', n=1300, dreh=0, feld=(392, 1296, 640), l=14, hell=1.2),
})

# ---------------------------------------------------------------- Formen
def ab_von(x, z): return 'sued' if z > 13.3 or (abs(x) > 14.3 and z > 10.3) else 'west' if x < -14.3 else 'ost' if x > 14.3 else 'mitte'
def von(k, **o): return ort(k['x'], k['y'], k['z'], k['dreh'], ab=ab_von(k['x'], k['z']), **o)
def zug(stoff, C, hoch, b, h, farbe=None, d=4., mitte=False, seiten='ourl', m=None):
    """Leiste mit Rechteckquerschnitt entlang der Punkte C, hoch = Richtung der Höhe je Punkt; die Punkte liegen oben in der Leiste (mitte: in der Mitte). Eine Lichtinsel für alles."""
    C = np.asarray(C, 'f8'); n = len(C); H = np.broadcast_to(np.asarray(hoch, 'f8'), C.shape); t = np.gradient(C, axis=0) if n > 2 else np.repeat((C[1] - C[0])[None], 2, 0); q = np.cross(t, H); q /= np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-9); o = H * (h / 2 if mitte else 0); u = o - H * h; s = q * b / 2
    E = dict(o=(o - s, o + s), r=(o + s, u + s), u=(u + s, u - s), l=(u - s, o - s)); l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]); m = m or STOFF[stoff]['m'] or 1; k = len(seiten); ins = insel(max(2 * k, 2 * (b + h) * d), l[-1] * d) if Z.licht else -1; P, T, L, r = [], [], [], R_.random()
    for j, a in enumerate(seiten):
        A, B = C + E[a][0], C + E[a][1]; w = b if a in 'ou' else h
        for i in range(n - 1): P.append([A[i], B[i], B[i + 1], A[i + 1]]); T.append([(r, l[i] / m), (r + w / m, l[i] / m), (r + w / m, l[i + 1] / m), (r, l[i + 1] / m)]); L.append([((j + .05) / k, l[i] / l[-1]), ((j + .95) / k, l[i] / l[-1]), ((j + .95) / k, l[i + 1] / l[-1]), ((j + .05) / k, l[i + 1] / l[-1])])
    P = np.array(P)
    if np.cross(P[0, 1] - P[0, 0], P[0, 3] - P[0, 0]) @ (P[0].mean(0) - (C[0] + C[1]) / 2 - (o[0] + u[0]) / 2) < 0: P = P[:, ::-1]; T = [x[::-1] for x in T]; L = [x[::-1] for x in L]
    gib(stoff, P, T, farbe, None, L, ins)
def dreher(stoff, prof, n=10, farbe=None, d=None, um=None, eck=0., weich=True, ort_=(0, 0, 0), achse=None, oben=False):
    """Drehkörper aus (Radius, Höhe) von unten nach oben; achse: Liste von Mittelpunkten je Profilpunkt für schiefe oder gebogene Stämme."""
    prof = np.asarray(prof, 'f8'); w = np.arange(n + 1) * TAU / n + eck; k = np.stack([np.cos(w), 0 * w, -np.sin(w)], 1); O = v3(*ort_); M_ = [O + v3(0, y, 0) for _, y in prof] if achse is None else [v3(*a) for a in achse]; R = [m + k * r for m, (r, _) in zip(M_, prof)]; l = np.concatenate([[0], np.cumsum([max(1e-4, np.hypot(b[0] - a[0], np.linalg.norm(n_ - m_))) for a, b, m_, n_ in zip(prof, prof[1:], M_, M_[1:])])])
    rm = prof[:, 0].max(); d = d or Z.dichte; m = STOFF[stoff]['m'] or 1; q = um if um else max(.25, round(TAU * rm / m * 4) / 4); ins = insel(max(n, TAU * rm * d), max(3, l[-1] * d)) if Z.licht else -1; P, N, T, L = [], [], [], []; v0 = R_.random()
    for j in range(len(prof) - 1):
        dr, dy = prof[j + 1][0] - prof[j][0], np.linalg.norm(M_[j + 1] - M_[j]) * (1 if prof[j + 1][1] >= prof[j][1] else -1); nk = k * dy + v3(0, -dr, 0); nk /= np.maximum(np.linalg.norm(nk, axis=1, keepdims=True), 1e-9)
        for i in range(n): P.append([R[j][i], R[j][i + 1], R[j + 1][i + 1], R[j + 1][i]]); N.append([nk[i], nk[i + 1], nk[i + 1], nk[i]] if weich else [ein(nk[i] + nk[i + 1])] * 4); T.append([(i / n * q, v0 - l[j] / m), ((i + 1) / n * q, v0 - l[j] / m), ((i + 1) / n * q, v0 - l[j + 1] / m), (i / n * q, v0 - l[j + 1] / m)]); L.append([(i / n, 1 - l[j] / l[-1]), ((i + 1) / n, 1 - l[j] / l[-1]), ((i + 1) / n, 1 - l[j + 1] / l[-1]), (i / n, 1 - l[j + 1] / l[-1])])
    gib(stoff, P, T, farbe, N, L, ins)
    if oben: r = prof[-1][0]; e = np.stack([np.cos(w), np.sin(w)], 1) * .5 + .5; gib(stoff, [[M_[-1], R[-1][i], R[-1][i + 1]] for i in range(n)], [[(.5 * r / m, .5 * r / m), a * r / m, b * r / m] for a, b in zip(e, e[1:])], farbe, None, [[(.5, .5), a, b] for a, b in zip(e, e[1:])], insel(max(3, 2 * r * d), max(3, 2 * r * d)) if Z.licht else -1)
def git(name, O, U, V, farbe=EISEN, n=1, d=5.):
    """Zierratfeld, n-mal nebeneinander entlang U."""
    x, y, b, h = GIT[name]; e = 1.; uv = ((x + e) / 1024, (y + e) / 512, (x + b - e) / 1024, (y + h - e) / 512); O, U, V = v3(*O), v3(*U), v3(*V); u = U / n; w = VOLL.copy(); ins = insel(max(3, np.linalg.norm(U) * d), max(3, np.linalg.norm(V) * d)); T = np.array([[uv[0], uv[3]], [uv[2], uv[3]], [uv[2], uv[1]], [uv[0], uv[1]]]); gib('gitter', [[O + u * i, O + u * (i + 1), O + u * (i + 1) + V, O + u * i + V] for i in range(n)], [T] * n, farbe, None, [[((w[j, 0] + i) / n, w[j, 1]) for j in range(4)] for i in range(n)], ins)
def scheibe(Q, i, farbe=(1, 1, 1)):
    """Glasscheibe aus vier Ecken (unten links, unten rechts, oben rechts, oben links), i = Bild im Glasatlas."""
    e = 3 / 1024; x, y = i % 4 / 4, i // 4 / 4; sp = R_.random() < .5; u = (x + .25 - e, x + e) if sp else (x + e, x + .25 - e); gib('scheibe_glas', [Q], [[(u[0], y + .25 - e), (u[1], y + .25 - e), (u[1], y + e), (u[0], y + e)]], farbe)
def glaswahl(klar, blind, kaputt):
    r = R_.random()
    if r < klar: return R_.randrange(8)
    if r < klar + blind: return R_.randrange(11, 16)
    if r < klar + blind + kaputt: return R_.randrange(8, 11)
    return None
def wellig(P, saat, f=1.):
    r = np.random.default_rng(saat); s = 0
    for i in range(7): v = r.normal(size=3) * (1.1 + i * .55) * f; s = s + np.sin(P @ v + r.random() * TAU) / (1 + i * .45)
    return s / 3.2
def brocken(stoff, b, h, t, saat, stark=.13, rund=.25, teil=.62, ohne='u', flach=.03, farbe=(1, 1, 1), moos=.5, d=9., f=1., ober=None):
    """Fels: Quader mit gerundeten Kanten und welliger Oberfläche, Mitte unten im Ursprung. flach: größte Unebenheit oben (begehbar), moos: Grünfärbung waagerechter Stellen. ober: Funktion (x, z) → Höhe der Oberseite."""
    F, alle = [], []; hb = np.array([b / 2, h, t / 2]); r = min(rund, b / 2.2, t / 2.2, h / 1.6)
    for s, a, u, v in (('s', 2, 0, 1), ('n', 2, 0, 1), ('e', 0, 2, 1), ('w', 0, 2, 1), ('o', 1, 0, 2), ('u', 1, 0, 2)):
        if s in ohne: continue
        g = np.array([b, h, t]); nu, nv = max(2, round(g[u] / teil)), max(2, round(g[v] / teil)); gu, gv = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1), indexing='ij'); P = np.zeros((nu + 1, nv + 1, 3)); si = 1 if s in 'seo' else -1; P[..., u] = gu * g[u] - (g[u] / 2 if u != 1 else 0); P[..., v] = gv * g[v] - (g[v] / 2 if v != 1 else 0); P[..., a] = (h if s == 'o' else 0) if a == 1 else si * g[a] / 2
        k = np.stack([np.clip(P[..., 0], -b / 2 + r, b / 2 - r), np.clip(P[..., 1], 0 if 'u' in ohne else r, h - r), np.clip(P[..., 2], -t / 2 + r, t / 2 - r)], -1); n = P - k; n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9); we = wellig(P + Z.M[:3, 3], saat, f); Q = k + n * (r + (we[..., None] - .25) * stark)
        if flach is not None: Q[..., 1] = np.where(Q[..., 1] > h - r * .9, np.minimum(Q[..., 1], h + flach * np.clip(we, -1, 1)), Q[..., 1]) if ober is None else Q[..., 1]
        F.append((s, u, v, Q, si, g, P)); alle.append(Q)
    nm = {}; sch = lambda p: tuple(np.round(p, 3))
    fl = []
    for s, u, v, Q, si, g, P0 in F:
        a, c, e, k = Q[:-1, :-1], Q[1:, :-1], Q[1:, 1:], Q[:-1, 1:]; q = np.stack([a, c, e, k], 2).reshape(-1, 4, 3); q0 = np.stack([P0[:-1, :-1], P0[1:, :-1], P0[1:, 1:], P0[:-1, 1:]], 2).reshape(-1, 4, 3); n = np.cross(q[:, 2] - q[:, 0], q[:, 3] - q[:, 1]); aus = {'s': (0, 0, 1), 'n': (0, 0, -1), 'e': (1, 0, 0), 'w': (-1, 0, 0), 'o': (0, 1, 0), 'u': (0, -1, 0)}[s]; dr = n @ np.array(aus, 'f8') .astype('f8'); um = dr.sum() < 0
        if um: q = q[:, ::-1]; q0 = q0[:, ::-1]; n = -n
        fl.append((s, u, v, q, n, q0, g))
        for p4, n_ in zip(q, n):
            for p in p4: nm[sch(p)] = nm.get(sch(p), 0) + n_
    m = STOFF[stoff]['m'] or 1
    for s, u, v, q, n, q0, g in fl:
        N = np.array([[ein(nm[sch(p)]) for p in p4] for p4 in q]); um_ = {'s': q0[..., 0], 'e': b / 2 + t / 2 - q0[..., 2], 'n': b + t - q0[..., 0], 'w': 1.5 * (b + t) + q0[..., 2]}.get(s, q0[..., 0]); U = np.stack([um_, -q0[..., 1] if v == 1 else q0[..., v]], -1) / m + [saat * .37 % 1, saat * .61 % 1]; L = np.stack([q0[..., u] / g[u] + (.5 if u != 1 else 0), (1 - q0[..., v] / g[v]) if v == 1 else q0[..., v] / g[v] + .5], -1); w = np.clip((N[..., 1] - .25) * 1.4 + wellig(q.reshape(-1, 3) + Z.M[:3, 3], saat + 5, 1.6).reshape(q.shape[:2]) * .5, 0, 1) * moos + np.clip(.35 - q[..., 1], 0, .35) * moos; f_ = np.array(farbe) * (.86 + .14 * np.clip(wellig(q.reshape(-1, 3) + Z.M[:3, 3], saat + 9, .8).reshape(q.shape[:2]), -1, 1))[..., None]; f_ = f_ * (1 - np.clip(w, 0, 1)[..., None]) + np.clip(w, 0, 1)[..., None] * np.array([.42, .60, .22]); gib(stoff, q, U, f_, N, np.clip(L, 0, 1), insel(max(3, g[u] * d), max(3, g[v] * d)))
def treppe(l, h, t, n, stoff='sandstein', farbe=SAND, wange='sandstein'):
    """Stufen auf einer Rampe entlang +x, Mitte unten im Ursprung. Die Rampenfläche läuft durch die Mitte der Auftritte."""
    dx, dy = l / n, h / n
    for i in range(n):
        x0, y1, y0 = -l / 2 + i * dx, (i + .5) * dy, max(0, (i - .5) * dy); f = tuple(np.array(farbe) * R_.uniform(.86, 1.)); platte(stoff, (x0 - .03, y1, t / 2), (dx + .03, 0, 0), (0, 0, -t), f, dichte=11); platte(stoff, (x0 - .03, y1 - .05, -t / 2), (0, 0, t), (0, .05, 0), f, dichte=9); platte(stoff, (x0, y0, -t / 2), (0, 0, t), (0, y1 - y0 - .05, 0), tuple(np.array(f) * .8), dichte=9)
    m = STOFF[wange]['m']
    for s in (1, -1):
        ins = insel(l * 11, h * 11); P = [[(-l / 2 + i * dx, 0, s * t / 2), (-l / 2 + (i + 1) * dx, 0, s * t / 2), (-l / 2 + (i + 1) * dx, (i + .5) * dy, s * t / 2), (-l / 2 + i * dx, (i + .5) * dy, s * t / 2)][::s] for i in range(n)]; gib(wange, P, [[(x / m, -y / m) for x, y, _ in p] for p in P], farbe, None, [[(x / l + .5, 1 - y / h) for x, y, _ in p] for p in P], ins)
    platte(wange, (l / 2, 0, t / 2), (0, 0, -t), (0, h, 0), farbe)
def fleck(name, x, z, breit, dreh=0., farbe=(1, 1, 1), y=.006, tiefe=None):
    """Aufkleber auf dem Boden: nimmt sein Licht aus dem Bodenfeld darunter."""
    b = next((f for f in BODEN if f[0] <= x <= f[1] and f[2] <= z <= f[3]), None)
    if b is None: return
    q = ZEICHEN[name]; t = tiefe or breit * q[5] / q[4]; c, s = math.cos(dreh), math.sin(dreh); e = [(min(b[1], max(b[0], x + u * c + v * s)), min(b[3], max(b[2], z - u * s + v * c))) for u, v in ((-breit / 2, t / 2), (breit / 2, t / 2), (breit / 2, -t / 2), (-breit / 2, -t / 2))]; gib('boden_zeichen', [[(a, y + R_.random() * .004, d) for a, d in e]], [[(q[0], q[3]), (q[2], q[3]), (q[2], q[1]), (q[0], q[1])]], farbe, L=[[((a - b[0]) / (b[1] - b[0]), (d - b[2]) / (b[3] - b[2])) for a, d in e]], ins=b[4])

# ---------------------------------------------------------------- Pflanzen im Ganzen
def gebuesch(b, h, t, saat, art=(('busch', 1.),), g=.62, dicht=1.5, kern=.20, farbe=(1, 1, 1), y=0., oben=True, unten=True):
    """Blattmasse in einem Quader: dunkler Kern mit Blattwand, davor große Karten. Die Karten ragen höchstens bis an die Quaderkante."""
    r = random.Random(saat); kb, kt = max(.2, b / 2 - kern), max(.2, t / 2 - kern); brocken('dickicht', kb * 2, h - kern + y, kt * 2, saat, .10, .35, max(.8, max(b, t) / 5), 'u', None, (.80, .84, .74), 0., 5.); arten = [a for a, _ in art]; gew = [w for _, w in art]
    for O, U, V, N in (((-b / 2, y, t / 2), (b, 0, 0), (0, h, 0), (0, 0, 1)), ((b / 2, y, -t / 2), (-b, 0, 0), (0, h, 0), (0, 0, -1)), ((b / 2, y, t / 2), (0, 0, -t), (0, h, 0), (1, 0, 0)), ((-b / 2, y, -t / 2), (0, 0, t), (0, h, 0), (-1, 0, 0)), ((-b / 2, y + h, t / 2), (b, 0, 0), (0, 0, -t), (0, 1, 0))):
        O, U, V, N = v3(*O), v3(*U), v3(*V), v3(*N); lu, lv = np.linalg.norm(U), np.linalg.norm(V); nu, nv = max(1, round(lu * math.sqrt(dicht) / 1.0)), max(1, round(lv * math.sqrt(dicht) / 1.0))
        for i in range(nu):
            for j in range(nv):
                q = g * r.uniform(.82, 1.18); w = r.random() * TAU; a, c = ein(U), ein(V); u = min(1 - q * .3 / lu, max(q * .3 / lu, (i + .5 + r.gauss(0, .2)) / nu)); v = min(1 - q * .25 / lv, max(0, (j + .5 + r.gauss(0, .2)) / nv)); M_ = O + U * u + V * v - N * r.uniform(.05, .17); kipp = r.gauss(0, .28); k2 = r.gauss(0, .28); a2 = ein(a + N * kipp); c2 = ein(c + N * k2); hh = (M_[1] - y) / max(.3, h); f = np.array(farbe) * [.80, .90, .72] * r.uniform(.72, 1.) * (.72 + .28 * hh); n_ = r.choices(arten, gew)[0]; blattkarte(n_, M_, (a2 * math.cos(w) + c2 * math.sin(w)) * q * .62, (-a2 * math.sin(w) + c2 * math.cos(w)) * q * .62, tuple(f), 5, .10)
def palme(x, z, y0, h, r0=.21, saat=0, lang=3.2, n=20, schief=(0, 0), breit=1., alt=5, farbe=GRUEN, stamm=True, r1=None):
    """Hohe Palme mit leicht gebogenem Stamm, Krone in Höhe y0 + h."""
    if stamm: j = max(3, round(h / 1.2)); s = np.linspace(0, 1, j + 1); r1 = r1 or r0 * .74; dreher('rinde', [(r0 * (1.22 if i == 0 else 1) + (r1 - r0) * t, h * t) for i, t in enumerate(s)] + [(r1 * 1.35, h + .16), (r1 * .5, h + .42)], 9, (1, .97, .9), 9, 1, achse=[(x + schief[0] * t * t, y0 + h * t, z + schief[1] * t * t) for t in s] + [(x + schief[0], y0 + h + .16, z + schief[1]), (x + schief[0], y0 + h + .42, z + schief[1])])
    krone(x + schief[0], y0 + h + .1, z + schief[1], n, lang, breit, saat, alt, farbe=farbe)
def baumfarn(x, z, y0, h, saat=0, lang=1.9, n=15): dreher('rinde', [(.13, 0), (.10, h * .5), (.12, h), (.03, h + .2)], 7, (.60, .50, .40), 8, 1, achse=[(x, y0, z), (x + .04, y0 + h * .5, z), (x, y0 + h, z), (x, y0 + h + .2, z)]); farn(x, y0 + h + .08, z, lang, n, saat, .62, (.95, 1, .9), 'farn', .50, 1.25, 6)
def faecherpalme(x, z, y0, h, saat=0, n=11, g=.8, stiel=.9):
    r = random.Random(saat); dreher('rinde', [(.15, 0), (.11, h * .6), (.13, h)], 8, (.8, .74, .66), 8, 1, ort_=(x, y0, z))
    for i in range(n): w = i * 2.399; e = 1.15 - 1.35 * (i / n) + r.gauss(0, .08); ri = v3(math.sin(w) * math.cos(e), math.sin(e), math.cos(w) * math.cos(e)); a = v3(x, y0 + h, z); m = a + ri * stiel * r.uniform(.8, 1.1); STIEL(a, m, .014); q = ein(np.cross(ri, (0, 1, 0))); v = ein(np.cross(q, ri)); auf = ein(ri * .85 + v * .35 - v3(0, .25, 0)); blattkarte('faecher', m + auf * g * .42, q * g * .5, auf * g * .5, tuple(np.array(GRUEN) * r.uniform(.8, 1)), 7, .10)
def topf(x, y, z, r=.14, h=.26, art=None, saat=0, farbe=(1, 1, 1), kippe=False):
    """Tontopf mit Erde; art: Pflanze darin (gras, farn, busch, taro, None = leer)."""
    q = random.Random(saat * 31 + 7); farbe = tuple(np.array(farbe) * misch(TERRA, (.72, .50, .38), q.random())); dreher('ton', [(r * .68, 0), (r * .92, h * .78), (r * 1.06, h * .80), (r * 1.06, h), (r * .88, h * .9)], 6, farbe, 7, ort_=(x, y, z)); w = np.arange(6) * TAU / 6; R = v3(x, y + h * .88, z) + np.stack([np.cos(w), 0 * w, -np.sin(w)], 1) * r * .93; gib('erde', [[R[0], R[1], R[2], R[3]], [R[0], R[3], R[4], R[5]]], [[(0, 0), (.1, 0), (.1, .1), (0, .1)]] * 2, None, None, [[(0, 0), (1, 0), (1, 1), (0, 1)]] * 2, insel(3, 3))
    y1 = y + h * .85
    if art == 'gras': tuff(x, z, r * 3.2, y1, saat)
    elif art == 'farn': farn(x, y1, z, r * 2.7, 7, saat, .85, breit=.10 * r / .14, seg=3)
    elif art == 'busch': blattkarte('busch', (x, y1 + r * 1.5, z), (r * 2, 0, 0), (0, r * 2, 0), licht=8); blattkarte('busch', (x, y1 + r * 1.5, z), (0, 0, r * 2), (0, r * 2, 0), licht=8)
    elif art == 'taro': grossblatter(x, y1, z, 'taro', 5, r * 2.6, r * 1.9, saat, 1.15, .8, dicke=.008)
    elif art == 'bluete': blattkarte('bougain', (x, y1 + r * 1.4, z), (r * 1.9, 0, 0), (0, r * 1.9, 0), licht=8); blattkarte('bougain', (x, y1 + r * 1.4, z), (0, 0, r * 1.9), (0, r * 1.9, 0), licht=8)
def efeu_saeule(x, z, h, saat, r=.22, y=0.):
    q = random.Random(saat); n = int(h * 5.6); w0 = q.random() * TAU; dr = q.choice((1, -1)) * q.uniform(1.3, 2.4)
    for i in range(n):
        t = i / n; w = w0 + dr * h * t + q.gauss(0, .55 - .25 * t); g = .25 * q.uniform(.8, 1.25) * (1.2 - .65 * t); n_ = v3(math.sin(w), 0, math.cos(w)); a = v3(n_[2], 0, -n_[0]); s = q.random() * TAU; c, e = math.cos(s), math.sin(s); hoch_ = v3(0, 1, 0) + n_ * q.uniform(-.15, .35); blattkarte('efeu', v3(x, y + h * t + .06, z) + n_ * r * q.uniform(.8, 1.1), (a * c + hoch_ * e) * g, (hoch_ * c - a * e) * g, tuple(np.array([.80, .92, .72]) * q.uniform(.6, 1.) * (.8 + .2 * t)), 5)
def sack(b, h, t, ton, saat):
    """Praller Sack: gestauchtes Kissen, Mitte unten im Ursprung."""
    r = random.Random(saat); nu, nv = 10, 5; e = lambda x, p: math.copysign(abs(x) ** p, x); G = np.array([[(b / 2 * e(math.cos(u), .55) * math.cos(f) ** .45, h * (.5 + .5 * e(math.sin(f), .8)) * (1 + .05 * math.sin(3 * u + saat)), t / 2 * e(math.sin(u), .55) * math.cos(f) ** .45 * (1 + .04 * math.sin(2 * u + saat * 2))) for u in np.linspace(0, TAU, nu + 1)] for f in np.linspace(-1.45, 1.45, nv + 1)]); du, dv = np.gradient(G, axis=1), np.gradient(G, axis=0); N = np.cross(dv, du); N /= np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9); N *= np.where(((G - [0, h / 2, 0]) * N).sum(-1, keepdims=True) < 0, -1, 1); U = np.stack(np.meshgrid(np.linspace(0, 2 * (b + t), nu + 1), np.linspace(0, h * 2, nv + 1)), -1) / .8; L = np.stack(np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(1, 0, nv + 1)), -1); f = lambda A: np.stack([A[:-1, 1:], A[:-1, :-1], A[1:, :-1], A[1:, 1:]], 2).reshape(-1, 4, A.shape[-1]); gib('ton', f(G), f(U), ton, f(N), f(L), insel(2 * (b + t) * 9, h * 2 * 9))

# ---------------------------------------------------------------- Bauteile nach art
class laengs:
    """Körper mit der langen Seite auf x drehen → (Länge, Höhe, Dicke)."""
    def __init__(s, k): s.k = k; q = k['t'] > k['b']; s.m = (max(k['b'], k['t']), k['h'], min(k['b'], k['t'])); s.o = ort(k['x'], k['y'], k['z'], k['dreh'] + (math.pi / 2 if q else 0), ab=ab_von(k['x'], k['z']))
    def __enter__(s): s.o.__enter__(); return s.m
    def __exit__(s, *a): s.o.__exit__(*a)
def gemustert(p, saat): return wellig(np.atleast_2d(p), saat, .35)[0]
def mauer(stoff, O, U, V, ton=SAND, dichte=None, moos=.6, teil=1.8):
    """Wandfläche in Stücken mit fleckiger Farbe, unten grün. Eine Lichtinsel."""
    O, U, V = v3(*O), v3(*U), v3(*V); lu, lv = np.linalg.norm(U), np.linalg.norm(V); nu, nv = max(1, round(lu / teil)), max(1, round(lv / .8)); m = STOFF[stoff]['m']; d = dichte or Z.dichte; ins = insel(lu * d, lv * d); r0, r1 = R_.random(), R_.random(); P, T, L, F = [], [], [], []
    def f(u, v): p = (O + U * u + V * v) @ Z.M[:3, :3].T + Z.M[:3, 3]; g = np.clip(gemustert(p, 3) * .5 + .5, 0, 1); w = np.clip((.55 - p[1]) * 1.5, 0, 1) * np.clip(gemustert(p * 2.2, 8) * .9 + .55, 0, 1) * moos; return np.array(ton) * (.78 + .22 * g) * (1 - w) + np.array([.46, .58, .30]) * w
    for i in range(nu):
        for j in range(nv): e = [(i / nu, j / nv), ((i + 1) / nu, j / nv), ((i + 1) / nu, (j + 1) / nv), (i / nu, (j + 1) / nv)]; P.append([O + U * u + V * v for u, v in e]); T.append([(u * lu / m + r0, -v * lv / m + r1) for u, v in e]); L.append([(u, 1 - v) for u, v in e]); F.append([f(u, v) for u, v in e])
    gib(stoff, P, T, np.array(F), None, L, ins)
def quader(stoff, b, h, t, y=0., ton=SAND, x=0., z=0., oben=True, dichte=None, moos=.6):
    for O, U in (((x - b / 2, y, z + t / 2), (b, 0, 0)), ((x + b / 2, y, z - t / 2), (-b, 0, 0)), ((x + b / 2, y, z + t / 2), (0, 0, -t)), ((x - b / 2, y, z - t / 2), (0, 0, t))): mauer(stoff, O, U, (0, h, 0), ton, dichte, moos)
    if oben: mauer(stoff, (x - b / 2, y + h, z + t / 2), (b, 0, 0), (0, 0, -t), ton, dichte, 0)
BAU = {}
def bau(f): BAU[f.__name__[2:]] = f; return f
@bau
def b_sockel(k):
    with laengs(k) as (l, h, d):
        innen = SAND if k['h'] < 2 else (.96, .92, .86); n = max(1, round(l / 10))
        for s in (1, -1): mauer('sandstein', (-l / 2 * s, 0, s * d / 2), (l * s, 0, 0), (0, h - .1, 0), innen, 9 if l > 12 else 13)
        w = d / 2 + .05
        for i in range(n): zug('sandstein', [(-l / 2 + l * i / n, h, 0), (-l / 2 + l * (i + 1) / n, h, 0)], (0, 1, 0), w * 2, .1, (.95, .93, .86), 9)
        for s in (1, -1): platte('sandstein', (-l / 2 * s, .16, s * (d / 2 + .035)), (l * s, 0, 0), (0, 0, -s * .035), (.8, .84, .72), dichte=8); mauer('sandstein', (-l / 2 * s, 0, s * (d / 2 + .035)), (l * s, 0, 0), (0, .16, 0), (.8, .8, .74), 8, 1.)
def glaswand(l, rows, y0, art, n=None, tief=.08, farbe=EISEN):
    """Verglasung in der Ebene z = 0 ab -l/2: art(y) → (klar, blind, kaputt). rows = Höhen relativ zu 0."""
    n = n or max(1, round(l / 1.17)); X = np.linspace(-l / 2, l / 2, n + 1)
    with ort(licht=False):
        for a, b in zip(rows, rows[1:]):
            if b - a < .4: continue
            for i in range(n):
                g = glaswahl(*art(y0 + a))
                if g is not None: scheibe([(X[i], a, 0), (X[i + 1], a, 0), (X[i + 1], b, 0), (X[i], b, 0)], g, tuple(np.ones(3) * R_.uniform(.9, 1.)))
    for i in range(n + 1): zug('eisen', [(X[i], rows[0], 0), (X[i], rows[-1], 0)], (0, 0, 1), .055, tief, farbe, 5, True, 'orul')
    for a, b in zip(rows, rows[1:]):
        if b - a < .4: zug('eisen', [(-l / 2, b, 0), (l / 2, b, 0)], (0, 1, 0), tief + .08, b - a, farbe, 7)
        elif a > rows[0]: zug('eisen', [(-l / 2, a, 0), (l / 2, a, 0)], (0, 1, 0), tief - .01, .045, farbe, 5, True)
KLAR, BLIND = (.66, .20, .06), (0., 1., 0.)
@bau
def b_scheibe(k):
    with laengs(k) as (l, h, d):
        y0 = k['y']; rand = k.get('rand'); r = [0]
        if y0 == 1: r += [1., 2., 2.24, 3.32, 4.4][:5 if h > 3 else 2]
        else: r += [h * (i + 1) / max(1, round(h / 1.1)) for i in range(max(1, round(h / 1.1)))]
        if y0 < 4 and h > 5: r = [x for x in r if x < 5.4 - y0 + .01] + [5.4 - y0 + 1.5, h]
        r[-1] = h; glaswand(l, r, y0, (lambda y: KLAR if y > 3 or R_.random() < .7 else BLIND) if rand else (lambda y: BLIND if y < 5.3 else KLAR))
@bau
def b_sturz(k):
    with laengs(k) as (l, h, d):
        zug('eisen', [(-l / 2, h, 0), (l / 2, h, 0)], (0, 1, 0), .16, h, EISEN, 7); zug('eisen', [(-l / 2, h, 0), (l / 2, h, 0)], (0, 1, 0), .24, .05, EISEN, 5); git('fries', (-l / 2, -.20, .0), (l, 0, 0), (0, .20, 0), EISEN, max(1, round(l / 1.04)))
        for s in (1, -1): git('konsole', (-s * (l / 2 - .14), -.72, 0), (s * .72, 0, 0), (0, .72, 0), EISEN)
@bau
def b_saeule(k):
    x, h = k['x'], k['h']; r = .5 * min(k['b'], .36); g = h > 6
    with von(k):
        quader('eisen', r * 2, .16, r * 2, 0, GRUENEISEN, moos=.2, dichte=10); dreher('eisen', [(r * .98, .16), (r * .72, .32), (r * .66, .9), (r * .78, .97), (r * .62, 1.05), (r * .50, h - .75), (r * .68, h - .68), (r * .52, h - .6), (r * .98, h - .18)], 9, EISEN, 8); quader('eisen', r * 2.1, .18, r * 2.1, h - .18, EISEN, moos=0, dichte=6)
        if g: s = -1 if x > 0 else 1; git('konsole', (0, h - 1.45, 0), (s * 1.3, 0, 0), (0, 1.3, 0), EISEN) if abs(x) == 14 else None; [git('konsole', (0, 4.45, 0), (q[0] * .9, 0, q[1] * .9), (0, .9, 0), EISEN) for q in (((-s, 0),) if abs(x) == 14 and k['z'] < 11 else ())]
        else: [git('konsole', (0, h - 1.1, 0), (q[0], 0, q[1]), (0, 1., 0), EISEN) for q in ((1, 0), (-1, 0))]
@bau
def b_galeriesaeule(k):
    with von(k): h = k['h']; dreher('eisen', [(.13, 0), (.075, .16), (.07, .8), (.09, .85), (.062, .92), (.058, h - .5), (.088, h - .44), (.06, h - .38), (.12, h)], 7, EISEN, 8); s = 1 if k['x'] > 0 else -1; [git('konsole', (0, h - .8, 0), q, (0, .72, 0), EISEN) for q in ((0, 0, .8), (0, 0, -.8), (s * .8, 0, 0))]
@bau
def b_galerie(k):
    b, h, t = k['b'], k['h'], k['t']
    with von(k):
        platte('holz', (-b / 2, h, t / 2), (0, 0, -t), (b, 0, 0), (.86, .80, .70), uv=None, dichte=15) if False else mauer('holz', (-b / 2, h, t / 2), (b, 0, 0), (0, 0, -t), (.84, .80, .72), 15, 0); platte('holz', (-b / 2, h - .05, -t / 2), (b, 0, 0), (0, 0, t), (.45, .42, .36), dichte=7); q = t > b; l = max(b, t); n = round(l / 1.25)
        for i in range(n + 1): a = -l / 2 + .06 + (l - .12) * i / n; zug('eisen', [(-b / 2, h - .05, a), (b / 2, h - .05, a)] if q else [(a, h - .05, -t / 2), (a, h - .05, t / 2)], (0, 1, 0), .08, .13, EISEN, 5, seiten='rul')
        for s in (1, -1):
            C = [(s * (b / 2 - .03), h + .01, -t / 2), (s * (b / 2 - .03), h + .01, t / 2)] if q else [(-b / 2, h + .01, s * (t / 2 - .03)), (b / 2, h + .01, s * (t / 2 - .03))]; zug('eisen', C, (0, 1, 0), .07, h + .02, EISEN, 7); a, e = v3(*C[0]), v3(*C[1]); git('fries', a - [0, h + .19, 0], e - a, (0, .2, 0), EISEN, round(l / 1.04))
def gelaender(a, e, hoch=1., farbe=EISEN, pfosten=2.):
    a, e = v3(*a), v3(*e); l = np.linalg.norm((e - a)[[0, 2]]); git('gelaender', a, e - a, (0, hoch - .03, 0), farbe, max(1, round(l)), 6); zug('eisen', [a + [0, hoch + .02, 0], e + [0, hoch + .02, 0]], (0, 1, 0), .075, .05, GRUENEISEN, 9); n = max(1, round(l / pfosten))
    for i in range(n + 1): p = a + (e - a) * i / n; zug('eisen', [p, p + [0, hoch, 0]], ein(np.cross(e - a, (0, 1, 0))), .05, .05, farbe, 6, True)
@bau
def b_unsichtbar(k):
    if k.get('gitter') != 1: return
    with laengs(k) as (l, h, d): gelaender((-l / 2, 0, 0), (l / 2, 0, 0))
@bau
def b_steintreppe(k):
    l, h, t = k['b'], k['h'], k['t']
    with von(k):
        treppe(l, h, t, 17)
        for s in (1, -1): z = s * (t / 2 + .04); gelaender((-l / 2, .05, z), (l / 2, h, z), 1.02); dreher('eisen', [(.09, 0), (.09, .1), (.05, .14), (.05, 1.12), (.075, 1.15), (.085, 1.21), (.05, 1.27), (.01, 1.3)], 8, GRUENEISEN, 9, ort_=(-l / 2 - .02, 0, z)); zug('sandstein', [(-l / 2, .12, z), (l / 2, h + .06, z)], (0, 1, 0), .16, .20, (.92, .90, .84), 8)
@bau
def b_felstreppe(k):
    l, h, t = k['b'], k['h'], k['t']; n = 13
    with von(k):
        for i in range(n): x0 = -l / 2 + i * l / n; y1 = (i + .5) * h / n; b_ = l / n + .10; [None for _ in (0,)]; ort_ = ort(x0 + b_ / 2 - .05, max(0, y1 - .42), R_.gauss(0, .04), R_.gauss(0, .025)); ort_.__enter__(); brocken('fels', b_, min(.42, y1), t - R_.uniform(0, .16), 60 + i, .05, .06, .6, 'ue', .012, tuple(np.array([1., .97, .9]) * R_.uniform(.82, 1.)), .22, 11); ort_.__exit__()
        for s in (1, -1): P = [[(-l / 2 + i * l / n, 0, s * (t / 2 - .06)), (-l / 2 + (i + 1) * l / n, 0, s * (t / 2 - .06)), (-l / 2 + (i + 1) * l / n, (i + .4) * h / n, s * (t / 2 - .06)), (-l / 2 + i * l / n, (i + .4) * h / n, s * (t / 2 - .06))][::s] for i in range(n)]; gib('fels', P, [[(x / 3.2, -y / 3.2) for x, y, _ in p] for p in P], (.6, .6, .54), None, [[(x / l + .5, 1 - y / h) for x, y, _ in p] for p in P], insel(l * 6, h * 6))
@bau
def b_fels(k):
    b, h, t = k['b'], k['h'], k['t']; teil = k['teil']; s = int(abs(k['x'] * 7 + k['z'] * 3)) % 50 + 3
    with von(k):
        if teil == 'decke': brocken('fels', b, h, t + .3, s, .10, .12, .7, '', .02, (.92, .90, .84), .7, 10)
        elif teil in ('nord', 'sued'): brocken('fels', b * 1.01, h, t, s, .24, .30, .50, 'u', .02, (1, .97, .90), .6, 11, 1.1)
        elif teil == 'flanke': brocken('fels', b * 1.06, h * 1.03, t * 1.06, s, .30, .62, .38, 'u', None, (1, .97, .90), .8, 11, 1.2)
        else: brocken('fels', b * 1.12, h * 1.03, t * 1.12, s, .26, .42, .30, 'u', None, (1, .97, .90), .8, 11, 1.4)
@bau
def b_beckenrand(k):
    i = K.index(k); w = k['dreh']; ra, ri, h = 4.58, 4.02, k['h']; tn = math.tan(math.pi / 8); Lo, Li = ra * tn, ri * tn
    with von(k):
        z1, z0 = k['t'] / 2, -k['t'] / 2; mauer('sandstein', (-Lo, 0, z1), (2 * Lo, 0, 0), (0, h - .09, 0), (1, .95, .86), 16, .8); mauer('sandstein', (Li, 0, z0), (-2 * Li, 0, 0), (0, h - .09, 0), (.62, .70, .52), 10, 1.); u = .05; q = [(-Lo - u * .4, h, z1 + u), (Lo + u * .4, h, z1 + u), (Li - u * .4, h, z0 - u), (-Li + u * .4, h, z0 - u)]; m = 2.6; f = np.array([(.98, .95, .87), (.9, .9, .82), (.70, .78, .60), (.78, .82, .68)]); gib('sandstein', [q], [[(x / m, z / m + i * .3) for x, _, z in q]], [f], None, [[(x / (2 * Lo + .1) + .5, (z + .4) / .8) for x, _, z in q]], insel(2 * Lo * 18, .7 * 18))
        platte('sandstein', q[0] - v3(0, .09, 0), v3(*q[1]) - q[0], (0, .09, 0), (.92, .90, .82), dichte=12); platte('sandstein', q[2] - v3(0, .09, 0), v3(*q[3]) - q[2], (0, .09, 0), (.6, .68, .5), dichte=10)
@bau
def b_brunnen(k):
    with von(k): brocken('fels', 2.02, 1.12, 2.02, 21, .16, .4, .42, 'u', .03, (.95, .95, .88), 1., 13)
@bau
def b_figur(k): 
    with von(k): ding('maedchen', .92, 1.78, 1.06, y=-.03, dreh=.5)
@bau
def b_vase(k):
    with von(k): ding('urne', .86, 1.12, .86); [blattkarte(('bougain', 'busch', 'bougain', 'farnbusch', 'busch', 'bougain')[i], (math.sin(i * 1.05) * .17, 1.22 + .05 * (i % 2), math.cos(i * 1.05) * .17), (math.cos(i * 1.05) * .27, 0, -math.sin(i * 1.05) * .27), (math.sin(i * 1.05) * .10, .24, math.cos(i * 1.05) * .10), (.9, .95, .85), 9, .06) for i in range(6)]; [tuff(math.sin(w) * .42, math.cos(w) * .42, .20, 0, int(w * 9) + k['nr']) for w in (0, 2.2, 4.1)]
@bau
def b_beet(k):
    b, h, t = k['b'], k['h'], k['t']
    with von(k):
        quader('bruchstein', b, h - .07, t, 0, (1, .97, .9), oben=False, dichte=13, moos=.8); w = .26
        for C in ([(-b / 2 - .03, h, t / 2 - w / 2 + .03), (b / 2 + .03, h, t / 2 - w / 2 + .03)], [(b / 2 + .03, h, -t / 2 + w / 2 - .03), (-b / 2 - .03, h, -t / 2 + w / 2 - .03)], [(b / 2 - w / 2 + .03, h, t / 2 - w + .03), (b / 2 - w / 2 + .03, h, -t / 2 + w - .03)], [(-b / 2 + w / 2 - .03, h, -t / 2 + w - .03), (-b / 2 + w / 2 - .03, h, t / 2 - w + .03)]): zug('sandstein', C, (0, 1, 0), w, .07, (.96, .94, .87), 13, seiten='orl')
        platte('erde', (-b / 2 + .2, h - .05, t / 2 - .2), (b - .4, 0, 0), (0, 0, -t + .4), (.7, .66, .6), dichte=9); r = random.Random(int(k['x'] * 10 + k['z'])); u = 2 * (b + t)
        for i in range(int(u / 1.1)):
            q = r.random() * u; x, z = (q - b / 2, t / 2) if q < b else (b / 2, q - b - t / 2) if q < b + t else (q - b - t - b / 2, -t / 2) if q < 2 * b + t else (-b / 2, q - 2 * b - t - t / 2); n = ((0, 1) if q < b else (1, 0) if q < b + t else (0, -1) if q < 2 * b + t else (-1, 0)); tuff(x + n[0] * .06, z + n[1] * .06, r.uniform(.16, .34), 0, i, 'gras' if r.random() < .6 else 'farnbusch')
@bau
def b_busch(k):
    b, h, t, x, z = k['b'], k['h'], k['t'], k['x'], k['z']; hoch = h > 1; s = int(abs(x * 3 + z * 5)) + (50 if x > 0 else 0); r = random.Random(s); mitte = abs(x) < 14
    with von(k):
        arten = (('busch', .55), ('farnbusch', .3), ('efeu', .15)) if hoch and mitte else (('bougain', .55), ('busch', .45)) if mitte else (('farnbusch', .4), ('busch', .4), ('monstera', .2)) if hoch else (('farnbusch', .65), ('busch', .35)); gebuesch(b, h, t, s, arten, .72 if hoch else .56, 1.5 if hoch else 2.2)
        if hoch:
            for i in range(5 if mitte else 3): u, v = r.uniform(-.4, .4) * b, r.uniform(-.42, .42) * t; grossblatter(u, h - .35, v, r.choice(('taro', 'monstera')), 5, r.uniform(.75, 1.), .7, s + i, 1.15, .75, (.95, 1, .9))
            for i in range(4): u, v = r.uniform(-.4, .4) * b, r.uniform(-.45, .45) * t; farn(u, h - .1, v, .95, 8, s + i, .9, farbe=(.9, 1, .85), breit=.30)
        else:
            for i in range(max(3, round(b * t / 1.2))): u, v = r.uniform(-.42, .42) * b, r.uniform(-.42, .42) * t; farn(u, h - .28, v, r.uniform(.55, .75), 9, s + i, .8, farbe=(.95, 1, .85))
@bau
def b_stamm(k):
    x, z = k['x'], k['z']; s = int(abs(x * 7) + (31 if x > 0 else 0)); t = k['y'] + k['h']
    with ort(ab='mitte'):
        if k['y'] == GAL: palme(x, z, GAL - .1, k['h'], .16, s, 2.5, 17, breit=.85, alt=3)
        elif k['y'] > 1: palme(x, z, .45, t - .45, .20, s, 3.1, 20, breit=1.)
        else: palme(x, z, .45, t - .45, .235, s, 3.7, 24, breit=1.15, alt=7)
@bau
def b_gartenbank(k):
    x, z = k['x'], k['z']
    with von(k): ding('bank', 2.2, .92, .66, dreh=(-math.pi / 2 if x > 0 else math.pi / 2) if k['t'] > k['b'] else math.pi, farbe=(.95, .95, .9))
def brett(x, y, z, b, d, t, ton=(.9, .84, .74), dichte=9): kasten('holz', (x - b / 2, y - d, z - t / 2), (x + b / 2, y, z + t / 2), ton, dichte=dichte)
def gaertnerkram(x0, x1, z, y, n, saat, tief=.5, hoch=1.):
    """Töpfe, Anzuchtkisten und Kannen auf einer Fläche."""
    r = random.Random(saat); x = x0 + .15
    while x < x1 - .12:
        a = r.random(); z_ = z + r.uniform(-.5, .5) * max(0, tief - .3)
        if a < .62: g = r.uniform(.09, .15); topf(x + g * .4, y, z_, g, g * 1.75, r.choice(('gras', 'farn', 'busch', 'taro', None, 'farn', 'bluete')) if hoch > .3 else None, r.randrange(999), tuple(np.array([1., .92, .84]) * r.uniform(.72, 1.))); x += g * 2 + r.uniform(.06, .28)
        elif a < .76 and tief > .45: kasten('holz', (x, y, z_ - .17), (x + .46, y + .13, z_ + .17), (.8, .72, .6), ohne='u', dichte=7); platte('erde', (x + .03, y + .131, z_ + .14), (.4, 0, 0), (0, 0, -.28), dichte=6); [tuff(x + .1 + .13 * i, z_, .17, y + .12, saat + i, 'farnbusch') for i in range(3)]; x += .62
        elif a < .80 and hoch > .35: ding('kanne', .42, .38, .14, x=x + .2, y=y, z=z_, dreh=r.uniform(-.6, .6)); x += .56
        else: x += r.uniform(.12, .4)
@bau
def b_pflanztisch(k):
    with laengs(k) as (l, h, d):
        y = .82; brett(0, y, 0, l, .06, d, (.88, .82, .72), 13); s = int(abs(k['x'] * 9 + k['z']))
        for e in (1, -1): [brett(-l / 2 + .16 + (l - .32) * i / max(1, round(l * 1.0)), y - .06, e * (d / 2 - .11), .115 if i % 1 == 0 else .1, y - .12 - .02 * (i % 2), .03, tuple(np.array([.72, .74, .64]) * R_.uniform(.72, 1.)), 6) for i in range(0, 0)]; mauer('holz', (-e * (l / 2 - .08), .10, e * (d / 2 - .09)), (e * (l - .16), 0, 0), (0, y - .18, 0), (.70, .74, .62), 9, .4); mauer('holz', (e * (l / 2 - .08), .10, e * (d / 2 - .09)), (0, 0, -e * (d - .18)), (0, y - .18, 0), (.66, .70, .58), 9, .4); zug('holz', [(-l / 2, y + .09, e * (d / 2 - .02)), (l / 2, y + .09, e * (d / 2 - .02))], (0, 1, 0), .035, .12, (.8, .76, .66), 8)
        for a in np.linspace(-l / 2 + .06, l / 2 - .06, max(2, round(l / 1.4) + 1)): [zug('holz', [(a, 0, e * (d / 2 - .06)), (a, y - .06, e * (d / 2 - .06))], (0, 0, 1), .09, .09, (.8, .76, .66), 7, True) for e in (1, -1)]
        gaertnerkram(-l / 2 + .1, l / 2 - .1, d * .22, y, 6, s, d * .5); gaertnerkram(-l / 2 + .1, l / 2 - .1, -d * .22, y, 6, s + 3, d * .5)
@bau
def b_regal(k):
    with laengs(k) as (l, h, d):
        mauer('holz', (-l / 2, .06, .012), (l, 0, 0), (0, h - .1, 0), (.62, .60, .52), 8, .4); mauer('holz', (l / 2, .06, -.012), (-l, 0, 0), (0, h - .1, 0), (.62, .60, .52), 8, .4); s = int(abs(k['x'] * 9 + k['z']))
        for i, y in enumerate((.18, .66, 1.12, 1.58, 2.08)):
            brett(0, y, 0, l, .035, d, (.86, .80, .70), 9)
            if i < 4: gaertnerkram(-l / 2 + .08, l / 2 - .08, d * .27, y, 6, s + i, .3, .4 if i in (1, 2) else .2); gaertnerkram(-l / 2 + .08, l / 2 - .08, -d * .27, y, 6, s + i + 9, .3, .4 if i in (1, 2) else .2)
        for a in (-l / 2 + .03, 0, l / 2 - .03): [zug('holz', [(a, 0, e * (d / 2 - .03)), (a, h, e * (d / 2 - .03))], (0, 0, 1), .06, .06, (.78, .74, .64), 7, True) for e in (1, -1)]
@bau
def b_erdsaecke(k):
    with von(k):
        for j, (n, y) in enumerate(((3, 0), (3, .26), (3, .52), (2, .78))):
            for i in range(n):
                with ort((i - (n - 1) / 2) * k['b'] / 3.0 + R_.gauss(0, .015), y, R_.gauss(0, .03), R_.gauss(0, .07)): sack(k['b'] / 3 * 1.06, .30, k['t'] * R_.uniform(.92, 1.02), tuple(np.array([.80, .68, .48]) * R_.uniform(.75, 1.)), 30 + j * 5 + i)
@bau
def b_wasserfass(k):
    with von(k):
        r, h = k['b'] / 2 * .96, k['h']; dreher('holz', [(r * .84, 0), (r * .95, h * .25), (r, h * .5), (r * .95, h * .75), (r * .86, h), (r * .78, h), (r * .78, h - .10)], 14, (.86, .80, .68), 11, um=4)
        for y, q in ((.07, .875), (.30, .975), (.72, .975), (.93, .89)): dreher('eisen', [(r * q + .008, h * y - .03), (r * q + .012, h * y + .03)], 14, (.42, .34, .28), 6)
        w = np.arange(15) * TAU / 14; R = np.stack([np.cos(w), 0 * w, -np.sin(w)], 1) * r * .8 + [0, h - .09, 0]
        with ort(licht=False): gib('wasser_glas', [[(0, h - .09, 0), R[i], R[i + 1]] for i in range(14)], [[(0, 0)] * 3] * 14)
        blattkarte('seerose', (.1, h - .08, .05), (.16, 0, 0), (0, 0, -.16))
def kiste(b, h, t, ton):
    """Pflanzkübel aus Holz mit Eckpfosten und Kugeln."""
    quader('holz', b - .08, h - .14, t - .08, .08, ton, oben=False, moos=.3, dichte=12); platte('erde', (-b / 2 + .06, h - .10, t / 2 - .06), (b - .12, 0, 0), (0, 0, -t + .12), (.7, .66, .6), dichte=8)
    for x in (1, -1):
        for z in (1, -1): zug('holz', [(x * (b / 2 - .05), 0, z * (t / 2 - .05)), (x * (b / 2 - .05), h, z * (t / 2 - .05))], (0, 0, 1), .10, .10, ton, 8, True); dreher('holz', [(.03, h), (.055, h + .05), (.035, h + .10), (.004, h + .115)], 6, ton, 8, ort_=(x * (b / 2 - .05), 0, z * (t / 2 - .05)))
        zug('holz', [(-b / 2, h - .05, x * (t / 2 - .03)), (b / 2, h - .05, x * (t / 2 - .03))], (0, 1, 0), .05, .08, ton, 8); zug('holz', [(x * (b / 2 - .03), h - .05, -t / 2), (x * (b / 2 - .03), h - .05, t / 2)], (0, 1, 0), .05, .08, ton, 8)
@bau
def b_kuebel(k):
    with von(k): kiste(k['b'], k['h'], k['t'], (.62, .74, .62)); faecherpalme(0, 0, .85, 1.75, 5, 13, .85, .8); farn(0, .88, 0, .6, 8, 3)
@bau
def b_orangenkuebel(k):
    s = int(abs(k['x'] * 3) + (9 if k['x'] > 0 else 0)); r = random.Random(s)
    with von(k):
        kiste(k['b'], k['h'], k['t'], (.80, .86, .78)); y = .85; dreher('rinde', [(.075, 0), (.05, 1.2), (.045, 2.1)], 7, (.62, .56, .48), 8, 1, achse=[(0, y, 0), (r.gauss(0, .05), y + 1.1, r.gauss(0, .05)), (0, y + 2.0, 0)]); tuff(.2, .1, .3, y, s); tuff(-.25, -.1, .26, y, s + 1)
        for i in range(17): w, e = i * 2.399, 1.35 - 2.2 * i / 17; n = v3(math.sin(w) * math.cos(e), math.sin(e), math.cos(w) * math.cos(e)); a = ein(np.cross(n, (0, 1, .01))); c = np.cross(a, n); q = r.random() * TAU; g = .40 * r.uniform(.85, 1.1); blattkarte('orange', v3(0, y + 2.42, 0) + n * v3(.50, .46, .50), (a * math.cos(q) + c * math.sin(q)) * g, (c * math.cos(q) - a * math.sin(q)) * g, tuple(np.ones(3) * r.uniform(.8, 1)), 7, .18)
@bau
def b_kessel(k):
    with von(k): quader('bruchstein', k['b'], .42, k['t'], 0, (.9, .8, .74), dichte=10); ding('kessel', 1.6, 1.7, 1.15, y=.41, dreh=0 if k['z'] < 0 else math.pi); rohr('eisen', (.0, 1.9, -.3), (.0, 5.2, -.3), .11, 9, (.40, .30, .24), dichte=6)
@bau
def b_stufenvase(k):
    with von(k): ding('vase', .98, 1.45, .98)
@bau
def b_standbild(k):
    with von(k):
        if k.get('teil') == 'figur': ding('loewe', 1.5, 1.66, .80, dreh=0)
        else: b, h = k['b'], k['h']; quader('sandstein', b, .18, b, 0, SAND, dichte=12); quader('sandstein', b * .86, h - .34, b * .86, .18, (1, .95, .87), dichte=13); quader('sandstein', b * .97, .16, b * .97, h - .16, SAND, moos=0, dichte=12); [bewuchs((-.8 * s, .05, s * .84), (1.6 * s, 0, 0), (0, .9, 0), 9, 5 + s, g=.34) for s in (1, -1)]
@bau
def b_balustrade(k):
    with von(k):
        l, h, d = k['b'], k['h'], k['t']; n = 12; zug('sandstein', [(-l / 2, .20, 0), (0, .20, 0), (l / 2, .20, 0)], (0, 1, 0), d, .55, (.94, .92, .84), 9); 
        for i in range(n): zug('sandstein', [(-l / 2 + l * i / n, h, 0), (-l / 2 + l * (i + 1) / n, h, 0)], (0, 1, 0), d - .04, .13, (.98, .95, .87), 10)
        for i in range(n + 1):
            x = max(-l / 2 + .26, min(l / 2 - .26, -l / 2 + l * i / n)); quader('sandstein', .52, h + .06, d + .08, 0, SAND, x=x, dichte=9, moos=.8)
            if i < n and i not in (): m = 11; [dreher('sandstein', [(.075, .20), (.045, .30), (.085, .50), (.05, .74), (.075, .87)], 5, (.96, .93, .85), 6, ort_=(-l / 2 + .26 + (l / n) * (i + (j + .5) / m) + (.0), 0, 0)) for j in range(m) if .3 < (l / n) * (j + .5) / m < l / n - .22]
@bau
def b_hecke(k):
    s = int(abs(k['x'] * 3 + k['z'])) + 70
    with von(k): gebuesch(k['b'], k['h'], k['t'], s, (('busch', .75), ('efeu', .25)) if k.get('rand') else (('busch', 1.),), .60, 1.7, .16, (.80, .88, .74))
@bau
def b_schubkarre(k):
    with von(k): ding('karre', .74, .84, 1.55, dreh=math.pi / 2)
@bau
def b_palmstamm(k):
    with von(k): l = k['b']; P = [(-l / 2 - .3, .42, 0), (-l * .2, .38, .02), (l * .15, .36, -.02), (l / 2, .42, 0)]; R = (.40, .37, .345, .32); [rohr('rinde', a, b, r, 12, (1, .96, .88), q, dichte=12) for a, b, r, q in zip(P, P[1:], R, R[1:])]; [tuff(R_.uniform(-4, 4), s * .42, .3, 0, i) for i, s in enumerate((1, -1, 1, -1, 1, -1, 1))]; bewuchs((-3.9, .5, .36), (3., 0, 0), (0, .25, -.3), 9, 4, g=.34)
@bau
def b_wurzel(k):
    with von(k):
        o = ort(0, .0, 0, 0); o.__enter__(); brocken('erde', .95, 1.62, 1.45, 12, .22, .42, .3, '', None, (.95, .86, .74), .25, 11); o.__exit__(); r = random.Random(4)
        for i in range(30): w = i * 2.399; q = .25 + .5 * r.random(); a = v3(-.25, .82 + math.sin(w) * q * .9, math.cos(w) * q * .8); l = r.uniform(.35, .8); m = a + v3(-.55 * l, math.sin(w) * l * .5 - .05, math.cos(w) * l * .55); e = m + v3(-.25 * l, -.3 * l + r.gauss(0, .1), r.gauss(0, .2)); e[1] = max(.03, e[1]); d = r.uniform(.018, .045); rohr('rinde', a, m, d, 5, (.62, .52, .42), d * .7, dichte=6); rohr('rinde', m, e, d * .7, 4, (.56, .47, .38), d * .25, dichte=6)
@bau
def b_palmkrone(k):
    with von(k):
        o = ort(-.1, 0, 0, 0); o.__enter__(); brocken('dickicht', 1.1, .72, 1.1, 9, .25, .34, .4, 'u', None, (.34, .34, .18), 0, 7); o.__exit__(); r = random.Random(12)
        for i in range(46): w = i * 2.399; q = (i + .5) / 46; ri = ein(v3(.95 - 1.1 * q, math.sin(w) * .75 + .32, math.cos(w) * .85)); l = r.uniform(2.0, 2.7); C = [v3(-.75, .55, 0)]; d = ri.copy(); [(C.append(np.maximum(C[-1] + d * l / 6, [-9, .07 + .02 * (i % 5), -9])), d.__isub__([0, .20, 0])) for _ in range(6)]; streif('duerr' if i % 5 == 4 else 'wedel2' if i % 3 else 'wedel1', C, ein(np.cross(ri, (0, 1, .001))), .85, tuple(np.array((1., .95, .72)) * r.uniform(.75, 1.)), .12 - .3 * q)

# ---------------------------------------------------------------- Dach, Giebel, große Zutaten
def ellipse(a, b, n):
    """Punkte (u, v) auf dem halben Ellipsenbogen in gleichen Abständen, dazu die Normalen."""
    t = np.linspace(0, math.pi, 400); P = np.stack([a * np.cos(t), b * np.sin(t)], 1); l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); q = np.interp(np.linspace(0, l[-1], n + 1), l, t); N = np.stack([np.cos(q) / a, np.sin(q) / b], 1); return np.stack([a * np.cos(q), b * np.sin(q)], 1), N / np.linalg.norm(N, axis=1, keepdims=True)
def tonne(pkt, a, b, S_, n, m, wahl, rippen, gurt=(.16, .10), tief=.0, sprosse=2):
    """Tonnengewölbe aus Glas: pkt(u, v, s) → Ort; a, b Halbachsen, S_ Stellen der Rippen entlang der Achse, n Felder im Bogen, m Scheiben je Joch."""
    E, N = ellipse(a, b, n); nn = lambda i: ein(pkt(*N[i], 0) - pkt(0, 0, 0)); H = np.array([nn(i) for i in range(n + 1)]); s = np.array(S_)
    for j, x in enumerate(s):
        C = np.array([pkt(*e, x) for e in E]); zug('eisen', C, H, gurt[0], gurt[1], EISEN, 4)
        if tief:
            D = C - H * tief; zug('eisen', D, H, gurt[0] * .8, .07, EISEN, 4); x_, y_, w_, h_ = GIT['fachwerk']; ins = insel(33 * 4, 3); T = [[((x_ + 2 + (w_ - 4) * p) / 1024, (y_ + (h_ - 2 if u else 2)) / 512) for p, u in ((0, 1), (1, 1), (1, 0), (0, 0))]] * (2 * n); P, L = [], []
            for i in range(n):
                for q in (0, .5): f = lambda A, t: A[i] + (A[i + 1] - A[i]) * t; P.append([f(D, q), f(D, q + .5), f(C, q + .5), f(C, q)]); L.append([((i + q) / n, 1), ((i + q + .5) / n, 1), ((i + q + .5) / n, 0), ((i + q) / n, 0)])
            gib('gitter', P, T, EISEN, None, L, ins)
    for i in range(1, n):
        if i % sprosse == 0: zug('eisen', [pkt(*E[i], x) for x in s], H[i], .055, .08, EISEN, 3, seiten='rul')
    X = np.concatenate([np.linspace(p, q, m, endpoint=False) for p, q in zip(s, s[1:])] + [[s[-1]]])
    for j, x in enumerate(X):
        if j % m: zug('eisen', [pkt(*e, x) for e in E], H, .035, .05, EISEN, 2.5, seiten='rul')
    with ort(licht=False):
        for j in range(len(X) - 1):
            for i in range(n):
                g = wahl(pkt(*((E[i] + E[i + 1]) / 2), (X[j] + X[j + 1]) / 2))
                if g is not None: scheibe([pkt(*E[i], X[j]), pkt(*E[i], X[j + 1]), pkt(*E[i + 1], X[j + 1]), pkt(*E[i + 1], X[j])], g, tuple(np.ones(3) * R_.uniform(.88, 1.)))
def giebel(pkt, a, b, n, reihe, wahl):
    """Verglaster Halbbogen: pkt(u, v) → Ort."""
    U = np.linspace(-a, a, n + 1); Y = b * np.sqrt(np.clip(1 - (U / a) ** 2, 0, 1)); vor_ = ein(np.cross(pkt(1, 0) - pkt(0, 0), pkt(0, 1) - pkt(0, 0)))
    for u, y in zip(U[1:-1], Y[1:-1]): zug('eisen', [pkt(u, 0), pkt(u, y)], vor_, .07, .10, EISEN, 4, True)
    for v in np.arange(reihe, b, reihe): x = a * math.sqrt(1 - (v / b) ** 2); zug('eisen', [pkt(-x, v), pkt(x, v)], (0, 1, 0), .07, .05, EISEN, 4, True)
    with ort(licht=False):
        for i in range(n):
            for v in np.arange(0, b, reihe):
                p, q = min(Y[i], v + reihe), min(Y[i + 1], v + reihe); p, q = max(p, v), max(q, v)
                if p - v + q - v < .1: continue
                g = glaswahl(*wahl)
                if g is not None: scheibe([pkt(U[i], v), pkt(U[i + 1], v), pkt(U[i + 1], q), pkt(U[i], p)], g)
def offen(p):
    """Liegt die Scheibe im Weg einer Lichtbahn (stimmung.bahnen)?"""
    for b in ORT.karte['stimmung']['bahnen']:
        d = p[1] - b['y']; x, z = p[0] - d * SONNE[0] / SONNE[1], p[2] - d * SONNE[2] / SONNE[1]; x0, z0, x1, z1 = b['von']
        if x0 - .1 < x < x1 + .1 and z0 - .1 < z < z1 + .1: return True
    return False
def dachglas(p): return glaswahl(.52, 0., .08) if offen(p) else glaswahl(.34, .56, .05) if gemustert(p * v3(1.3, .6, 1.3), 23) < .12 else glaswahl(.66, .16, .07)
def dach():
    with ort(ab='mitte'):
        S_ = np.linspace(-20, 13, 11); tonne(lambda u, v, s: v3(u, SCHIFF + v, s), 14, 5.4, S_, 18, 3, dachglas, 11, tief=.55)
        for z in S_[1:-1]: zug('eisen', [(-14, SCHIFF + .12, z), (14, SCHIFF + .12, z)], (0, 1, 0), .035, .035, EISEN, 3, True); [zug('eisen', [(x, SCHIFF + .12, z), (x, SCHIFF + 5.4 * math.sqrt(1 - (x / 14) ** 2) - .55, z)], (0, 0, 1), .025, .025, EISEN, 3, True) for x in (-7, 0, 7)]
        for s in (1, -1):
            zug('eisen', [(s * 14, SCHIFF + .18, z) for z in np.linspace(-20.2, 13.2, 8)], (0, 1, 0), .34, .36, EISEN, 5); git('fries', (s * 13.86, SCHIFF - .44, -20), (0, 0, 33), (0, .26, 0), EISEN, 28); zug('eisen', [(s * 14, TRAUF + .12, z) for z in np.linspace(-20.2, 10.2, 7)], (0, 1, 0), .26, .26, EISEN, 5); git('fries', (s * 13.86, TRAUF - .36, -20), (0, 0, 30), (0, .22, 0), EISEN, 26)
            with ort(s * 14, TRAUF + .12, -5, math.pi / 2): glaswand(30, [0, 1.4, 2.7], TRAUF, lambda y: (.45, .5, .03), 24)
        for z in (-20.17, 13.17): zug('eisen', [(x, SCHIFF + .18, z) for x in np.linspace(-14.1, 14.1, 6)], (0, 1, 0), .34, .36, EISEN, 5); zz = z; giebel(lambda u, v: v3(u, SCHIFF + .15 + v, zz), 14, 5.3, 14, 1.35, (.72, .16, .05)); git('fries', (-14, SCHIFF - .44, z + (.18 if z < 0 else -.18)), (28, 0, 0), (0, .26, 0), EISEN, 24)
        git('kamm', (0, SCHIFF + 5.42, 13), (0, 0, -33), (0, .42, 0), EISEN, 33, 2)
    for s in (1, -1):
        ab = 'ost' if s > 0 else 'west'
        with ort(ab=ab):
            for zc in (-15, -5, 5):
                bresche = s > 0 and zc == 5; tonne(lambda u, v, x: v3(s * x, TRAUF + .1 + v, zc + u), 5, 2.4, np.linspace(14, 28, 7), 10, 2, lambda p: dachglas(p) if not (bresche and abs(p[0] - 21) < 3.4 and p[2] > 3.5) else glaswahl(.12, .02, .40), 7, (.11, .09)); giebel(lambda u, v: v3(s * 28.17, TRAUF + .1 + v, zc + u), 5, 2.4, 8, 1.25, (.75, .13, .05))
            for z in (-20.1, -10, 0, 10.17): zug('eisen', [(s * x, TRAUF + .14, z) for x in np.linspace(14, 28.2, 4)], (0, 1, 0), .34, .28, EISEN, 5); git('fries', (s * 14, TRAUF - .36, z + (.0 if abs(z) < 11 else .15 if z < 0 else -.15)), (s * 14, 0, 0), (0, .22, 0), EISEN, 13)
            zug('eisen', [(s * 28.17, TRAUF + .14, z) for z in np.linspace(-20.2, 10.3, 7)], (0, 1, 0), .32, .28, EISEN, 5)
            for i in range(2): zug('eisen', [(s * (27.84 - .02 * i), .20 + .17 * i, z) for z in (-18.2, -8, 2, 9.8)], (0, 1, 0), .085, .085, (.44, .34, .27), 6, True); zug('eisen', [(s * x, .20 + .17 * i, -19.86) for x in (14.6, 20, 25.9)], (0, 1, 0), .085, .085, (.44, .34, .27), 6, True)
    with ort(ab='sued'): zug('eisen', [(-3.6, 8.36, 13.42), (3.6, 8.36, 13.42)], (0, 1, 0), .10, 1.0, EISEN, 6); schild('haus', (-3.3, 7.40, 13.485), (6.6, 0, 0), (0, .92, 0)); 
def zutaten():
    """Was keine eigene Kollision hat: Wasser, Rosen, Ranken, Ampeln, hohe Pflanzen, Streu, Moos, Schilder."""
    r = random.Random(77); w = np.arange(9) * TAU / 8 + math.pi / 8; R = np.stack([np.sin(w), 0 * w, np.cos(w)], 1) * 4.36 + [0, .305, .8]
    with ort(licht=False, ab='mitte'): gib('wasser_glas', [[(0, .305, .8), R[i], R[i + 1]] for i in range(8)], [[(0, 0)] * 3] * 8)
    with ort(ab='mitte'):
        for i in range(46):
            q, d = r.choice((.5, 1.4, 2.6, 3.9, 5.2)) + r.gauss(0, .3), r.uniform(1.6, 3.8); x, z, g, e = math.sin(q) * d, .8 + math.cos(q) * d, r.uniform(.15, .28), r.random() * TAU; blattkarte('seerose', (x, .315 + r.random() * .012, z), (g * math.cos(e), 0, g * math.sin(e)), (-g * math.sin(e), 0, g * math.cos(e)), tuple(np.array([.85, 1, .75]) * r.uniform(.6, 1.)), 9)
            if i % 7 == 0: blattkarte('bluete', (x + .1, .40, z), (.13, 0, 0), (0, .05, -.12), (1, 1, 1), 9)
        for i in range(9): q = i * .7 + r.gauss(0, .1); d = 1.12 + r.random() * .15; farn(math.sin(q) * d, .28 + .5 * r.random(), .8 + math.cos(q) * d, .55, 7, i, .7, (.9, 1, .85))
        for s in (1, -1):                                 # Rankenvorhang an der Galerie, nur über Kopfhöhe
            for z in np.arange(-17, 5, 1.05):
                if r.random() < .92: haenge(s * (11.42 - r.random() * .03), 3.02, z + r.gauss(0, .3), r.uniform(.45, .9), r.randrange(999), .32, quer=math.pi / 2)
            for x in np.arange(5.8, 11.4, .9): haenge(s * x, 3.02, -17.47, r.uniform(.4, .8), r.randrange(999), .3, quer=0)
        for z in np.linspace(-20, 13, 11)[1:-1]:          # Lianen von den Dachrippen
            for _ in range(4): u = r.uniform(-11.5, 11.5); y = SCHIFF + 5.4 * math.sqrt(1 - (u / 14) ** 2) - .5; haenge(u, y, z, r.uniform(1.4, 4.2), r.randrange(999), .42, tuple(np.array([.9, 1, .8]) * r.uniform(.7, 1.)))
        for x, z in ((14, -15), (-14, -5), (14, 5), (-14, 10), (14, -10), (-14, -15), (6, 13.17), (-10, 13.17), (-14, 0), (14, 0), (-14, 5), (10, 13.17), (-6, 13.17), (-14, -10), (14, 10)): efeu_saeule(x, z, r.uniform(3.2, 8.0), r.randrange(999), .19)
        for x, z in ((11.6, -10.4), (-11.6, 3.4), (-11.6, -15), (11.6, -1.2), (11.6, 3.4), (-11.6, -5.8), (11.6, -15), (-11.6, -10.4)): efeu_saeule(x, z, r.uniform(1.6, 2.75), r.randrange(999), .09)
        for s in (1, -1):                                 # Efeu kriecht über das Galeriegeländer, Farn in den Ecken und an den Wänden
            for z in (-16.6, -15., -13.5, -9.8, -8.4, -7., -1.2, .3, 1.7, 3.2):
                l, y = r.uniform(1.5, 2.3), 4.0
                for q in range(2): p = r.random() * 6; streif(r.choice(('ranke1', 'ranke2')), [(s * (11.49 + .05 * math.sin(p + 2 * i)), y + .03 + .06 * math.sin(p * 2 + 1.7 * i) - (.10 * i if q and i > 2 else 0), z + (l * i / 5) * (1 if q else -1)) for i in range(6)], ein(v3(s * -.5, 1 - q * .7, 0)), .36, tuple(np.array([.62, .78, .56]) * r.uniform(.75, 1.)), .1, licht=7)
            for x, z in ((13.45, -19.5), (13.5, -14.2), (13.55, -12.4), (13.5, -10.7), (13.55, -5.6), (13.6, 1.2), (13.5, 11.2), (13.3, 12.6), (11.3, 12.75), (8.6, 12.8), (6.6, 12.8), (3.4, 12.75), (6.1, -19.5), (11.2, 10.3), (6.0, -12.4), (12.6, 4.75)): farn(s * x + r.gauss(0, .08), .01, z + r.gauss(0, .12), r.uniform(.42, .66), 7, r.randrange(999), .78, (.95, 1, .95)) if r.random() < .85 else tuff(s * x, z, .38, 0, r.randrange(99), 'farnbusch', (.7, .85, .65))
        bewuchs((-5.4, 0, -12.44), (4.0, 0, 0), (0, 2.7, 0), 34, 1, g=.42); bewuchs((2.2, 0, -12.44), (3.2, 0, 0), (0, 2.9, 0), 26, 2, g=.42); bewuchs((5.56, 0, -12.6), (0, 0, -2.9), (0, 2.9, 0), 22, 3, g=.42); bewuchs((-5.56, 0, -15.5), (0, 0, 2.9), (0, 2.9, 0), 22, 4, g=.42)
        for i in range(26): s = r.choice((1, -1)); x, z = r.uniform(1.6, 5.2) * s, r.choice((r.uniform(-19.7, -19.2), r.uniform(-12.95, -12.75))); farn(x, 2.98, z, r.uniform(.5, .75), 8, i, .75, (.9, 1, .85))
        for i in range(12): s = r.choice((1, -1)); haenge(s * r.uniform(1.4, 5.3), 3.06, -12.36 + r.random() * .05, r.uniform(.5, 1.3), r.randrange(999), .32, quer=0)
        for s in (1, -1): [haenge(s * 5.62, 3.04, z, r.uniform(.4, .75), r.randrange(999), .32, quer=math.pi / 2) for z in (-18, -17.3, -16.5, -15.8)]
        bewuchs((-13.82, 1, 13), (0, 0, -3), (0, 4.6, 0), 24, 6, g=.6); bewuchs((13.82, 1, 5.2), (0, 0, -.01), (0, 3, 0), 3, 7, g=.5)
        with ort(x=0, z=13.0, dreh=math.pi): [bewuchs((a, 1, 0), (3.2, 0, 0), (0, 5.2, 0), 22, 8 + a, g=.62) for a in (6.6, -9.8)]
        for x, z in ((6.4, -6.6), (-6.4, -3.1), (8.8, 7.8), (-8.7, 9.3)): grossblatter(x, .5, z, 'taro', 7, .62, .46, int(z * 9), 1.1, .5, (.95, 1, .9))
    for s in (1, -1):
        with ort(ab='ost' if s > 0 else 'west'):
            for x, z in ((21, -15), (25.6, -4.8), (17, 2.8), (21.2, 7.2), (24.8, -17.6), (18.5, -6.4), (23.3, 1.8)):   # Hängeampeln
                y = r.uniform(3.0, 3.5); zug('eisen', [(s * x, y, z), (s * x, 7.2, z)], (0, 0, 1), .012, .012, DUNKEL, 2, True); dreher('ton', [(.10, 0), (.20, .12), (.23, .22), (.20, .23)], 8, (.55, .42, .30), 7, ort_=(s * x, y - .2, z)); farn(s * x, y, z, .72, 12, r.randrange(999), .45, (.92, 1, .85), breit=.25, fall=1.7); [haenge(s * x + math.sin(q) * .2, y, z + math.cos(q) * .2, r.uniform(.25, .4), r.randrange(999), .2) for q in (0, 2.1, 4.2)]
            for x in (15.5, 18, 20.6, 23.8, 26.6):
                for z in (-10, 0):
                    if r.random() < .7: haenge(s * x, 5.2, z, r.uniform(.8, 2.0), r.randrange(999), .34)
            for x, z in ((23.3, -10), (18.7, 0), (23.3, 0), (18.7, -10)):
                if r.random() < (1. if s > 0 else .75): efeu_saeule(s * x, z, r.uniform(2.6, 5.2), r.randrange(999), .16)
            for x, z in ((14.45, -19.4), (14.5, -14.2), (14.5, -11.2), (14.5, -10.3), (14.45, 1.4), (14.5, 4.3), (15.4, 9.75), (17.6, 9.75), (24.6, 9.75), (27.3, 9.6), (24.2, -19.6), (20.2, -19.6), (17.2, -19.6), (15.4, -19.6)): farn(s * x, .01, z, r.uniform(.42, .7), 7, r.randrange(999), .8, (.92, 1, .92)) if r.random() < .85 else tuff(s * x, z, .4, 0, r.randrange(99), 'farnbusch', (.7, .85, .65))
            for z in np.arange(-18, 9, 2.1): farn(s * 27.62, .02, z + r.gauss(0, .5), r.uniform(.45, .7), 7, r.randrange(999), .9, (.85, 1, .8)) if r.random() < .75 else tuff(s * 27.7, z, .35, 0, r.randrange(99))
            for i in range(7): z = r.uniform(-18, 9); bewuchs((s * 27.98, 1.05, z - s * .6), (0, 0, s * 1.3), (0, r.uniform(1.5, 3.8), 0), 9, i, g=.5) if s < 0 else bewuchs((27.98, 1.05, z + .6), (0, 0, -1.3), (0, r.uniform(1.5, 3.8), 0), 9, i, g=.5)
    with ort(ab='ost'): [baumfarn(x, z, .5, h, i, 1.9, 16) for i, (x, z, h) in enumerate(((25., -10, 2.5), (26.4, -9.9, 3.1), (20.4, .1, 2.6), (21.7, -.1, 3.3)))]; [grossblatter(x, 1.9, z, 'banane', 7, 1.75, .56, i, 1.25, .45, (.95, 1, .85), 1.) for i, (x, z) in enumerate(((22.6, -10.2), (18.3, .2)))][:0]
    with ort(ab='west'): [faecherpalme(*p) for p in ((-26.6, -8.9, 0, 2.5, 3, 13, .9, .85), (-27.2, 1.6, 0, 2.7, 4, 12, .85, .8))][:0]
    with ort(ab='sued'):                                  # Efeu an der Außenwand, Grün an der Brüstung
        for a, l, y0, h in ((-13.6, 7., 1, 5.5), (6.6, 7., 1, 6.2), (-27.6, 4.4, 1, 3.8), (23.6, 4.2, 1, 3.6), (14.4, 4., 0, 4.6)): z = 13.3 if abs(a) < 14 else 10.32; bewuchs((a, 0, z), (l, 0, 0), (0, h, 0), int(l * h * 1.0), int(a * 3) + 90, g=.60, farbe=(.92, 1, .85))
        for i in range(34): tuff(r.uniform(-28, 28), 19.92 + r.gauss(0, .03), r.uniform(.2, .42), 0, i)
        for x in (-13.8, 13.8, -9.7, 9.7, -3, 3, -23, 24): farn(x, 0, (13.55 if abs(x) < 14 else 10.6), .6, 8, int(x), .9, (.85, 1, .8))
    # Aufkleber
    for i in range(27):
        for s in (1, -1): z = -17.2 + 1.0 * i; fleck('rost', s * 10.42, z, 1.0, math.pi / 2, (.95, .95, .9), .004, .46) if not -.6 < z - 2.9 < 0 or True else None
    for i in range(70):
        x, z = r.uniform(-27.5, 27.5), r.uniform(-19.5, 19.8); fleck(r.choice(('moos0', 'moos1', 'moos2')), x, z, r.uniform(1.2, 2.8), r.random() * TAU, tuple(np.ones(3) * r.uniform(.6, 1.)))
    for x, z in ((6.4, -9), (-6, -8.3), (5.6, 6.6), (-5.4, 6.4), (8.7, .3), (-9, -.6), (0, 9.6), (3.4, 11.4), (-3.5, 12), (15.8, -12.5), (-15.4, 2), (21, 12.3), (23.8, 14.2), (-8, 17), (7.2, 16.7), (0, 14.4), (17, -17), (-25, -8.2), (24.8, -13.3), (12.6, 11.2), (-12.7, 11.3), (0, -16.8), (1.5, -8.7)): fleck(r.choice(('streu0', 'streu1')), x + r.gauss(0, .3), z + r.gauss(0, .3), r.uniform(1.4, 2.4), r.random() * TAU, (.95, .92, .85))
    for x, z in ((21, 9.2), (20.4, 11.2), (22.6, 9.6), (3.2, 4.8 + 5), (-19, -11.6), (-3, -8.2), (12.4, -3), (24, 7.2), (-21, 8.8), (19, 7.4)): fleck('scherben', x, z, r.uniform(1., 1.6), r.random() * TAU)
    for x, z in ((4, 14.8), (-7, 18), (15, 17), (-14, 15.6), (-20, -8.5), (19, -8.6), (-3, 10.8)): fleck('riss', x, z, r.uniform(2., 3.), r.random() * TAU)
    for n, x, y, z, dr in (('gaertnerei', -13.78, 3.42, -17.5, math.pi / 2), ('farnhaus', 13.78, 3.42, -17.5, -math.pi / 2), ('gaertnerei', -13.78, 3.42, -2.5, math.pi / 2), ('farnhaus', 13.78, 3.42, 2.5, -math.pi / 2)):
        with ort(x, y, z, dr, ab='mitte'): schild(n, (-.75, 0, 0), (1.5, 0, 0), (0, .35, 0), dichte=9)
    for n, x, z, dr in (('verbot', -4.6, 9.95, 0), ('schild0', 6.3, -2.42, 0), ('schild2', 20.9, .82, 0), ('schild1', -6.3, -2.42, 0), ('verbot', 4.5, 9.95, 0)):
        q = ZEICHEN[n]
        with ort(x, 0, z, dr, ab='sued' if z > 13 else 'mitte'): schild(n, (-q[4] / 2, .16, .02), (q[4], 0, 0), (0, q[5], 0), dichte=9)
def kulisse():
    g = 7; X = np.linspace(-130, 130, 2 * g + 1); P, T, F = [], [], []; f = lambda x, z: np.array([.92, 1, .78]) * (.75 + .25 * gemustert(v3(x, 0, z) * .3, 5)) * (1.0 if not (abs(x) < 3.2 and z > 20) else 1.)
    for a, b in zip(X, X[1:]):
        for c, d in zip(X, X[1:]): e = ((a, d), (b, d), (b, c), (a, c)); P.append([(x, -.45, z) for x, z in e]); T.append([(x / 4, z / 4) for x, z in e]); F.append([f(x, z) for x, z in e])
    gib('rasen_fern', P, T, np.array(F)); gib('stein_fern', [[(-2.2, -.43, 120), (2.2, -.43, 120), (2.2, -.43, 20.3), (-2.2, -.43, 20.3)]], [[(0, 0)] * 4], (.36, .32, .24)); r = random.Random(6); feldb = ((0, 0, 500, 560), (508, 0, 420, 560), (936, 0, 560, 560), (1504, 0, 420, 560))
    def baum(x, z, h, i, ton): a, b, w, hh = feldb[i]; br = h * w / hh; n = ein(v3(-x, 0, 2 - z)); q = v3(n[2], 0, -n[0]); c = v3(x, -.5, z); e = 2; s = r.random() < .5; u = ((a + w - e) / 2048, (a + e) / 2048) if s else ((a + e) / 2048, (a + w - e) / 2048); gib('park_fern', [[c - q * br / 2, c + q * br / 2, c + q * br / 2 + v3(0, h, 0), c - q * br / 2 + v3(0, h, 0)]], [[(u[0], (b + hh - e) / 1024), (u[1], (b + hh - e) / 1024), (u[1], (b + e) / 1024), (u[0], (b + e) / 1024)]], ton, np.tile(ein(n * .5 + v3(0, .7, 0)), (1, 4, 1)))
    for i in range(64):
        w = i / 64 * TAU + r.gauss(0, .05); d = r.uniform(44, 86) if i % 2 else r.uniform(38, 52); x, z = math.sin(w) * d * 1.12, math.cos(w) * d
        if abs(x) < 9 and z > 0: x = math.copysign(9 + r.random() * 4, x)
        if abs(math.atan2(x, z) - math.atan2(-58, 82)) < .20: continue
        baum(x, z, r.uniform(10, 17), r.randrange(4), tuple(np.array([1, .98, .88]) * r.uniform(.7, 1.)))
    n = 18
    for i in range(n):
        a, b = (v3(math.sin(q) * 118, -1.2, math.cos(q) * 118) for q in (i * TAU / n, (i + 1) * TAU / n)); e = 2; u = [(i % 4 + k) / 4 for k in (0, 1)]; h = 19; m = ein(-(a + b)); gib('park_fern', [[b, a, a + v3(0, h, 0), b + v3(0, h, 0)]], [[(u[0], 1022 / 1024), (u[1], 1022 / 1024), (u[1], 582 / 1024), (u[0], 582 / 1024)]], (.86, .92, .84), np.tile(ein(m * .4 + v3(0, .8, 0)), (1, 4, 1)))
    with ort(-58, -.5, 82, math.atan2(58, -82)):          # Villa mit Walmdach, Blick zum Haus
        b, h, t = 27., 11.5, 13.; v = (0, 0, 1, .75)
        for O, U, u in (((-b / 2, 0, t / 2), (b, 0, 0), 1.), ((b / 2, 0, -t / 2), (-b, 0, 0), 1.), ((b / 2, 0, t / 2), (0, 0, -t), .5), ((-b / 2, 0, -t / 2), (0, 0, t), .5)): platte('villa_fern', O, U, (0, h, 0), (1, .98, .92), (0, 0, u, .745))
        q = [v3(x, h, z) for x, z in ((-b / 2 - .6, t / 2 + .6), (b / 2 + .6, t / 2 + .6), (b / 2 + .6, -t / 2 - .6), (-b / 2 - .6, -t / 2 - .6))]; f1, f2 = v3(-b / 2 + t / 2, h + 5, 0), v3(b / 2 - t / 2, h + 5, 0); uv = [(0, .99), (1, .99), (.8, .78), (.2, .78)]; gib('villa_fern', [[q[0], q[1], f2, f1], [q[2], q[3], f1, f2]], [uv] * 2, (.9, .92, .95)); gib('villa_fern', [[q[1], q[2], f2], [q[3], q[0], f1]], [[(0, .99), (.5, .99), (.25, .78)]] * 2, (.9, .92, .95)); [kasten('villa_fern', (x - .8, h + 2.5, -.7), (x + .8, h + 6.6, .7), (.8, .66, .56), uv=(.02, .70, .04, .74)) for x in (-5, 6)]
def tonkarte(x, z):
    g = np.clip(gemustert(v3(x, 0, z) * 1.6, 4) * .5 + .5, 0, 1); w = np.clip(gemustert(v3(x, 0, z) * 2.4, 14) * 1.1 - .15, 0, 1); rand = min(abs(abs(x) - 28), abs(z + 20), abs(abs(x) - 14)); w = np.clip(w + max(0, .8 - rand) * .4, 0, .75); return tuple(np.array([1, .97, .91]) * (.78 + .22 * g) * (1 - w) + np.array([.62, .72, .46]) * w)
def baue():
    tex_zeichen(); umrisse(); d = 25
    boden('boden_platten', -14, 14, -20, 13.17, ton=tonkarte, dichte=d); [boden('boden_platten', *sorted((s * 14, s * 28)), -20, 10.17, ton=tonkarte, dichte=d) for s in (1, -1)]; boden('boden_terrasse', -14, 14, 13.17, 20.4, ton=tonkarte, dichte=d); [boden('boden_terrasse', *sorted((s * 14, s * 29)), 10.17, 20.4, ton=tonkarte, dichte=d) for s in (1, -1)]
    for k in K:
        if k['art'] not in BAU: sag('fehlt:', k['art']); continue
        BAU[k['art']](k)
    dach(); zutaten(); kulisse()
LICHT.update(sonne=14., farbe=(1., .80, .55), winkel=.5, himmel=.95, zenit=(.42, .60, .86), horizont=(.95, .92, .84), glut=(1.5, 1.08, .66), boden=(.12, .16, .07), bodenhoehe=-.45, abprall=5)
EXTRA_LIZENZEN.append(dict(datei='welten/palmen/himmel.webp', titel='DaySkyHDRI026B', urheber='ambientCG (Lennart Demes)', url='https://ambientcg.com/view?id=DaySkyHDRI026B', lizenz='CC0 1.0', geaendert='Sonne entfernt, Farben angepasst, Wolken verfeinert, umgerechnet'))
if __name__ == '__main__': fertige(baue)

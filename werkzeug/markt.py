"""Baut den Nachtmarkt aus docs/welten/markt/karte.json: Häuser, Stände, Neon, Laternen, gebackenes Licht. Baukasten: weltbau.py.
     $QUELLEN/bake/venv/bin/python werkzeug/markt.py [--groesse 2048] [--strahlen 128] [--ohne-licht] [--ohne-netz] [--atlas ORDNER = nur die Bildatlanten]
   Mit --ziel landet alles dort, auch Lampen und Lizenzen (in docs/). Sonst schreibt es außer den üblichen Dateien werkzeug/karte-markt.lampen.json, das karte-markt.mjs in stimmung.lampen übernimmt.
   Licht: jede Lampe ist eine echte Lichtquelle beim Backen (LAMPEN, Watt wie in Blender: Bestrahlung in 1 m = W / 12,6 bei Punkten, W / 3,14 vor Flächen). """
from weltbau import *
K = start('markt')

# ---------------------------------------------------------------- Farben
AMBER, PINK, TUERKIS, BLAU, ROT, MINT, WARM, GELB, LILA = (1, .50, .16), (1, .13, .42), (.08, .82, .78), (.16, .36, 1), (1, .12, .07), (.28, 1, .55), (1, .66, .34), (1, .78, .2), (.55, .25, 1)
TON = dict(amber=AMBER, pink=PINK, tuerkis=TUERKIS, blau=BLAU, rot=ROT, mint=MINT, warm=WARM, gelb=GELB, lila=LILA)
SCHWARZ, DUNKEL, STAHL, HELL, TEAL = farbe('#1c1e22'), farbe('#33383e'), farbe('#7c8488'), farbe('#c8c6be'), farbe('#36605d')

# ---------------------------------------------------------------- Bildatlanten
class Atlas:
    """Regalpacker mit benannten Feldern, Farbe und Leuchten getrennt. Rand 4 Punkte, damit beim Verkleinern nichts überläuft."""
    def __init__(s, g): s.g, s.x, s.y, s.h, s.f = g, 4, 4, 0, {}; s.farbe = np.zeros((g, g, 3), 'f'); s.glut = np.zeros((g, g, 3), 'f'); s.rau = np.full((g, g), .7, 'f')
    def lege(s, name, f, glut=None, rau=.7, m=(1, 1)):
        h, b = f.shape[:2]
        if s.x + b + 4 > s.g: s.x, s.y, s.h = 4, s.y + s.h + 8, 0
        assert s.y + h + 4 <= s.g, f'Atlas voll bei {name}'; x, y = s.x, s.y; p = 4
        for ziel, q in ((s.farbe, f), (s.glut, glut), (s.rau, rau if np.ndim(rau) else np.full((h, b), rau, 'f'))):
            if q is not None: ziel[y - p:y + h + p, x - p:x + b + p] = q[np.clip(np.arange(-p, h + p), 0, h - 1)[:, None], np.clip(np.arange(-p, b + p), 0, b - 1)[None]]
        s.f[name] = (x / s.g, y / s.g, (x + b) / s.g, (y + h) / s.g, *m); s.x += b + 8; s.h = max(s.h, h)
FA, NE = Atlas(2048), Atlas(2048)
def leinwand(b, h, f=(0, 0, 0), art='RGB'): i = Image.new(art, (b, h), tuple(int(x * 255) for x in f) if art == 'RGB' else 0); return i, ImageDraw.Draw(i)
def F(*f, k=1.): return tuple(int(min(1, max(0, x * k)) * 255) for x in f)
def passend(t, b, h, s):
    g = int(h * 1.45)
    while g > 6 and (schriftart(g, s).getbbox(t)[2] > b or g > h * 1.42): g -= 1
    return schriftart(g, s)
def zeile(d, x, y, b, h, t, f, s='Bold', a='mm'): d.text((x + (b / 2 if a[0] == 'm' else 0), y + h / 2), t, font=passend(t, b, h, s), fill=f, anchor=a)

# ---- Läden: Blick durch die Scheibe, warm erleuchtet
def regal_bild(r, b, h, bunt, hell, dicht=1.):
    """Regalbretter voller Ware, von oben beleuchtet."""
    i, d = leinwand(b, h, hell); reihen = r.choice((3, 4)); rh = h / reihen
    for n in range(reihen):
        y0, y1 = n * rh, (n + 1) * rh; d.rectangle((0, y0, b, y1), fill=F(*hell, k=.95 - .16 * n)); x = 3.
        while x < b - 4:
            w = r.choice((7, 9, 12, 16, 22)) * b / 420; hh = rh * r.uniform(.35, .78); c = bunt[r.randrange(len(bunt))]; k = r.uniform(.55, 1.05) * (1 - .12 * n); art = r.random()
            if art < .35: d.rounded_rectangle((x, y1 - hh, x + w * .8, y1 - 4), 2, fill=F(*c, k=k)); d.rectangle((x + w * .25, y1 - hh * 1.22, x + w * .55, y1 - hh), fill=F(*c, k=k * .8))
            elif art < .8: d.rectangle((x, y1 - hh, x + w, y1 - 4), fill=F(*c, k=k)); d.rectangle((x + 1, y1 - hh * .7, x + w - 1, y1 - hh * .45), fill=F(*[min(1, q + .35) for q in c], k=k))
            else: d.ellipse((x, y1 - w - 5, x + w, y1 - 5), fill=F(*c, k=k))
            x += w + r.choice((1, 1, 2, 5, 14)) / dicht
        d.rectangle((0, y1 - 5, b, y1), fill=F(*hell, k=.32))
    return i
BUNT = [(.9, .25, .15), (.95, .6, .12), (.2, .55, .5), (.85, .8, .6), (.25, .4, .7), (.55, .2, .35), (.4, .55, .2), (.95, .9, .8), (.6, .35, .15)]
def laden_bild(saat, art, rahmen, hell, sockel, text=None, tf=(1, 1, 1)):
    r = random.Random(saat); B, H = 480, 384; x0, x1, y0, y1 = 14, B - 14, 16, 300; b, h = x1 - x0, y1 - y0     # 3,0 x 2,4 m
    innen, d = leinwand(b, h, hell)
    if art == 'regal':
        innen.paste(regal_bild(r, b, int(h * .86), BUNT, hell), (0, int(h * .14))); d = ImageDraw.Draw(innen); d.rectangle((0, 0, b, h * .14), fill=F(*hell, k=1.05))
        for q in range(3): x = b * (q + .5) / 3; d.rectangle((x - 44, 8, x + 44, 14), fill=(255, 252, 240))
        d.rectangle((0, h * .8, b * .62, h), fill=F(.25, .14, .08)); d.rectangle((0, h * .79, b * .62, h * .81), fill=F(.6, .4, .2))
    elif art == 'kueche':
        for x in range(0, b, 22):
            for y in range(0, h, 22): d.rectangle((x, y, x + 20, y + 20), fill=F(*hell, k=r.uniform(.72, .9) * (1.1 - y / h * .5)))
        d.rectangle((0, h * .1, b, h * .13), fill=F(.3, .3, .32))
        for q in range(8): x = 26 + q * (b - 40) / 8 + r.random() * 8; w = r.uniform(12, 24); d.line((x, h * .12, x, h * .22), fill=F(.2, .2, .2), width=2); d.ellipse((x - w, h * .22, x + w, h * .22 + w * 1.7), fill=F(.42, .40, .38, k=r.uniform(.5, 1.2))); d.ellipse((x - w * .7, h * .22 + w * .3, x + w * .5, h * .22 + w * 1.2), fill=F(.75, .66, .5, k=r.uniform(.6, 1)))
        d.rectangle((0, h * .74, b, h), fill=F(.38, .38, .4)); d.rectangle((0, h * .73, b, h * .75), fill=F(.8, .78, .74))
        for q in (.14, .4, .68, .88): x = b * q; w = r.uniform(26, 38); d.rounded_rectangle((x - w, h * .74 - w * 1.1, x + w, h * .75), 5, fill=F(.55, .5, .46, k=r.uniform(.6, 1.1))); d.rectangle((x - w * 1.15, h * .74 - w * 1.18, x + w * 1.15, h * .74 - w * 1.02), fill=F(.8, .76, .7))
    elif art == 'gast':
        for q in range(h): d.line((0, q, b, q), fill=F(*hell, k=.95 - .75 * q / h))
        for q in (.2, .5, .8): x = b * q; d.line((x, 0, x, 50), fill=F(.15, .1, .08), width=2); d.polygon([(x - 26, 74), (x + 26, 74), (x + 12, 50), (x - 12, 50)], fill=F(.7, .16, .1)); d.ellipse((x - 14, 66, x + 14, 84), fill=(255, 246, 220))
        d.rectangle((b * .06, h * .30, b * .94, h * .33), fill=F(.35, .2, .1))
        for q in range(26): x = b * .08 + q * b * .84 / 26; c = BUNT[r.randrange(9)]; d.rectangle((x, h * .3 - r.uniform(16, 34), x + 8, h * .3), fill=F(*c, k=.9))
        for q in (.18, .5, .82): x = b * q; d.rectangle((x - 40, h * .74, x + 40, h * .77), fill=F(.42, .24, .12)); d.line((x, h * .77, x, h), fill=F(.12, .08, .06), width=5); [d.rounded_rectangle((x + s * 58 - 14, h * .58, x + s * 58 + 14, h * .95), 4, fill=F(.16, .09, .07)) for s in (-1, 1)]
    elif art == 'trommeln':
        for x in range(0, b, 26):
            for y in range(0, h, 26): d.rectangle((x, y, x + 24, y + 24), fill=F(*hell, k=r.uniform(.84, .98) * (1.05 - y / h * .35)))
        for z in range(2):
            for q in range(5): x, y = 14 + q * 88, 46 + z * 114; d.rounded_rectangle((x, y, x + 80, y + 104), 6, fill=F(.82, .86, .88)); d.ellipse((x + 12, y + 26, x + 68, y + 82), fill=F(.35, .4, .44)); d.ellipse((x + 20, y + 34, x + 60, y + 74), fill=F(.1, .14, .18)); d.ellipse((x + 26, y + 40, x + 46, y + 58), fill=F(*BUNT[r.randrange(9)], k=.8)); d.rectangle((x + 8, y + 8, x + 40, y + 16), fill=F(.2, .5, .6)); d.ellipse((x + 62, y + 8, x + 70, y + 16), fill=F(.95, .4, .2))
    elif art == 'laternen':
        for q in range(h): d.line((0, q, b, q), fill=F(.4, .2, .1, k=.7 - .4 * q / h))
        for q in range(17): x, y, w = r.uniform(20, b - 20), r.uniform(24, h - 50), r.uniform(17, 34); c = r.choice((ROT, AMBER, PINK, WARM, TUERKIS)); d.ellipse((x - w, y - w * .85, x + w, y + w * .85), fill=F(*[.25 + .75 * v ** .6 for v in c])); [d.arc((x - w, y - w * .85 + j, x + w, y + w * .85 + j), 200, 340, fill=F(*c, k=.6)) for j in range(6, int(w * 1.5), 9)]; d.rectangle((x - 6, y - w * .92, x + 6, y - w * .8), fill=F(.2, .1, .05))
    in_ = feld(innen.filter(ImageFilter.GaussianBlur(1.3))); yy = np.linspace(0, 1, h)[:, None, None]; beschlag = rauschen(h, b, 7, saat, 4)[..., None]; tropf = feld(als(rauschen(24, b, 120, saat + 5, 3)).resize((b, h), Image.BICUBIC))[..., None]
    in_ = in_ ** 2.2; in_ = in_ * (1.12 - .5 * yy) * (.82 + .36 * beschlag); nebel = np.clip((yy - .55) * 1.6 + (beschlag - .5) * 1.4 + (tropf - .5) * .7, 0, .55); in_ = in_ * (1 - nebel) + nebel * np.array(hell) ** 2.0 * .34
    i, d = leinwand(B, H, rahmen); d.rectangle((0, 308, B, H), fill=F(*sockel)); [d.rectangle((q, 314, q + 58, H - 8), outline=F(*sockel, k=.55), width=2) for q in range(10, B - 40, 67)]; d.rectangle((0, 302, B, 309), fill=F(*rahmen, k=1.35)); fb = feld(i).copy(); gl = np.zeros_like(fb); ra = np.full((H, B), .55, 'f')
    fb[y0:y1, x0:x1] = .035; gl[y0:y1, x0:x1] = np.clip(in_, 0, 1) ** (1 / 2.2); ra[y0:y1, x0:x1] = .12
    st, sd = leinwand(B, H, art='L')
    for q in ((x0 + b / 3), (x0 + 2 * b / 3)) if saat % 2 else ((x0 + b / 2),): sd.rectangle((q - 5, y0, q + 5, y1), fill=255)
    if saat % 3: sd.rectangle((x0, y0 + 52, x1, y0 + 59), fill=255)
    m = feld(st)[..., None]; fb = fb * (1 - m) + np.array(rahmen) * 1.15 * m; gl *= 1 - m; ra = np.where(m[..., 0] > .5, .55, ra)
    if text: t, td = leinwand(B, H, art='L'); zeile(td, x0 + 20, y0 + (70 if saat % 3 else 24), b - 40, 40, text, 255, 'ExtraBold'); m = feld(t)[..., None] * .92; fb = fb * (1 - m) + np.array(tf) * m; gl = gl * (1 - m) + np.array(tf) * .34 * m
    e = 1 - .28 * rauschen(H, B, 24, saat + 9, 3)[..., None]; return fb * e, gl, ra
# ---- Fenster der Obergeschosse, 1,1 x 1,45 m
def fenster_bild(saat, art):
    r = random.Random(saat); B, H = 168, 224; ra_ = r.choice(((.78, .75, .68), (.16, .24, .22), (.30, .2, .14), (.7, .72, .7))); i, d = leinwand(B, H, ra_); g, e = leinwand(B, H); rau = np.full((H, B), .6, 'f'); q = (12, 12, B - 12, H - 12)
    if art == 'laden':                                                             # geschlossene Klappläden
        c = r.choice(((.18, .30, .28), (.36, .16, .13), (.22, .27, .34)))
        for s in (0, 1):
            x0 = 10 + s * 76; d.rectangle((x0, 10, x0 + 72, H - 10), fill=F(*c, k=.85))
            for y in range(20, H - 20, 9): d.rectangle((x0 + 8, y, x0 + 64, y + 6), fill=F(*c, k=1.1 * r.uniform(.85, 1.1))); d.line((x0 + 8, y + 7, x0 + 64, y + 7), fill=F(*c, k=.35), width=2)
        return feld(i), None, rau
    d.rectangle(q, fill=(16, 20, 27)); rau[12:H - 12, 12:B - 12] = .1
    if art == 'dunkel':
        for y in range(12, H - 12): d.line((12, y, B - 13, y), fill=F(.05, .07, .10, k=1.5 - y / H))
        if r.random() < .6: [d.rectangle((14 + s * 100, 14, 46 + s * 92, H - 14), fill=F(.22, .22, .24, k=r.uniform(.6, 1))) for s in (0, 1)]
    else:
        c = dict(warm=(1, .66, .32), kalt=(.55, .8, .95), rosa=(1, .32, .55), gruen=(.6, .95, .6))[art]; vorh = r.random()
        for y in range(12, H - 12): e.line((12, y, B - 13, y), fill=F(*c, k=.98 - .45 * y / H))
        if vorh < .45:
            for x in range(12, B - 12): k = .62 + .2 * math.sin(x * .55 + saat) + .1 * math.sin(x * 1.3); e.line((x, 12, x, H - 13), fill=F(*c, k=k))
        elif vorh < .75: [e.polygon([(14 + s * 140, 12), (14 + s * 140, H - 14), (40 + s * 88, H - 14), (62 + s * 44, 12)], fill=F(*c, k=.42)) for s in (0, 1)]; e.ellipse((66, 34, 102, 60), fill=F(1, .95, .8))
        else: [e.rectangle((12, y, B - 13, y + 7), fill=F(*c, k=.5 + .1 * r.random())) for y in range(12, int(H * r.uniform(.4, .8)), 11)]
        if r.random() < .7:                                                       # Topfpflanze als Schatten
            x = r.uniform(50, 118); e.rectangle((x - 12, H - 36, x + 12, H - 12), fill=F(.10, .05, .03)); [e.line((x, H - 34, x + 34 * math.cos(w), H - 40 + 34 * math.sin(w) - 8), fill=F(.05, .09, .04), width=5) for w in [math.pi + .3 + .42 * j for j in range(7)]]
    for z in (d, e): f = F(*ra_) if z is d else (0, 0, 0); z.rectangle((B / 2 - 5, 10, B / 2 + 5, H - 10), fill=f); z.rectangle((10, 74, B - 10, 81), fill=f)
    return feld(i), feld(g), rau
def tuer_bild(saat, art):
    r = random.Random(saat); B, H = 152, 330; g, e = leinwand(B, H); rau = np.full((H, B), .6, 'f')                 # 1,0 x 2,2 m
    if art == 'holz':
        c = r.choice(((.34, .12, .10), (.10, .27, .25), (.36, .24, .12))); i, d = leinwand(B, H, [x * .8 for x in c]); [d.rectangle(q, fill=F(*c, k=1.12), outline=F(*c, k=.45), width=3) for q in ((18, 150, 70, 300), (82, 150, 134, 300))]; q = (26, 26, B - 26, 120); d.rectangle((20, 20, B - 20, 126), fill=F(*c, k=.4)); d.rectangle(q, fill=(20, 18, 16))
        for y in range(26, 120): e.line((26, y, B - 27, y), fill=F(1, .62, .26, k=1 - .5 * (y - 26) / 94))
        for z, f in ((d, F(*c)), (e, (0, 0, 0))): z.rectangle((B / 2 - 3, 24, B / 2 + 3, 122), fill=f); z.rectangle((24, 70, B - 24, 75), fill=f)
        d.ellipse((124, 170, 136, 182), fill=(196, 160, 84))
    elif art == 'stahl':
        c = r.choice(((.36, .39, .41), (.24, .33, .37), (.42, .22, .17))); i, d = leinwand(B, H, c); d.rectangle((8, 8, B - 8, H - 4), outline=F(*c, k=.6), width=3); [d.line((22, y, 78, y), fill=F(*c, k=.4), width=4) for y in range(34, 84, 9)]; d.rectangle((118, 160, 132, 196), fill=F(.6, .6, .6)); d.rectangle((0, 268, B, H), fill=F(*c, k=.7)); d.rounded_rectangle((26, 112, 92, 140), 3, fill=F(.75, .72, .62)); zeile(d, 28, 114, 62, 24, ('PRIVAT', 'LAGER', 'KÜCHE')[saat % 3], F(.15, .15, .16), 'Bold')
    else:                                                                          # Glastür
        i, d = leinwand(B, H, (.17, .20, .21)); q = (16, 16, B - 16, 296); d.rectangle(q, fill=(14, 15, 18)); rau[16:296, 16:B - 16] = .1
        for y in range(16, 296): e.line((16, y, B - 17, y), fill=F(1, .72, .4, k=.95 - .55 * y / H))
        e.rectangle((16, 150, B - 16, 158), fill=(0, 0, 0)); d.rectangle((16, 150, B - 16, 158), fill=F(.5, .5, .5)); e.rectangle((34, 190, 112, 296), fill=F(.42, .22, .1)); e.rounded_rectangle((44, 84, 108, 114), 4, fill=F(.95, .94, .88)); zeile(e, 46, 85, 60, 28, 'OFFEN', F(.6, .08, .06), 'ExtraBold')
    n = 1 - .35 * rauschen(H, B, 9, saat, 4)[..., None]; return feld(i) * n, feld(g), rau
# ---- Ware von oben und von der Seite
def kugeln(saat, b, h, farben, gr, grund=(.12, .08, .05), stiel=None):
    r = random.Random(saat); i, d = leinwand(b * 2, h * 2, grund); zz = 0; y = gr * .6
    while y < 2 * h + gr:
        x = (gr if zz % 2 else 0.) + r.uniform(-2, 2)
        while x < 2 * b + gr:
            c, q = r.choice(farben), gr * r.uniform(.9, 1.08); a, o = x + r.uniform(-3, 3), y + r.uniform(-3, 3); d.ellipse((a - q, o - q, a + q, o + q), fill=F(*c, k=.30))
            for j in range(7): k = 1 - j / 7; d.ellipse((a - q * k * .94 - j * .5, o - q * k * .94 - j * .7, a + q * k * .94 - j * .5, o + q * k * .94 - j * .7), fill=F(*c, k=.5 + .11 * j))
            d.ellipse((a - q * .42, o - q * .5, a - q * .12, o - q * .22), fill=F(*[min(1, v + .45) for v in c]))
            if stiel: d.line((a + 2, o + 1, a + 7, o - 5), fill=F(*stiel), width=4)
            x += 2 * gr
        y += gr * 1.72; zz += 1
    return feld(i.resize((b, h), Image.LANCZOS))
def fische(saat, b, h):
    r = random.Random(saat); eis = np.random.default_rng(saat).random((h // 3, b // 3)).astype('f'); e = feld(als(eis).resize((b * 2, h * 2), Image.BICUBIC)); i = als(np.stack([.62 + .3 * e, .70 + .28 * e, .78 + .22 * e], -1)); d = ImageDraw.Draw(i)
    for z in range(3):
        for s in range(5):
            x, y = (s + .55 + .3 * (z % 2)) * 2 * b / 5 - 10, (z + .5) * 2 * h / 3 + r.uniform(-6, 6); c = r.choice(((.45, .5, .55), (.62, .42, .36), (.38, .46, .5), (.7, .34, .26))); L, w = b * .19, h * .085
            d.ellipse((x - L, y - w + 5, x + L, y + w + 7), fill=F(.3, .36, .42)); d.ellipse((x - L, y - w, x + L * .8, y + w), fill=F(*c)); d.polygon([(x + L * .6, y), (x + L * 1.12, y - w), (x + L * 1.0, y), (x + L * 1.12, y + w)], fill=F(*c, k=.8)); d.ellipse((x - L * .92, y - w * .1, x + L * .7, y + w * .92), fill=F(*[.45 + .55 * v for v in c])); [d.arc((x - L * .5 + j * 9, y - w * .8, x - L * .5 + j * 9 + 12, y + w * .8), 100, 260, fill=F(*c, k=.62), width=2) for j in range(1, 9)]; d.ellipse((x - L * .82, y - w * .4, x - L * .7, y + w * .02), fill=(240, 236, 220)); d.ellipse((x - L * .79, y - w * .3, x - L * .73, y - w * .06), fill=(10, 10, 10))
    return feld(i.resize((b, h), Image.LANCZOS))
def gewuerze(b, h):
    i, d = leinwand(b * 2, h * 2, (.22, .13, .08)); c = [(.86, .42, .05), (.7, .12, .06), (.8, .66, .2), (.42, .24, .1), (.45, .5, .2), (.88, .8, .62), (.55, .1, .16), (.9, .56, .14)]
    for z in range(2):
        for s in range(4): x, y, R_ = (s + .5) * b / 2, (z + .5) * h, min(b / 2, h) * .46; q = c[z * 4 + s]; d.ellipse((x - R_, y - R_, x + R_, y + R_), fill=F(.55, .46, .34)); d.ellipse((x - R_ * .9, y - R_ * .9, x + R_ * .9, y + R_ * .9), fill=F(*q, k=.55)); [d.ellipse((x - R_ * .85 * (1 - j / 9), y - R_ * .85 * (1 - j / 9) - j, x + R_ * .85 * (1 - j / 9), y + R_ * .85 * (1 - j / 9) - j), fill=F(*q, k=.62 + .055 * j)) for j in range(8)]
    a = feld(i.resize((b, h), Image.LANCZOS)); return a * (.86 + .28 * np.random.default_rng(3).random((h, b, 1)).astype('f'))
def kiste_bild(b, h, art):
    i, d = leinwand(b, h, (.05, .035, .025)); r = random.Random(b + len(art))
    if art == 'latten':
        for q in range(3): y = 4 + q * h / 3; d.rectangle((0, y, b, y + h / 3 - 9), fill=F(.62, .46, .28, k=r.uniform(.8, 1.05))); [d.line((0, y + r.uniform(3, h / 3 - 12), b, y + r.uniform(3, h / 3 - 12)), fill=F(.45, .32, .19), width=1) for _ in range(5)]
        [d.rectangle((x, 0, x + 16, h), fill=F(.66, .5, .31, k=r.uniform(.85, 1))) for x in (0, b - 16)]
    elif art == 'kasten':                                                          # Getränkekasten, Farbe über die Ecken
        d.rectangle((0, 0, b, h), fill=F(.92, .92, .92)); d.rounded_rectangle((b * .32, 12, b * .68, 34), 8, fill=F(.12, .12, .12)); [d.rectangle((x, 44, x + 26, h - 12), fill=F(.62, .62, .62)) for x in range(12, b - 24, 38)]; d.rectangle((0, h - 6, b, h), fill=F(.5, .5, .5)); d.rectangle((0, 0, b, 4), fill=F(1, 1, 1))
    elif art == 'styropor': d.rectangle((0, 0, b, h), fill=F(.86, .9, .92)); d.rectangle((0, h * .24, b, h * .28), fill=F(.5, .55, .6)); zeile(d, b * .2, h * .4, b * .6, h * .34, 'FISCH-FIETE', F(.12, .35, .5), 'ExtraBold')
    return feld(i) * (1 - .3 * rauschen(h, b, 12, b, 4)[..., None])
def flaschen(b, h):
    i, d = leinwand(b, h, (.08, .08, .08))
    for z in range(4):
        for s in range(6): x, y = (s + .5) * b / 6, (z + .5) * h / 4; q = b / 15; d.ellipse((x - q, y - q, x + q, y + q), fill=F(.16, .24, .12)); d.ellipse((x - q * .5, y - q * .5, x + q * .5, y + q * .5), fill=F(.8, .62, .2))
    return feld(i)
def plakat(saat, zeilen, f0, f1, bild=None):
    b, h = 150, 206; i, d = leinwand(b, h, f0); d.rectangle((7, 7, b - 8, h - 8), outline=F(*f1), width=3); y = 16
    if bild: bild(d, b / 2, 78, 44, F(*f1), f0); y = 128
    for j, t in enumerate(zeilen): hh = 26 if j == 0 else 15; zeile(d, 14, y, b - 28, hh, t, F(*f1), 'Black' if j == 0 else 'SemiBold'); y += hh + 7
    a = feld(i); n = rauschen(h, b, 9, saat, 4)[..., None]; return a * (.72 + .4 * n)
def tafel(zeilen):
    b, h = 200, 260; i, d = leinwand(b, h, (.32, .2, .11)); d.rectangle((10, 10, b - 11, h - 11), fill=F(.07, .09, .085))
    for j, t in enumerate(zeilen): zeile(d, 20, 20 + j * 31, b - 40, 26 if j == 0 else 18, t, F(*((1, .75, .35) if j == 0 else (.9, .9, .84))), 'Bold' if j == 0 else 'Medium', 'mm' if j == 0 else 'lm')
    return feld(i) * (.8 + .35 * rauschen(h, b, 14, 3, 4)[..., None])
def streifen(b, h, f0, f1, n):
    i, d = leinwand(b, h, f0); [d.rectangle((j * b / n, 0, (j + .5) * b / n, h), fill=F(*f1)) for j in range(n)]; y = np.linspace(0, 1, h)[:, None, None]; n_ = rauschen(h, b, 10, b + n, 4)[..., None]; lauf = feld(als(rauschen(16, b, 60, n, 3)).resize((b, h), Image.BICUBIC))[..., None]; return feld(i) * (.62 + .3 * n_ + .28 * lauf) * (1 - .18 * y)

# ---- einfache Bildzeichen aus Linien, für Neon, Plakate und Tafeln
def z_fisch(l, x, y, r): w = np.linspace(0, math.tau, 40); l([(x - r * .1 + r * .72 * math.cos(a), y + r * .42 * math.sin(a) * (1 - .25 * math.cos(a))) for a in w]); l([(x + r * .58, y - r * .06), (x + r, y - r * .42), (x + r * .86, y), (x + r, y + r * .42), (x + r * .58, y + r * .06)]); l([(x - r * .52, y - r * .1), (x - r * .46, y - r * .1)]); l([(x - r * .26, y - r * .26), (x - r * .16, y), (x - r * .26, y + r * .26)]); l([(x + r * .05, y - r * .12), (x + r * .3, y - r * .12)]); l([(x + r * .02, y + r * .12), (x + r * .26, y + r * .12)])
def z_schale(l, x, y, r):
    w = np.linspace(0, math.pi, 24); l([(x - r * .85, y), (x + r * .85, y)]); l([(x + r * .8 * math.cos(a), y + r * .72 * math.sin(a)) for a in w]); l([(x - r * .3, y + r * .8), (x + r * .3, y + r * .8)])
    for s in (-.36, 0, .36): l([(x + r * (s + .09 * math.sin(t * 7)), y - r * (.18 + .62 * t)) for t in np.linspace(0, 1, 14)])
def z_kanne(l, x, y, r): w = np.linspace(-.25, math.pi + .25, 30); l([(x - r * .5, y - r * .28), (x + r * .5, y - r * .28)]); l([(x + r * .56 * math.cos(a), y + r * (.12 + .5 * math.sin(a))) for a in w]); l([(x - r * .32, y - r * .28), (x - r * .22, y - r * .46), (x + r * .22, y - r * .46), (x + r * .32, y - r * .28)]); l([(x, y - r * .46), (x, y - r * .56)]); l([(x + r * .53, y + r * .22), (x + r * .74, y + r * .06), (x + r * .82, y - r * .2), (x + r * .98, y - r * .22)]); l([(x - r * .5 - r * .34 * math.sin(t), y + r * .1 - r * .26 * math.cos(t)) for t in np.linspace(.1, math.pi - .1, 14)]); l([(x + r * .16 * math.sin(t * 5), y - r * (.68 + .26 * t)) for t in np.linspace(0, 1, 9)])
def z_anker(l, x, y, r): l([(x + r * .17 * math.cos(a), y - r * .76 + r * .17 * math.sin(a)) for a in np.linspace(0, math.tau, 18)]); l([(x, y - r * .59), (x, y + r * .86)]); l([(x - r * .42, y - r * .34), (x + r * .42, y - r * .34)]); l([(x + r * .74 * math.cos(a), y + r * .14 + r * .72 * math.sin(a)) for a in np.linspace(.12, math.pi - .12, 26)]); [l([(x + s * r * .5, y + r * .3), (x + s * r * .76, y + r * .12), (x + s * r * .94, y + r * .4)]) for s in (-1, 1)]
def z_schirm(l, x, y, r): w = np.linspace(math.pi, math.tau, 26); l([(x + r * .9 * math.cos(a), y + r * .82 * math.sin(a)) for a in w]); [l([(x + r * (s + .225 * (1 + math.cos(a))), y - r * .16 * math.sin(a)) for a in np.linspace(math.pi, 0, 9)]) for s in (-.9, -.45, 0, .45)]; l([(x, y - r * .82), (x, y - r * .96)]); l([(x, y - r * .1), (x, y + r * .62), (x + r * .1, y + r * .78), (x + r * .24, y + r * .76), (x + r * .28, y + r * .6)])
def z_mond(l, x, y, r): a = np.linspace(.95, math.tau - .95, 34); b = np.linspace(math.tau - 1.45, 1.45, 24); l([(x - r * .05 + r * .78 * math.cos(q), y + r * .78 * math.sin(q)) for q in a] + [(x + r * .32 + r * .62 * math.cos(q), y + r * .62 * math.sin(q)) for q in b] + [(x - r * .05 + r * .78 * math.cos(.95), y + r * .78 * math.sin(.95))])
def z_krabbe(l, x, y, r):
    l([(x + r * .5 * math.cos(a), y + r * .16 + r * .32 * math.sin(a)) for a in np.linspace(0, math.tau, 28)])
    for s in (-1, 1): [l([(x + s * r * .42, y + r * (.2 + .1 * j)), (x + s * r * (.68 + .05 * j), y + r * (.08 + .2 * j)), (x + s * r * .84, y + r * (.34 + .22 * j))]) for j in range(3)]; l([(x + s * r * .4, y), (x + s * r * .66, y - r * .3)]); l([(x + s * r * .66 + r * .22 * math.cos(a), y - r * .5 + r * .22 * math.sin(a)) for a in np.linspace(-1.1, 4.2, 18)]); l([(x + s * r * .14, y - r * .14), (x + s * r * .16, y - r * .32)])
def z_pfeil(l, x, y, r): l([(x - r * .8, y), (x + r * .7, y)]); l([(x + r * .2, y - r * .45), (x + r * .74, y), (x + r * .2, y + r * .45)])
def z_glas(l, x, y, r): l([(x - r * .7, y - r * .7), (x + r * .7, y - r * .7), (x, y + r * .06), (x - r * .7, y - r * .7)]); l([(x, y + r * .06), (x, y + r * .78)]); l([(x - r * .36, y + r * .8), (x + r * .36, y + r * .8)]); l([(x - r * .38, y - r * .42), (x + r * .38, y - r * .42)]); l([(x + r * .2, y - r * .5), (x + r * .72, y - r * 1.0)])
ZEICHNE = dict(fisch=z_fisch, schale=z_schale, kanne=z_kanne, anker=z_anker, schirm=z_schirm, mond=z_mond, krabbe=z_krabbe, pfeil=z_pfeil, glas=z_glas)
def flach(name): return lambda d, x, y, r, f, _: ZEICHNE[name](lambda p: d.line(p, fill=f, width=max(3, int(r * .13)), joint='curve'), x, y, r)

# ---- Neon: weißer Kern, farbiges Glas, Schein auf der Tafel
NEON = {}                                               # Name → (Feld, Breite m, Höhe m, Lichtfarbe)
def neon(name, b_m, h_m, teile, rahmen=None, dichte=190):
    """teile: ('text', Text, Farbe, x, y, b, h, Schnitt, Umriss?) oder ('zeichen', Name, Farbe, x, y, r) oder ('linie', Punkte, Farbe), alles in Metern ab links oben."""
    B, H = int(b_m * dichte), int(h_m * dichte); s = 2; summe, licht = np.zeros((H, B, 3), 'f'), np.zeros(3); je = {}
    for t in teile: je.setdefault(t[2], []).append(t)
    if rahmen: je.setdefault(rahmen, []).append(('rahmen',))
    for f, L in je.items():
        m, d = leinwand(B * s, H * s, art='L'); u, ud = leinwand(B * s, H * s, art='L'); p = dichte * s; dick = max(4, int(.026 * p)); hat = False
        for t in L:
            if t[0] == 'text':
                x, y, b, h, schnitt = t[3:8]; um = len(t) > 8 and t[8]; zeile(ud if um else d, x * p, y * p, b * p, h * p, t[1], 255, schnitt); hat |= um
            elif t[0] == 'zeichen': ZEICHNE[t[1]](lambda q: d.line(q, fill=255, width=dick, joint='curve'), t[3] * p, t[4] * p, t[5] * p)
            elif t[0] == 'linie': d.line([(x * p, y * p) for x, y in t[1]], fill=255, width=dick, joint='curve')
            else: d.rounded_rectangle((.055 * p, .055 * p, (b_m - .055) * p, (h_m - .055) * p), .12 * p, outline=255, width=dick)
        rohr_ = feld(m.filter(ImageFilter.GaussianBlur(dick * .28))); rohr_ = np.clip((rohr_ - .30) * 4, 0, 1)
        if hat: w = feld(u.filter(ImageFilter.GaussianBlur(dick * .5))); a = np.clip(1.25 - np.abs(w - .34) * 4., 0, 1); rohr_ = np.maximum(rohr_, a)
        R_ = als(rohr_).resize((B, H), Image.LANCZOS); q = feld(R_); kern = np.clip(feld(R_.filter(ImageFilter.GaussianBlur(.8))) * 1.5 - .62, 0, 1); hof = sum(k * feld(R_.filter(ImageFilter.GaussianBlur(w * dichte / 190))) for w, k in ((3, .55), (9, .55), (24, .5), (60, .45)))
        c = np.array(TON[f], 'f'); summe += (c * (q * .85 + hof * .26)[..., None] + (.35 + .65 * c) * kern[..., None] * .9) * 1.; licht += c * float(q.mean())
    NE.lege(name, np.zeros((H, B, 3), 'f'), np.clip(summe, 0, 1) ** (1 / 2.2), m=(b_m, h_m)); l = licht / max(licht.max(), 1e-6); NEON[name] = (NE.f[name], b_m, h_m, tuple(float(x) for x in l))
def schriftzug(name, text, f1, f2=None, bild=None, b=3., h=.56, schnitt='Regular', umriss=False, rahmen=None, links=True):
    x = .16; T_ = []; g = h - .2
    if bild: T_.append(('zeichen', bild, f2 or f1, (h * .5 + .06) if links else b - h * .5 - .06, h * .5, h * .36)); x = h + .04 if links else .12
    w = b - (h + .16 if bild else .3); T_.append(('text', text, f1, x, .10, w, g, schnitt, umriss)); neon(name, b, h, T_, rahmen)
def fahne(name, text, f1, f2, bild=None, b=.62, h=2.4):
    """Senkrechtes Schild, ein Buchstabe unter dem anderen, Zeichen oben."""
    T_ = []; y = .12
    if bild: T_.append(('zeichen', bild, f2, b / 2, .36, .22)); y = .68
    s = (h - y - .12) / len(text); g = min(s * .74, .34); [T_.append(('text', c, f1, .08, y + (j + .5) * s - g / 2, b - .16, g, 'Medium')) for j, c in enumerate(text)]; neon(name, b, h, T_, f2)

def baue_atlanten():
    L = [('l_suppe', 3, 'kueche', (.16, .25, .24), (.98, .78, .46), (.35, .12, .08), None), ('l_regal', 4, 'regal', (.32, .15, .1), (1, .74, .42), (.25, .1, .07), 'KOLONIALWAREN'), ('l_tee', 7, 'regal', (.1, .24, .2), (.95, .8, .5), (.08, .2, .17), 'TEE · KAFFEE · KLÖNSNACK'), ('l_gast', 5, 'gast', (.2, .12, .09), (1, .56, .24), (.16, .09, .07), 'GASTSTUBE'),
         ('l_wasch', 8, 'trommeln', (.62, .66, .66), (.7, .92, 1), (.3, .42, .46), 'WASCHEN 24 STUNDEN'), ('l_licht', 10, 'laternen', (.28, .1, .08), (.9, .5, .26), (.2, .07, .06), None), ('l_kram', 13, 'regal', (.62, .5, .2), (.95, .95, .82), (.42, .3, .12), 'ALLERLEI'), ('l_blau', 16, 'gast', (.1, .14, .24), (.42, .55, 1), (.08, .1, .18), 'BAR')]
    for name, saat, art, ra, he, so, te in L: f, g, r = laden_bild(saat, art, ra, he, so, te, (1, .9, .7)); FA.lege(name, f, g, r, (3, 2.4))
    for j, a in enumerate(('warm', 'warm', 'warm', 'kalt', 'rosa', 'gruen', 'dunkel', 'dunkel', 'dunkel', 'laden', 'laden')): f, g, r = fenster_bild(20 + j * 7, a); FA.lege(f'f{j}', f, g, r, (1.1, 1.45))
    for j, a in enumerate(('holz', 'holz', 'stahl', 'stahl', 'stahl', 'glas')): f, g, r = tuer_bild(5 + j, a); FA.lege(f't{j}', f, g, r, (1, 2.2))
    O, A_, G = (.95, .45, .06), (.78, .1, .07), (.45, .62, .12)
    for n, a, r in (('w_orangen', kugeln(1, 240, 160, [O, (.98, .52, .1), (.9, .38, .05)], 26), .5), ('w_aepfel', kugeln(2, 240, 160, [A_, (.85, .2, .1), (.7, .06, .07)], 24, stiel=(.2, .13, .05)), .35), ('w_limetten', kugeln(3, 240, 160, [G, (.55, .7, .16), (.36, .52, .1)], 20), .45), ('w_zitronen', kugeln(4, 240, 160, [(.95, .8, .12), (.98, .86, .25)], 22), .45), ('w_pflaumen', kugeln(5, 240, 160, [(.3, .1, .3), (.4, .12, .32), (.22, .1, .3)], 17), .4),
                    ('w_fisch', fische(6, 256, 160), .25), ('w_krabben', kugeln(7, 240, 160, [(.95, .42, .3), (.9, .5, .38), (.85, .3, .2)], 13, (.7, .78, .84)), .3), ('w_gewuerz', gewuerze(256, 128), .85), ('w_flaschen', flaschen(120, 80), .35)): FA.lege(n, a, rau=r)
    for n, a in (('latten', 'latten'), ('kasten', 'kasten'), ('styropor', 'styropor')): FA.lege('k_' + n, kiste_bild(192, 96, a), rau=.7)
    for n, f0, f1, z in (('m_rot', (.72, .10, .07), (.86, .80, .68), 7), ('m_gruen', (.06, .30, .24), (.80, .80, .66), 7), ('m_blau', (.08, .16, .36), (.72, .74, .74), 7), ('m_gelb', (.82, .52, .10), (.55, .13, .07), 6), ('m_tuerkis', (.07, .44, .44), (.86, .84, .74), 9), ('m_uni', (.30, .10, .16), (.27, .085, .14), 4)): FA.lege(n, streifen(280, 112, f0, f1, z), rau=.85)
    for j, (z, a, b, bi) in enumerate(((['HAFENFEST', 'MUSIK · TANZ · AAL', 'SONNABEND 20 UHR'], (.12, .22, .38), (.95, .78, .4), 'anker'), (['KNURRHAHN', 'LIVE IM KELLER', 'EINTRITT FREI'], (.5, .08, .12), (.95, .88, .7), 'glas'), (['GESUCHT', 'KATER FIETE', 'GRAU, FRECH, HUNGRIG'], (.86, .82, .7), (.15, .13, .12), 'mond'), (['KRABBEN SATT', 'JEDEN MITTWOCH'], (.9, .55, .14), (.35, .06, .04), 'krabbe'), (['TEEPROBE', 'ACHT SORTEN', 'BI UNS IN DE STUV'], (.1, .3, .25), (.9, .86, .66), 'kanne'), (['REGENZEIT', 'SCHIRME AB 8,–'], (.75, .78, .76), (.1, .2, .42), 'schirm'))): FA.lege(f'p{j}', plakat(j, z, a, b, flach(bi)), rau=.8, m=(.52, .72))
    for j, z in enumerate((['SUPPE', 'Fischtopp      4,20', 'Linsen          3,50', 'Nudelbrühe  4,–', 'Labskaus      5,50', 'Nachschlag  frei'], ['HEUTE FRISCH', 'Scholle         6,–', 'Hering          2,50', 'Granat          7,20', 'Aal geräuchert  9,–'], ['TEE', 'Friesenmischung', 'Rauchtee', 'Minze & Honig', 'Kluntje dazu', 'Rahm extra  –,50'])): FA.lege(f'tafel{j}', tafel(z), rau=.8, m=(.7, .91))
    x = leinwand(64, 64, (.5, .5, .5))[0]; FA.lege('grau', feld(x), rau=.8)
    r = random.Random(3); FA.lege('r_waren', feld(regal_bild(r, 400, 180, BUNT, (.55, .42, .28)).filter(ImageFilter.GaussianBlur(.6))), rau=.6); a = feld(regal_bild(r, 260, 250, BUNT, (.85, .97, 1)).filter(ImageFilter.GaussianBlur(.8))); FA.lege('kuehl', a * .1, a * .85, .12)
    i, d = leinwand(192, 128, (.16, .17, .18)); g, e = leinwand(192, 128); [(d.rectangle(q, fill=(30, 32, 34)), e.rectangle(q, fill=F(.62, .60, .52, k=r.uniform(.8, 1)))) for q in ((6 + x * 62, 6 + y * 61, 60 + x * 62, 59 + y * 61) for x in range(3) for y in range(2))]; FA.lege('oberlicht', feld(i), feld(g) * (.75 + .4 * rauschen(128, 192, 8, 2, 3)[..., None]), .15)
    # Neon
    schriftzug('markthalle', 'MARKTHALLE', 'amber', 'tuerkis', 'fisch', 5.4, 1.0, 'SemiBold', True); neon('nachtmarkt', 6.6, 1.25, [('text', 'NACHTMARKT', 'pink', .5, .14, 5.6, .78, 'Bold', True), ('linie', [(.5, 1.06), (6.1, 1.06)], 'tuerkis'), ('zeichen', 'mond', 'gelb', .32, .4, .22)], 'tuerkis', 150)
    schriftzug('teehaus', 'TEEHAUS', 'mint', 'pink', 'kanne', 2.9, .92, 'Medium', True); neon('lichtspiele', 3.6, 1.3, [('text', 'LICHTSPIELE', 'blau', .2, .14, 3.2, .34, 'Medium'), ('text', 'MÖWE', 'pink', .2, .66, 3.2, .44, 'SemiBold', True)], 'gelb')
    for n, t, a, b, bi, br, sch, um, ra in (('suppe', 'LÖFFEL & KELLE', 'amber', 'rot', 'schale', 3.4, 'Regular', 0, None), ('fisch', 'FISCH-FIETE', 'tuerkis', 'tuerkis', 'fisch', 3., 'Regular', 0, None), ('tee', 'TEE-STUV', 'mint', 'gelb', 'kanne', 2.8, 'Light', 0, 'mint'), ('obst', 'APPEL UN BEERN', 'mint', 'rot', None, 3., 'Regular', 0, None), ('nudeln', 'NUDEL-NELE', 'pink', 'gelb', 'schale', 3., 'Regular', 0, None), ('schirme', 'SCHIETWETTER-SCHIRME', 'blau', 'tuerkis', 'schirm', 3.2, 'Regular', 0, None),
                                            ('reparatur', 'HEIL & GANZ', 'tuerkis', 'pink', None, 2.6, 'Medium', 1, 'pink'), ('laternen', 'LÜTT LICHT', 'amber', 'rot', None, 2.6, 'Regular', 0, 'rot'), ('eis', 'AAL & SÖHNE', 'blau', 'tuerkis', 'fisch', 2.8, 'Regular', 0, None), ('pfeffer', 'PFEFFERSACK', 'rot', 'amber', None, 2.6, 'Regular', 0, None), ('kneipe', 'DÜSTERE ECKE', 'pink', 'blau', 'glas', 3., 'Light', 0, 'blau'), ('anker', 'ZUM ANKER', 'rot', 'warm', 'anker', 3., 'Regular', 0, None),
                                            ('wasch', 'WASCHSALON BLANK', 'tuerkis', 'blau', None, 3.2, 'Regular', 0, None), ('kiekin', 'KIEK IN', 'gelb', 'pink', None, 2.2, 'Medium', 1, 'pink'), ('schnack', 'SCHNACK-ECK', 'tuerkis', 'gelb', None, 2.4, 'Regular', 0, None), ('buddel', 'BUDDEL & BÜX', 'mint', 'amber', None, 2.4, 'Regular', 0, None), ('lose', 'GLÜCKSLOSE', 'gelb', 'rot', None, 2.4, 'Medium', 1, 'rot'), ('puett', 'PÜTT UN PANN', 'amber', 'mint', None, 2.8, 'Regular', 0, None), ('seil', 'TAU & TAKEL', 'warm', 'blau', 'anker', 2.8, 'Regular', 0, None)): schriftzug(n, t, a, b, bi, br, .56, sch, um, ra)
    fahne('v_ebbe', 'HOTEL', 'pink', 'blau', 'mond'); fahne('v_suppe', 'SUPPE', 'amber', 'rot', 'schale'); fahne('v_fisch', 'FISCH', 'tuerkis', 'blau', 'fisch'); fahne('v_tee', 'TEE', 'mint', 'pink', 'kanne', h=1.8); fahne('v_bar', 'BAR', 'blau', 'pink', 'glas', h=1.8); fahne('v_knurr', 'KNURRHAHN', 'rot', 'tuerkis', None, .62, 3.); fahne('v_offen', 'OFFEN', 'gelb', 'pink', None, .5, 1.9)
    for n, a, b in (('fisch', 'tuerkis', 'blau'), ('schale', 'amber', 'rot'), ('kanne', 'mint', 'gelb'), ('anker', 'warm', 'rot'), ('krabbe', 'rot', 'amber'), ('schirm', 'blau', 'pink'), ('mond', 'gelb', 'lila'), ('pfeil', 'pink', 'tuerkis')): neon('i_' + n, .78, .78, [('zeichen', n, a, .39, .39, .27)], b)
    for n, c in TON.items(): i = np.ones((24, 24, 3), 'f') * (np.array(c, 'f') * .8 + .2); NE.lege('s_' + n, i * 0, i ** (1 / 2.2))
    y, x = np.mgrid[0:160, 0:128] / np.array([160, 128])[:, None, None]; bauch = np.sin(np.clip(y, .02, .98) * math.pi) ** .55
    for n, c in (('rot', (1, .13, .05)), ('amber', (1, .46, .12)), ('weiss', (1, .74, .42)), ('pink', (1, .2, .36)), ('tuerkis', (.12, .78, .7))): rippe = .72 + .28 * np.abs(np.sin(y * math.pi * 13)) ** .5; k = (.35 + .65 * bauch) * rippe * (1 - .5 * (np.abs(y - .5) > .46)); a = np.array(c) * k[..., None] * .8 + (k ** 3)[..., None] * np.array([.2, .13, .06]); NE.lege('laterne_' + n, a.astype('f') * 0, ((np.clip(a, 0, 1) * .34) ** (1 / 2.2)).astype('f'))
baue_atlanten()
if '--atlas' in sys.argv:
    z = opt('atlas', ''); als(FA.farbe).save(f'{z}/fassade.png'); als(FA.glut).save(f'{z}/fassade-glut.png'); als(NE.glut).save(f'{z}/neon.png'); sag('Atlanten', FA.y + FA.h, NE.y + NE.h); sys.exit()

# ---------------------------------------------------------------- Stoffe
def klein(d, n=512): d['normal'] = d['normal'].resize((n, n), Image.LANCZOS); return d
def tex_fassade(): return dict(farbe=als(FA.farbe), leuchtet=als(FA.glut), orm=orm(FA.rau).resize((512, 512), Image.BOX))
def tex_laub():
    r = random.Random(5); g = 512; i, d = leinwand(g, g, art='RGBA'); d = ImageDraw.Draw(i); i.paste((22, 40, 18, 0), (0, 0, g, g))
    for n in range(230):
        w, q = r.random() * math.tau, (r.random() ** .6) * g * .40; x, y, L, a = g / 2 + q * math.cos(w), g / 2 + q * math.sin(w) * .86, r.uniform(20, 36), r.random() * math.tau; k = r.uniform(.55, 1.15) * (.6 + .4 * n / 230); c, s = math.cos(a), math.sin(a)
        d.polygon([(x + c * L * t - s * L * .30 * math.sin(math.pi * (t * .5 + .5)) * v, y + s * L * t + c * L * .30 * math.sin(math.pi * (t * .5 + .5)) * v) for v, T_ in ((1, (-1, -.5, 0, .5, 1)), (-1, (1, .5, 0, -.5, -1))) for t in T_], fill=(int(98 * k), int(150 * k), int(58 * k), 255)); d.line((x - c * L, y - s * L, x + c * L, y + s * L), fill=(int(132 * k), int(180 * k), int(84 * k), 255), width=2)
    return dict(farbe=i)
def tex_zeichen():
    """Bodenzeichen: Schachtdeckel, Rinne, Laub, abgetretene Standnummern."""
    i = Image.new('RGBA', (1024, 1024), (60, 60, 60, 0)); d = ImageDraw.Draw(i)
    for n, (name, x) in enumerate((('ManholeCover002', 0), ('ManholeCover006', 384))):
        a = feld(bild(name, g=368)); m = np.zeros((368, 368, 1), 'f'); yy, xx = np.mgrid[0:368, 0:368] - 183.5; m[..., 0] = np.clip((176 - np.hypot(xx, yy)) / 2, 0, 1); a = grau(a)[..., None] * [1, .97, .92]; i.paste(als(np.concatenate([a * .8, m], -1)), (x + 8, 8))
    x0, y0 = 0, 400; d.rectangle((x0 + 8, y0, 1016, y0 + 96), fill=(46, 47, 48, 255)); [d.rounded_rectangle((x, y0 + 14, x + 12, y0 + 82), 5, fill=(6, 6, 7, 255)) for x in range(x0 + 22, 1004, 24)]; d.rectangle((x0 + 8, y0, 1016, y0 + 5), fill=(92, 92, 90, 255)); d.rectangle((x0 + 8, y0 + 91, 1016, y0 + 96), fill=(92, 92, 90, 255))
    r = random.Random(8); q = Image.new('RGBA', (512, 512), (70, 50, 24, 0)); e = ImageDraw.Draw(q)
    for n in range(70):
        x, y, a, L = r.gauss(256, 90), r.gauss(256, 90), r.random() * math.tau, r.uniform(9, 20); c, s = math.cos(a), math.sin(a); f = r.choice(((116, 74, 24), (88, 50, 20), (128, 98, 34), (70, 62, 30), (190, 186, 172))); e.polygon([(x + c * L, y + s * L), (x - s * L * .45, y + c * L * .45), (x - c * L, y - s * L), (x + s * L * .45, y - c * L * .45)], fill=(*f, 235))
    i.paste(q, (0, 512)); w = Image.new('L', (512, 512)); e = ImageDraw.Draw(w); [zeile(e, 256 * (n % 2), 256 * (n // 2) + 20, 256, 200, t, 255, 'Black') for n, t in enumerate(('1', '2', '3', '4'))]; m = feld(w) * np.clip(rauschen(512, 512, 26, 4, 4) * 3.2 - .9, 0, 1) * .75; i.paste(als(np.concatenate([np.full((512, 512, 3), .74, 'f'), m[..., None]], -1)), (512, 512)); return dict(farbe=i)
ZEICHEN.update(schacht0=(8 / 1024, 8 / 1024, 376 / 1024, 376 / 1024), schacht1=(392 / 1024, 8 / 1024, 760 / 1024, 376 / 1024), rinne=(8 / 1024, 400 / 1024, 1016 / 1024, 496 / 1024), blaetter=(0, .5, .5, 1), n1=(.5, .5, .75, .75), n2=(.75, .5, 1, .75), n3=(.5, .75, .75, 1), n4=(.75, .75, 1, 1))
def tex_dampf():
    h, b = 256, 128; y, x = np.mgrid[0:h, 0:b] / np.array([h, b])[:, None, None]; n = rauschen(h, b, 3, 7, 5); s = x + (n - .5) * .5 * (1 - y); weit = .10 + .34 * (1 - y); a = np.exp(-((s - .5) / weit) ** 2 * 1.6) * np.clip(y * 3.2, 0, 1) ** 1.3 * np.clip((1 - y) * 7, 0, 1) * np.clip(n * 2.2 - .45, 0, 1) * np.clip(np.minimum(x, 1 - x) * 7, 0, 1); f = np.ones((h, b, 3), 'f') * .6; return dict(farbe=als(np.concatenate([f, a[..., None].astype('f') * .55], -1)))
def dampf(x, y, z, b, h, saat=0):
    """Stehende Schwade aus zwei gekreuzten Bildern."""
    for i in range(2): w = saat * 1.3 + i * math.pi / 2; c, s = math.cos(w) * b / 2, math.sin(w) * b / 2; k = (0, 0, 1, 1) if (saat + i) % 2 else (1, 0, 0, 1); platte('dampf_leuchtet', (x - c, y, z + s), (2 * c, 0, -2 * s), (0, h, 0), (1, 1, 1), k)
def tex_fern():
    """Fenster der Kulisse: Kachel 24 x 32 m, wenige hell."""
    r = random.Random(12); b, h = 512, 768; i, d = leinwand(b, h, (.5, .5, .5)); g, e = leinwand(b, h); C = [(1, .62, .28), (1, .74, .44), (.6, .8, 1), (1, .35, .5), (1, .55, .2)]
    for y in range(10):
        for x in range(12):
            X, Y = x * b / 12 + 11, y * h / 10 + 18; d.rectangle((X, Y, X + 20, Y + 40), fill=F(.12, .14, .2))
            if r.random() < .24: c = r.choice(C); k = r.uniform(.25, 1); e.rectangle((X, Y, X + 20, Y + 40), fill=F(*c, k=k)); e.rectangle((X + 9, Y, X + 11, Y + 40), fill=(0, 0, 0)); d.rectangle((X, Y, X + 20, Y + 40), fill=F(*c, k=.3))
    return dict(farbe=i, leuchtet=g.filter(ImageFilter.GaussianBlur(.8)))
STOFF.update({
    'boden_pflaster': dict(m=2.6, t=lambda: tex_einfach('PavingStones033', .80, .5, rauf=.9, ton=(.96, 1, 1.06))),
    'boden_platz': dict(m=3.4, t=lambda: tex_einfach('PavingStones049', .86, .5, rauf=.9, ton=(1.04, 1, .96))),
    'boden_fliesen': dict(m=2.4, t='fliesen', farbe=(.62, .60, .56, 1)),
    'boden_dach': dict(m=3.2, t='beton', farbe=(.62, .64, .68, 1)),
    'putz': dict(m=3.4, t=lambda: tex_einfach('PaintedPlaster015', 1.42, .25)),
    'klinker': dict(m=1.75, t=lambda: tex_einfach('Bricks097', 1.25, .8)),
    'fliesen': dict(m=1.8, t=lambda: klein(tex_einfach('Tiles133C', 1.15, .7, g=1024))),
    'holz': dict(m=2.2, t=lambda: klein(tex_einfach('Planks037A', 2.5, .6))),
    'wellblech': dict(m=2.2, t=lambda: tex_einfach('CorrugatedSteel005', 1.35, .3, rau=.5, g=512)),
    'beton': dict(m=2.6, t=lambda: tex_einfach('Concrete020', 1.2, .4, g=512)),
    'lack': dict(m=2.2, t=lambda: tex_einfach('PaintedMetal012', 1.6, 0, rau=.42, g=512)),
    'fassade': dict(m=0, t=tex_fassade, leuchtet=(1, 1, 1), staerke=1.6, guete=84),
    'neon_leuchtet': dict(m=0, t=lambda: dict(leuchtet=als(NE.glut), orm=orm(np.full((8, 8), .95, 'f'), 1.)), farbe=(.004, .004, .005, 1), leuchtet=(1, 1, 1), staerke=3.4),
    'laub': dict(m=0, t=tex_laub, maske=True, beide=True, rau=.7),
    'dampf_leuchtet': dict(m=0, t=tex_dampf, blend=True, beide=True, leuchtet=(.75, .62, .72), staerke=.30, rau=1.),
    'boden_zeichen': dict(m=0, t=tex_zeichen, blend=True, rau=.45),
    'dinge': dict(m=0, t='dinge'),
    'haus_fern': dict(m=0, t=tex_fern, leuchtet=(1, 1, 1), staerke=1.1, rau=.9), 'lack_fern': dict(m=2.2, farbe=(.06, .07, .1, 1), rau=.9)})
KEIN_LICHT.update({'neon_leuchtet', 'boden_zeichen', 'dampf_leuchtet'}); EINER.update({'neon_leuchtet', 'dampf_leuchtet', 'laub', 'boden_zeichen', 'fliesen', 'beton', 'boden_dach', 'wellblech'})
MODELLE.update(
    wagen=dict(q='d5d93879', n=4200, dreh=math.pi / 2, feld=(0, 0, 1024), l=16, felder={'blinn1SG': (0, 0, .5, .5), 'blinn2SG': (.5, 0, .5, .5), 'initialShadingGroup': (0, .5, 1, .5)}), karre=dict(q='d77e57b5', n=2900, dreh=math.pi / 2, feld=(1024, 0, 512), l=18, felder={n: (i % 4 / 4, i // 4 / 2, .25, .5) for i, n in enumerate(('Boxes', 'Stand', 'Cart', 'Reshetka', 'Tent', 'Ressor', 'material', 'Weel'))}),
    roller=dict(q='5e9b5072', n=2000, dreh=math.pi / 2, feld=(1536, 0, 512), l=18, weg='Object_0'), kartons=dict(q='8986ba51', n=700, dreh=0, feld=(1024, 512, 512), l=14), gas=dict(q='d671d935', n=1100, dreh=0, feld=(512, 1024, 512), l=16, felder={'gas_bottle_fire': (0, 0, .5, .5), 'gas_bottle_clean': (.5, 0, .5, .5), 'gas_bottle_dirt': (0, .5, .5, .5)}), strom=dict(q='383a234d', n=160, dreh=0, feld=(1536, 1024, 512), l=12), klima=dict(q='84c4e559', n=140, dreh=0, feld=(1024, 1024, 256), l=10, weg='Object_4', felder={'Airconditioner_front': (0, 0, .5, 1), 'acbody': (.5, 0, .5, 1)}),
    hocker=dict(q='dcf46cf5', n=300, dreh=0, feld=(1280, 1024, 256), l=14), topf=dict(q='f77a7095', n=420, dreh=0, feld=(1024, 1280, 256), l=12), kanne=dict(q='9b087673', n=380, dreh=0, feld=(1280, 1280, 256), l=12), sack=dict(q='74f60f70', n=360, dreh=0, feld=(0, 1536, 256), l=12), radio=dict(q='e2b64f50', n=260, dreh=0, feld=(256, 1536, 256), l=12))

# ---------------------------------------------------------------- Lampen
WICHTIG = []                                             # (Bestrahlung in 1 m, Ort, Farbe, Weite) → stimmung.lampen
def welt(p): return tuple(float(x) for x in (Z.M @ v3(*p, 1))[:3])
def richtung(r): return tuple(float(x) for x in Z.M[:3, :3] @ v3(*r))
def lampe(p, watt, f, r=None, masse=(.3, .3), groesse=.08, merke=1., weite=9):
    """Ohne Richtung Kugellicht, sonst Fläche, die nach r strahlt."""
    f = TON.get(f, f) if isinstance(f, str) else f; o = welt(p); watt *= HELL_MAL
    if r is None: LAMPEN.append(dict(art='punkt', ort=o, watt=watt, farbe=f, groesse=groesse)); e = watt / 12.6
    else: LAMPEN.append(dict(art='flaeche', ort=o, watt=watt, farbe=f, ziel=richtung(r), masse=masse)); e = watt / 5.
    if merke: WICHTIG.append((e * merke, o if r is None else tuple(a + b * .45 / max(1e-6, math.hypot(*r)) for a, b in zip(o, richtung(r))), f, weite))
HELL_MAL = 1.
def abteil(x): return 'west' if x < -6.5 else 'ost' if x > 6.5 else 'mitte'

# ---------------------------------------------------------------- Bauteile
def ne(name): return NE.f[name][:4]
def fa(name): return FA.f[name][:4]
def bildplatte(name, x, y, z, b, h, farbe=(1, 1, 1), dichte=8): platte('fassade', (x, y, z), (b, 0, 0), (0, h, 0), farbe, fa(name), dichte)
def schlauch(P, r, stoff='lack', farbe=SCHWARZ, n=3, dichte=2.5):
    """Kabel oder Stange entlang eines Linienzugs, eine Lichtinsel."""
    P = [v3(*p) for p in P]; l = np.cumsum([0] + [np.linalg.norm(b - a) for a, b in zip(P[:-1], P[1:])]); ins = insel(max(2, l[-1] * dichte), 2); X, Y = achsen(P[-1] - P[0]); k = [math.cos(math.tau * i / n) * X + math.sin(math.tau * i / n) * Y for i in range(n + 1)]; q, u, L, N = [], [], [], []
    for i in range(len(P) - 1):
        for j in range(n): q.append([P[i] + k[j] * r, P[i] + k[j + 1] * r, P[i + 1] + k[j + 1] * r, P[i + 1] + k[j] * r]); N.append([k[j], k[j + 1], k[j + 1], k[j]]); s0, s1 = l[i] / l[-1], l[i + 1] / l[-1]; u.append([(.1, l[i]), (.13, l[i]), (.13, l[i + 1]), (.1, l[i + 1])]); L.append([(s0, j / n), (s0, (j + 1) / n), (s1, (j + 1) / n), (s1, j / n)])
    gib(stoff, q, u, farbe, N, L, ins)
def ast(a, b, r, n, f, r2, dichte=8):
    """Rohr mit Maserung längs."""
    rohr('holz', a, b, r, n, f, r2=r2, dichte=dichte); t = STUECKE[-1]; STUECKE[-1] = (*t[:4], t[4][..., ::-1], *t[5:])
def bogen(a, b, durch, n=8): a, b = v3(*a), v3(*b); return [a + (b - a) * t - v3(0, durch * 4 * t * (1 - t), 0) for t in np.linspace(0, 1, n + 1)]
LAT = [(0, .36), (.13, .75), (.36, .97), (.64, .97), (.87, .75), (1, .36)]
def laterne(x, y, z, art='rot', r=.2, watt=9, h=None, merke=.6, n=16):
    """Papierlaterne, y = Unterkante."""
    h = h or r * 2.1; u0, v0, u1, v1 = ne('laterne_' + art); w = np.arange(n + 1) * math.tau / n + .3; P, U, N = [], [], []
    for (a, p), (b, q) in zip(LAT[:-1], LAT[1:]):
        for i in range(n): c = [(math.cos(w[j]) * k * r, t * h, math.sin(w[j]) * k * r) for j, k, t in ((i + 1, p, a), (i, p, a), (i, q, b), (i + 1, q, b))]; P.append([(x + e[0], y + e[1], z + e[2]) for e in c]); N.append([(math.cos(w[j]), (t - .5) * 1.2, math.sin(w[j])) for j, t in ((i + 1, a), (i, a), (i, b), (i + 1, b))]); s = lambda j: u0 + (u1 - u0) * (.05 + .9 * j / n); U.append([(s(i + 1), v1 + (v0 - v1) * a), (s(i), v1 + (v0 - v1) * a), (s(i), v1 + (v0 - v1) * b), (s(i + 1), v1 + (v0 - v1) * b)])
    gib('neon_leuchtet', P, U, (1, 1, 1), N); [rohr('lack', (x, y + a, z), (x, y + b, z), r * .36, 6, SCHWARZ, deckel=(b > h), dichte=5) for a, b in ((-.03, .012), (h - .012, h + .035))]; f = dict(rot=ROT, amber=AMBER, weiss=WARM, pink=PINK, tuerkis=TUERKIS)[art]
    if watt: lampe((x, y + h / 2, z), watt, f, groesse=r * 1.15, merke=merke, weite=6)
def birne(x, y, z, art='warm', r=.045, n=6):
    u = ne('s_' + art); m = ((u[0] + u[2]) / 2, (u[1] + u[3]) / 2); w = np.arange(n) * math.tau / n; k = [[(x + math.cos(a) * r * q, y + r * h, z + math.sin(a) * r * q) for a in w] for h, q in ((.5, .87), (-.5, .87))]; P = []
    for i in range(n): j = (i + 1) % n; o, p, q, t = k[0][i], k[0][j], k[1][i], k[1][j]; P += [[q, o, t], [t, o, p], [o, (x, y + r, z), p], [q, t, (x, y - r, z)]]
    gib('neon_leuchtet', P, np.full((len(P), 3, 2), m), (1, 1, 1))
def lichterkette(a, b, durch=.5, je=.62, arten=('warm',), watt=5):
    """Kabel mit Glühbirnen; jede dritte leuchtet beim Backen wirklich (für drei)."""
    l = math.dist(a, b); n = max(3, round(l / je)); P = bogen(a, b, durch, max(6, n // 2)); schlauch(P, .011); Q = bogen(a, b, durch, n)
    for i in range(1, n): p = Q[i]; art = arten[i % len(arten)]; birne(p[0], p[1] - .06, p[2], art); (lampe((p[0], p[1] - .1, p[2]), watt * 5, art, groesse=.12, merke=.2, weite=5) if i % 3 == 1 else None)
def laternenkette(a, b, durch, arten, r=.21, watt=14, je=1.6):
    l = math.dist(a, b); n = max(2, round(l / je)); schlauch(bogen(a, b, durch, 8), .012); Q = bogen(a, b, durch, n); [laterne(Q[i][0], Q[i][1] - r * 2.1 - .05, Q[i][2], arten[(i - 1) % len(arten)], r, watt) for i in range(1, n)]
def haengelampe(x, y, z, f='warm', watt=110, oben=.5, merke=.55, weite=10):
    """Blechschirm am Kabel, strahlt nach unten."""
    rohr('lack', (x, y + .20, z), (x, y, z), .07, 10, farbe('#2c4a47'), r2=.30, dichte=6); rohr('lack', (x, y, z), (x, y + .19, z), .29, 10, HELL, r2=.06, dichte=4); schlauch([(x, y + .2, z), (x, y + .2 + oben, z)], .012); birne(x, y + .05, z, f, .08); watt *= .7; lampe((x, y - .02, z), watt, f, (0, -1, 0), (.45, .45), merke=merke, weite=weite); lampe((x, y - .06, z), watt * .12, f, groesse=.1, merke=0)
def roehre(x, y, z, l, f='warm', watt=60, laengs=True, merke=.8):
    d = (l / 2, 0, .05) if laengs else (.05, 0, l / 2); kasten('lack', (x - d[0], y + .03, z - d[2]), (x + d[0], y + .1, z + d[2]), HELL, 'o', dichte=6); u = ne('s_' + f); platte('neon_leuchtet', (x - d[0] * .97, y + .028, z - d[2] * .7), (d[0] * 1.94, 0, 0), (0, 0, d[2] * 1.4), (1, 1, 1), u); lampe((x, y, z), watt, f, (0, -1, 0), (l, .1) if laengs else (.1, l), merke=merke)
def neonschild(name, x, y, z=.1, k=1., watt=70, neig=-.55, rand=True):
    """x = Mitte, y = Unterkante, z = Abstand der Tafel von der Wand; in den Koordinaten der Wand."""
    _, b, h, f = NEON[name]; b, h = b * k, h * k; kasten('lack', (x - b / 2, y, z - .07), (x + b / 2, y + h, z), SCHWARZ, 's', dichte=5); platte('neon_leuchtet', (x - b / 2, y, z), (b, 0, 0), (0, h, 0), (1, 1, 1), ne(name))
    if watt: watt *= 1.6; lampe((x, y + h / 2, z + .06), watt, f, (0, neig, 1), (b * .9, h * .7), merke=1.7, weite=11); [lampe((x + s * b * .27, y + h * .5, z + .42), watt * .05, f, groesse=.12, merke=0) for s in (-1, 1)]
def fahnenschild(name, x, y, ab=.16, watt=60, k=1.):
    """Senkrecht zur Wand, von beiden Seiten zu lesen."""
    _, b, h, f = NEON[name]; b, h = b * k, h * k; kasten('lack', (x - .05, y, ab), (x + .05, y + h, ab + b), SCHWARZ, 'ew', dichte=5); platte('neon_leuchtet', (x + .052, y, ab + b), (0, 0, -b), (0, h, 0), (1, 1, 1), ne(name)); platte('neon_leuchtet', (x - .052, y, ab), (0, 0, b), (0, h, 0), (1, 1, 1), ne(name)); [rohr('lack', (x, y + h * q, 0), (x, y + h * q, ab), .018, 5, DUNKEL) for q in (.12, .88)]
    for s in (-1, 1): lampe((x + s * .12, y + h * .45, ab + b / 2), watt * .85, f, (s, -.5, .25), (b * .8, h * .8), merke=1.2, weite=11)
def niete(k): return Z.M
def loch_wand(stoff, L, y0, y1, loecher, farbe_, dichte):
    """Wand in der Ebene z = 0 mit rechteckigen Löchern (x, y, b, h), eine Lichtinsel."""
    if y1 - y0 < .02: return
    ins = insel(L * dichte, (y1 - y0) * dichte); m = STOFF[stoff]['m']; vx, vy = W.random(), W.random(); xs = sorted({0., L, *[min(L, max(0, q[0])) for q in loecher], *[min(L, max(0, q[0] + q[2])) for q in loecher]}); streifen_ = []
    for a, b in zip(xs[:-1], xs[1:]):
        if b - a < 1e-4: continue
        y, frei = y0, []
        for q in sorted((q for q in loecher if q[0] < (a + b) / 2 < q[0] + q[2]), key=lambda q: q[1]):
            if q[1] > y + 1e-4: frei.append((y, min(q[1], y1)))
            y = max(y, q[1] + q[3])
        if y < y1 - 1e-4: frei.append((y, y1))
        if streifen_ and streifen_[-1][2] == frei: streifen_[-1][1] = b
        else: streifen_.append([a, b, frei])
    P = [(a, b, c, e) for a, b, f in streifen_ for c, e in f if e - c > 1e-4]
    gib(stoff, [[(a, c, 0), (b, c, 0), (b, e, 0), (a, e, 0)] for a, b, c, e in P], [[(x / m + vx, -y / m + vy) for x, y in ((a, c), (b, c), (b, e), (a, e))] for a, b, c, e in P], farbe_, L=[[(x / L, 1 - (y - y0) / (y1 - y0)) for x, y in ((a, c), (b, c), (b, e), (a, e))] for a, b, c, e in P], ins=ins)
def leibung(x, y, b, h, t, stoff, farbe_, dichte=7, boden_=True):
    u = 2 * (b + h); ins = insel(u * dichte, 2); s = 0; m = STOFF[stoff]['m']
    for O, U, V, l in (((x, y, 0), (b, 0, 0), (0, 0, -t), b), ((x + b, y, -t), (0, 0, t), (0, h, 0), h), ((x, y + h, -t), (b, 0, 0), (0, 0, t), b), ((x, y, 0), (0, 0, -t), (0, h, 0), h)):
        a, e = s / u, (s + l) / u; s += l
        if l == b and V[2] < 0 and not boden_: continue
        platte(stoff, O, U, V, farbe_, [(0, 0), (l / m, 0), (l / m, t / m), (0, t / m)], ins=ins, L=[(a, 1), (e, 1), (e, 0), (a, 0)] if U[0] else [(a, 1), (a, 0), (e, 0), (e, 1)])
MASS = dict(laden=(3., 0., 2.4), tuer=(1., 0., 2.2), roll=(2.6, 0., 2.5), fenster=(1.1, .95, 1.45), strom=(.8, 0, 1.4), plakate=(1.7, 0, 0), leer=(1., 0, 0), breit=(3.4, 0, 2.5))
LICHTFARBE = dict(l_suppe=(1, .72, .4), l_regal=(1, .7, .38), l_tee=(.95, .78, .46), l_gast=(1, .5, .2), l_wasch=(.6, .88, 1), l_licht=(1, .5, .3), l_kram=(1, .92, .72), l_blau=(.32, .42, 1))
def erdgeschoss(L, liste, r):
    """Verteilt die Teile gleichmäßig → [(Art, Schlüssel, x, Breite)]"""
    br = [MASS[a][0] for a, _ in liste]; luft = (L - sum(br)) / (len(liste) + 1); assert luft > .08, (L, liste); x, aus = luft, []
    for (a, k), b in zip(liste, br): aus.append((a, k, x, b)); x += b + luft
    return aus
ROLLTON = [farbe(c) for c in ('#7fa3a0', '#b06a55', '#8b93a8', '#b9a16a', '#6f8f78')]
def seite(L, H, stoff, ton, liste, r, ab=0., oben=True, y1=3.3, hell=.42, tueren=(), sockel=True, gesims=True, frei=None, klima=0, fallrohr=True):
    """Eine Hausseite in der Ebene z = 0, Ursprung unten links. ab: darunter verdeckt. liste: Teile im Erdgeschoss. tueren: x-Stellen von Türen im ersten Stock (Galerie)."""
    if ab > .1 and not oben: loch_wand(stoff, L, ab, H, [], ton, 5); kasten('beton', (-.02, H - .16, -.3), (L + .02, H, .07), HELL, 'nu', dichte=5); return
    teile, loch = erdgeschoss(L, liste, r) if liste and ab < .1 else [], []
    for a, k, x, b in teile:
        _, y, h = MASS[a]
        if a in ('laden', 'tuer', 'roll', 'fenster', 'breit'): loch.append((x, y, b, h, a, k))
    stock = [y for y in (3.3, 6.45) if y + 2.6 < H]; n = max(1, int((L - .5) / 1.72)); hoch = []
    if oben:
        for e, y in enumerate(stock):
            for i in range(n):
                x = (i + .5) * L / n
                if e == 0 and any(abs(x - q) < 1.15 for q in tueren): continue
                if frei and frei(x, y): continue
                hoch.append((x - .55, y + .95, 1.1, 1.45, 'fenster', None))
        hoch += [(q - .5, 3.3, 1., 2.2, 'tuer', None) for q in tueren]
    loch_wand(stoff, L, ab, y1, loch, ton, 14); loch_wand(stoff, L, max(ab, y1), H, hoch, ton, 8)
    for x, y, b, h, a, k in loch + hoch:
        t = .16 if a != 'fenster' else .13; leibung(x, y, b, h, t, stoff, tuple(c * .8 for c in ton), 7, a == 'fenster')
        if a == 'roll':
            f = ROLLTON[r.randrange(5)]; welle('wellblech', (x + b, y, -.09), (0, h - .22, 0), (-b, 0, 0), 11, .035, lambda s, v, h=h, b=b: (s * h / 2.2, v * b / 2.2), f, h=9, licht=1); kasten('lack', (x, y + h - .24, -.14), (x + b, y + h, .02), f, 'nu', dichte=8)
        elif a in ('laden', 'breit'):
            bildplatte(k, x, y, -t, b, h, dichte=8); lampe((x + b / 2, y + h * .60, .05), 60 * b / 3, LICHTFARBE[k], (0, -.35, 1), (b * .9, 1.4), merke=1., weite=9)
        elif a == 'tuer':
            k = k or r.choice(('t0', 't1', 't5', 't2')); bildplatte(k, x, y, -t, b, h, dichte=8); kasten('beton', (x - .06, y, -.05), (x + b + .06, y + .05, .10), HELL, 'un', dichte=6)
            if k == 't5': lampe((x + b / 2, y + 1.3, .05), 14, (1, .72, .4), (0, -.4, 1), (.7, 1.4), merke=0)
        else:
            q = r.random(); k = f'f{r.choice((0, 1, 2, 3, 4, 5)) if q < hell else r.choice((6, 7, 8, 9, 10))}'; bildplatte(k, x, y, -t, b, h, dichte=6)
            if q < hell and y < 6: lampe((x + b / 2, y + h / 2, .04), 9, {'f3': (.55, .8, 1), 'f4': PINK, 'f5': (.5, 1, .6)}.get(k, (1, .66, .34)), (0, -.6, 1), (.9, 1.2), merke=0)
            if stoff == 'klinker' and ab < .1: kasten('beton', (x - .06, y + h, -.02), (x + b + .06, y + h + .14, .03), HELL, 'n', dichte=5)
            kasten('beton', (x - .07, y - .07, -.05), (x + b + .07, y, .09), HELL, 'n', dichte=5)
    for a, k, x, b in teile:
        if a == 'strom': ding('strom', .72, 1.25, .16, x=x + b / 2, y=.35, z=.08)
        if a == 'plakate': [bildplatte(p, x + .05 + i * .58, 1.05 + .07 * ((i * 7) % 3), .012, .52, .72, (.9, .9, .9), 10) for i, p in enumerate(k)]
    if sockel and ab < .1:
        x = 0.
        for q in sorted(l for l in loch if l[1] < .1): (kasten('beton', (x, 0, -.02), (q[0], .32, .035), STAHL, 'nu', dichte=9) if q[0] - x > .05 else None); x = q[0] + q[2]
        if L - x > .05: kasten('beton', (x, 0, -.02), (L, .32, .035), STAHL, 'nu', dichte=9)
    if gesims: kasten('beton', (-.04, H - .2, -.3), (L + .04, H, .14), HELL, 'n', dichte=5)
    if gesims and oben and ab < .1 and not tueren and H > 5: kasten('beton', (0, 3.16, -.02), (L, 3.3, .07), HELL, 'n', dichte=6)
    if fallrohr and ab < .1: x = L - .14; rohr('lack', (x, .12, .08), (x, H - .2, .08), .05, 6, STAHL, dichte=6); [kasten('lack', (x - .07, y, 0), (x + .07, y + .05, .14), DUNKEL, 'n', dichte=4) for y in (1.4, 4.4, 7.4) if y < H]
    for i in range(klima):                                   # Klimageräte zwischen den Fenstern
        x = (r.randrange(1, max(2, n)) if n > 1 else .5) * L / n + r.uniform(-.1, .1); y = r.choice(stock) + r.uniform(1.0, 1.7) if stock else 2.6
        if not (tueren and y < 6): ding('klima', .78, .56, .34, x=x, y=y, z=.20); schlauch([(x + .3, y + .05, .05), (x + .32, y - .5, .04), (x + .32, y - 1.6, .04)], .018, farbe=HELL)
def tafel_dran(k, x, y=1.0, z=.03): kasten('holz', (x - .37, y - .02, 0), (x + .37, y + .95, z), farbe('#8a6a4a'), 'ns'); bildplatte(k, x - .35, y, z, .7, .91, dichte=12)
def markise(x, y, b, tief=1.0, art='m_rot', fall=.28, n=None):
    """Schräge Stoffmarkise an der Wand, vorn mit Volant."""
    u0, v0, u1, v1 = fa(art); f = b / 2.4; u1 = u0 + (u1 - u0) * min(1, f); vm = v0 + (v1 - v0) * .8
    platte('fassade', (x - b / 2, y - fall, tief), (b, 0, 0), (0, fall, -tief), (1, 1, 1), (u0, v0, u1, vm), 10); platte('fassade', (x + b / 2, y - fall - .008, tief), (-b, 0, 0), (0, fall, -tief), (.7, .7, .7), (u0, v0, u1, vm), 8); platte('fassade', (x - b / 2, y - fall - .17, tief + .01), (b, 0, 0), (0, .17, 0), (1, 1, 1), (u0, vm, u1, v1), 8); platte('fassade', (x + b / 2, y - fall - .17, tief), (-b, 0, 0), (0, .17, 0), (.8, .8, .8), (u0, vm, u1, v1), 6)
    [rohr('lack', (x + s * b * .47, y - fall - .02, tief - .03), (x + s * b * .47, y - fall * .2, 0), .014, 4, DUNKEL) for s in (-1, 1)]
KASTENTON = [farbe(c) for c in ('#d8402c', '#e8b83a', '#3b7fb4', '#4f9a52', '#d0753a')]
def kistchen(b, h, t, sorte, r, y=0., voll=.0, geordnet=.9):
    """Füllt den Quader mit gestapelten Kisten; oben liegt Ware."""
    kb, kh, kt = dict(obst=(.52, .27, .38), getraenke=(.42, .33, .33), fisch=(.62, .26, .42))[sorte]; nx, ny, nz = max(1, round(b / kb)), max(1, round(h / kh)), max(1, round(t / kt)); kb, kh, kt = b / nx, h / ny, t / nz; seitlich = dict(obst='k_latten', getraenke='k_kasten', fisch='k_styropor')[sorte]
    for i in range(nx):
        for k in range(nz):
            hoch = ny if r.random() < geordnet or ny < 3 else ny - 1
            for j in range(hoch):
                f = KASTENTON[r.randrange(5)] if sorte == 'getraenke' else (1, 1, 1) if sorte == 'fisch' else tuple(c * r.uniform(.8, 1.05) for c in (1, 1, 1)); d = r.uniform(.004, .02); x, z = -b / 2 + i * kb, -t / 2 + k * kt; a, e = (x + d, y + j * kh, z + d), (x + kb - d, y + (j + 1) * kh - .012, z + kt - d); innen = ''.join(c for c, w in (('w', i > 0), ('e', i < nx - 1), ('n', k > 0), ('s', k < nz - 1)) if w and (hoch == ny and geordnet >= 1))
                kasten('fassade', a, e, f, 'ou' + innen, fa(seitlich), 9)
                if j == hoch - 1:
                    ware = dict(obst=r.choice(('w_orangen', 'w_aepfel', 'w_limetten', 'w_zitronen', 'w_pflaumen')), getraenke='w_flaschen', fisch=r.choice(('w_fisch', 'w_fisch', 'w_krabben')))[sorte]; platte('fassade', (a[0], e[1] - .02, e[2]), (e[0] - a[0], 0, 0), (0, 0, a[2] - e[2]), (1, 1, 1), fa(ware), 12)
def holzkiste(b, h, t, r):
    """Zwei Lattenkisten übereinander mit Eckhölzern."""
    f = tuple(c * r.uniform(.8, 1.1) for c in farbe('#c9a479')); g = tuple(c * .72 for c in f); y = 0.
    for hh in ((h * .52, h * .48) if h > .9 else (h,)):
        x, z = b / 2 - .02, t / 2 - .02; kasten('holz', (-x, y + .02, -z), (x, y + hh - .02, z), f, 'u', dichte=12); [kasten('holz', (s * (b / 2) - (.09 if s > 0 else 0), y, q * (t / 2) - (.09 if q > 0 else 0)), (s * (b / 2) + (.09 if s < 0 else 0), y + hh, q * (t / 2) + (.09 if q < 0 else 0)), g, 'u', dichte=6) for s in (-1, 1) for q in (-1, 1)]
        for q in (-1, 1): kasten('holz', (-b / 2, y + hh - .1, q * t / 2 - (.03 if q > 0 else 0)), (b / 2, y + hh - .005, q * t / 2 + (.03 if q < 0 else 0)), g, 'u', dichte=6)
        y += hh
def tonne(b, h, t, r):
    """Müllbehälter auf Rollen, nach unten schmaler, mit gewölbtem Deckel."""
    f = farbe(r.choice(('#3d6b4f', '#4a5f78', '#6a6f72'))); g = tuple(c * .7 for c in f); x, z, u, v, y0, y1 = b / 2, t / 2, b / 2 - .06, t / 2 - .08, .14, h - .2; m = STOFF['lack']['m']
    for p, q in (((-u, v), (u, v)), ((u, v), (u, -v)), ((u, -v), (-u, -v)), ((-u, -v), (-u, v))): k = lambda e: (math.copysign(x - .03, e[0]), y1, math.copysign(z - .03, e[1])); l = math.dist(p, q); gib('lack', [[(p[0], y0, p[1]), (q[0], y0, q[1]), k(q), k(p)]], [[(0, y1 / m), (l / m, y1 / m), (l / m, 0), (0, 0)]], f, L=[VOLL], ins=insel(l * 13, y1 * 13)); [balken('lack', (p[0] + (q[0] - p[0]) * w, y0 + .1, p[1] + (q[1] - p[1]) * w), tuple(a + (c - a) * w for a, c in zip(k(p), k(q))), .05, g) for w in ((.3, .7) if l > .9 else (.5,))]
    kasten('lack', (-x, y1 - .02, -z), (x, y1 + .05, z), g, '', dichte=9); D = [(-1, .05), (-.55, .16), (.0, .195), (.55, .16), (1, .05)]; d = tuple(c * .85 for c in f); ins = insel(b * 12, t * 12)
    for (a, c), (a2, c2) in zip(D[:-1], D[1:]): platte('lack', (a * x, y1 + c, z), ((a2 - a) * x, c2 - c, 0), (0, 0, -t), d, ins=ins, L=[((a + 1) / 2, 1), ((a2 + 1) / 2, 1), ((a2 + 1) / 2, 0), ((a + 1) / 2, 0)])
    for s_ in (1, -1): gib('lack', [[(s_ * a * x, y1 + .04, s_ * z), (s_ * a2 * x, y1 + .04, s_ * z), (s_ * a2 * x, y1 + c2, s_ * z), (s_ * a * x, y1 + c, s_ * z)] for (a, c), (a2, c2) in zip(D[:-1], D[1:])], [[(0, 0), (.1, 0), (.1, .1), (0, .1)]] * 4, d, L=[[(0, 1), (1, 1), (1, 0), (0, 0)]] * 4, ins=insel(b * 9, 3))
    [rohr('lack', (a * (u - .06), .08, c * (v - .08)), (a * (u - .01), .08, c * (v - .08)), .08, 8, SCHWARZ, deckel=True, dichte=6) for a in (-1, 1) for c in (-1, 1)]
def schirm(x, y, z, f, r=.5, kipp=0.):
    n = 8; w = [math.tau * i / n for i in range(n + 1)]; ins = insel(8, 8); u = fa('grau'); m = ((u[0] + u[2]) / 2, (u[1] + u[3]) / 2)
    with ort(x, y, z, kipp):
        for o, k in ((1, 1.), (-1, .6)):
            P = [[(0, r * .42, 0), (r * math.cos(w[i + 1]), 0, r * math.sin(w[i + 1])), (r * math.cos(w[i]), 0, r * math.sin(w[i]))][::o] for i in range(n)]; gib('fassade', P, np.full((n, 3, 2), m), [tuple(min(1, c * k * (1.9 if i % 2 else 1.5)) for c in f) for i in range(n)], None, [[(.5, .5), (.5 + .5 * math.cos(w[i + 1]), .5 + .5 * math.sin(w[i + 1])), (.5 + .5 * math.cos(w[i]), .5 + .5 * math.sin(w[i]))][::o] for i in range(n)], ins)
        rohr('lack', (0, -.35, 0), (0, r * .42, 0), .012, 4, DUNKEL)
def gelaender(k):
    """Stabgeländer in einem unsichtbaren Körper, eine Lichtinsel für die Stäbe."""
    laengs = k['b'] > k['t']; l = max(k['b'], k['t']); c = TEAL
    with ort(k['x'], k['y'], k['z'], 0 if laengs else math.pi / 2, ab=abteil(k['x'])):
        kasten('lack', (-l / 2, .95, -.035), (l / 2, 1.0, .035), c, 'ew', dichte=6); kasten('lack', (-l / 2, .10, -.02), (l / 2, .14, .02), c, 'ew', dichte=4); n = max(2, round(l / .145)); ins = insel(l * 5, 4); P, U, L, N = [], [], [], []
        for i in range(n + 1):
            x = -l / 2 + l * i / n; d = .024 if i % 8 == 0 or i == n else .009; x = min(l / 2 - d, max(-l / 2 + d, x)); y0 = .0 if d > .02 else .12; e = [(x - d, d), (x + d, d), (x + d, -d), (x - d, -d)]; s = (x / l + .5)
            for (a, b), (a2, b2) in zip(e, e[1:] + e[:1]): P.append([(a, y0, b), (a2, y0, b2), (a2, .96, b2), (a, .96, b)]); U.append([(.2, .2), (.21, .2), (.21, .6), (.2, .6)]); L.append([(max(0, s - .5 / n), 1), (min(1, s + .5 / n), 1), (min(1, s + .5 / n), 0), (max(0, s - .5 / n), 0)])
        gib('lack', P, U, c, None, L, ins)
def treppe(k):
    b, h, t, n = k['b'], k['h'], k['t'], 18; f = farbe('#c79f74') if k['sorte'] == 'holz' else farbe('#7d9490'); st = 'holz' if k['sorte'] == 'holz' else 'lack'; g = tuple(c * .7 for c in f); dx = b / n
    with ort(k['x'], k['y'], k['z'], k['dreh'], ab=abteil(k['x'])):
        i1, i2, i3 = insel(b * 14, t * 14), insel(b * 10, h * 10), insel(b * 10, h * 10); m = STOFF[st]['m']; y0 = 0
        for i in range(n):
            x0, x1, y = -b / 2 + i * dx, -b / 2 + (i + 1) * dx, (i + .5) * h / n + (.02 if i == n - 1 else 0); a, e = i / n, (i + 1) / n; z = t / 2
            platte(st, (x0 - .02, y, z), (dx + .02, 0, 0), (0, 0, -t), f, [(0, 0), (0, t / m), (dx / m, t / m), (dx / m, 0)] if st == 'holz' else None, ins=i1, L=[(a, 1), (e, 1), (e, 0), (a, 0)]); platte(st, (x0, y0, -z), (0, 0, t), (0, y - y0, 0), g, ins=i1, L=[(a, 0), (a, 1), (a + .3 / n, 1), (a + .3 / n, 0)])
            q = y / h; platte(st, (x0, 0, z), (dx, 0, 0), (0, y, 0), g, [(x0 / m, 0), (x1 / m, 0), (x1 / m, -y / m), (x0 / m, -y / m)], ins=i2, L=[(a, 1), (e, 1), (e, 1 - q), (a, 1 - q)]); platte(st, (x1, 0, -z), (-dx, 0, 0), (0, y, 0), g, [(x1 / m, 0), (x0 / m, 0), (x0 / m, -y / m), (x1 / m, -y / m)], ins=i3, L=[(e, 1), (a, 1), (a, 1 - q), (e, 1 - q)]); y0 = y
        platte(st, (b / 2, 0, t / 2), (0, 0, -t), (0, h - .2, 0), g)
        for s in (-1, 1): balken('lack', (-b / 2, .06 - .02, s * (t / 2 - .03)), (b / 2, h + .02, s * (t / 2 - .03)), .06, TEAL, h=.16)

# ---------------------------------------------------------------- Häuser
PUTZ = {n: farbe(c) for n, c in dict(nw1='#d9a288', nw3='#9fc0b4', nw4='#d8c08c', so1='#a9bcd6', so3='#d99aa0', so4='#cbb894', sw1='#e0b47c', sw2='#a7b7a0', no1='#c9a0b4', no2='#d2b9a0', hof1='#b4bcc8', hof2='#dba98c', n1='#c2b296', n3='#9db4c4', n4='#dba58e', n5='#bcc4a6', n7='#d4a7a7', n8='#a5bdb8', s1='#cdb08a', s3='#a9b6cc', s4='#d8c19a', s6='#b2c3b0', s7='#dba08a', s9='#b7b0c6', w1='#c9b49c', w4='#a4bfc2', w5='#d7a894', o1='#b6bfa8', o2='#d9b98e', o5='#abb4cc', o6='#d0a090', vw='#d6b684', vo='#a2bdb4').items()}
KLINKER = {n: farbe(c) for n, c in dict(nw2='#ffe2d4', so2='#e8d8d0', n2='#fff0e4', n6='#e6cfc8', n9='#ffe0d0', s2='#f4dcd2', s5='#e2d0ca', s8='#ffe8da', w2='#ecd6cc', w6='#ffe4d6', o3='#f2d8cc').items()}
ERD = {   # (Haus, Seite): Teile von links nach rechts, von außen gesehen
    ('nw1', 'w'): [('laden', 'l_regal'), ('tuer', 't0')], ('nw1', 'e'): [('tuer', 't2'), ('fenster', 0), ('plakate', ('p0', 'p3', 'p4'))], ('nw2', 'n'): [('laden', 'l_gast'), ('tuer', 't1')], ('nw2', 'w'): [('roll', 0), ('tuer', 't3')], ('nw2', 'e'): [('fenster', 0), ('strom', 0), ('fenster', 0)],
    ('nw3', 's'): [('laden', 'l_tee'), ('tuer', 't5')], ('nw3', 'w'): [('roll', 0), ('fenster', 0)], ('nw3', 'e'): [('tuer', 't1'), ('laden', 'l_licht')], ('nw4', 'n'): [('laden', 'l_kram'), ('tuer', 't5')], ('nw4', 'w'): [('tuer', 't4'), ('fenster', 0), ('strom', 0)], ('nw4', 'e'): [('roll', 0), ('tuer', 't0')],
    ('so1', 'e'): [('laden', 'l_wasch'), ('tuer', 't5')], ('so1', 'w'): [('tuer', 't3'), ('fenster', 0), ('plakate', ('p1', 'p5', 'p2'))], ('so2', 's'): [('tuer', 't1'), ('laden', 'l_gast')], ('so2', 'e'): [('roll', 0), ('tuer', 't0')], ('so2', 'w'): [('fenster', 0), ('strom', 0), ('fenster', 0)],
    ('so3', 'n'): [('tuer', 't1'), ('laden', 'l_blau')], ('so3', 'e'): [('roll', 0), ('fenster', 0)], ('so3', 'w'): [('laden', 'l_suppe'), ('tuer', 't0')], ('so4', 's'): [('laden', 'l_regal'), ('tuer', 't5')], ('so4', 'e'): [('tuer', 't4'), ('fenster', 0), ('strom', 0)], ('so4', 'w'): [('tuer', 't2'), ('roll', 0)],
    ('sw1', 'n'): [('laden', 'l_licht'), ('tuer', 't0')], ('sw1', 'w'): [('laden', 'l_kram'), ('tuer', 't5')], ('sw1', 'e'): [('roll', 0), ('tuer', 't3')], ('sw2', 's'): [('laden', 'l_tee'), ('tuer', 't1')], ('sw2', 'w'): [('tuer', 't0'), ('roll', 0)], ('sw2', 'e'): [('tuer', 't2'), ('plakate', ('p3', 'p1', 'p0')), ('fenster', 0)],
    ('no1', 's'): [('laden', 'l_regal'), ('tuer', 't5')], ('no1', 'e'): [('tuer', 't0'), ('laden', 'l_suppe')], ('no1', 'w'): [('roll', 0), ('tuer', 't4')], ('no2', 'n'): [('tuer', 't1'), ('laden', 'l_blau')], ('no2', 'e'): [('roll', 0), ('fenster', 0)], ('no2', 'w'): [('tuer', 't3'), ('fenster', 0), ('strom', 0)],
    ('hof1', 'n'): [('tuer', 't5'), ('fenster', 0)], ('hof1', 's'): [('fenster', 0), ('tuer', 't4')], ('hof1', 'w'): [('fenster', 0), ('strom', 0)], ('hof2', 'n'): [('roll', 0)], ('hof2', 's'): [('tuer', 't2'), ('strom', 0)], ('hof2', 'e'): [('fenster', 0)],
    ('n1', 's'): [('laden', 'l_suppe'), ('tuer', 't0')], ('n2', 's'): [('roll', 0), ('tuer', 't1')], ('n3', 's'): [('tuer', 't2'), ('fenster', 0)], ('n4', 's'): [('tuer', 't5'), ('laden', 'l_wasch')], ('n5', 's'): [('roll', 0), ('tuer', 't3')], ('n6', 's'): [('laden', 'l_gast'), ('tuer', 't0')], ('n7', 's'): [('tuer', 't1'), ('laden', 'l_kram')], ('n8', 's'): [('roll', 0), ('tuer', 't4')], ('n9', 's'): [('fenster', 0), ('tuer', 't0')],
    ('s1', 'n'): [('fenster', 0), ('tuer', 't1')], ('s2', 'n'): [('roll', 0), ('tuer', 't3')], ('s3', 'n'): [('laden', 'l_blau'), ('tuer', 't5')], ('s4', 'n'): [('tuer', 't0'), ('laden', 'l_suppe')], ('s5', 'n'): [('tuer', 't2'), ('fenster', 0)], ('s6', 'n'): [('laden', 'l_kram'), ('tuer', 't5')], ('s7', 'n'): [('fenster', 0), ('strom', 0)], ('s8', 'n'): [('tuer', 't1'), ('laden', 'l_tee')], ('s9', 'n'): [('roll', 0), ('tuer', 't0')],
    ('w1', 'e'): [('roll', 0), ('tuer', 't1'), ('fenster', 0)], ('w2', 'e'): [('fenster', 0), ('strom', 0), ('fenster', 0)], ('w4', 'e'): [('roll', 0), ('tuer', 't0')], ('w5', 'e'): [('laden', 'l_gast'), ('tuer', 't1')], ('w6', 'e'): [('tuer', 't2'), ('fenster', 0), ('strom', 0)],
    ('o1', 'w'): [('tuer', 't0'), ('laden', 'l_tee')], ('o2', 'w'): [('roll', 0), ('tuer', 't1')], ('o3', 'w'): [('laden', 'l_blau'), ('tuer', 't5')], ('o5', 'w'): [('tuer', 't2'), ('fenster', 0), ('strom', 0), ('fenster', 0)], ('o6', 'w'): [('roll', 0), ('tuer', 't0'), ('fenster', 0)],
    ('vw', 'e'): [('laden', 'l_wasch')], ('vw', 'n'): [('fenster', 0)], ('vw', 's'): [('tuer', 't2')], ('vo', 'w'): [('laden', 'l_suppe')], ('vo', 'n'): [('tuer', 't3')], ('vo', 's'): [('fenster', 0)]}
SCHILDER = {  # (Haus, Seite): [(Schild, x, Unterkante, Größe)]; 'v_' steht senkrecht zur Wand
    ('nw1', 'w'): [('puett', 1.85, 2.52, 1.)], ('nw1', 's'): [('v_ebbe', 5.35, 5.9, 1.25), ('i_anker', 1.1, 6.0, 1.2)], ('nw2', 'n'): [('kneipe', 2.05, 2.52, 1.), ('v_bar', 5.45, 3.7, 1.)], ('nw3', 's'): [('schnack', 2.0, 2.48, .95), ('v_tee', .35, 6.75 - 1.7, .9)], ('nw3', 'e'): [('kiekin', 3.0, 2.52, 1.)], ('nw3', 'w'): [('i_mond', 3.9, 2.6, .9)], ('nw4', 'n'): [('buddel', 1.95, 2.52, 1.), ('v_offen', 4.9, 3.6, 1.)], ('nw4', 'e'): [('i_krabbe', .5, 2.9, .8)],
    ('so1', 'e'): [('wasch', 1.9, 2.52, 1.)], ('so1', 'n'): [('v_fisch', .5, 4.2, .95), ('i_krabbe', 4.6, 4.6, 1.2)], ('so2', 's'): [('anker', 3.9, 2.52, 1.), ('v_knurr', .4, 3.7, 1.)], ('so3', 'n'): [('v_bar', 4.9, 5.0, 1.)], ('so3', 'w'): [('puett', 1.95, 2.52, 1.), ('v_suppe', 4.6, 3.7, .95)], ('so4', 's'): [('seil', 1.95, 2.52, 1.), ('v_offen', 4.85, 3.6, 1.)], ('so4', 'e'): [('i_pfeil', 2.2, 2.6, .9)],
    ('sw1', 'n'): [('lose', 2.0, 2.55, 1.15), ('lichtspiele', 2.95, 5.35 + .25, 1.)], ('sw1', 'w'): [('kiekin', 1.85, 2.52, 1.)], ('sw2', 's'): [('schnack', 2.0, 2.52, 1.), ('v_tee', 5.5, 3.7, 1.)], ('no1', 's'): [('seil', 2.0, 2.52, 1.), ('v_suppe', .45, 4.0, 1.2), ('i_schale', 4.6, 6.0, 1.2)], ('no1', 'e'): [('puett', 3.0, 2.52, 1.)], ('no2', 'n'): [('kneipe', 3.8, 2.52, 1.), ('v_ebbe', .4, 3.7, 1.)],
    ('hof1', 's'): [('i_mond', 1.9, 2.75, .8)], ('hof1', 'n'): [('i_kanne', 1.9, 2.6, .9)], ('hof2', 's'): [('i_fisch', 2.6, 2.6, .9)], ('hof2', 'n'): [('i_pfeil', 1.7, 2.62, .8)],
    ('n1', 's'): [('puett', 2.2, 2.52, 1.)], ('n3', 's'): [('v_offen', 5.4, 3.6, 1.)], ('n4', 's'): [('wasch', 4.1, 2.52, 1.), ('v_ebbe', .5, 3.7, 1.)], ('n6', 's'): [('anker', 2.1, 2.52, 1.)], ('n7', 's'): [('buddel', 3.6, 2.52, 1.), ('v_knurr', .4, 3.6, .95)], ('s3', 'n'): [('kneipe', 1.9, 2.52, 1.), ('v_bar', 4.6, 3.7, 1.)], ('s4', 'n'): [('puett', 3.6, 2.52, 1.), ('v_suppe', .5, 3.7, 1.)], ('s6', 'n'): [('kiekin', 2.2, 2.52, 1.)], ('s8', 'n'): [('schnack', 3.6, 2.52, 1.), ('v_tee', .5, 3.7, 1.)],
    ('w5', 'e'): [('anker', 1.9, 2.52, 1.)], ('w1', 'e'): [('i_pfeil', 3.4, 2.7, 1.)], ('w2', 'e'): [('v_fisch', 8.3, 3.6, 1.15)], ('w4', 'e'): [('v_ebbe', .5, 3.8, 1.2)], ('o1', 'w'): [('schnack', 3.4, 2.52, 1.)], ('o3', 'w'): [('kneipe', 1.95, 2.52, 1.), ('v_knurr', 4.7, 3.6, 1.1)], ('o5', 'w'): [('v_suppe', .5, 3.8, 1.2), ('i_anker', 7.4, 2.6, 1.)], ('vw', 'e'): [('wasch', 2.1, 2.52, 1.)], ('vo', 'w'): [('puett', 2.1, 2.52, 1.)]}
GALERIE = {('nw3', 's'): (1.3, 3.9), ('so3', 'n'): (1.3, 3.9)}
MARKISEN = {('nw1', 'w'): 'm_gruen', ('nw4', 'n'): 'm_blau', ('so4', 's'): 'm_rot', ('sw1', 'w'): 'm_gelb', ('sw2', 's'): 'm_gruen', ('n6', 's'): 'm_uni', ('n7', 's'): 'm_tuerkis', ('s4', 'n'): 'm_rot', ('s6', 'n'): 'm_gelb', ('s8', 'n'): 'm_tuerkis', ('no1', 'e'): 'm_rot', ('o1', 'w'): 'm_gruen', ('w5', 'e'): 'm_uni', ('sw1', 'n'): 'm_uni', ('no1', 's'): 'm_blau', ('so2', 's'): 'm_uni', ('nw2', 'n'): 'm_uni'}
def giebel(L, H, ton, stoff, r):
    """Treppengiebel über dem Gesims."""
    n = 4; [kasten(stoff, (L / 2 - L * .46 * (1 - i / n), H + i * .52, -.35), (L / 2 + L * .46 * (1 - i / n), H + (i + 1) * .52, -.02), ton, 'u', dichte=4) for i in range(n)]; [kasten('beton', (L / 2 - L * .46 * (1 - i / n) - .05, H + (i + 1) * .52 - .02, -.4), (L / 2 + L * .46 * (1 - i / n) + .05, H + (i + 1) * .52 + .06, .03), HELL, 'u', dichte=4) for i in range(n)]
def haeuser():
    HS = [k for k in K if k['art'] == 'haus']; kante = lambda k: (k['x'] - k['b'] / 2, k['x'] + k['b'] / 2, k['z'] - k['t'] / 2, k['z'] + k['t'] / 2)
    for nr, k in enumerate(HS):
        n, H, (x0, x1, z0, z1) = k['name'], k['h'], kante(k); st, ton = ('klinker', KLINKER[n]) if n in KLINKER else ('putz', PUTZ[n]); r = random.Random(nr * 31 + 5); rand = k.get('rand'); innen = dict(n='s', s='n', w='e', o='w').get(rand)
        for s, (ox, oz, dreh, L) in dict(s=(x0, z1, 0, x1 - x0), n=(x1, z0, math.pi, x1 - x0), e=(x1, z1, math.pi / 2, z1 - z0), w=(x0, z0, -math.pi / 2, z1 - z0)).items():
            if rand and s == dict(n='n', s='s', w='w', o='e')[rand]: continue
            ab = 0.                                          # Nachbar, der diese Seite bis zu seiner Höhe verdeckt
            for q in HS:
                a0, a1, c0, c1 = kante(q)
                if q is k: continue
                if s in 'ns' and abs((c1 if s == 'n' else c0) - (z0 if s == 'n' else z1)) < .05 and a0 < x0 + .3 and a1 > x1 - .3 or s in 'ew' and abs((a0 if s == 'e' else a1) - (x1 if s == 'e' else x0)) < .05 and c0 < z0 + .3 and c1 > z1 - .3: ab = max(ab, q['h'])
            if rand and s != innen and ab == 0: ab = 6.9 if H > 7 else H
            if ab >= H - .01 or n == 'vw' and s == 'w' or n == 'vo' and s == 'e': continue
            schl = (n, s); rampe = schl in (('nw1', 's'), ('so1', 'n')); haupt = s == innen or not rand
            with ort(ox, 0, oz, dreh, ab=abteil((x0 + x1) / 2)):
                frei = (lambda x, y, S=SCHILDER.get(schl, ()): any(abs(x - q[1]) < NEON[q[0]][1] * q[3] / 2 + (.1 if q[0][0] == 'v' else .55) and q[2] < y + 2.4 and q[2] + NEON[q[0]][2] * q[3] > y + .95 for q in S))
                seite(L, H, st, ton, ERD.get(schl), r, ab, oben=haupt and ab < .1, tueren=GALERIE.get(schl, ()), sockel=not rampe, frei=frei, klima=0 if schl in GALERIE or rampe or not haupt else r.choice((0, 1, 1, 2)), hell=.42, fallrohr=haupt)
                for name, x, y, g in SCHILDER.get(schl, ()):
                    if schl in MARKISEN and 2.5 < y < 2.6: y = 3.36
                    if name.startswith('v_'): fahnenschild(name, x, y, k=g)
                    else: neonschild(name, x, y, .11, g)
                if haupt and H > 9 and rand and nr % 2 == 0: giebel(L, H, ton, st, r)
                if haupt and ab < .1 and schl in ERD and schl not in GALERIE:
                    for a, t, x, b in erdgeschoss(L, ERD[schl], r):
                        if a == 'laden' and schl in MARKISEN: markise(x + b / 2, 3.08, b + .3, 1.05, MARKISEN[schl], .3)
        platte('beton', (x0, H, z1), (x1 - x0, 0, 0), (0, 0, z0 - z1), DUNKEL, dichte=.6)
    # Dachaufbauten gegen den Himmel
    r = random.Random(77)
    for k in HS:
        if k.get('vorbau'): continue
        x, z, H = k['x'], k['z'], k['h']; a = r.random()
        with ort(x + r.uniform(-1, 1), H, z, 0, ab=abteil(x)):
            if a < .4: kasten('klinker', (-.35, 0, -.3), (.35, 1.5, .3), (.8, .7, .66), 'u', dichte=3); [rohr('lack', (s, 1.5, 0), (s, 1.95, 0), .1, 6, DUNKEL, dichte=2) for s in (-.15, .15)]
            elif a < .6: rohr('lack', (0, 0, 0), (0, 2.6, 0), .025, 4, DUNKEL, dichte=2); [schlauch([(-.6 + .1 * i, 1.5 + .28 * i, 0), (.6 - .1 * i, 1.5 + .28 * i, 0)], .012) for i in range(4)]

# ---------------------------------------------------------------- Boden
def boeden():
    r = np.random.default_rng(4); g = r.random((14, 14))
    def ton(x, z): i, j = (x + 26) / 4.2, (z + 22) / 3.4; a, b = int(i), int(j); u, v = i - a, j - b; w = g[a, b] * (1 - u) * (1 - v) + g[a + 1, b] * u * (1 - v) + g[a, b + 1] * (1 - u) * v + g[a + 1, b + 1] * u * v; k = .72 + .42 * w; return (k, k * (.98 + .03 * w), k)
    for st, *q in (('boden_pflaster', -24, 24, -20, -15.2), ('boden_pflaster', -24, 24, 15.2, 20), ('boden_pflaster', -24, -18.5, -15.2, 15.2), ('boden_pflaster', 18.5, 24, -15.2, 15.2), ('boden_pflaster', -18.5, -9, -5.5, 5.5), ('boden_pflaster', 9, 18.5, -5.5, 5.5), ('boden_platz', -9, 9, -5.5, 5.5), ('boden_pflaster', -12.6, -10.2, -15.2, -5.5), ('boden_pflaster', -5, 12.6, -15.2, -5.5), ('boden_pflaster', -12.6, -10, 5.5, 15.2), ('boden_fliesen', -10, 2, 5.5, 15.2), ('boden_pflaster', 2, 5, 5.5, 15.2), ('boden_pflaster', 10.2, 12.6, 5.5, 15.2)): boden(st, *q, ton=ton, dichte=19)
    boden('boden_dach', -10, 2, 5.5, 15.2, 3.3, ton, 13); boden('boden_dach', -2, 4, -9, -5.5, 3.3, ton, 13); boden('boden_dach', 7.4, 10, -9, -5.5, 3.3, ton, 13)
    def zeichen(name, x, z, b, t, dreh=0., f=(1, 1, 1)):
        q = next(q for q in BODEN if q[0] <= x <= q[1] and q[2] <= z <= q[3]); u0, v0, u1, v1 = ZEICHEN[name]; c, s = math.cos(dreh), math.sin(dreh); e = [(x + c * a * b / 2 + s * d * t / 2, z - s * a * b / 2 + c * d * t / 2) for a, d in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
        gib('boden_zeichen', [[(a, .006, d) for a, d in e]], [[(u0, v1), (u1, v1), (u1, v0), (u0, v0)]], f, L=[[(min(1, max(0, (a - q[0]) / (q[1] - q[0]))), min(1, max(0, (d - q[2]) / (q[3] - q[2])))) for a, d in e]], ins=q[4])
    for n, (x, z) in enumerate(((-14.5, -17.2), (-3.4, -17.9), (12.8, -16.9), (-21.4, -4.4), (-21.2, 13.2), (21.3, 3.2), (21.6, -12.4), (-9.8, 17.3), (6.1, 17.4), (16.6, 17.9), (-12.2, 1.7), (11.6, -1.4), (3.4, 9.7), (-3.4, -8.1), (5.9, -13.2), (-11.4, -10.1), (11.4, 9.1), (3.9, -2.9), (-3.7, 3.1))): zeichen(f'schacht{n % 2}', x, z, .72, .72, n * .7)
    for x in np.arange(-22, 23, 4.): zeichen('rinne', x, -15.62, 2.6, .24); zeichen('rinne', x, 15.62, 2.6, .24)
    for z in np.arange(-13, 14, 4.3): zeichen('rinne', -18.9, z, 2.6, .24, math.pi / 2); zeichen('rinne', 18.9, z, 2.6, .24, math.pi / 2)
    q = random.Random(4)
    for x, z in ((-2.1, 1.6), (2.2, -1.4), (.6, 2.3), (-1.4, -2.2), (-17.6, 14.9 + .7), (22.6, -3.9), (-23.1, 4.9), (4.4, 14.4), (-4.4, -14.4), (8.6, -9.6), (-12.2, 14.5), (12, -14.6), (19.4, 19.3), (-19.2, -19.2)): zeichen('blaetter', x, z, 1.9, 1.7, q.random() * 6)
    for n, (x, z) in enumerate(((-15.2, -2.6), (-16.8, 4.4), (15.2, 2.7), (16.8, -4.3))): zeichen(f'n{n + 1}', x, z, .8, .8, 0 if n % 2 else math.pi)
    for x0, x1, z0, z1 in ((-9.12, -8.88, -5.5, 5.5), (8.88, 9.12, -5.5, 5.5)): kasten('beton', (x0, -.05, z0), (x1, .008, z1), STAHL, 'unswe', dichte=12)

# ---------------------------------------------------------------- Markthalle, Teehaus, Schuppen, Stege
def halle():
    for k in (k for k in K if k['art'] == 'hallenwand'):
        x0, x1, y0, y1, z0, z1 = k['x'] - k['b'] / 2, k['x'] + k['b'] / 2, k['y'], k['y'] + k['h'], k['z'] - k['t'] / 2, k['z'] + k['t'] / 2; quer = k['b'] > k['t']; aus = ('n' if z0 < 6 else 's') if quer else ('w' if x0 < -5 else 'e'); inn = dict(n='s', s='n', w='e', e='w')[aus]; rest = [s for s in 'nswe' if s not in (aus, inn)]
        kasten('klinker', (x0, y0, z0), (x1, y1, z1), (1, .82, .74), ''.join(s for s in 'ounswe' if s != aus), dichte=13); kasten('fliesen', (x0, y0, z0), (x1, y1, z1), (.86, .93, .88), aus + 'o' + ('u' if y0 < .1 else ''), dichte=12)
        if y0 > 1:                                           # Stahlsturz über den Toren
            d = .03; kasten('lack', (x0 - d, y0 - .02, z0 - d), (x1 + d, y0 + .16, z1 + d), TEAL, 'o', dichte=8)
    with ort(ab='mitte'):
        platte('beton', (-9.7, 3.1, 5.8), (11.4, 0, 0), (0, 0, 9.1), HELL, dichte=11)
        kasten('beton', (-10.06, 3.1, 5.44), (2.06, 3.3, 15.26), HELL, 'ou', dichte=8)
        for z in (8.7, 12): kasten('lack', (-9.7, 2.84, z - .11), (1.7, 3.1, z + .11), TEAL, 'owe', dichte=9)
        for x in (-6.2, -1.8): kasten('lack', (x - .07, 2.92, 5.8), (x + .07, 3.1, 14.9), TEAL, 'ons', dichte=9)
        for k in (k for k in K if k['art'] == 'saeule'):
            with ort(k['x'], 0, k['z']): kasten('fliesen', (-.18, 0, -.18), (.18, 2.0, .18), (.42, .78, .74), 'ou', dichte=13); kasten('beton', (-.18, 2.0, -.18), (.18, 2.86, .18), HELL, 'ou', dichte=10); [kasten('lack', (-.19, y, -.19), (.19, y + .05, .19), DUNKEL, 'u', dichte=6) for y in (.0, 2.0)]
        for x, z, l, f, w in ((-6.8, 7.4, 2.2, 'warm', 85), (-1.7, 7.4, 2.2, 'warm', 85), (-8.0, 10.4, 1.6, 'tuerkis', 45), (-4.0, 10.4, 2.4, 'warm', 85), (.3, 10.8, 1.6, 'amber', 60), (-7.3, 13.4, 2.0, 'warm', 75), (-2.4, 13.4, 2.2, 'pink', 55)): roehre(x, 2.9, z, l, f, w); schlauch([(x, 2.98, z), (x, 3.1, z)], .01)
        # Dachrand, Aufbauten
        for k in (k for k in K if k['art'] == 'attika'):
            x0, x1, z0, z1 = k['x'] - k['b'] / 2, k['x'] + k['b'] / 2, k['z'] - k['t'] / 2, k['z'] + k['t'] / 2; kasten('klinker', (x0, 3.3, z0), (x1, 3.72, z1), (1, .82, .74), 'ou', dichte=9); kasten('beton', (x0 - .04, 3.72, z0 - .04), (x1 + .04, 3.8, z1 + .04), HELL, 'u', dichte=8)
        for k in (k for k in K if k['art'] == 'dachschild'):
            n = k['name']; b, h, t = k['b'], k['h'], k['t']; s = 'markthalle' if n == 'halle' else 'teehaus'
            with ort(k['x'], k['y'], k['z'], math.pi if n == 'halle' else 0):
                neonschild(s, 0, h - NEON[s][2] - .02, t / 2 - .01, 1., 150, -.8); kasten('lack', (-b / 2, .02, -t / 2), (b / 2, h, t / 2 - .08), farbe('#5d757a'), 'us', dichte=8); [kasten('lack', (x - .04, .02, -t / 2 - .03), (x + .04, h, -t / 2 + .01), STAHL, 's', dichte=4) for x in np.linspace(-b / 2 + .1, b / 2 - .1, 4)]
        k = next(k for k in K if k['art'] == 'oberlicht'); b, h, t = k['b'] / 2, k['h'], k['t'] / 2
        with ort(k['x'], k['y'], k['z']):
            kasten('lack', (-b, 0, -t), (b, .28, t), TEAL, 'ou', dichte=9); fir = v3(0, h, 0)
            for s in (1, -1): platte('fassade', (-b * s, .28, t * s), (2 * b * s, 0, 0), (0, h - .28, -t * s), (1, 1, 1), fa('oberlicht'), 7)
            for s in (1, -1): gib('lack', [[(s * b, .28, t * s), (s * b, .28, -t * s), (s * b, h, 0)]], [[(0, 0), (.6, 0), (.3, .4)]], farbe('#2a3a40'), L=[[(0, 1), (1, 1), (.5, 0)]], ins=insel(12, 8))
            lampe((0, h + .12, 0), 34, WARM, groesse=.3, merke=.4)
        for k in (k for k in K if k['art'] in ('klimagross', 'wassertank', 'pflanzkasten')):
            with ort(k['x'], k['y'], k['z'], k['dreh']):
                b, h, t = k['b'] / 2, k['h'], k['t'] / 2
                if k['art'] == 'klimagross':
                    kasten('lack', (-b, .08, -t), (b, h, t), (.55, .58, .58), 'u', dichte=11); kasten('lack', (-b + .05, 0, -t + .05), (b - .05, .08, t - .05), SCHWARZ, 'ou', dichte=5); w = min(b * .8, (h - .2) * .42); [rohr('lack', (0, h * .54, s * t), (0, h * .54, s * (t + .03)), w, 14, DUNKEL, r2=w * .92, deckel=True, dichte=6) for s in (-1, 1)]; [platte('lack', (s * (b + .004), .2 + i * .13, s * t * .8), (0, 0, -s * t * 1.6), (0, .05, 0), DUNKEL, dichte=5) for s in (-1, 1) for i in range(5)]
                elif k['art'] == 'wassertank': rohr('holz', (0, .22, 0), (0, 1.62, 0), b * .97, 16, farbe('#b08a62'), dichte=9); rohr('lack', (0, 1.62, 0), (0, h, 0), b, 16, farbe('#56706e'), r2=.05, dichte=8); [rohr('lack', (0, y, 0), (0, y + .05, 0), b, 16, DUNKEL, dichte=4) for y in (.35, .9, 1.45)]; [kasten('lack', (x - .06, 0, z - .06), (x + .06, .24, z + .06), DUNKEL, 'ou', dichte=5) for x in (-.4, .4) for z in (-.4, .4)]
                else: kasten('holz', (-b, 0, -t), (b, h - .08, t), farbe('#9a7450'), 'u', dichte=11); platte('beton', (-b + .04, h - .07, t - .04), (2 * b - .08, 0, 0), (0, 0, -2 * t + .08), (.12, .08, .05)); [laubbueschel(x, h + .1, z, .42, 3, i) for i, (x, z) in enumerate(((-.5, 0), (0, .08), (.48, -.05)))]
    # Teehaus: Küche hinter der Theke, Rückseite zum Hof
    T = farbe('#b8463a')
    with ort(-2, 0, -5.5, 0, ab='mitte'): seite(6, 3.3, 'putz', T, [('laden', 'l_suppe'), ('fenster', 0), ('tuer', 't0')], random.Random(2), oben=False, gesims=False, y1=3.1, fallrohr=False, hell=1.); kasten('beton', (-.03, 3.1, -.1), (6.03, 3.32, .06), HELL, 'n', dichte=9); neonschild('suppe', 1.9, 2.5, .1, .98, 80)
    with ort(4, 0, -9, math.pi, ab='mitte'): seite(6, 3.3, 'putz', T, [('fenster', 0), ('tuer', 't4'), ('strom', 0), ('fenster', 0)], random.Random(3), oben=False, gesims=False, y1=3.1, fallrohr=True, hell=.7); kasten('beton', (-.03, 3.1, -.1), (6.03, 3.32, .06), HELL, 'n', dichte=7)
    with ort(-2, 0, -9, -math.pi / 2, ab='mitte'): seite(3.5, 3.3, 'putz', T, [('laden', 'l_tee')], random.Random(4), oben=False, gesims=False, y1=3.1, fallrohr=False); kasten('beton', (0, 3.1, -.1), (3.5, 3.32, .06), HELL, 'n', dichte=7)
    with ort(4, 0, -5.5, math.pi / 2, ab='mitte'): seite(3.5, 3.3, 'putz', T, [('tuer', 't1'), ('fenster', 0)], random.Random(5), oben=False, gesims=False, y1=3.1, fallrohr=False, hell=1.); kasten('beton', (0, 3.1, -.1), (3.5, 3.32, .06), HELL, 'n', dichte=7)
    # Schuppen aus Brettern
    f = farbe('#8fa79a')
    for ox, oz, dreh, L, li in ((7.4, -5.5, 0, 2.6, [('tuer', 't2')]), (10, -9, math.pi, 2.6, [('tuer', 't3')]), (10, -5.5, math.pi / 2, 3.5, [('fenster', 0), ('strom', 0)]), (7.4, -9, -math.pi / 2, 3.5, [('plakate', ('p0', 'p4', 'p1'))])):
        with ort(ox, 0, oz, dreh, ab='ost'): seite(L, 3.3, 'holz', f, li, random.Random(int(L * 10) + li.__len__()), oben=False, gesims=False, y1=3.1, sockel=False, fallrohr=False, hell=1.); kasten('lack', (-.04, 3.08, -.1), (L + .04, 3.32, .05), TEAL, 'n', dichte=8); [kasten('holz', (x - .05, 0, 0), (x + .05, 3.1, .035), tuple(c * .7 for c in f), 'nou', dichte=6) for x in (.05, L - .05)]
def stege():
    ST = TEAL
    for k in (k for k in K if k['art'] == 'steg'):
        x0, x1, z0, z1 = k['x'] - k['b'] / 2, k['x'] + k['b'] / 2, k['z'] - k['t'] / 2, k['z'] + k['t'] / 2; laengs = k['b'] > k['t']; m = STOFF['holz']['m']
        n = max(1, round((x1 - x0 if laengs else z1 - z0) / 4.4))
        for i in range(n):
            a, e = (x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n) if laengs else (z0 + (z1 - z0) * i / n, z0 + (z1 - z0) * (i + 1) / n)
            with ort(ab=abteil((a + e) / 2 if laengs else k['x'])):
                if laengs: platte('holz', (a, 3.3, z1), (e - a, 0, 0), (0, 0, z0 - z1), farbe('#c2a07a'), [(z1 / m, a / m), (z1 / m, e / m), (z0 / m, e / m), (z0 / m, a / m)], 13); platte('holz', (a, 3.1, z0), (e - a, 0, 0), (0, 0, z1 - z0), farbe('#a5825e'), [(z0 / m, a / m), (z0 / m, e / m), (z1 / m, e / m), (z1 / m, a / m)], 9)
                else: platte('holz', (x0, 3.3, e), (x1 - x0, 0, 0), (0, 0, a - e), farbe('#c2a07a'), None, 13); platte('holz', (x0, 3.1, a), (x1 - x0, 0, 0), (0, 0, e - a), farbe('#a5825e'), None, 9)
        with ort(ab=abteil(k['x'])):
            for s in 'nswe':
                kasten('lack', *dict(s=((x0, 3.08, z1 - .05), (x1, 3.32, z1 + .02)), n=((x0, 3.08, z0 - .02), (x1, 3.32, z0 + .05)), e=((x1 - .05, 3.08, z0), (x1 + .02, 3.32, z1)), w=((x0 - .02, 3.08, z0), (x0 + .05, 3.32, z1)))[s], ST, 'we' if s in 'ns' else 'ns', dichte=8)
            l = (x1 - x0) if laengs else (z1 - z0)
            for i in range(1, int(l / 1.9) + 1): p = -l / 2 + i * l / (int(l / 1.9) + 1); kasten('lack', *(((k['x'] + p - .04, 2.98, z0 + .05), (k['x'] + p + .04, 3.1, z1 - .05)) if laengs else ((x0 + .05, 2.98, k['z'] + p - .04), (x1 - .05, 3.1, k['z'] + p + .04))), ST, 'o', dichte=5)
    for k in K:
        with ort(ab=abteil(k['x'])):
            if k['art'] == 'pfosten': kasten('lack', (k['x'] - .09, 0, k['z'] - .09), (k['x'] + .09, 3.1, k['z'] + .09), ST, 'ou', dichte=9); kasten('beton', (k['x'] - .15, 0, k['z'] - .15), (k['x'] + .15, .14, k['z'] + .15), HELL, 'u', dichte=7)
            elif k['art'] == 'treppe': treppe(k)
            elif k.get('gel'): gelaender(k)
            elif k['art'] == 'pfeiler': kasten('klinker', (7.95, 0, -15.2), (8.2, 3.1, -14.8), (1, .82, .74), 'ou', dichte=10)
            elif k['art'] == 'bogen': kasten('klinker', (5.2, 3.1, -15.2), (8.2, 4.2, -14.8), (1, .82, .74), 'o', dichte=10); kasten('beton', (5.15, 4.2, -15.26), (8.25, 4.32, -14.74), HELL, 'u', dichte=7)
    with ort(6.7, 0, -15.2, math.pi, ab='ost'): neonschild('reparatur', 0, 3.35, .08, .95, 60)
    with ort(6.7, 0, -14.8, 0, ab='ost'): neonschild('i_pfeil', 0, 3.3, .08, .9, 35)
def laubbueschel(x, y, z, r, n, saat):
    q = random.Random(saat * 7 + 1)
    for i in range(n):
        w = q.random() * math.pi + i * math.pi / n; k = q.uniform(-.5, .5); u, v = v3(math.cos(w), 0, -math.sin(w)) * r, v3(math.sin(w) * k, 1, math.cos(w) * k) * r * .9; f = q.uniform(.75, 1.15); platte('laub', v3(x, y, z) - u - v * .8, 2 * u, 2 * v, (f, f, f), (0, 0, 1, 1), 5)

# ---------------------------------------------------------------- Platz: Laternenbaum
def platz():
    with ort(ab='mitte'):
        n = 8; f = farbe('#d8cfc0'); R0, R1, H = 1.36, 1.10, .95; w = [math.tau * (i + .5) / n for i in range(n + 1)]; e = lambda r, y, i: (r * math.cos(w[i]), y, r * math.sin(w[i]))
        for i in range(n):
            for st, r0, y0, r1, y1, t in (('klinker', R0 - .04, .0, R0 - .04, H - .12, (1, .84, .76)), ('beton', R0 + .03, H - .12, R0 + .03, H, f), ('beton', R0 + .03, H, R1, H, f), ('beton', R1, H, R1, H - .14, f)):
                a, b = v3(*e(r0, y0, i + 1)), v3(*e(r0, y0, i)); c, d = v3(*e(r1, y1, i)), v3(*e(r1, y1, i + 1)); m = STOFF[st]['m']; l = np.linalg.norm(b - a); hh = np.linalg.norm(c - b); gib(st, [[a, b, c, d]], [[(0, hh / m), (l / m, hh / m), (l / m, 0), (0, 0)]], t, L=[VOLL], ins=insel(l * 14, max(.2, hh) * 14))
        gib('beton', [[(0, H - .1, 0), e(R1, H - .13, i + 1), e(R1, H - .13, i)] for i in range(n)], [[(0, 0), (.3, .1), (.1, .3)]] * n, (.10, .07, .045), L=[[(.5, .5), (.5 + .5 * math.cos(w[i + 1]), .5 + .5 * math.sin(w[i + 1])), (.5 + .5 * math.cos(w[i]), .5 + .5 * math.sin(w[i]))] for i in range(n)], ins=insel(26, 26))
        rinde = farbe('#8a6e56'); q = random.Random(9); ast((0, H - .15, 0), (.05, 2.4, .03), .25, 12, rinde, .17, 14); ast((.05, 2.4, .03), (0, 3.9, .1), .17, 9, rinde, .10, 12); aeste = []
        for i in range(8):
            a = math.tau * i / 8 + q.uniform(-.2, .2); y = 2.25 + .2 * (i % 4); l = q.uniform(1.5, 2.1); m_ = v3(math.cos(a) * l * .5, y + .75, math.sin(a) * l * .5); p = v3(math.cos(a) * l, y + 1.25 + q.uniform(-.1, .4), math.sin(a) * l); ast((.03, y, .03), m_, .085, 7, rinde, .055); ast(m_, p, .055, 5, rinde, .02, 6); aeste.append((m_, p))
        for i in range(46): a, h = q.random() * math.tau, q.random(); rr = 2.35 * math.sin(math.pi * (.16 + .74 * h)) * q.uniform(.55, 1); laubbueschel(math.cos(a) * rr, 3.35 + h * 2.3, math.sin(a) * rr, q.uniform(.5, .75), 2, i)
        [lampe((math.cos(a) * 1.7, y, math.sin(a) * 1.7), 42, f, groesse=.2, merke=.3, weite=6) for a, y, f in ((.4, 3.2, WARM), (1.7, 3.5, PINK), (2.9, 3.2, WARM), (4.1, 3.5, TUERKIS), (5.3, 3.2, AMBER))]
        T_ = ('rot', 'amber', 'weiss', 'pink', 'amber', 'tuerkis', 'rot', 'weiss'); z = 0
        for i, (m_, p) in enumerate(aeste):
            for o, d in ((p, .5), (m_ + (p - m_) * .35, .85 if i % 2 else 1.05)): y = o[1] - d - .36; schlauch([o, (o[0], y + .42, o[2])], .008); laterne(o[0], max(2.32, y), o[2], T_[z % 8], .2 if z % 3 else .25, 13); z += 1

# ---------------------------------------------------------------- Stände
STAND = dict(fisch=('m_blau', 'fisch', '#5a7f96'), obst=('m_gruen', 'obst', '#6f8f5a'), nudeln=('m_rot', 'nudeln', '#a8483a'), schirme=('m_tuerkis', 'schirme', '#4f8f8c'), laternen=('m_gelb', 'laternen', '#b88038'), reparatur=('m_uni', 'reparatur', '#6a5870'), suppe=(None, None, '#8f3a30'), tee=(None, 'tee', '#3f6f5c'), eis=(None, 'eis', '#5f8aa4'), gewuerz=(None, 'pfeffer', '#8a5a34'))
def auslage(b, t, felder, y=1.0, hoch=.10, neig=.12):
    """Flache Kisten voll Ware auf der Theke, nach vorn geneigt."""
    n = len(felder); [((kasten('holz', (x + .02, y - .02, -t / 2 + .04), (x + b / n - .02, y + hoch, t / 2 - .06), farbe('#b08a60'), 'uo', dichte=8)), platte('fassade', (x + .05, y + hoch * .55, t / 2 - .09), (b / n - .1, 0, 0), (0, neig, -t + .16), (1, 1, 1), fa(f), 12)) for x, f in ((-b / 2 + i * b / n, f) for i, f in enumerate(felder))]
def staende():
    gruppen = {}
    for k in K:
        if 'stand' in k: gruppen.setdefault(k['stand'], {})[k['art']] = k
    for nr, g in gruppen.items():
        k = g['theke']; s = k['sorte']; b, t, r = k['b'], k['t'], random.Random(nr + 3); tuch, neon_, fa_ = STAND[s]; ton = farbe(fa_)
        with ort(k['x'], 0, k['z'], k['dreh'], ab=abteil(k['x'])):
            v = t / 2; kasten('holz', (-b / 2, .05, -v), (b / 2, .93, v), ton, 'ou', dichte=13); kasten('holz', (-b / 2 - .04, .93, -v - .0), (b / 2 + .04, 1.0, v + .05), farbe('#caa27a'), 'u', dichte=13); [kasten('holz', (x - .035, .05, v), (x + .035, .93, v + .025), tuple(c * .6 for c in ton), 'nou', dichte=6) for x in np.linspace(-b / 2 + .035, b / 2 - .035, 5)]
            if 'markise' in g:
                T0, T1, h0, h1 = -v - .15, v + .35, 2.56, 2.42; u0, v0, u1, v1 = fa(tuch); vm = v0 + (v1 - v0) * .8; B = b / 2 + .15
                platte('fassade', (-B, h1, T1), (2 * B, 0, 0), (0, h0 - h1, T0 - T1), (1, 1, 1), (u0, v0, u1, vm), 11); platte('fassade', (-B, h0 - .01, T0), (2 * B, 0, 0), (0, h1 - h0, T1 - T0), (.85, .85, .85), (u0, vm, u1, v0), 9); [platte('fassade', o, u, (0, .16, 0), (1, 1, 1), (u0, vm, u1, v1), 7) for o, u in (((-B, h1 - .15, T1), (2 * B, 0, 0)), ((B, h1 - .15, T1 - .004), (-2 * B, 0, 0)), ((B, h0 - .15, T0), (-2 * B, 0, 0)))]
                [platte('fassade', (x * B, h1 - .15, z0), (0, h0 - h1 if x > 0 else h0 - h1, z1 - z0) if 0 else (0, 0, z1 - z0), (0, .16 + (h0 - h1) * .5, 0), (.9, .9, .9), (u0, vm, u0 + (u1 - u0) * .6, v1), 6) for x, z0, z1 in ((1, T1, T0), (-1, T0, T1))]
                [rohr('lack', (x, 1.0 if z > -v + .1 else .0, z), (x, h1 + .02, z), .024, 6, HELL, dichte=6) for x in (-b / 2 + .06, b / 2 - .06) for z in (v - .08, -v + .16)]
            if 'rueckwand' in g:
                z = -v + .10; kasten('holz', (-b / 2, 1., -v), (b / 2, 2.4, z), tuple(c * .8 for c in ton), 'us', dichte=9); platte('fassade', (-b / 2, 1., z), (b, 0, 0), (0, 1.4, 0), (1, 1, 1), fa('r_waren' if s not in ('fisch', 'schirme') else 'k_styropor' if s == 'fisch' else 'm_tuerkis'), 13) if s != 'schirme' else platte('holz', (-b / 2, 1., z), (b, 0, 0), (0, 1.4, 0), farbe('#7fb0ac'), None, 13)
                o = ort(0, 0, -v, math.pi); o.__enter__(); [bildplatte(p, x, 1.32, .012, .60, .83, dichte=10) for p, x in zip(random.Random(nr).sample(['p0', 'p1', 'p2', 'p3', 'p4', 'p5'], 3), (-b * .40, -b * .08, b * .2))]; [kasten('holz', (x - .04, 1., 0), (x + .04, 2.4, .02), tuple(c * .6 for c in ton), 'nou', dichte=6) for x in (-b / 2 + .04, b / 2 - .04)]; laterne(b / 2 - .3, 1.9, .3, 'amber', .15, 16); schlauch([(b / 2 - .3, 2.42, .3), (b / 2 - .3, 2.2, .3)], .006); o.__exit__()
                [kasten('holz', (-b / 2 + .03, y, z), (b / 2 - .03, y + .03, z + .16), farbe('#a88058'), 'n', dichte=9) for y in ((1.42, 1.86) if s in ('fisch',) else ())]
            if neon_ and 'markise' in g:
                neonschild(neon_, 0, 2.6, v + .30, 1., 85, -.75); o = ort(0, 0, v + .23, math.pi); o.__enter__(); platte('neon_leuchtet', (-NEON[neon_][1] / 2, 2.6, .001), (NEON[neon_][1], 0, 0), (0, NEON[neon_][2], 0), (1, 1, 1), ne(neon_)); lampe((0, 2.88, .08), 60, NEON[neon_][3], (0, -.9, 1), (NEON[neon_][1] * .9, .4), merke=.6); o.__exit__(); [rohr('lack', (x, 2.5, v + .1), (x, 3.0, v + .2), .015, 4, DUNKEL) for x in (-b * .35, b * .35)]
            elif neon_: neonschild(neon_, 0, .30, v + .065, .86 if b < 3 else 1., 30, -.3)
            for x in (-b * .28, b * .28) if 'markise' in g else ():
                schlauch([(x, 2.44, .15), (x, 2.22, .15)], .008); rohr('lack', (x, 2.24, .15), (x, 2.12, .15), .03, 8, farbe('#2c4a47'), r2=.13, dichte=5); rohr('lack', (x, 2.12, .15), (x, 2.23, .15), .125, 8, HELL, r2=.03, dichte=4); birne(x, 2.13, .15, 'warm', .055); lampe((x, 2.08, .15), 52, WARM, groesse=.07, merke=1.)
            if s == 'fisch':
                auslage(b, t * .62, ('w_fisch', 'w_krabben', 'w_fisch')); tafel_dran('tafel1', b * .32, 1.28, -v + .14); [ding('kartons', .8, .36, .22, x=x, y=y, z=-v + .22) for x, y in ((-.9, 1.45), (.1, 1.89))]
            elif s == 'obst':
                auslage(b, t * .72, ('w_aepfel', 'w_orangen', 'w_limetten', 'w_zitronen', 'w_pflaumen'), hoch=.13, neig=.2)
            elif s == 'nudeln':
                with ort(-.75, 0, .35): kasten('lack', (-.6, 1.0, -.5), (.6, 1.12, .28), STAHL, 'u', dichte=10)
                [ding('topf', .46, .34, .46, (.8, .8, .82), x, 1.12, .24) for x in (-1.05, -.45)]; ding('kanne', .34, .3, .24, x=.3, y=1., z=.3, dreh=.5); auslage_x = [rohr('fassade', (x, 1.0, z), (x, 1.07, z), .06, 9, (1.9, 1.7, 1.4), r2=.105, dichte=9) for x, z in ((.75, .45), (1.0, .32), (1.25, .5), (.9, .1))]; tafel_dran('tafel0', b * .33, 1.35, -v + .14)
            elif s == 'schirme':
                F_ = [farbe(c) for c in ('#d8402c', '#f0c040', '#2f8f9a', '#e85a8a', '#4f6fc0', '#e8e0d0')]; [schirm(x, y, z, F_[i % 6], .42, q) for i, (x, y, z, q) in enumerate(((-1.05, 1.95, -.2, .3), (-.35, 2.05, .05, 1.), (.4, 1.92, -.15, .1), (1.1, 2.02, .1, .8)))]; [(rohr('fassade', (x, 1.0, z), (x, 1.72, z), .035, 6, tuple(min(1, 1.7 * c) for c in F_[(i * 5) % 6]), r2=.055, dichte=6)) for i, (x, z) in enumerate((q * .17 - 1.2, .28 + .1 * (q % 3)) for q in range(15))]
            elif s == 'laternen':
                [laterne(x, y, z, a, q, 8, merke=.3) for x, y, z, a, q in ((-1.0, 1.68, -.1, 'rot', .21), (-.45, 1.58, .1, 'amber', .24), (.12, 1.72, -.1, 'pink', .19), (.75, 1.6, .08, 'weiss', .25), (-.85, 1.02, .3, 'tuerkis', .16), (-.1, 1.02, .34, 'amber', .17), (.75, 1.02, .34, 'rot', .18))]; [schlauch([(x, 2.45, z), (x, y + .42, z)], .006) for x, y, z in ((-1.0, 1.7, -.1), (-.45, 1.68, .1), (.12, 1.72, -.1), (.75, 1.72, .08))]
            elif s == 'reparatur':
                [ding('radio', q, q * .62, q * .34, f, x, 1.0, z, d) for x, z, d, q, f in ((-1.05, .3, .3, .5, (1, 1, 1)), (-.4, .4, -.2, .42, (.7, 1, .9)), (.2, .25, .1, .52, (1, .8, .7)), (.85, .42, -.4, .4, (1, 1, 1)))]; [ding('kanne', .3, .28, .22, x=x, y=1., z=z, dreh=d) for x, z, d in ((1.15, .1, 1.), (-.75, -.1, 2.))]
            elif s == 'suppe':
                kasten('lack', (-1.7, 1.0, -.45), (-.2, 1.10, .2), STAHL, 'u', dichte=11); [ding('topf', .52, .40, .52, (.85, .85, .88), x, 1.10, -.12) for x in (-1.38, -.58)]; [rohr('fassade', (x, 1.0, z), (x, 1.07, z), .06, 9, (1.9, 1.7, 1.4), r2=.105, dichte=9) for x, z in ((.35, .25), (.75, .1), (1.2, .3), (-.1, .38))]; ding('kanne', .32, .3, .24, x=1.5, y=1., z=-.1, dreh=.4); tafel_dran('tafel0', 1.2, .02, .58) if 0 else None
            elif s == 'tee': [ding('kanne', q, q * .9, q * .75, f, x, 1.0, z, d) for x, z, d, q, f in ((-1.2, .1, .2, .36, (1, 1, 1)), (-.7, -.1, 2., .32, (.6, 1, .8)), (-.2, .15, -.3, .38, (1, .7, .6)), (.35, 0, 1.2, .34, (.8, .9, 1)), (.9, .12, .4, .36, (1, 1, 1)))]; [rohr('fassade', (x, 1.0, .3), (x, 1.06, .3), .035, 8, (1.8, 1.7, 1.5), r2=.05, dichte=8) for x in (-.95, -.45, .1, .62, 1.2, 1.38)]
            elif s == 'eis': auslage(b, t * .86, ('w_fisch', 'w_krabben', 'w_fisch')); lampe((0, 2.2, .2), 40, (.75, .92, 1), merke=.5)
            elif s == 'gewuerz': platte('fassade', (-b / 2 + .03, 1.03, v - .03), (b * .72, 0, 0), (0, .12, -t + .08), (1, 1, 1), fa('w_gewuerz'), 14); [ding('sack', .44, .5, .4, x=b * .36, y=1.0 if 0 else .98, z=z, dreh=z) for z in (-.22, .22)]

# ---------------------------------------------------------------- Buden, Wagen, Kisten
def kleinkram():
    r = random.Random(21); BUDE = dict(kn1=('s', '#3f7f86', 'l_kram', 'lose', 'm_gelb'), kn2=('n', '#a8443c', 'l_suppe', 'nudeln', 'm_rot'), ks1=('n', '#3f6fa0', 'l_blau', 'buddel', 'm_blau'), ks2=('n', '#4f8a5a', 'l_tee', 'tee', 'm_gruen'))
    for k in K:
        a, b, h, t = k['art'], k['b'], k['h'], k['t']
        with ort(k['x'], k['y'], k['z'], k['dreh'], ab=abteil(k['x'])):
            if a == 'kiosk':
                vorn, ton, bild_, neon_, tuch = BUDE[k['name']]; ton = farbe(ton); tief = tuple(c * .6 for c in ton)
                for s, (ox, oz, d, L) in dict(s=(-b / 2, t / 2, 0, b), n=(b / 2, -t / 2, math.pi, b), e=(b / 2, t / 2, math.pi / 2, t), w=(-b / 2, -t / 2, -math.pi / 2, t)).items():
                    if (k['name'] == 'kn1' and s == 'n') or (k['name'] in ('ks1', 'ks2') and s == 's') or (k['name'] == 'kn2' and s == 's'): continue
                    with ort(ox, 0, oz, d):
                        if s == vorn:
                            u0, v0, u1, v1 = fa(bild_); w = L - .4; loch_wand('holz', L, 0, 2.6, [(.2, .98, w, 1.25)], ton, 13); leibung(.2, .98, w, 1.25, .12, 'holz', tief); platte('fassade', (.2, .98, -.12), (w, 0, 0), (0, 1.25, 0), (1, 1, 1), (u0 + (u1 - u0) * .05, v0 + (v1 - v0) * .22, u1 - (u1 - u0) * .05, v0 + (v1 - v0) * .72), 9); kasten('holz', (.12, .92, -.02), (L - .12, .98, .16), farbe('#caa27a'), 'n', dichte=9); lampe((L / 2, 1.75, .06), 70, LICHTFARBE[bild_], (0, -.35, 1), (w, .9), merke=.8); neonschild(neon_, L / 2, 2.76, .06, min(1, (L - .1) / NEON[neon_][1]), 60)
                        else: platte('holz', (0, 0, 0), (L, 0, 0), (0, 2.6, 0), ton, dichte=11); [bildplatte(p, .4 + i * .62, 1.2, .012, .52, .72, dichte=9) for i, p in enumerate(r.sample(['p0', 'p1', 'p2', 'p3', 'p4', 'p5'], 2))]
                        kasten('lack', (-.05, 2.6, -.3), (L + .05, 2.75, .09), tief, 'n', dichte=8)
                platte('lack', (-b / 2, 2.752, t / 2), (b, 0, 0), (0, 0, -t), DUNKEL, dichte=5)
            elif a == 'lieferwagen': ding('wagen', b, h, t, (.55, .75, .9) if k.get('farbe') else (1, .95, .86))
            elif a == 'dreirad': ding('karre', b, h, t)
            elif a == 'roller': ding('roller', b, h, t, (1, 1, 1))
            elif a == 'kistenstapel': kistchen(b, h, t, k['sorte'], r)
            elif a == 'kiste': holzkiste(b, h, t, r)
            elif a == 'muelltonne': tonne(b, h, t, r)
            elif a == 'gasflaschen': ding('gas', b, h, t)
            elif a == 'hocker': ding('hocker', b, h, t)
            elif a == 'waschkorb': [rohr('holz', (0, .33 * i, 0), (0, .33 * i + .31, 0), .33, 12, farbe('#caa878'), r2=.42, dichte=8) for i in range(3)]; platte('fassade', (-.3, .97, .3), (.6, 0, 0), (0, .02, -.6), (1, 1, 1), fa('m_uni'), 9)
            elif a == 'kuehlregal':
                kasten('lack', (-b / 2, 0, -t / 2), (b / 2, h, t / 2), farbe('#c8d4d6'), 'uwe', dichte=11)
                for s in (1, -1): o = ort(s * b / 2, 0, s * t / 2, s * math.pi / 2); o.__enter__(); loch_wand('lack', t, 0, h, [(.08, .22, t - .16, h - .5)], farbe('#c8d4d6'), 10); leibung(.08, .22, t - .16, h - .5, .1, 'lack', HELL); platte('fassade', (.08, .22, -.1), (t - .16, 0, 0), (0, h - .5, 0), (1, 1, 1), fa('kuehl'), 8); lampe((t / 2, 1.1, .06), 55, (.62, .88, 1), (0, -.2, 1), (t * .8, 1.3), merke=.8); o.__exit__()
    # Tor im Westen mit dem großen Schild, Absperrung im Osten
    with ort(-24, 0, 4.6, math.pi / 2, ab='west'):
        f = farbe('#4a6d6a'); kasten('klinker', (0, 0, -.5), (.7, 4.6, .12), (1, .84, .76), 'un', dichte=9); kasten('klinker', (8.5, 0, -.5), (9.2, 4.6, .12), (1, .84, .76), 'un', dichte=9); kasten('klinker', (0, 4.6, -.5), (9.2, 6.35, .05), (1, .84, .76), 'n', dichte=9); kasten('beton', (-.1, 6.35, -.55), (9.3, 6.55, .16), HELL, 'n', dichte=7); neonschild('nachtmarkt', 4.6, 4.85, .16, 1., 330, -.8)
        for i in range(2): x = .7 + i * 3.9; welle('wellblech', (x, .1, -.02), (3.9, 0, 0), (0, 4.3, 0), 26, .035, lambda s, v: (s * 1.9, -v * 2.), f, h=11, licht=1); [kasten('lack', (x + .04, y, -.02), (x + 3.86, y + .14, .05), tuple(c * .7 for c in f), 'n', dichte=8) for y in (.1, 1.5, 2.9, 4.2)]; [kasten('lack', (x + q, .1, -.02), (x + q + .12, 4.34, .05), tuple(c * .7 for c in f), 'nou', dichte=8) for q in (.02, 3.76)]
        platte('lack', (.7, 0, .0), (7.8, 0, 0), (0, .1, 0), SCHWARZ); [laterne(x, 2.55, .42, 'rot', .26, 22) for x in (.35, 8.85)]; [schlauch([(x, 3.3, .1), (x, 3.3, .42), (x, 3.1, .42)], .015) for x in (.35, 8.85)]
    with ort(24, 0, -4.6, -math.pi / 2, ab='ost'):
        for i in range(4): x = i * 2.3; kasten('wellblech', (x + .03, .22, -.12), (x + 2.27, 2.45, 0), ROLLTON[(i * 2) % 5], 'ou', dichte=10); kasten('lack', (x, 0, -.2), (x + .09, 2.6, .05), STAHL, 'u', dichte=7); [platte('fassade', (x + .1, y, .012), (2.1, 0, 0), (0, .2, 0), (1, 1, 1), fa('m_rot'), 9) for y in (.5, 2.0)]; birne(x + 1.15, 2.68, -.05, 'amber', .09); lampe((x + 1.15, 2.7, .1), 20, AMBER, groesse=.1, merke=.4)
        kasten('beton', (0, 0, -.45), (9.2, .22, .02), HELL, 'un', dichte=9); [bildplatte(p, x, .95, .014, .62, .86, dichte=10) for p, x in (('p0', .7), ('p3', 1.4), ('p1', 3.2), ('p5', 5.4), ('p4', 6.1), ('p2', 7.9))]; neonschild('i_pfeil', 4.6, 2.75, .0, 1.2, 60, -.7); rohr('lack', (4.6, 2.4, -.1), (4.6, 2.8, -.1), .04, 6, DUNKEL)

# ---------------------------------------------------------------- Kabel, Laternen, Lampen über den Straßen
def luft():
    with ort(ab='mitte'):
        S1 = ('rot', 'amber', 'weiss'); S2 = ('pink', 'tuerkis', 'weiss'); S3 = ('amber', 'rot')
        # Nord- und Südgasse
        for x, y, a in ((-20.5, 4.6, S1), (-9, 4.9, S3), (4, 4.8, S1), (16.6, 4.7, S2)): laternenkette((x, y, -20), (x + .8, y + .1, -15.2), .32, a)
        for x, y, a in ((-16.8, 4.7, S2), (-5.6, 4.8, S1), (8.8, 4.9, S3), (20.5, 4.6, S1)): laternenkette((x, y, 15.2), (x - .6, y + .1, 20), .32, a)
        for x in (-15.6, -4.6, 9.4, 21.2): schlauch(bogen((x, 5.6, -20), (x, 5.5, -15.2), .12, 4), .012); haengelampe(x, 4.55, -17.6, 'warm', 170, .82)
        for x in (-21.4, -11.2, 3.2, 14.6): schlauch(bogen((x, 5.6, 15.2), (x, 5.5, 20), .12, 4), .012); haengelampe(x, 4.55, 17.6, 'warm', 170, .82)
        # West- und Ostgasse
        for z in (-12.6, 11.6): schlauch(bogen((-24, 5.6, z), (-18.5, 5.5, z), .12, 4), .012); haengelampe(-21.2, 4.55, z, 'warm', 170, .8); schlauch(bogen((18.5, 5.6, -z), (24, 5.5, -z), .12, 4), .012); haengelampe(21.2, 4.55, -z, 'warm', 170, .8)
        for z, a in ((-5.6, S3), (6.4, S1)): laternenkette((-24, 5.0, z), (-18.5, 4.9, z + .3), .35, a); laternenkette((18.5, 5.0, -z), (24, 4.9, -z - .3), .35, a)
        # Marktzeile und Platz: Lichterketten im Zickzack, Lampen über den Ständen
        W_, O_ = [(-18.5, 5.4, -5.4), (-17, 5.6, 5.5), (-13.6, 5.5, -5.4), (-12.7, 5.7, 5.5)], [(18.5, 5.4, 5.4), (17, 5.6, -5.5), (13.6, 5.5, 5.4), (12.7, 5.7, -5.5)]
        for P in (W_, O_): [lichterkette(a, b, .55, .7, ('warm', 'amber', 'warm')) for a, b in zip(P[:-1], P[1:])]
        for a, b, c in (((-5, 6.4, -5.5), (0, 5.2, 0), ('warm',)), ((5, 6.4, 5.5), (0, 5.2, 0), ('warm',)), ((-6.55, 5.9, 5.7), (0, 5.2, 0), ('amber', 'pink')), ((7.45, 5.9, -5.7), (0, 5.2, 0), ('amber', 'pink')), ((-10.2, 6.7, -5.4), (-6.55, 5.95, 5.7), ('warm', 'tuerkis')), ((10.2, 6.7, 5.4), (7.45, 5.95, -5.7), ('warm', 'tuerkis'))): lichterkette(a, b, .14, .7, c)
        for x, z in ((-20.6, -1.6), (-11.6, .2), (20.6, 1.6), (11.6, -.2)): schlauch([(x, 6.6, z), (x, 5.2, z)], .01); haengelampe(x, 4.5, z, 'warm', 150, .6)
        for a, b in (((-20.6, 6.6, -1.6), (-18.5, 6.8, -5.6)), ((-24, 6.8, -5), (-20.6, 6.6, -1.6)), ((20.6, 6.6, 1.6), (18.5, 6.8, 5.6)), ((24, 6.8, 5), (20.6, 6.6, 1.6)), ((-11.6, 6.6, .2), (-12.6, 6.5, -5.5)), ((-11.6, 6.6, .2), (-12.6, 6.5, 5.5)), ((11.6, 6.6, -.2), (12.6, 6.5, 5.5)), ((11.6, 6.6, -.2), (12.6, 6.5, -5.5))): schlauch(bogen(a, b, .1, 4), .012)
        # unter Galerien und Brücken
        for s in (1, -1):
            for i, x in enumerate((-11.6, -8.0, -5.8, -2.4)): schlauch([(s * x, 3.1, -4.0 * s), (s * x, 2.86, -4.0 * s)], .008); laterne(s * x, 2.42, -4.0 * s, S1[i % 3], .21, 20)
            for i, z in enumerate((-1.7, 2.4)): schlauch([(-7.9 * s, 3.1, z * s), (-7.9 * s, 2.86, z * s)], .008); laterne(-7.9 * s, 2.42, z * s, S2[i], .21, 20)
        # Mastlampen und Wandlampen der oberen Runde
        for x, z, dx, dz, f in ((-8.84, -3.2, .5, .3, 'warm'), (-6.94, 3.6, -.5, 0, 'warm'), (8.84, 3.2, -.5, -.3, 'warm'), (6.94, -3.6, .5, 0, 'warm'), (-6.55, 5.7, .3, .5, 'warm'), (1.88, 8.6, -.5, 0, 'warm'), (-9.88, 11.9, .5, 0, 'warm'), (-2.2, 15.08, -.2, -.5, 'amber'), (7.45, -5.7, .4, -.4, 'warm'), (3.95, -7.6, -.5, 0, 'warm'), (-1.95, -8.7, .4, .3, 'warm'), (-12.75, -3.75, .3, -.4, 'warm'), (12.75, 3.75, -.3, .4, 'warm')):
            rohr('lack', (x, 3.3, z), (x, 5.95, z), .035, 6, TEAL, dichte=6); schlauch([(x, 5.9, z), (x + dx, 5.95, z + dz)], .018, farbe=TEAL); haengelampe(x + dx, 5.62, z + dz, f, 95, .1, .5, 7)
        for s, dreh in ((-1, 0), (1, math.pi)):
            with ort(0, 0, 5.5 * s, dreh): [(kasten('lack', (x - .05, 5.3, 0), (x + .05, 5.5, .12), DUNKEL, 'n', dichte=5), birne(x, 5.24, .1, 'warm', .06), lampe((x, 5.2, .22), 40, WARM, groesse=.06, merke=.4)) for x in (-7.6,)]
        for s, dreh in ((-1, 0), (1, math.pi)):
            with ort(0, 0, 5.5 * s, dreh): [(kasten('lack', (x - .05, y + .1, 0), (x + .05, y + .3, .12), DUNKEL, 'n', dichte=5), birne(x, y + .04, .1, 'warm', .06), lampe((x, y, .24), 60, WARM, groesse=.06, merke=.4)) for x, y in ((-17.2, 3.6), (-14.6, 5.2))]
        # Quergassen, Durchgänge, Hof
        for a, b, art in (((-5, 4.9, -13.4), (-2, 4.8, -13.6), S1), ((-5, 4.7, -10.6), (-2, 4.2, -10.2), S2), ((2, 4.4, 13.4), (5, 4.9, 13.6), S1), ((2, 4.3, 10.2), (5, 4.8, 10.6), S2), ((2, 4.4, 7.2), (5, 4.9, 7.4), S3), ((-12.6, 4.9, -8), (-10.2, 4.9, -8.2), S3), ((-12.6, 4.7, -13.4), (-10.2, 4.8, -13.2), S1), ((10.2, 4.9, 8.2), (12.6, 4.9, 8), S3), ((10.2, 4.7, 13.2), (12.6, 4.8, 13.4), S1), ((-12.6, 4.7, 12.8), (-10, 4.2, 12.9), S1), ((-12.6, 4.7, 7.4), (-10, 4.2, 7.6), S2), ((10, 4.2, -7.6), (12.6, 4.7, -7.4), S2), ((8.2, 4.1, -14.6), (12.6, 4.7, -12.8), S1)): laternenkette(a, b, .2, art, .21, 16, 1.05)
        for x, y, z, w in ((-3.5, 4.5, -7.6, 90), (3.5, 4.5, 12, 90), (-11.4, 4.5, -10.8, 80), (11.4, 4.5, 10.8, 80), (-11.3, 4.5, 10.2, 80), (11.3, 4.5, -10.4, 80), (3.2, 4.6, -10.7, 130), (6.7, 4.4, -12.6, 90)): haengelampe(x, y, z, 'warm', w, .5, .8)
        for a, b in (((-5, 5.05, -7.6), (-2, 5.2, -7.6)), ((2, 5.0, 12), (5, 5.2, 12)), ((-12.6, 5.2, -10.8), (-10.2, 5.2, -10.8)), ((10.2, 5.2, 10.8), (12.6, 5.2, 10.8)), ((-12.6, 5.2, 10.2), (-10, 5.0, 10.2)), ((10, 5.0, -10.4), (12.6, 5.2, -10.4)), ((1.6, 5.4, -12.2), (6.4, 4.95, -9.2)), ((5.2, 5.0, -12.6), (8.2, 5.0, -12.6))): schlauch(bogen(a, b, .03, 4), .012)
        # lose Kabel über den Straßen
        r = random.Random(6)
        for _ in range(16): x = r.uniform(-23, 23); s = r.choice((-1, 1)); schlauch(bogen((x, r.uniform(5.6, 6.6), 15.2 * s), (x + r.uniform(-3, 3), r.uniform(5.4, 6.6), 20 * s), r.uniform(.15, .5), 7), .011)
        for _ in range(10): z = r.uniform(-14, 14); s = r.choice((-1, 1)); schlauch(bogen((18.5 * s, r.uniform(5.6, 6.6), z), (24 * s, r.uniform(5.4, 6.6), z + r.uniform(-2, 2)), r.uniform(.15, .5), 7), .011)
        for i, q in enumerate(((-.7, 1.45, -5.08, .7, 1.5), (.1, 1.45, -5.08, .6, 1.3), (14.45, 1.4, 1.2, .9, 1.2), (-14.5, .02, -17.2, 1.2, 2.6), (21.3, .02, 3.2, 1.2, 2.4), (-3.4, .02, -8.1, 1.1, 2.6), (6.1, .02, 17.4, 1.2, 2.6), (3.4, .02, 9.7, 1.0, 2.3), (-8.4, 4.3, 13.3, 1.3, 2.4), (3.2, 4.2, -8.2, 1.2, 2.2))): dampf(*q, i)
        # Wäsche
        def waesche(a, b, n):
            P = bogen(a, b, .12, n * 2); schlauch(P, .008)
            for i in range(n): p, q = P[2 * i], P[2 * i + 1]; u = (q - p) * .9; h = r.uniform(.5, .85); f = tuple(c * r.uniform(1.2, 1.9) for c in r.choice([farbe(c) for c in ('#c8c0b0', '#7fa0b8', '#c07a6a', '#8fa88a', '#d8b060')])); f = tuple(min(1, c) for c in f); [platte('fassade', o, d, (0, h, 0), f, fa('grau'), 7) for o, d in ((p - v3(0, h, 0), u), (p - v3(0, h, 0) + u, -u))]
        waesche((-12.6, 6.3, -12), (-10.2, 6.3, -12), 3); waesche((10.2, 6.3, 12.2), (12.6, 6.3, 12.2), 3); waesche((-5, 6.4, -11.8), (-2, 6.4, -12.6), 4); waesche((2.2, 4.9, -9.0), (5, 5.3, -12.2), 4)

# ---------------------------------------------------------------- Kulisse
def kulisse():
    r = random.Random(14); L = []
    def turm(x, z, b, t, h, f):
        u, v = r.randrange(12) / 12, r.randrange(10) / 10; [platte('haus_fern', o, d, (0, h, 0), f, [(u + k, v + h / 32), (u + k + l / 24, v + h / 32), (u + k + l / 24, v), (u + k, v)]) for k, o, d, l in ((0, (x - b / 2, 0, z + t / 2), (b, 0, 0), b), (.33, (x + b / 2, 0, z - t / 2), (-b, 0, 0), b), (.5, (x + b / 2, 0, z + t / 2), (0, 0, -t), t), (.17, (x - b / 2, 0, z - t / 2), (0, 0, t), t))]
        if r.random() < .5: kasten('lack_fern', (x - b * .3, h, z - t * .3), (x + b * .25, h + r.uniform(1.5, 4), z + t * .25), ohne='u')
        if r.random() < .5: rohr('lack_fern', (x + b * .2, h, z), (x + b * .2, h + r.uniform(4, 8), z), .12, 4)
    for ring, (d0, d1, h0, h1, n) in enumerate(((9, 16, 11, 17, 26), (22, 36, 15, 27, 30), (48, 80, 24, 46, 26))):
        for i in range(n):
            w = math.tau * (i + r.uniform(-.2, .2)) / n; c, s = math.cos(w), math.sin(w); k = min((24 + 1.4) / max(abs(c), 1e-3), (20 + 1.4) / max(abs(s), 1e-3)); d = k + r.uniform(d0, d1); x, z = c * d, s * d
            if abs(z) < 7 and ring < 2: continue
            b, t = r.uniform(7, 13) * (1 + ring * .3), r.uniform(7, 12) * (1 + ring * .3); q = r.uniform(.05, .1); turm(x, z, b, t, r.uniform(h0, h1), (q * 1.05, q, q * 1.15))
    for x, z, h in ((-62, -14, 34), (-70, 30, 40), (38, -58, 38), (66, 16, 36)): rohr('lack_fern', (x, 0, z), (x, h, z), 1.6, 10, r2=1.1); b_fern(x, h + .3, z)
    for s in (-1, 1):                                        # Straße hinter Tor und Absperrung
        platte('lack_fern', (s * 24.5 if s > 0 else -70, -.02, 7), (45.5, 0, 0), (0, 0, -14), (.5, .5, .6))
        for i in range(5): b_fern(s * (31 + i * 8), 4.6, (-1) ** i * 4.2, 'warm', .16)
def b_fern(x, y, z, art='rot', r=.5): birne(x, y, z, art, r)

def baue():
    boeden(); haeuser(); halle(); stege(); platz(); staende(); kleinkram(); luft(); kulisse(); schreibe_lampen()
def schreibe_lampen():
    """Die 40 wichtigsten Lampen, nahe Nachbarn zusammengelegt."""
    L = sorted((q for q in WICHTIG if abs(q[1][0]) < 25 and abs(q[1][2]) < 21), key=lambda q: -q[0]); aus = []
    for e, o, f, w in L:
        n = next((a for a in aus if math.dist(a['ort'], o) < 2.2), None)
        if n: s = n['staerke'] + e * .6; n['farbe'] = [(a * n['staerke'] + b * e * .6) / s for a, b in zip(n['farbe'], f)]; n['staerke'] = s
        else: aus.append(dict(ort=list(o), farbe=list(f), staerke=e, weite=w))
    aus.sort(key=lambda a: -a['staerke']); aus = [dict(ort=[round(x, 2) for x in a['ort']], farbe=[round(x / max(a['farbe']), 3) for x in a['farbe']], staerke=round(min(a['staerke'], 60), 1), weite=a['weite']) for a in aus[:40]]; json.dump(aus, open(f'{ORT.ziel}/karte-markt.lampen.json' if '--ziel' in sys.argv else f'{WURZEL}/werkzeug/karte-markt.lampen.json', 'w'), separators=(',', ':')); sag(len(LAMPEN), 'Lampen,', len(aus), 'für die Bühne, schwächste', aus[-1]['staerke'])
LICHT.update(sonne=.05, farbe=(.5, .62, 1.), winkel=30, himmel=.34, zenit=(.30, .42, .80), horizont=(.62, .50, .66), glut=(.1, .1, .12), boden=(.03, .03, .035), abprall=4)
if __name__ == '__main__':
    if '--ziel' in sys.argv:                                 # dann auch die Lizenzliste dorthin, docs/ bleibt unberührt
        import weltbau; alt, wurzel = weltbau.lizenzen, WURZEL
        def lizenzen(): os.makedirs(f'{ORT.ziel}/docs', exist_ok=True); weltbau.WURZEL = ORT.ziel; alt(); weltbau.WURZEL = wurzel
        weltbau.lizenzen = lizenzen
    fertige(baue)

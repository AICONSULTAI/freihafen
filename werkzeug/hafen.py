"""Baut die sichtbare Welt aus docs/welt/karte.json: Geometrie, Texturen, vorgerechnetes Licht.
     python werkzeug/hafen.py [--groesse 2048] [--strahlen 96] [--ziel ORDNER] [--ohne-licht] [--ohne-netz]
   Braucht `bpy` (Blender 5 als Python-Modul), numpy, pillow und gltf-transform. Quellordner siehe QUELLEN.
   Ergebnis: docs/welt/hafen.glb, licht.webp, licht.json, docs/lizenzen-welt.json
   Lichtkarte: Texel (linear) * skala = Bestrahlung E, passend zu three: material.lightMapIntensity = skala, Kanal 1 (TEXCOORD_1).
   Eine DirectionalLight mit sonne.staerke und sonne.farbe hat dieselbe Helligkeit wie die gebackene Sonne.
   Alles hier in Spielachsen (y oben, -z Norden); erst beim Backen wird nach Blender (x, -z, y) gedreht. """
import json, math, os, random, struct, subprocess, sys, io, time
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
WURZEL = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); WELT = f'{WURZEL}/docs/welt'
S = os.environ.get('QUELLEN', '/tmp/claude-0/s/199668068672/scratchpad'); ACG = f'{S}/welt/acg'; ZW = f'{S}/welt/zwischen'; os.makedirs(ZW, exist_ok=True)
GLTF = f'{S}/npm/node_modules/.bin/gltf-transform'
def opt(n, s): return type(s)(sys.argv[sys.argv.index('--' + n) + 1]) if '--' + n in sys.argv else s
GROESSE, STRAHLEN, ZIEL = opt('groesse', 2048), opt('strahlen', 96), opt('ziel', WELT); os.makedirs(ZIEL, exist_ok=True)
karte = json.load(open(f'{WELT}/karte.json')); K = karte['koerper']; W = random.Random(7); T0 = time.time()
def sag(*a): print(f'[{time.time() - T0:5.0f}s]', *a, flush=True)

# ---------------------------------------------------------------- Texturen
def bild(name, art='Color', g=1024): return Image.open(f'{ACG}/{name}_1K-JPG_{name}_1K-JPG_{art}.jpg').convert('RGB').resize((g, g), Image.LANCZOS)
def feld(b): return np.asarray(b).astype('f') / 255
def grau(a): return a @ np.array([.3, .59, .11], 'f')
def als(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1'))
def rauschen(h, b, zellen, saat, oktaven=4):
    r = np.random.default_rng(saat); s = np.zeros((h, b), 'f'); g = 0
    for o in range(oktaven):
        n = max(2, int(zellen * 2 ** o)); m = max(2, int(n * h / b)); k = .5 ** o
        s += k * feld(Image.fromarray((r.random((m + 1, n + 1)) * 255).astype('u1')).resize((b, h), Image.BICUBIC)); g += k
    return s / g
def orm(rau, metall=0.): r = np.clip(rau, .04, 1); return als(np.stack([np.ones_like(r), r, np.broadcast_to(np.asarray(metall, 'f'), r.shape)], -1))
def farbe(h): return tuple(((int(h[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 if int(h[i:i + 2], 16) > 10 else int(h[i:i + 2], 16) / 3294.6 for i in (1, 3, 5))
def linear(a): return np.where(a > .04045, ((a + .055) / 1.055) ** 2.4, a / 12.92)
SCHRIFT = '/usr/share/fonts/opentype/inter/InterDisplay-%s.otf'
def schriftart(g, s='ExtraBold'): return ImageFont.truetype(SCHRIFT % s, g)

FARBEN = {'rot': '#8f2f27', 'blau': '#2b5a83', 'gruen': '#2f6247', 'rost': '#7a4a33', 'orange': '#bd6424', 'gelb': '#c79a35', 'weiss': '#b9b7ad', 'grau': '#6f777a'}
FNR = {n: i for i, n in enumerate(FARBEN)}
def tex_container():
    """Atlas 2048²: je Farbe ein Feld 1024x512 für 6.06 x 2.59 m Seitenwand, oben ist oben.
       Glatte, ausgeblichene Farbe; Kontrast nur in feinen senkrechten Läufern, Kratzern und an der Unterkante, sonst wirkt es wie Tarnmuster."""
    aus = np.zeros((2048, 2048, 3), 'f'); rau = np.zeros((2048, 2048), 'f'); B, H = 1024, 512; y = np.linspace(0, 1, H, dtype='f')[:, None]
    unten = feld(bild('Rust001', 'Opacity'))[..., 0]; rost = feld(bild('Rust005').resize((B, H), Image.LANCZOS)); rost = (grau(rost)[..., None] * .3 + rost * .7) * np.array([.98, .92, .88], 'f')
    def faden(saat, z): return feld(als(rauschen(24, B, z, saat, 4)).resize((B, H), Image.BICUBIC))          # senkrecht langgezogen
    for n, i in FNR.items():
        r = random.Random(40 + i); viel = {'rost': 2.2, 'weiss': 1.2, 'orange': 1.2, 'gelb': 1.0}.get(n, .8); c = np.array([int(FARBEN[n][j:j + 2], 16) / 255 for j in (1, 3, 5)], 'f'); c = c * .72 + (c.mean() * .8 + .1) * .28
        f1, f2, gr = faden(i, 160), faden(60 + i, 420), rauschen(H, B, 3, 20 + i, 2); a = c * ((1 + .10 * (gr - .5)) * (1 + .16 * (f1 - .5)) * (1 + .12 * (f2 - .5)) * (1.03 - .06 * y))[..., None]
        L = Image.new('L', (B, H)); d = ImageDraw.Draw(L)                                                       # Rostläufer ab Dachkante und Nähten
        for _ in range(int(34 * viel)):
            x = r.random() * B; y0 = 0 if r.random() < .75 else r.choice((.32, .62)) * H; l = H * (.06 + .5 * r.random() ** 2.2); w = r.choice((1, 1, 2, 2, 3)); k = 120 + r.randrange(136)
            for j in range(12): d.line((x, y0 + l * j / 12, x + r.random() - .5, y0 + l * (j + 1) / 12), fill=int(k * (1 - j / 12) ** 1.3), width=w)
        l = feld(L.filter(ImageFilter.GaussianBlur(1.1))); hof = feld(L.filter(ImageFilter.GaussianBlur(5))) * .8
        kante = np.zeros((H, B), 'f'); hh = int(H * .15); kante[H - hh:] = feld(als(np.roll(unten, 211 * i, 1)).resize((B, hh), Image.LANCZOS)); kante *= np.clip((y - .85) * 14, 0, 1)
        ecke = np.zeros((H, B), 'f'); xx = np.arange(B)[None] / B
        for ey in (0, 1): e = np.clip(1 - np.hypot(xx * 6.06, (y - ey) * 2.59) / .42, 0, 1); ecke = np.maximum(ecke, np.clip((e + .5 * (f2 - .5) + .5 * (rauschen(H, B, 90, 7 + i) - .5) - .28) * 4, 0, 1))
        P = Image.new('L', (B, H)); d = ImageDraw.Draw(P); [d.ellipse((x - q, v - q, x + q, v + q), fill=200) for x, v, q in ((r.random() * B, H * r.random() ** .7, .5 + .8 * r.random() ** 3) for _ in range(int(42 * viel)))]; punkt = feld(P.filter(ImageFilter.GaussianBlur(.5)))
        m = np.clip(np.maximum.reduce([l * 1.05, hof * .45, kante * .95, ecke * .85, punkt * .7]), 0, 1)
        if n == 'rost': m = np.maximum(m, np.clip((f1 - .5) * 2.4 + (gr - .45) * .8, 0, .45))
        K = Image.new('L', (B, H)); d = ImageDraw.Draw(K)                                                       # feine Kratzer, meist waagerecht
        for _ in range(26): x, v, w = r.random() * B, H * (.25 + .7 * r.random()), 20 + 170 * r.random() ** 2; d.line((x, v, x + w, v + (r.random() - .5) * w * .16), fill=60 + r.randrange(110), width=1)
        k = feld(K)[..., None]; a = a * (1 - k * .55) + (.62 * a + .3) * k * .55; a = a * (1 - m[..., None]) + rost * m[..., None]; a *= (1 - .2 * np.clip((y - .78) / .22, 0, 1) ** 1.5)[..., None]
        x0, y0 = (i % 2) * B, (i // 2) * H; aus[y0:y0 + H, x0:x0 + B] = a; rau[y0:y0 + H, x0:x0 + B] = .5 + .36 * m + .1 * (f1 - .5)
    dell = rauschen(1024, 1024, 14, 5, 2) * 1.5; gy, gx = np.gradient(dell); nrm = np.stack([-gx, gy, np.ones_like(gx)], -1); nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    return dict(farbe=als(aus), orm=orm(rau).resize((1024, 1024), Image.LANCZOS), normal=als(nrm * .5 + .5).resize((512, 512), Image.LANCZOS))

ZEICHEN = {}   # Name → (u0, v0, u1, v1, Breite m, Höhe m)
def tex_zeichen():
    """2048² mit Alpha: Reedereien, Kennnummern, Schilder und Bodenmarkierungen, alles abgewetzt."""
    b = Image.new('RGBA', (2048, 2048), (0, 0, 0, 0)); d = ImageDraw.Draw(b); ort = [4, 4, 0]
    def platz(name, w, h, bm, hm):
        if ort[0] + w > 2044: ort[0], ort[1], ort[2] = 4, ort[1] + ort[2] + 8, 0
        x, y = ort[0], ort[1]; assert y + h < 2048, name; ort[0] += w + 8; ort[2] = max(ort[2], h); ZEICHEN[name] = (x / 2048, y / 2048, (x + w) / 2048, (y + h) / 2048, bm, hm); return x, y
    def text(x, y, w, h, t, f, s='ExtraBold', a='mm'):
        g = h
        while g > 6 and schriftart(g, s).getbbox(t)[2] > w: g -= 2
        d.text((x + (w / 2 if a[0] == 'm' else 0), y + h / 2), t, font=schriftart(g, s), fill=f, anchor=a)
    we = (236, 232, 220, 255)
    def rad(x, y, r, f, n=8):
        d.ellipse((x - r * .72, y - r * .72, x + r * .72, y + r * .72), outline=f, width=max(3, int(r * .14))); d.ellipse((x - r * .2, y - r * .2, x + r * .2, y + r * .2), fill=f)
        for i in range(n): c, s = math.cos(i * math.tau / n), math.sin(i * math.tau / n); d.line((x, y, x + c * r, y + s * r), fill=f, width=max(3, int(r * .1)))
    def anker(x, y, r, f):
        w = max(4, int(r * .16)); d.ellipse((x - r * .2, y - r, x + r * .2, y - r * .6), outline=f, width=w); d.line((x, y - r * .6, x, y + r * .9), fill=f, width=w); d.line((x - r * .45, y - r * .35, x + r * .45, y - r * .35), fill=f, width=w)
        d.arc((x - r * .8, y - r * .7, x + r * .8, y + r * .92), 15, 165, fill=f, width=w)
        for s in (-1, 1): d.polygon([(x + s * r * .98, y + r * .02), (x + s * r * .52, y + r * .3), (x + s * r * .92, y + r * .5)], fill=f)
    def fisch(x, y, r, f):
        d.ellipse((x - r, y - r * .5, x + r * .6, y + r * .5), fill=f); d.polygon([(x + r * .4, y), (x + r * 1.05, y - r * .5), (x + r * 1.05, y + r * .5)], fill=f); d.ellipse((x - r * .7, y - r * .18, x - r * .52, y), fill=(0, 0, 0, 0))
    for name, z1, z2, zier, f in (('klabauter', 'KLABAUTER', 'LINIE', rad, we), ('freihafen', 'FREIHAFEN', 'UMSCHLAG  &  LAGER', anker, we), ('moin', 'MOIN', 'LOGISTIK', None, we), ('knurrhahn', 'KNURRHAHN', 'CARGO', fisch, we),
                                  ('schietwetter', 'SCHIETWETTER', 'REEDEREI', None, (18, 24, 32, 255)), ('backbord', 'BACKBORD', '&  SÖHNE', anker, (18, 24, 32, 255))):
        x, y = platz(name, 1000, 250, 4.6, 1.15); r = 0
        if zier: zier(x + 120, y + 125, 108, f); r = 250
        if name == 'moin': text(x, y - 8, 520, 250, z1, f, 'Black'); d.rectangle((x + 545, y + 30, x + 559, y + 220), fill=f); text(x + 580, y + 60, 420, 120, z2, f, 'Bold', 'lm')
        else: text(x + r, y - 6, 1000 - r, 170, z1, f, 'Black', 'lm'); text(x + r, y + 160, 1000 - r, 80, z2, f, 'SemiBold', 'lm')
    for i, k in enumerate(('KLBU 417230 5', 'FRHU 060142 8', 'MOIU 771904 1', 'KNRU 302668 7', 'SWRU 118250 3', 'BBSU 940031 6')):
        x, y = platz(f'nr{i}', 330, 92, 1.32, .37); f = we if i < 4 else (18, 24, 32, 255); text(x, y, 330, 58, k, f, 'Bold', 'lm'); text(x, y + 54, 200, 40, ('45G1', '22G1', '42G1')[i % 3], f, 'Bold', 'lm')
    x, y = platz('gewicht', 200, 190, .72, .68)
    for i, t in enumerate(('MAX. GROSS  30.480 KG', 'TARE   3.740 KG', 'NET   26.740 KG', 'CU. CAP.   76,3 CU.M.')): text(x, y + i * 46, 200, 24, t, we, 'SemiBold', 'lm'); d.line((x, y + i * 46 + 36, x + 200, y + i * 46 + 36), fill=we, width=2)
    x, y = platz('gefahr', 190, 190, .3, .3); d.polygon([(x + 95, y), (x + 190, y + 95), (x + 95, y + 190), (x, y + 95)], fill=(214, 120, 30, 255), outline=(20, 20, 20, 255)); text(x + 45, y + 90, 100, 60, '3', (20, 20, 20, 255))
    x, y = platz('halle', 420, 190, 2.2, 1.0); d.rounded_rectangle((x, y, x + 419, y + 189), 14, fill=(28, 62, 96, 255), outline=we, width=8); text(x + 20, y + 16, 380, 130, 'HALLE 4', we); text(x + 20, y + 132, 380, 40, 'STAPLER HAT VORFAHRT', we, 'SemiBold')
    x, y = platz('kran', 420, 190, 3.6, 1.63); text(x, y, 420, 190, 'KRAN 7', we, 'Black')
    x, y = platz('last', 420, 120, 2.4, .69); text(x, y, 420, 110, 'TRAGLAST 40 t', we)
    x, y = platz('vorsicht', 190, 170, .62, .55); d.polygon([(x + 95, y), (x + 189, y + 165), (x, y + 165)], fill=(226, 178, 40, 255), outline=(20, 20, 20, 255)); d.line([(x + 95, y + 14), (x + 175, y + 155), (x + 15, y + 155), (x + 95, y + 14)], fill=(20, 20, 20, 255), width=9); text(x + 60, y + 50, 70, 100, '!', (20, 20, 20, 255), 'Black')
    x, y = platz('streif', 512, 64, 2.4, .3)
    for i in range(-1, 9): d.polygon([(x + i * 64, y + 64), (x + i * 64 + 32, y + 64), (x + i * 64 + 96, y), (x + i * 64 + 64, y)], fill=(20, 20, 20, 255))
    d.rectangle((x - 80, y, x - 1, y + 64), fill=(0, 0, 0, 0)); d.rectangle((x + 512, y, x + 620, y + 64), fill=(0, 0, 0, 0))
    m = Image.new('RGBA', (512, 64), (212, 160, 34, 255)); m.alpha_composite(b.crop((x, y, x + 512, y + 64))); b.paste(m, (x, y))
    ab = [ort[1] + ort[2] + 8]; ort[:] = [4, ab[0], 0]       # ab hier: Boden, stärker abgewetzt
    gb, wb = (205, 150, 30, 255), (214, 212, 202, 255)
    x, y = platz('linie_w', 600, 40, 4, .14); d.rectangle((x, y + 6, x + 599, y + 33), fill=wb)
    x, y = platz('linie_g', 600, 40, 4, .14); d.rectangle((x, y + 6, x + 599, y + 33), fill=gb)
    x, y = platz('schraffur', 512, 256, 4, 2)
    for i in range(-3, 8): d.polygon([(x + i * 85, y + 256), (x + i * 85 + 34, y + 256), (x + i * 85 + 290, y), (x + i * 85 + 256, y)], fill=gb)
    s = b.crop((x, y, x + 512, y + 256)); d.rectangle((x - 300, y, x + 830, y + 256), fill=(0, 0, 0, 0)); b.paste(s, (x, y))
    for t in ('A1', 'B2', 'C3', 'D4'): x, y = platz(t, 250, 200, 1.9, 1.5); text(x, y - 6, 250, 200, t, wb)
    x, y = platz('pfeil', 160, 330, 1.0, 2.1); d.polygon([(x + 80, y), (x + 160, y + 120), (x + 104, y + 120), (x + 104, y + 330), (x + 56, y + 330), (x + 56, y + 120), (x, y + 120)], fill=wb)
    x, y = platz('halt', 420, 200, 2.8, 1.35); text(x, y - 6, 420, 200, 'HALT', wb, 'Black')
    a = np.asarray(b).astype('f') / 255; h = a[ab[0]:].shape[0]; n1, n2 = rauschen(2048, 2048, 60, 3, 4), grau(feld(bild('PaintedMetal013', g=2048)))
    fein = rauschen(2048, 2048, 190, 3, 3); lauf = feld(als(rauschen(64, 2048, 300, 5, 3)).resize((2048, 2048), Image.BICUBIC)); ab_w = np.clip((fein * .5 + lauf * .5 - .33) * 14, .62, 1); ab_b = np.clip((rauschen(2048, 2048, 170, 8, 4) * .55 + rauschen(2048, 2048, 14, 9, 3) * .45 - .36) * 10, .12, .92)
    w = ab_w.copy(); w[ab[0]:] = ab_b[ab[0]:]; a[..., 3] *= w * .93; b = als(a)
    # Gullydeckel, Rost, Risse, Reifenspuren, Ölflecken
    def deckel(name, quelle, rund, bm):
        x, y = platz(name, 250, 250, bm, bm); q = bild(quelle, g=250).convert('RGBA'); mk = Image.new('L', (250, 250), 0); (ImageDraw.Draw(mk).ellipse if rund else ImageDraw.Draw(mk).rectangle)((4, 4, 246, 246), fill=255); q.putalpha(mk); b.paste(als(feld(q) * np.array([.62, .6, .6, 1], 'f')), (x, y))
    deckel('gully', 'ManholeCover001', True, .82); deckel('schacht', 'ManholeCover007', False, 1.5)
    x, y = platz('rost', 128, 256, .5, 1.0); r = Image.new('RGBA', (128, 256), (22, 22, 22, 255)); e = ImageDraw.Draw(r)
    for i in range(12): e.rounded_rectangle((10, 6 + i * 21, 118, 18 + i * 21), 3, fill=(5, 5, 5, 255)); e.line((10, 5 + i * 21, 118, 5 + i * 21), fill=(105, 98, 90, 255), width=3)
    b.paste(r, (x, y))
    x, y = platz('spur', 512, 128, 6, .9); n = rauschen(128, 512, 30, 12); yy = np.linspace(0, 1, 128)[:, None]; q = np.zeros((128, 512, 4), 'f'); q[..., :3] = .03
    q[..., 3] = np.clip(np.clip(1 - np.abs(yy - .2) * 9, 0, 1) + np.clip(1 - np.abs(yy - .8) * 9, 0, 1), 0, 1) * np.clip(n * 1.6 - .5, 0, 1) * np.sin(np.linspace(0, math.pi, 512))[None] * .75; b.paste(als(q), (x, y))
    x, y = platz('oel', 256, 256, 2.2, 2.2); yy, xx = np.mgrid[-1:1:256j, -1:1:256j]; q = np.zeros((256, 256, 4), 'f'); q[..., :3] = .025; q[..., 3] = np.clip((1 - np.hypot(xx, yy)) * 1.3 + (rauschen(256, 256, 5, 21) - .62) * 2.4, 0, .72); b.paste(als(q), (x, y))
    x, y = platz('fuge', 512, 24, 5, .06); q = np.zeros((24, 512, 4), 'f'); q[..., :3] = .035; q[7:17, :, 3] = np.clip(rauschen(10, 512, 40, 5) * 1.5, 0, .9); b.paste(als(q), (x, y))
    f = np.asarray(b).copy(); return dict(farbe=Image.fromarray(f))

def tex_einfach(name, hell=1., satt=1., rau=None, rauf=1., metall=0., g=1024, ton=(1, 1, 1)):
    a = feld(bild(name, g=g)); m = grau(a)[..., None]; a = (m + (a - m) * satt) * hell * np.array(ton, 'f'); r = feld(bild(name, 'Roughness', g // 2))[..., 0]
    return dict(farbe=als(a), normal=bild(name, 'NormalGL', g), orm=orm(r * rauf if rau is None else rau + (r - r.mean()) * .8, metall))
def tex_lack():
    a = grau(feld(bild('PaintedMetal012'))); a = np.clip(a / np.percentile(a, 60), 0, 1.06); n = rauschen(1024, 1024, 4, 4, 3); f = [feld(als(rauschen(24, 1024, z, 9 + z, 4)).resize((1024, 1024), Image.BICUBIC)) for z in (90, 260)]
    a = ((.82 + .18 * a) * (.92 + .12 * n) * (.88 + .16 * f[0] + .08 * f[1]))[..., None]; l = np.clip((f[1] * .6 + f[0] * .4 - .6) * 5, 0, .75)[..., None]
    return dict(farbe=als(a * np.array([1, .985, .96], 'f') * (1 - l) + a * np.array([.62, .44, .33], 'f') * l), normal=bild('PaintedMetal012', 'NormalGL', 512), orm=orm(.44 + (1 - a[..., 0]) * .7 + .25 * l[..., 0]).resize((512, 512)))
def tex_gitter():
    """512x256 mit Alpha: links Geländer (1 m), Mitte Fachwerk, rechts Leiter."""
    b = Image.new('RGBA', (512, 256), (205, 205, 205, 0)); d = ImageDraw.Draw(b); f = (215, 215, 215, 255)
    for y in (4, 100, 180): d.rectangle((0, y, 191, y + (13 if y == 4 else 7)), fill=f)
    d.rectangle((0, 226, 191, 255), fill=f); d.rectangle((90, 4, 101, 255), fill=f)
    d.rectangle((200, 0, 455, 14), fill=f); d.rectangle((200, 241, 455, 255), fill=f); d.line((200, 250, 328, 6, 455, 250), fill=f, width=14)
    for x in (464, 500): d.rectangle((x, 0, x + 9, 255), fill=f)
    for y in range(12, 256, 42): d.rectangle((464, y, 509, y + 8), fill=f)
    a = np.asarray(b).copy(); a[..., :3] = 205; return dict(farbe=Image.fromarray(a))
def tex_fenster():
    """512² Fassade für die Stadt am anderen Ufer und den Schiffsaufbau, wenige Fenster leuchten."""
    r = random.Random(4); g = rauschen(512, 512, 30, 9)[..., None]; b = als(np.array([.74, .7, .66]) * (.78 + .4 * g)); d = ImageDraw.Draw(b); e = Image.new('RGB', (512, 512)); f = ImageDraw.Draw(e)
    for j in range(12):
        y = j * 512 / 12; d.line((0, y + 1, 512, y + 1), fill=(120, 114, 108), width=2)
        for i in range(16):
            x = i * 32 + 8 + (j % 3 == 0) * 2; w = 13 + (j % 4 == 1) * 4; q = (x, y + 11, x + w, y + 33); an = r.random() < .07; h = r.randrange(40); d.rectangle((q[0] - 2, q[1] - 2, q[2] + 2, q[3] + 2), fill=(150, 144, 136)); d.rectangle(q, fill=(236, 186, 118) if an else (58 + h, 66 + h, 76 + h)); d.line((x + w / 2, y + 11, x + w / 2, y + 33), fill=(150, 144, 136), width=2)
            if an: f.rectangle(q, fill=(190, 120, 52))
    return dict(farbe=b, leuchtet=e)

# Stoffe: Kachelmaß in Metern (0 = eigene UV), mittlere Farbe fürs Backen kommt aus dem Bild
STOFF = {
    'boden_asphalt': dict(m=4.2, t=lambda: tex_einfach('Asphalt021', .92, .5, rauf=1.0)),
    'boden_beton': dict(m=4.6, t=lambda: tex_einfach('Concrete044C', 1.45, .55, rauf=.95)),
    'boden_zeichen': dict(m=0, t='zeichen', blend=True, rau=.7),
    'beton': dict(m=2.6, t=lambda: tex_einfach('Concrete020', 1.16, .45, rauf=1.05, ton=(1.03, 1, .95))),
    'klinker': dict(m=3.0, t=lambda: tex_einfach('Bricks074', 1.12, .9, rauf=1.0)),
    'wellblech': dict(m=2.2, t=lambda: tex_einfach('CorrugatedSteel005', 1.18, .4, rau=.52)),
    'stahl': dict(m=1.0, t=lambda: tex_einfach('DiamondPlate004', 1.05, .5, rau=.5, metall=.35)),
    'holz': dict(m=2.0, t=lambda: tex_einfach('Planks037A', 1.7, .8, rauf=1.0)),
    'lack': dict(m=2.2, tief=.45, t=tex_lack),
    'container': dict(m=0, t=tex_container),
    'dinge': dict(m=0, t='dinge'),
    'schrift': dict(m=0, t='zeichen', blend=True, rau=.6),
    'gitter': dict(m=0, t=tex_gitter, maske=True, beide=True, rau=.6),
    'scheibe_glas': dict(m=0, farbe=(.32, .4, .42, .42), rau=.12, blend=True, beide=True),
    'lampe_leuchtet': dict(m=0, farbe=(1, .82, .55, 1), leuchtet=(1, .74, .42), staerke=6.),
    'schrift_fern': dict(m=0, t='zeichen', blend=True, rau=.7),
    'container_fern': dict(m=0, t='container'),
    'lack_fern': dict(m=2.4, t='lack', beide=True),
    'kai_fern': dict(m=5, t='beton'),
    'stadt_fern': dict(m=0, t=tex_fenster, rau=.8),
}
KEIN_LICHT = {'schrift', 'boden_zeichen', 'gitter', 'scheibe_glas', 'lampe_leuchtet'}     # nicht als Körper backen

# ---------------------------------------------------------------- Netz
INSELN = []                                              # [Breite, Höhe] in Texeln bei 2048²; ganzzahlige Wellen behalten ihr Raster
STUECKE = []                                             # (Stoff, Abschnitt, Ecken[n,k,3], Normalen, uv, Farbe, Licht-uv 0…1, Insel[n])
class Z: M = np.eye(4); ab = 'mitte'; dichte = 14.; ton = (1., 1., 1.); licht = True
def lage(x=0, y=0, z=0, dreh=0): c, s = math.cos(dreh), math.sin(dreh); return np.array([[c, 0, s, x], [0, 1, 0, y], [-s, 0, c, z], [0, 0, 0, 1.]])
class ort:
    def __init__(s, x=0, y=0, z=0, dreh=0, **o): s.M = lage(x, y, z, dreh); s.o = o
    def __enter__(s): s.alt = (Z.M, {k: getattr(Z, k) for k in s.o}); Z.M = Z.M @ s.M; [setattr(Z, k, v) for k, v in s.o.items()]
    def __exit__(s, *a): Z.M = s.alt[0]; [setattr(Z, k, v) for k, v in s.alt[1].items()]
def insel(w, h, wellen=0): INSELN.append((w, h, wellen)); return len(INSELN) - 1
EINER = ('lampe_leuchtet', 'scheibe_glas', 'gitter', 'boden_beton', 'boden_asphalt', 'boden_zeichen')
def abschnitt(st, ab): return 'alle' if st in EINER else 'mitte' if ab == 'kran' or (ab == 'halle' and st in ('schrift', 'dinge')) else 'halle' if ab == 'mitte' and st == 'holz' else ab
def gib(stoff, P, uv, farbe=None, N=None, L=None, ins=-1):
    """P [n,k,3] Ecken gegen den Uhrzeiger, uv [n,k,2], L [n,k,2] in der Insel."""
    P = np.asarray(P, 'f8'); n, k = P.shape[:2]
    if N is None: q = np.cross(P[:, 1] - P[:, 0], P[:, -1] - P[:, 0]); q /= np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-9); N = np.repeat(q[:, None], k, 1)
    f = np.broadcast_to(np.asarray(farbe if farbe is not None else Z.ton, 'f8'), (n, k, 3)) if np.ndim(farbe) != 2 else np.repeat(np.asarray(farbe)[:, None], k, 1)
    P = P @ Z.M[:3, :3].T + Z.M[:3, 3]; N = np.asarray(N) @ Z.M[:3, :3].T
    STUECKE.append((stoff, 'fern' if stoff.endswith('_fern') else abschnitt(stoff, Z.ab), P, N, np.asarray(uv, 'f8'), f, np.zeros((n, k, 2)) if L is None else np.asarray(L, 'f8'), np.broadcast_to(np.asarray(ins), (n,))))
def v3(*a): return np.array(a, 'f8')
VOLL = np.array([[0, 1], [1, 1], [1, 0], [0, 0]], 'f8')
def platte(stoff, O, U, V, farbe=None, uv=None, dichte=None, versatz=None, L=None, ins=None):
    """Rechteck ab O (unten links von außen), U nach rechts, V nach oben."""
    O, U, V = v3(*O), v3(*U), v3(*V); w, h = np.linalg.norm(U), np.linalg.norm(V)
    if uv is None:
        m = STOFF[stoff]['m'] or 1; a, b = versatz if versatz else (W.random(), W.random()); uv = VOLL * [w / m, h / m] + [a, b]
    elif len(uv) == 4 and np.ndim(uv) == 1: uv = np.array([[uv[0], uv[3]], [uv[2], uv[3]], [uv[2], uv[1]], [uv[0], uv[1]]])
    if ins is None and Z.licht and not stoff.endswith('_fern'): d = dichte or Z.dichte; ins = insel(w * d, h * d); L = VOLL
    gib(stoff, [[O, O + U, O + U + V, O + V]], [uv], farbe, L=None if L is None else [L], ins=-1 if ins is None else ins); return ins
def kasten(stoff, a, b, farbe=None, ohne='', uv=None, dichte=None):
    """Quader von a nach b; ohne: weggelassene Seiten aus o u n s w e (oben, unten, -z, +z, -x, +x)."""
    (x0, y0, z0), (x1, y1, z1) = a, b; X, Y, T = x1 - x0, y1 - y0, z1 - z0
    for s, O, U, V in (('s', (x0, y0, z1), (X, 0, 0), (0, Y, 0)), ('n', (x1, y0, z0), (-X, 0, 0), (0, Y, 0)), ('e', (x1, y0, z1), (0, 0, -T), (0, Y, 0)), ('w', (x0, y0, z0), (0, 0, T), (0, Y, 0)),
                       ('o', (x0, y1, z1), (X, 0, 0), (0, 0, -T)), ('u', (x0, y0, z0), (X, 0, 0), (0, 0, T))):
        if s not in ohne: platte(stoff, O, U, V, farbe, uv, dichte)
def achsen(r):
    r = r / np.linalg.norm(r); q = v3(0, 1, 0) if abs(r[1]) < .9 else v3(1, 0, 0); a = np.cross(q, r); a /= np.linalg.norm(a); return a, np.cross(r, a)
def rohr(stoff, a, b, r, n=8, farbe=None, r2=None, deckel=False, dichte=None):
    a, b = v3(*a), v3(*b); r2 = r if r2 is None else r2; X, Y = achsen(b - a); l = np.linalg.norm(b - a); w = np.arange(n + 1) * math.tau / n; k = np.cos(w)[:, None] * X + np.sin(w)[:, None] * Y
    A, B = a + k * r, b + k * r2; m = STOFF[stoff]['m'] or 1; d = dichte or Z.dichte; ins = insel(max(n * 1.0, math.tau * r * d), l * d) if Z.licht and not stoff.endswith('_fern') else -1
    u = np.arange(n + 1) / n; q = math.tau * max(r, r2) / m
    gib(stoff, [[A[i], A[i + 1], B[i + 1], B[i]] for i in range(n)], [[(u[i] * q, l / m), (u[i + 1] * q, l / m), (u[i + 1] * q, 0), (u[i] * q, 0)] for i in range(n)], farbe,
        [[k[i], k[i + 1], k[i + 1], k[i]] for i in range(n)], [[(u[i], 1), (u[i + 1], 1), (u[i + 1], 0), (u[i], 0)] for i in range(n)], ins)
    if deckel:
        ins = insel(2 * r2 * d, 2 * r2 * d) if ins >= 0 else -1; e = np.stack([np.cos(w), np.sin(w)], 1) * .5 + .5
        gib(stoff, [[b, B[i], B[i + 1]] for i in range(n)], [[(0, 0), k2 * r2 / m, k3 * r2 / m] for k2, k3 in zip(e[:-1], e[1:])], farbe, None, [[(.5, .5), e[i], e[i + 1]] for i in range(n)], ins)
def balken(stoff, a, b, d, farbe=None, h=None, enden=False):
    """Vierkant zwischen zwei Punkten, d breit, h hoch."""
    a, b = v3(*a), v3(*b); r = b - a; l = np.linalg.norm(r); r /= l; q = np.cross(v3(0, 1, 0), r) if abs(r[1]) < .99 else v3(1, 0, 0); q /= np.linalg.norm(q); o = np.cross(r, q); h = h or d; q = q * d / 2; o = o * h / 2
    for u, v in ((q, o), (-o, q), (-q, -o), (o, -q)): platte(stoff, a + v + u, u * -2, b - a, farbe)      # Seiten nach außen
    if enden: platte(stoff, b - q - o, 2 * q, 2 * o, farbe); platte(stoff, a + q - o, -2 * q, 2 * o, farbe)
WELLE = np.array([[0, 0], [.27, 0], [.5, 1], [.77, 1]])
def welle(stoff, O, U, V, n, tiefe, uvf, farbe=None, h=10., ins=None, von=0, bis=None, unten=0., oben=1., vor=0., licht=3):
    """Trapezblech: n Wellen entlang U, Rippen entlang V, Täler um `tiefe` nach innen. uvf(s, v) liefert Textur-uv zu Anteilen 0…1."""
    O, U, V = v3(*O), v3(*U), v3(*V); N = np.cross(U, V); N /= np.linalg.norm(N); bis = n if bis is None else bis
    s, t, l = [], [], []
    for i in range(von, bis): s += list((i + WELLE[:, 0]) / n); t += list(WELLE[:, 1]); l += [(i + j / 4) / n for j in range(4)]
    s.append(bis / n); t.append(0); l.append(bis / n); s, t, l = map(np.array, (s, t, l))
    if ins is None and Z.licht and not stoff.endswith('_fern'): ins = insel(n * 4 * licht, np.linalg.norm(V) * h, n * 4)
    A = O + s[:, None] * U - (t * tiefe)[:, None] * N + vor * N; a, b = A + unten * V, A + oben * V; i, j = np.arange(len(s) - 1), np.arange(1, len(s))
    uu = np.array([uvf(x, unten) for x in s]), np.array([uvf(x, oben) for x in s])
    r = 1 - .2 * t; c = np.asarray(farbe if farbe is not None else Z.ton, 'f8'); gib(stoff, np.stack([a[i], a[j], b[j], b[i]], 1), np.stack([uu[0][i], uu[0][j], uu[1][j], uu[1][i]], 1), c * np.stack([r[i], r[j], r[j], r[i]], 1)[..., None] if stoff != 'schrift' else c,
        L=np.stack([np.stack([l[i], 0 * i + 1 - unten], 1), np.stack([l[j], 0 * i + 1 - unten], 1), np.stack([l[j], 0 * i + 1 - oben], 1), np.stack([l[i], 0 * i + 1 - oben], 1)], 1), ins=-1 if ins is None else ins)
    return ins
def schild(name, O, U, V, stoff='schrift', farbe=(1, 1, 1), ins=None, L=None, dichte=6):
    z = ZEICHEN[name]; platte(stoff, O, U, V, farbe, (z[0], z[1], z[2], z[3]), dichte=dichte, ins=ins, L=L)

# ---------------------------------------------------------------- Container
def cuv(f, u, v):
    """Feld im Containeratlas: u, v 0…1 (v von unten)."""
    i = FNR[f]; return ((i % 2) + .006 + .988 * min(1, max(0, u))) / 2, ((i // 2) + 1 - .012 - .976 * min(1, max(0, v))) / 4
def ctafel(f, O, U, V, u0=0, v0=0, u1=1, v1=1, farbe=None, dichte=None, stoff='container'): return platte(stoff, O, U, V, farbe, (*cuv(f, u0, v1), *cuv(f, u1, v0)), dichte)
def ckasten(f, a, b, farbe, ohne='', L=6.06, H=2.59, dichte=None):
    """Rahmenteil; uv nach Lage am Container, damit Rost und Schmutz durchlaufen."""
    (x0, y0, z0), (x1, y1, z1) = a, b; X, Y, T = x1 - x0, y1 - y0, z1 - z0; u = lambda x: (x + L / 2) / L; v = lambda y: y / H
    for s, O, U, V, u0, u1 in (('s', (x0, y0, z1), (X, 0, 0), (0, Y, 0), u(x0), u(x1)), ('n', (x1, y0, z0), (-X, 0, 0), (0, Y, 0), u(x1), u(x0)), ('e', (x1, y0, z1), (0, 0, -T), (0, Y, 0), .3, .3 + T / 6), ('w', (x0, y0, z0), (0, 0, T), (0, Y, 0), .5, .5 + T / 6),
                               ('o', (x0, y1, z1), (X, 0, 0), (0, 0, -T), u(x0), u(x1)), ('u', (x0, y0, z0), (X, 0, 0), (0, 0, T), u(x0), u(x1))):
        if s in ohne: continue
        ctafel(f, O, U, V, u0, v(y0) if s not in 'ou' else .4, u1, v(y1) if s not in 'ou' else .4 + T / 3, farbe, dichte)
STANGE, GUMMI, STAHLGRAU = farbe('#8b8d8c'), farbe('#17181a'), farbe('#5d6265')
def lang(f, L, B, y0, y1, vz, farbton, werbung=None, h=11., licht=3, nr=None):
    """Lange Seite mit Trapezblech, vz = +1 für +z."""
    n = max(4, round((L - .32) / .278)); m = n // 2 if L > 9 else n; ins = None
    def uvf(s, v): i = s * n; u = i / m if i <= m else (n - i) / (n - m); return cuv(f, u if L > 9 else s, (y0 + v * (y1 - y0)) / 2.59)
    a = L / 2 - .16; O, U = ((-a, y0, B / 2 - .014), (2 * a, 0, 0)) if vz > 0 else ((a, y0, -B / 2 + .014), (-2 * a, 0, 0)); V = (0, y1 - y0, 0)
    ins = welle('container', O, U, V, n, .036, uvf, farbton, h, licht=licht)
    def auf(name, mitte, hoehe, gr=1.):
        z = ZEICHEN[name]; w = 2 * a / n; k = max(1, round(z[4] * gr / w)); i0 = max(0, min(n - k, round(mitte * n - k / 2))); hh = z[5] * gr / (y1 - y0); v0 = (hoehe - y0) / (y1 - y0) - hh / 2
        welle('schrift', O, U, V, n, .036, lambda s, v: (z[0] + (z[2] - z[0]) * (s * n - i0) / k, z[3] + (z[1] - z[3]) * (v - v0) / hh), (1, 1, 1), h, ins, i0, i0 + k, v0, v0 + hh, .004)
    if werbung: auf(werbung, .5 if L < 9 else .36, 1.45, 1.12 if L > 9 else 1.0)
    if nr is not None: auf(f'nr{nr}', .93 if L > 9 else .86, 2.2); auf('gewicht', .955 if L > 9 else .9, 1.5) if not werbung or L > 9 else None
    return ins
def tuer(f, B, H, x, ton, nr):
    """Türseite bei +x."""
    ctafel(f, (x - .045, .13, B / 2 - .1), (0, 0, -B + .2), (0, H - .24, 0), .1, .05, .1 + B / 6.06, .95, ton)
    for z in (0, B / 2 - .12, -B / 2 + .12): platte('lack', (x - .043, .13, z + .014), (0, 0, -.028), (0, H - .24, 0), GUMMI, dichte=5)
    for z in (.24, .84):
        for s in (1, -1):
            c = z * s; rohr('lack', (x - .018, .07, c), (x - .018, H - .06, c), .017, 6, STANGE, dichte=8)
            for y in (.1, .62, 1.3, 1.95, H - .14): kasten('lack', (x - .045, y - .03, c - .05), (x - .003, y + .03, c + .05), STANGE if y in (.1, H - .14) else ton, 'uw', dichte=8)
            e = c - .42 * s if z > .5 else c + .4 * s; kasten('lack', (x - .03, 1.06 + .09 * (z > .5), min(c, e)), (x - .012, 1.09 + .09 * (z > .5), max(c, e)), STANGE, 'uw', dichte=8)
    for s in (1, -1):
        for y in (.4, .95, 1.6, 2.2): kasten('container', (x - .04, y - .07, s * (B / 2 - .1) - .06), (x - .002, y + .07, s * (B / 2 - .1) + .06), ton, 'uw', (*cuv(f, .2, .6), *cuv(f, .22, .5)), dichte=8)
    z = ZEICHEN[f'nr{nr}']; schild(f'nr{nr}', (x - .041, 2.06, -.18), (0, 0, -.88), (0, .245, 0)); schild('gewicht', (x - .041, 1.36, -.36), (0, 0, -.42), (0, .4, 0))
    if nr % 3 == 0: schild('gefahr', (x - .041, 1.5, .72), (0, 0, -.36), (0, .36, 0))
def container(k, stoss=0):
    L, H, B, f = k['b'], k['h'], k['t'], k['farbe']; rand = k.get('rand'); w = random.Random(k['id'] * 31 + 5); ton = tuple(min(1, .8 + .2 * w.random() + .04 * w.random()) for _ in range(3)); h = .86 + .14 * w.random(); ton = tuple(t * h for t in ton)
    oben = not any(j is not k and j['art'][:9] == 'container' and abs(j['x'] - k['x']) + abs(j['z'] - k['z']) < .1 and abs(j['y'] - k['y'] - H) < .1 for j in K)
    innen = 0
    if rand: c, s = math.cos(k['dreh']), math.sin(k['dreh']); innen = 1 if -(k['x'] * s if abs(k['x']) > 30 else (k['z'] - 0) * c) > 0 else -1
    nr = {'rot': 0, 'blau': 1, 'gruen': 2, 'orange': 3, 'weiss': 4, 'gelb': 5, 'grau': 1, 'rost': 0}[f]; name = {0: 'klabauter', 1: 'freihafen', 2: 'moin', 3: 'knurrhahn', 4: 'schietwetter', 5: 'backbord'}[nr]
    Z.dichte = 5 if rand else 9
    for vz in (1, -1):
        if rand and vz != innen: ctafel(f, (-vz * L / 2, 0, vz * (B / 2 - .02)), (vz * L, 0, 0), (0, H, 0), farbe=ton, dichte=1); continue
        lang(f, L, B, .16, H - .09, vz, ton, name if w.random() < (.62 if rand else .8) and f != 'rost' else None, (10 if k['y'] < 1 else 7) if rand else 12, 2 if rand and k['y'] > 3 else 3, nr)
        z0, z1 = sorted((vz * B / 2, vz * (B / 2 - .07))); o = 'us' if vz < 0 else 'un'
        ckasten(f, (-L / 2 + .16, .012, z0), (L / 2 - .16, .16, z1), ton, o + 'we', L); ckasten(f, (-L / 2 + .16, H - .09, z0), (L / 2 - .16, H - .008, z1), ton, ('s' if vz < 0 else 'n') + 'we', L)
    for sx in (1, -1):
        for vz in ((innen,) if rand else (1, -1)):
            x0, x1 = sorted((sx * (L / 2 - .006), sx * (L / 2 - .16))); z0, z1 = sorted((vz * (B / 2 - .006), vz * (B / 2 - .1))); ckasten(f, (x0, .16, z0), (x1, H - .1, z1), ton, 'uo', L)
            for y in (0, H - .118):
                x0, x1 = sorted((sx * L / 2, sx * (L / 2 - .178))); z0, z1 = sorted((vz * B / 2, vz * (B / 2 - .162))); ckasten(f, (x0, y, z0), (x1, y + .118, z1), tuple(t * .8 for t in ton), 'u' if y == 0 else '', L, dichte=10)
                O = (sx * (L / 2 - .089) - vz * .045, y + .03, vz * (B / 2 + .0015)); platte('lack', O, (vz * .09, 0, 0), (0, .058, 0), (.012, .012, .014), dichte=4)
                if not rand: platte('lack', (sx * (L / 2 + .0015), y + .03, vz * (B / 2 - .081) + sx * .035), (0, 0, -sx * .07), (0, .058, 0), (.012, .012, .014), dichte=4)
    if rand:
        for sx in (1, -1): ctafel(f, (sx * (L / 2 - .02), 0, sx * B / 2), (0, 0, -sx * B), (0, H, 0), .2, 0, .6, 1, ton, dichte=1)
    else:
        M = Z.M
        if (k['id'] + (k['x'] > 0)) % 2: Z.M = Z.M @ lage(dreh=math.pi)
        tuer(f, B, H, L / 2, ton, nr); a = B / 2 - .1; m = 8
        for y0, y1, u in ((.012, .13, 'u'), (H - .11, H - .008, '')): ckasten(f, (L / 2 - .08, y0, -B / 2 + .1), (L / 2 - .004, y1, B / 2 - .1), ton, u + 'wsn', L); ckasten(f, (-L / 2 + .004, y0, -B / 2 + .1), (-L / 2 + .08, y1, B / 2 - .1), ton, u + 'esn', L)
        welle('container', (-L / 2 + .014, .13, -a), (0, 0, 2 * a), (0, H - .24, 0), m, .036, lambda s, v: cuv(f, .3 + .4 * s, .05 + .9 * v), ton, 12)
        Z.M = M
    if k['y'] > 0: ctafel(f, (-L / 2, .014, -B / 2), (L, 0, 0), (0, 0, B), farbe=tuple(t * .4 for t in ton), dichte=1)
    if not oben: ctafel(f, (-L / 2, H - .01, B / 2), (L, 0, 0), (0, 0, -B), farbe=tuple(t * .4 for t in ton), dichte=1)
    if oben:
        n = max(4, round((L - .32) / .278)); a = L / 2 - .16
        if rand: ctafel(f, (-L / 2, H - .02, B / 2), (L, 0, 0), (0, 0, -B), farbe=ton, dichte=2)
        else: ctafel(f, (-L / 2, H - .03, B / 2), (.17, 0, 0), (0, 0, -B), .1, .3, .12, .7, ton); ctafel(f, (L / 2 - .17, H - .03, B / 2), (.17, 0, 0), (0, 0, -B), .1, .3, .12, .7, ton); welle('container', (-a, H - .012, B / 2 - .05), (2 * a, 0, 0), (0, 0, -B + .1), n, .02, lambda s, v: cuv(f, (s * 2) % 1 if s < 1 else 1, .15 + .7 * v), tuple(t * .9 for t in ton), 10)
def offenwand(k):
    L, H, B, f = k['b'], k['h'], k['t'], k['farbe']; ton = (.94, .92, .9); vz = -1 if k['teil'] == 'a' else 1; Z.dichte = 9
    lang(f, L, B, .16, H, vz, ton, 'freihafen' if f == 'blau' else 'klabauter', 12, nr=1 if f == 'blau' else 0); lang(f, L, B - .04, .02, H, -vz, tuple(t * .95 for t in ton), h=12)
    z0, z1 = sorted((vz * B / 2, vz * (B / 2 - .07))); ckasten(f, (-L / 2 + .16, .0, z0), (L / 2 - .16, .16, z1), ton, 'u' + ('s' if vz < 0 else 'n') + 'we', L)
    for sx in (1, -1): x0, x1 = sorted((sx * L / 2, sx * (L / 2 - .16))); ckasten(f, (x0, 0, -B / 2), (x1, H, B / 2), ton, 'uo', L)
def offendach(k):
    L, H, B, f = k['b'], k['h'], k['t'], k['farbe']; ton = (.94, .92, .9); n = 20; Z.dichte = 9
    ckasten(f, (-L / 2, 0, -B / 2), (L / 2, H, B / 2), ton, 'o', L); ctafel(f, (-L / 2, H, B / 2), (.17, 0, 0), (0, 0, -B), .1, .3, .12, .7, ton); ctafel(f, (L / 2 - .17, H, B / 2), (.17, 0, 0), (0, 0, -B), .1, .3, .12, .7, ton)
    welle('container', (-L / 2 + .17, H, B / 2), (L - .34, 0, 0), (0, 0, -B), n, .02, lambda s, v: cuv(f, s, .15 + .7 * v), ton, 10)
    y = -k['y']; platte('holz', (-L / 2 + .05, y + .018, B / 2 - .12), (L - .1, 0, 0), (0, 0, -B + .24), (.8, .74, .68), dichte=16)
    for sx in (1, -1): x0, x1 = sorted((sx * L / 2, sx * (L / 2 - .06))); kasten('lack', (x0, y, -B / 2 + .12), (x1, y + .022, B / 2 - .12), STAHLGRAU, 'u')

# ---------------------------------------------------------------- Hof
GELB, SCHWARZ, KRAN = farbe('#d9a019'), farbe('#1b1c1e'), farbe('#a64a32')
def keil(k, stoff, wange, ton, stufen=0):
    """Rampe oder Treppe: steigt entlang +x, geschlossen bis zum Boden."""
    L, H, B = k['b'], k['h'], k['t']; a, s = L / 2, B / 2; Z.dichte = 16
    if stufen:
        t, h = L / stufen, H / stufen
        for i in range(stufen):
            x = -a + i * t; platte(stoff, (x, i * h, -s), (0, 0, B), (0, h, 0), ton, dichte=10); platte(stoff, (x, (i + 1) * h, s), (t, 0, 0), (0, 0, -B), ton, dichte=10); platte('lack', (x - .004, (i + 1) * h - .035, -s), (0, 0, B), (0, .036, 0), GELB, dichte=5)
            for vz in (1, -1): O, U = ((x, 0, s), (t, 0, 0)) if vz > 0 else ((x + t, 0, -s), (-t, 0, 0)); platte(wange, O, U, (0, (i + 1) * h, 0), farbe('#465c60'), dichte=8)
        platte(wange, (a, 0, s), (0, 0, -B), (0, H, 0), farbe('#465c60'), dichte=6); return
    platte(stoff, (-a, 0, s), (L, H, 0), (0, 0, -B), ton)
    for vz in (1, -1):
        P = [(-a, 0, vz * s), (a, 0, vz * s), (a, H, vz * s)]; m = STOFF[wange]['m']; ins = insel(L * 10, H * 10); P = P if vz > 0 else [P[0], P[2], P[1]]
        gib(wange, [P], [[(p[0] / m, -p[1] / m) for p in P]], (.55, .57, .6), L=[[((p[0] + a) / L, 1 - p[1] / H) for p in P]], ins=ins)
        balken('lack', (-a + .06, .02, vz * (s - .03)), (a, H + .0, vz * (s - .03)), .06, GELB, .1)
        for x in np.arange(-a + 1, a, .9): hh = (x + a) / L * H - .06; kasten('lack', (x - .03, 0, min(vz * s, vz * (s + .02))), (x + .03, hh, max(vz * s, vz * (s + .02))), (.5, .52, .55), 'uo', dichte=5)
def steg(k):
    B, H, T = k['b'] / 2, k['h'], k['t'] / 2; Z.dichte = 12; platte('stahl', (-B, H, T), (2 * B, 0, 0), (0, 0, -2 * T), (.85, .85, .85), dichte=16); platte('stahl', (-B, .03, -T), (2 * B, 0, 0), (0, 0, 2 * T), (.5, .5, .5))
    for s in (1, -1): x0, x1 = sorted((s * B, s * (B - .05))); kasten('lack', (x0, -.05, -T), (x1, H + .015, T), GELB, '')
def barriere(k, lang_x=True):
    L, H, B = max(k['b'], k['t']), k['h'], min(k['b'], k['t']); Z.dichte = 16
    p = [(B / 2, 0), (B / 2, .08), (B / 2 - .13, .3), (.09, H), (-.09, H), (-B / 2 + .13, .3), (-B / 2, .08), (-B / 2, 0)]; w = random.Random(k['id']); ton = [.8 + .2 * w.random()] * 3; g = np.cumsum([0] + [math.dist(p[i], p[i + 1]) for i in range(7)]); ins = insel(L * 16, g[-1] * 16); o = w.random() * 5
    with ort(dreh=0 if k['b'] > k['t'] else math.pi / 2):
        for i in range(7):
            (z0, y0), (z1, y1) = p[i], p[i + 1]; ro = farbe('#a8402c') if i in (2, 4) and k['id'] % 3 else ton
            m = 4 if i in (2, 4) else 1
            for j in range(m):
                a, b = -L / 2 + L * j / m, -L / 2 + L * (j + 1) / m; f = ton if j % 2 else ro
                gib('beton', [[(a, y0, z0), (b, y0, z0), (b, y1, z1), (a, y1, z1)]], [[((a + o) / 2.6, -g[i] / 2.6), ((b + o) / 2.6, -g[i] / 2.6), ((b + o) / 2.6, -g[i + 1] / 2.6), ((a + o) / 2.6, -g[i + 1] / 2.6)]], f, L=[[(j / m, 1 - g[i] / g[-1]), ((j + 1) / m, 1 - g[i] / g[-1]), ((j + 1) / m, 1 - g[i + 1] / g[-1]), (j / m, 1 - g[i + 1] / g[-1])]], ins=ins)
        for s in (1, -1):
            ins = insel(B * 16, H * 16); l = lambda z, y: ((z * -s + B / 2) / B, 1 - y / H)
            for i in range(3): (z0, y0), (z1, y1) = p[i], p[i + 1]; q = [(z0 * s, y0), (-z0 * s, y0), (-z1 * s, y1), (z1 * s, y1)]; gib('beton', [[(s * L / 2, y, z) for z, y in q]], [[(z / 2.6, -y / 2.6) for z, y in q]], ton, L=[[l(z, y) for z, y in q]], ins=ins)
def kiste(k):
    """Holzkiste mit Rahmen und Schrägen."""
    X, H, T = k['b'] / 2, k['h'], k['t'] / 2; Z.dichte = 14; w = random.Random(k['id'] * 7); h = .7 + .3 * w.random(); ton, r = (h, h * .93, h * .84), (h * .78, h * .7, h * .62); e = .022
    kasten('holz', (-X + e, .1, -T + e), (X - e, H - e, T - e), ton, 'u'); [kasten('holz', (x - .05, 0, -T), (x + .05, .1, T), r, 'o', dichte=8) for x in (-X + .05, 0, X - .05)]
    for s in (1, -1):
        for y in (.1, H - .1): kasten('holz', (-X, y, min(s * T, s * (T - e))), (X, y + .1, max(s * T, s * (T - e))), r, 'n' if s > 0 else 's', dichte=9); kasten('holz', (min(s * X, s * (X - e)), y, -T + e), (max(s * X, s * (X - e)), y + .1, T - e), r, ('w' if s > 0 else 'e') + 'ns', dichte=9)
        for x in (-X, X - .1): kasten('holz', (x, .2, min(s * T, s * (T - e))), (x + .1, H - .1, max(s * T, s * (T - e))), r, 'ou' + ('n' if s > 0 else 's'), dichte=9)
        for z in (-T + e, T - .1 - e): kasten('holz', (min(s * X, s * (X - e)), .2, z), (max(s * X, s * (X - e)), H - .1, z + .1), r, 'ou' + ('w' if s > 0 else 'e'), dichte=9)
def fass(k):
    r, H = k['b'] / 2, k['h']; w = random.Random(k['id']); ton = [farbe(c) for c in ('#2f5f86', '#8a3a24', '#3d6b4d', '#c0902a')][w.randrange(4)]; Z.dichte = 14; y = [0, .02, .03, .3, .32, .34, .58, .6, .62, .87, .88, H]; R = [r, r, r - .012, r - .012, r, r - .012, r - .012, r, r - .012, r - .012, r, r]
    for i in range(len(y) - 1): rohr('lack', (0, y[i], 0), (0, y[i + 1], 0), R[i], 14, ton if i not in (3, 4, 6, 7) else tuple(t * .8 for t in ton), R[i + 1])
    rohr('lack', (0, H - .03, 0), (0, H - .02, 0), r - .02, 14, tuple(t * .7 for t in ton), deckel=True); rohr('lack', (.18, H - .02, 0), (.18, H - .003, 0), .035, 6, STANGE, deckel=True)
def poller(k):
    for a, b, r0, r1 in ((0, .05, .275, .275), (.05, .1, .2, .17), (.1, .4, .17, .15), (.4, .47, .15, .27), (.47, .56, .27, .26), (.56, .6, .26, .16)): rohr('lack', (0, a, 0), (0, b, 0), r0, 14, GELB if .1 <= a < .4 else SCHWARZ, r1, deckel=b == .6, dichte=14)
def reifen(k, n=3):
    R, h = k['b'] / 2, k['h'] / n; Z.dichte = 14
    for i in range(n):
        with ort((i % 2) * .03 - .015, i * h, 0):
            for y0, y1, a, b in ((0, .04, R - .08, R - .03), (.04, h - .04, R - .03, R - .03), (h - .04, h, R - .03, R - .08)): rohr('lack', (0, y0, 0), (0, y1, 0), a, 18, (.03, .03, .032), b)
            for y0, y1, a, b in ((h, h - .03, R - .08, R - .3), (h - .03, .03, R - .3, R - .3)): rohr('lack', (0, y0, 0), (0, y1, 0), a, 18, (.024, .024, .026), b)
            if i == n - 1: rohr('lack', (0, h - .05, 0), (0, h - .045, 0), R - .3, 18, (.01, .01, .01), deckel=True)
def klotz(k, ton=None): kasten('lack', (-k['b'] / 2, 0, -k['t'] / 2), (k['b'] / 2, k['h'], k['t'] / 2), ton or farbe('#6b7a80'), 'u')
def bordstein(k):
    X, H, T = k['b'] / 2, k['h'], k['t'] / 2; n = 33; Z.dichte = 12
    for ab, x0, x1 in (('west', -X, -11), ('mitte', -11, 11), ('ost', 11, X)):
        Z.ab = ab; m = round((x1 - x0) / 2); d = (x1 - x0) / m
        for i in range(m): f = farbe('#c9962a') if i % 2 else (.95, .95, .95); a = x0 + i * d; platte('beton', (a, 0, T), (d, 0, 0), (0, H, 0), f, versatz=(a / 2.6, 0)); platte('beton', (a, H, T), (d, 0, 0), (0, 0, -2 * T), f, versatz=(a / 2.6, .2)); platte('beton', (a + d, 0, -T), (-d, 0, 0), (0, H, 0), f, dichte=3)

# ---------------------------------------------------------------- Halle
def loecher(xs, ys, frei):
    """Rasterfelder ohne Fenster: liefert (x0, x1, y0, y1)."""
    for i in range(len(xs) - 1):
        for j in range(len(ys) - 1):
            mx, my = (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2
            if not any(a < mx < b and c < my < d for a, b, c, d in frei): yield xs[i], xs[i + 1], ys[j], ys[j + 1]
def hallenwand(k):
    """Unten Klinker, ab 4.2 m Wellblech mit Fensterband."""
    quer = k['t'] > k['b']; L, D, H, y = (k['t'], k['b'], k['h'], k['y']) if quer else (k['b'], k['t'], k['h'], k['y'])
    aussen = (1 if k['x'] > 0 else -1) if quer else (-1 if k['z'] < 15 else 1)      # Vorzeichen der eigenen +z-Seite, die draußen liegt
    fenster, n = [], int(L // 1.9)
    if y + H > 5.9:
        for i in range(n): m = (i + .5) * L / n - L / 2; fenster.append((m - .72, m + .72, 4.55 - y, 5.65 - y))
    xs = sorted({-L / 2, L / 2, *(f[i] for f in fenster for i in (0, 1))}); ys = sorted({0, H, *([4.2 - y] if y < 4.1 else []), *([4.55 - y, 5.65 - y] if fenster else [])})
    with ort(dreh=math.pi / 2 if quer else 0):
        for vz in (1, -1):
            au = vz == aussen; ins = insel(L * (16 if au else 14), H * (16 if au else 14))
            for x0, x1, y0, y1 in loecher(xs, ys, fenster):
                a, b = (x0, x1) if vz > 0 else (x1, x0); st = 'klinker' if y0 + y < 4.1 else 'wellblech'; m = STOFF[st]['m']; f = ((.86, .84, .82) if au else (1, 1, 1)) if st == 'klinker' else (farbe('#6e8a86') if au else (.8, .8, .78))
                g = lambda x, yy: (vz * x / m, -(yy + y) / m); l = lambda x, yy: ((vz * x + L / 2) / L, 1 - yy / H)
                gib(st, [[(a, y0, vz * D / 2), (b, y0, vz * D / 2), (b, y1, vz * D / 2), (a, y1, vz * D / 2)]], [[g(a, y0), g(b, y0), g(b, y1), g(a, y1)]], f, L=[[l(a, y0), l(b, y0), l(b, y1), l(a, y1)]], ins=ins)
            z0, z1 = sorted((vz * D / 2, vz * (D / 2 + .04)))
            if y < 4.1: kasten('beton', (-L / 2, 4.2 - y - .12, z0), (L / 2, 4.2 - y + .06, z1), (.8, .8, .8), 'n' if vz > 0 else 's', dichte=8)
            if y < .1: kasten('beton', (-L / 2, 0, z0), (L / 2, .35, z1), (.6, .6, .6), 'u' + ('n' if vz > 0 else 's'), dichte=10)
        for s in (1, -1): platte('klinker' if y < 4 else 'wellblech', (s * L / 2, 0, s * D / 2), (0, 0, -s * D), (0, H, 0), (.86, .84, .82))
        if y > .1: platte('beton', (-L / 2, 0, -D / 2), (L, 0, 0), (0, 0, D), (.7, .7, .7))
        for a, b, c, d in fenster:
            for O, U, V in (((a, c, D / 2), (b - a, 0, 0), (0, 0, -D)), ((b, d, D / 2), (a - b, 0, 0), (0, 0, -D)), ((a, d, D / 2), (0, c - d, 0), (0, 0, -D)), ((b, c, D / 2), (0, d - c, 0), (0, 0, -D))): platte('lack', O, U, V, (.35, .37, .38), dichte=6)
            platte('scheibe_glas', (a, c, 0), (b - a, 0, 0), (0, d - c, 0), (1, 1, 1), (0, 0, 1, 1), dichte=4)
            for i in range(1, 3): x = a + (b - a) * i / 3; kasten('lack', (x - .02, c, -.03), (x + .02, d, .03), (.2, .22, .23), 'uo', dichte=6)
            kasten('lack', (a, (c + d) / 2 - .02, -.025), (b, (c + d) / 2 + .02, .025), (.2, .22, .23), 'we', dichte=6)
def halle():
    Z.ab = 'halle'; Z.dichte = 9; tg = farbe('#4f6a70')
    for x0, x1 in ((-10.85, 0), (0, 10.85)):                                       # Hallenboden
        ins = insel((x1 - x0) * 22, 11.7 * 22); HALLB.append((x0, x1, 10.15, 21.85, ins)); xs, zs = np.linspace(x0, x1, 5), np.linspace(10.15, 21.85, 5); r = random.Random(3)
        for i in range(4):
            for j in range(4): a, b, c, d = xs[i], xs[i + 1], zs[j], zs[j + 1]; gib('beton', [[(a, .004, d), (b, .004, d), (b, .004, c), (a, .004, c)]], [[(p / 2.6, q / 2.6) for p, q in ((a, d), (b, d), (b, c), (a, c))]], (.62, .61, .6), L=[[((p - x0) / (x1 - x0), (q - 10.15) / 11.7) for p, q in ((a, d), (b, d), (b, c), (a, c))]], ins=ins)
    for z in (10.4, 13.6, 16.6, 19.6, 21.6):                                         # Binder und Stützen
        for s in (1, -1): balken('lack', (s * 10.76, 0, z), (s * 10.76, 5.98, z), .16, tg)
        balken('lack', (-10.8, 5.9, z), (10.8, 5.9, z), .12, tg, .14); balken('lack', (-10.8, 5.12, z), (10.8, 5.12, z), .1, tg, .12); n = 12
        for i in range(n): a, b = -10.8 + 21.6 * i / n, -10.8 + 21.6 * (i + 1) / n; balken('lack', (a, 5.16 if i % 2 else 5.86, z), (b, 5.86 if i % 2 else 5.16, z), .06, tg)
    for x in (-9.2, -4.6, 0, 4.6, 9.2): balken('lack', (x, 5.95, 10.2), (x, 5.95, 21.8), .08, tg, .1)
    for s in (1, -1):                                                              # Tore, Laufschiene, Eckschutz
        platte('lack', (0, 0, 0), (0, 0, 0), (0, 0, 0)) if 0 else None
        for x in (2.42, 9.4):
            ins = insel(2.2 * 12, 4.25 * 12); a = s * x; ton = farbe('#3f6a72'); kasten('lack', (a - 1.12, .05, 9.74), (a + 1.12, 4.3, 9.83), tuple(t * .8 for t in ton), 'us', dichte=5)
            welle('lack', (a + 1.06, .1, 9.735), (-2.12, 0, 0), (0, 4.14, 0), 9, .03, lambda u, v: (u * 1.3 + s * .3 + x * .37, -v * 2.6), ton, 12)
            for y in (.05, 1.4, 2.8, 4.2): kasten('lack', (a - 1.12, y, 9.715), (a + 1.12, y + .1, 9.74), ton, 'sew', dichte=8)
            kasten('lack', (a - s * .95 - .02, 1.0, 9.68), (a - s * .95 + .02, 1.3, 9.71), SCHWARZ, 's')
        for x in (3.6, 8.0): d = .02 if x < 5 else -.02; x0, x1 = sorted((s * (x + d), s * (x - 5 * d))); kasten('lack', (x0, 0, 9.83), (x1, 4.2, 10.17), GELB, 'u', dichte=10)
        for z in (16.8, 19.4): d = .02 if z < 17 else -.02; z0, z1 = sorted((z + d, z - 5 * d)); kasten('lack', (s * 11 - .17, 0, z0), (s * 11 + .17, 2.7, z1), GELB, 'u', dichte=10)
    kasten('lack', (-11.1, 4.32, 9.68), (11.1, 4.42, 9.84), (.2, .22, .23), 's')
    schild('halle', (1.1, 4.75, 9.80), (-2.2, 0, 0), (0, 1.0, 0), dichte=14) if 0 else schild('halle', (1.1, 2.4, 9.838), (-2.2, 0, 0), (0, 1.0, 0), dichte=14)
    for s in (1, -1):                                                              # Markierung innen, Fallrohre, Wandleuchten, Kästen
        for a in ((3.4 * s, 10.6, 3.4 * s, 18.4), (8.2 * s, 10.6, 8.2 * s, 12.1), (3.4 * s, 18.4, 10.6 * s, 18.4 + .001)): linie('linie_g', *a, y=.011)
        zeichen('schraffur', 9.6 * s, 18.1, math.pi / 2, b=2.4, h=1.6, y=.011); zeichen('oel', 5.6 * s, 14.2, s, y=.011); zeichen('spur', 5.4 * s, 12.6, 1.5, 1.1, y=.011); Z.ab = 'halle'
        for x, z in ((11.0, 9.79), (11.21, 10.6), (11.21, 21.5)):
            rohr('lack', (s * x, .15, z), (s * x, 5.95, z), .055, 8, farbe('#59666a')); [rohr('lack', (s * x, y, z), (s * x, y + .06, z), .07, 8, farbe('#3d484b')) for y in (.5, 2.4, 4.6)]
        rohr('lack', (s * 11.24, 6.1, 9.7), (s * 11.24, 6.1, 22.2), .08, 8, farbe('#59666a'))
        for x, y, z, n in ((s * 5.8, 4.62, 9.84, (0, -1)), (s * 11.16, 3.05, 18.1, (s, 0))):               # Außenleuchten
            a, b = v3(x, y, z), v3(x + n[0] * .42, y + .12, z + n[1] * .42); balken('lack', a, b, .05, SCHWARZ); rohr('lack', b + [0, .08, 0], b - [0, .06, 0], .07, 10, farbe('#34505a'), .17); w = np.arange(11) * math.tau / 10; P = [b + v3(math.cos(-q) * .13, -.04, math.sin(-q) * .13) for q in w]; gib('lampe_leuchtet', [[b - [0, .04, 0], P[i + 1], P[i]] for i in range(10)], [[(0, 0)] * 3] * 10, (1, 1, 1)); LAMPEN.append((b[0], b[1] - .03, b[2], .4))
        kasten('lack', (s * 11.15 - .1, 1.0, 14.0), (s * 11.15 + .1, 2.1, 14.8), farbe('#7f8a8c')); kasten('lack', (s * 11.15 - .12, 1.1, 16.2), (s * 11.15 + .12, 1.75, 16.6), farbe('#a3271f'))
        schild('vorsicht', (s * 11.262, 1.35, 14.4 + s * .25), (0, 0, -s * .5), (0, .45, 0), dichte=10); schild('halle', (s * 11.153, 3.05, 15.2 + s * 1.1), (0, 0, -s * 2.2), (0, 1.0, 0), dichte=10)
    for x in (-3.4, 0, 3.4):
        for z in (13.4, 18.0): lampe(x * 1.0, 4.7, z)
def lampe(x, y, z):
    rohr('lack', (x, 5.2, z), (x, y + .32, z), .012, 4, SCHWARZ, dichte=4); rohr('lack', (x, y + .3, z), (x, y + .12, z), .06, 10, farbe('#34505a'), .12); rohr('lack', (x, y + .12, z), (x, y, z), .12, 14, farbe('#34505a'), .27)
    w = np.arange(13) * math.tau / 12; P = [(x + math.cos(-a) * .2, y + .03, z + math.sin(-a) * .2) for a in w]; gib('lampe_leuchtet', [[(x, y + .03, z), P[i + 1], P[i]] for i in range(12)], [[(0, 0)] * 3] * 12, (1, 1, 1)); LAMPEN.append((x, y, z, 1.))
LAMPEN, OFFEN = [], [1.]
def dach(k):
    X, H, T = k['b'] / 2, k['h'], k['t'] / 2; Z.ab = 'halle'; Z.dichte = 8
    platte('wellblech', (-X, H, T), (2 * X, 0, 0), (0, 0, -2 * T), (.42, .43, .45), dichte=5); platte('wellblech', (-X, 0, -T), (2 * X, 0, 0), (0, 0, 2 * T), (.75, .75, .74), dichte=10); kasten('lack', (-X, 0, -T), (X, H, T), (.25, .28, .3), 'ou', dichte=5)
def oberlicht(k):
    X, H, T = k['b'] / 2, k['h'], k['t'] / 2; Z.ab = 'halle'; platte('scheibe_glas', (-X, H / 2, T), (2 * X, 0, 0), (0, 0, -2 * T), (1, 1, 1), (0, 0, 1, 1), dichte=4)
    for i in range(9): z = -T + 2 * T * i / 8; kasten('lack', (-X, -.02, z - .035), (X, .1, z + .035), (.22, .25, .27), 'we')
    kasten('lack', (-.03, -.02, -T), (.03, .09, T), (.22, .25, .27))
def podest(k):
    X, H, T = k['b'] / 2, k['h'], k['t'] / 2; Z.ab = 'halle'; Z.dichte = 14; platte('stahl', (-X, H, T), (2 * X, 0, 0), (0, 0, -2 * T), (.85, .85, .85)); platte('stahl', (-X, .04, -T), (2 * X, 0, 0), (0, 0, 2 * T), (.5, .5, .5), dichte=8); kasten('lack', (-X, 0, T - .06), (X, H, T), GELB, 'ou')
    for x in np.linspace(-X + .3, X - .3, 6): balken('lack', (x, .02, T - .1), (x, -1.2, -T + .5), .07, farbe('#4f6a70')); balken('lack', (x, .02, T - .1), (x, .02, -T + .4), .07, farbe('#4f6a70'))
def regal(k):
    X, H, T = k['b'] / 2, k['h'], k['t'] / 2; Z.ab = 'halle'; Z.dichte = 14; r = random.Random(k['id']); blau = farbe('#2f5b86')
    for x in (-X + .04, X - .04):
        for z in (-T + .04, 0, T - .04): kasten('lack', (x - .04, 0, z - .04), (x + .04, H, z + .04), blau, 'u', dichte=8)
        for y in (.12, .92, 1.72): kasten('lack', (x - .025, y, -T), (x + .025, y + .1, T), farbe('#c26a22'), dichte=8)
    for i, y in enumerate((.22, 1.02, 1.82)):
        kasten('holz', (-X + .07, y - .03, -T), (X - .07, y, T), (.8, .75, .7), 'we'); z = -T + .1; hm = (.68, .68, H - 1.84)[i]
        while z < T - .35:
            d = min(T - .08 - z, .5 + r.random() * .55); h = hm * (.8 + .2 * r.random()) if i < 2 else hm; c = r.random(); st, f = ('holz', (.95, .8, .6)) if c < .5 else ('lack', [farbe('#a58560'), farbe('#4c6b57'), farbe('#8c8f92')][r.randrange(3)])
            kasten(st, (-X + .09, y, z), (X - .09, y + h, z + d - .06), f, 'u'); z += d

# ---------------------------------------------------------------- Boden
def boden():
    r = np.random.default_rng(2); n = rauschen(80, 80, 6, 77, 4)
    def ton(x, z): i, j = int((x + 34) / 68 * 79), int((z + 22) / 46 * 79); g = .62 + .62 * n[min(79, max(0, j)), min(79, max(0, i))]; return (g, g * .995, g * .985)
    def feldboden(st, ab, x0, x1, z0, z1):
        Z.ab = ab; d = 21.5; ins = insel((x1 - x0) * d, (z1 - z0) * d); m = STOFF[st]['m']; xs, zs = np.linspace(x0, x1, max(2, round((x1 - x0) / 2.2)) + 1), np.linspace(z0, z1, max(2, round((z1 - z0) / 2.2)) + 1); P, U, C, L = [], [], [], []
        for a, b in zip(xs[:-1], xs[1:]):
            for c, e in zip(zs[:-1], zs[1:]): q = ((a, e), (b, e), (b, c), (a, c)); P.append([(x, 0, z) for x, z in q]); U.append([(x / m, z / m) for x, z in q]); C.append([ton(x, z) for x, z in q]); L.append([((x - x0) / (x1 - x0), (z - z0) / (z1 - z0)) for x, z in q])
        BODEN.append((x0, x1, z0, z1, ins)); STUECKE.append((st, 'alle', np.array(P, 'f8'), np.tile(v3(0, 1, 0), (len(P), 4, 1)), np.array(U), np.array(C), np.array(L), np.full(len(P), ins)))
    G = -5.6
    for ab, x0, x1 in (('west', -32.15, -11.), ('mitte', -11., 11.), ('ost', 11., 32.15)): feldboden('boden_beton', ab, x0, x1, -20.4, G); feldboden('boden_asphalt', ab, x0, x1, G, 10. if ab == 'mitte' else 22.1)
    for z in (-18, -7):                                                              # Kranschienen
        for ab, x0, x1 in (('west', -32.1, -11), ('mitte', -11, 11), ('ost', 11, 32.1)): Z.ab = ab; kasten('lack', (x0, 0, z - .16), (x1, .006, z + .16), (.06, .058, .055), 'uwe', dichte=6); kasten('lack', (x0, 0, z - .035), (x1, .018, z + .035), farbe('#8d8780'), 'uwe', dichte=8)
BODEN, HALLB = [], []
def zeichen(name, x, z, dreh=0, gr=1., b=None, h=None, farbe=(1, 1, 1), y=.006):
    """Bodenmarkierung, nutzt die Lichtkarte des Bodens mit."""
    q = ZEICHEN[name]; w, t = (b or q[4] * gr) / 2, (h or q[5] * gr) / 2; c, s = math.cos(dreh), math.sin(dreh); e = [(x + a * c + d * s, z - a * s + d * c) for a, d in ((-w, t), (w, t), (w, -t), (-w, -t))]
    x0, x1, z0, z1, ins = next((f for f in HALLB + BODEN if f[0] - .01 <= x <= f[1] + .01 and f[2] - .01 <= z <= f[3] + .01), BODEN[0]); Z.ab = 'west' if x < -11 else 'ost' if x > 11 else 'mitte'
    gib('boden_zeichen', [[(a, y, d) for a, d in e]], [[(q[0], q[3]), (q[2], q[3]), (q[2], q[1]), (q[0], q[1])]], farbe, L=[[((a - x0) / (x1 - x0), (d - z0) / (z1 - z0)) for a, d in e]], ins=ins)
def linie(art, x0, z0, x1, z1, b=.14, **o):
    l = math.dist((x0, z0), (x1, z1)); n = max(1, round(l / 4)); w = math.atan2(-(z1 - z0), x1 - x0)
    for i in range(n): m = (i + .5) / n; zeichen(art, x0 + (x1 - x0) * m, z0 + (z1 - z0) * m, w + math.pi * (i % 2), b=l / n, h=b * 40 / 28, **o)
def markierungen():
    R = math.pi / 2
    for z in (-20.4 + 4.95, -20.4 + 9.9): [zeichen('fuge', x, z, 0) for x in np.arange(-29.9, 31, 5) if abs(abs(x) - 11) > 2.4]
    for x in range(-30, 31, 5): [zeichen('fuge', x + .4, z, R, b=4.93) for z in (-17.9, -12.95, -8.0)]
    for s in (1, -1):
        linie('linie_g', 32 * s, -5.6, 11 * s, -5.6); linie('linie_g', 11 * s, -5.6, 0, -5.6)
        for x in (20.4, 23.6): linie('linie_w', x * s, -16.4, x * s, -5.7)
        linie('linie_w', 12.6 * s, 3.4, 25.3 * s, 3.4); linie('linie_w', 12.6 * s, 6.6, 25.3 * s, 6.6)
        for x in (15.8, 18.8): linie('linie_w', x * s, 11.2, x * s, 18)
        linie('linie_w', 31.2 * s, 11, 25.4 * s, 11); linie('linie_w', 25.4 * s, 11, 25.4 * s, 17.4)
        zeichen('schraffur', 5.8 * s, 8.4, 0, b=4.4, h=2.2); zeichen('schraffur', 12.3 * s, 18.1, R, b=2.6, h=1.7); zeichen('pfeil', 9.5 * s, 4.6, math.pi if s > 0 else math.pi); zeichen('pfeil', 28.5 * s, -1.6, 0)
        zeichen('A1' if s < 0 else 'B2', 25.4 * s, -10, R * s); zeichen('C3' if s < 0 else 'D4', 19 * s, 8.4, 0); zeichen('halt', 5.8 * s, 6.2, 0); zeichen('gully', 9.2 * s, -1.9, .4); zeichen('schacht', 28.8 * s, 9.6, 0); zeichen('gully', 18.4 * s, -5.0, 1); zeichen('rost', 24.4 * s, 8.9, R); zeichen('rost', 11.8 * s, 7.6, 0)
        for x, z, d, g in ((27, -5, .3, 1.3), (12, 1.5, 1.2, 1), (21.5, 9.5, .1, 1.2), (6, -12, .2, 1.4), (3, 7.2, 1.45, 1), (8.5, 6.5, .6, 1.2)): zeichen('spur', x * s, z, d * s, g)
        for x, z in ((24.8, 1.6), (9, -15), (21, 17.5), (28, -9)): zeichen('oel', x * s, z, x, .9)
    linie('linie_w', -10.5, .0, -6, .0); linie('linie_w', 6.5, .0, 10.5, .0); zeichen('oel', -4.4, -2, 1, 1.2); zeichen('oel', 3, 2.2, 2); zeichen('schacht', 0, -10.2, 0); zeichen('rost', -1.6, 3, 0)

# ---------------------------------------------------------------- Kran
def kran(fern=False, ton=KRAN, oben=False, last=True):
    """Containerbrücke über den vier Beinen x ±10, z -18/-7. Ausleger nach -z."""
    st = 'lack_fern' if fern else 'lack'; gi = 'lack_fern' if fern else 'gitter'; D = tuple(t * .8 for t in ton); hell = (.8, .78, .74)
    b = lambda p, q, d, f=ton, h=None: balken(st, p, q, d, f, h, True)
    for x in (-10, 10):
        for z in (-18, -7):
            if fern: b((x, 0, z), (x, 14, z), 1.2)
            else:
                kasten(st, (x - .6, .95, z - .6), (x + .6, 14, z + .6), ton, 'uo', dichte=9); kasten(st, (x - .6, .62, z - .45), (x + .6, .95, z + .45), D, dichte=9)
                for a in (-.32, .32): rohr(st, (x + a, .29, z - .2), (x + a, .29, z + .2), .28, 14, (.05, .05, .055), deckel=True); rohr(st, (x + a, .29, z + .2), (x + a, .29, z - .2), .28, 14, (.05, .05, .055), deckel=True)
                for c in (-.6, .3): kasten(st, (x - .6, .12, z + c), (x + .6, .95, z + c + .3), GELB, 'u', dichte=10)
                for y in (3.4, 6.2, 9, 11.8):
                    for vz in (1, -1): z0, z1 = sorted((z + vz * .6, z + vz * .612)); kasten(st, (x - .6, y, z0), (x + .6, y + .1, z1), D, 'n' if vz > 0 else 's', dichte=5)
                for a, c in ((-.6, -.6), (.6, -.6), (-.6, .6), (.6, .6)): kasten(st, (x + a - .012, 1.3, z + c - .012), (x + a + .012, 13.9, z + c + .012), D, 'uo', dichte=4) if 0 else None
                for vz in (1, -1): z0, z1 = sorted((z + vz * .6, z + vz * .609)); kasten(st, (x - .3, 2.0, z0), (x + .3, 2.9, z1), D, 'n' if vz > 0 else 's', dichte=6); schild('kran', (x - vz * .52, 4.2, z + vz * .604), (vz * 1.04, 0, 0), (0, .47, 0), dichte=8); schild('last', (x - vz * .5, 3.75, z + vz * .604), (vz * 1.0, 0, 0), (0, .29, 0), dichte=8)
                schild('streif', (x - .6, 1.0, z + .605), (1.2, 0, 0), (0, .3, 0)); schild('streif', (x + .6, 1.0, z - .605), (-1.2, 0, 0), (0, .3, 0))
                for s in (1, -1): schild('streif', (x + s * .605, 1.0, z + s * .6), (0, 0, -s * 1.2), (0, .3, 0))
        b((x, 14.6, -18.9), (x, 14.6, -6.1), 1.1, ton, 1.5); b((x, 8.0, -17.4), (x, 14, -12.5), .4); b((x, 8.0, -7.6), (x, 14, -12.5), .4)
        for z in (-18, -7): b((x, 15.3, z), (x * .62, 22.5 if z < -10 else 21, z), .9)
    for z in (-18, -7): b((-10.6, 14.6, z), (10.6, 14.6, z), 1., ton, 1.6); b((-6.6, 22 if z < -10 else 20.7, z), (6.6, 22 if z < -10 else 20.7, z), .8, ton, 1.2)
    k = -46; w = math.radians(72) if oben else 0; e = lambda z, y: (y, z) if z > -20 or not oben else (19.6 + math.sin(w) * (-20 - z) + (y - 19.6) * math.cos(w), -20 - math.cos(w) * (-20 - z) + 0)
    for x in (-2.1, 2.1):                                                           # Ausleger, Doppelträger
        b((x, 19.6, 11), (x, 19.6, -20), .8, ton, 1.5); y, z = e(k, 19.6); b((x, 19.6, -20), (x, y, z), .7, ton, 1.4); y2, z2 = e(k - 3, 19.6); b((x, y, z), (x, y2, z2), .7, hell, 1.2)
        for zz, yy in ((-32, 20.3), (-44, 20.3)): y, z = e(zz, yy); b((x * .8, 32, -17.5), (x, y, z), .16, D)
        b((x * .8, 32, -17.5), (x, 20.4, 9), .16, D); b((x, 20.2, -20), (x * .8, 32.4, -17.5), .55); b((x, 20.2, -7), (x * .8, 32.4, -17.5), .4)
    b((-2.2, 32.4, -17.5), (2.2, 32.4, -17.5), .8)
    for z in (10.6, 2, -20): b((-2.1, 19.6, z), (2.1, 19.6, z), .5, ton, 1.0)
    if not oben:
        for z in (-28, -36, -45.5): b((-2.1, 19.6, z), (2.1, 19.6, z), .4, ton, .8)
    kasten(st, (-2.4, 20.4, -4.5), (2.4, 23.4, 4), hell); kasten(st, (-2.6, 23.4, -4.8), (2.6, 23.6, 4.3), D)
    if fern: return
    for s in (1, -1): schild('kran', (s * 2.41, 20.9, s * 1.8 - .25), (0, 0, -s * 3.6), (0, 1.63, 0), farbe=(.1, .13, .16)); schild('freihafen', (s * 2.46 + s * .06, 19.25, -26 + s * 2.6), (0, 0, -s * 5.2), (0, .9, 0)) if 0 else None
    schild('freihafen', (4.2, 13.95, -18.52), (-8.4, 0, 0), (0, 1.35, 0)); schild('freihafen', (-4.2, 13.95, -6.48), (8.4, 0, 0), (0, 1.35, 0)); schild('last', (6.2, 14.3, -6.48), (2.4, 0, 0), (0, .69, 0))
    def gel(a, c, hh=1.05):                                                          # Geländerstreifen
        a, c = v3(*a), v3(*c); l = np.linalg.norm(c - a) / 1.5; n = max(1, round(l / 3))
        for i in range(n): p, q = a + (c - a) * i / n, a + (c - a) * (i + 1) / n; platte(gi, p, q - p, (0, hh, 0), tuple(t * .9 for t in GELB), np.array([[.002, 1], [.373, 1], [.373, 0], [.002, 0]]) , dichte=3)
    for x in (-3.1, 3.1):
        x0, x1 = sorted((x, x * .82)); kasten(st, (x0, 18.95, -46), (x1, 19.02, 11), STAHLGRAU, 'we', dichte=2)
        for i in range(38): z = 11 - 1.5 * i; gel((x, 19.02, z), (x, 19.02, z - 1.5))
    for x in (-10.7, 10.7):
        for i in range(8): gel((x, 15.35, -18.6 + i * 1.6), (x, 15.35, -17 + i * 1.6))
    for i in range(14): y = 1.2 + i * .95; platte(gi, (-10.25, y, -6.3), (.5, 0, 0), (0, .95, 0), (.8, .8, .78), np.array([[.9, 1], [1, 1], [1, 0], [.9, 0]]), dichte=3)
    zk = -13                                                                          # Laufkatze, Kabine, Seile, Last
    kasten(st, (-2.5, 18.2, zk - 2.4), (2.5, 18.7, zk + 2.4), farbe('#3c4447')); kasten(st, (-1.4, 18.7, zk - 1.5), (1.4, 20.6, zk + 1.5), farbe('#59656a'))
    kasten(st, (2.5, 15.7, zk + .3), (4.5, 18.2, zk + 2.9), hell, 'n'); kasten(st, (2.5, 15.7, zk + .25), (4.5, 16.3, zk + .3), hell); platte('scheibe_glas', (4.5, 16.3, zk + .3), (-2, 0, 0), (0, 1.9, 0), (.6, .7, .75), (0, 0, 1, 1), dichte=4); platte(st, (4.45, 15.8, zk + 1.2), (-1.9, 0, 0), (0, 2.3, 0), (.04, .05, .06))
    yl = 9.2; kasten(st, (-6.0, yl + 2.75, zk - .55), (6.0, yl + 3.05, zk + .55), GELB, dichte=5); kasten(st, (-1.5, yl + 3.05, zk - .8), (1.5, yl + 3.5, zk + .8), farbe('#59656a'))
    for x in (-6.0, 6.0): kasten(st, (x - .12, yl + 2.6, zk - 1.22), (x + .12, yl + 2.95, zk + 1.22), GELB)
    for x in (-1.2, 1.2):
        for z in (-.6, .6): rohr(st, (x, yl + 3.5, zk + z), (x * .9, 18.3, zk + z * 1.6), .022, 4, (.05, .05, .05), dichte=2)
    Z.ab = 'kran'; container(dict(id=501, x=0, y=yl, z=zk, b=12.19, h=2.59, t=2.44, dreh=0, farbe='weiss', haengt=1)) if last == 'nie' else None
    with ort(0, yl, zk): container(dict(id=501, x=0, y=yl, z=zk, b=12.19, h=2.59, t=2.44, dreh=0, farbe='gruen')); ctafel('gruen', (-6.09, .01, -1.22), (12.18, 0, 0), (0, 0, 2.44), farbe=(.6, .6, .6), dichte=4)
    for x, y, z in ((-2.1, 20.6, -48.6), (2.1, 20.6, -48.6), (0, 33.2, -17.5)): rohr(st, (x, y - .3, z), (x, y, z), .06, 6, SCHWARZ); [platte('lampe_leuchtet', (x + a * .12 - c * .12, y, z + c * .12 + a * .12), (c * .24, 0, -a * .24), (0, .26, 0), (1, .12, .05), (0, 0, 1, 1)) for a, c in ((1, 0), (-1, 0), (0, 1), (0, -1))]

# ---------------------------------------------------------------- Kulisse
def kulisse():
    r = random.Random(11); Z.licht = False; Z.ab = 'fern'; ns = list(FNR)
    platte('kai_fern', (-230, -.03, 90), (460, 0, 0), (0, 0, -110.4), (.42, .42, .42)); platte('kai_fern', (230, -5, -20.42), (-460, 0, 0), (0, 4.97, 0), (.5, .48, .45))
    for x in range(-60, 61, 6): kasten('lack_fern', (x - .35, -2.4, -20.8), (x + .35, -.3, -20.42), (.03, .03, .035), 's')
    def stapel(x, z, n, quer, L=12.19):
        for i in range(n):
            f = r.choice(ns); t = [.7 + .3 * r.random()] * 3; y = i * 2.6
            with ort(x, y, z, math.pi / 2 if quer else 0):
                for s in (1, -1): ctafel(f, (-s * L / 2, 0, s * 1.22), (s * L, 0, 0), (0, 2.56, 0), farbe=t, stoff='container_fern'); ctafel(f, (s * L / 2, 0, s * 1.22), (0, 0, -s * 2.44), (0, 2.56, 0), .2, 0, .6, 1, t, stoff='container_fern')
                if i == n - 1: ctafel(f, (-L / 2, 2.56, 1.22), (L, 0, 0), (0, 0, -2.44), farbe=[.6] * 3, stoff='container_fern')
    for s in (1, -1):
        for z in (-14, -1.4, 11.2): stapel(36.2 * s, z, 3, True)
        for i, x in enumerate((44, 47, 56, 59, 68)): [stapel(x * s, z, r.randint(3, 5) if i < 4 else 6, True) for z in (-13, 0, 13, 26) if r.random() < .8]
    for x in range(-28, 29, 13): stapel(x, 27.5, 2, False); stapel(x, 40, r.randint(4, 5), False); stapel(x + 3, 43, r.randint(4, 6), False)
    for x, ob, f in ((78, False, KRAN), (128, True, farbe('#33566e')), (-74, True, farbe('#33566e')), (-126, False, farbe('#6d7274'))):
        with ort(x, 0, -4): kran(True, f, ob)
    for x, z in ((57.5, 6), (-57.5, 14), (5, 52)):                                         # Stapelkräne
        f = farbe('#a88a3a')
        for a in (-13, 13): [balken('lack_fern', (x + a, 0, z + c), (x + a, 19, z + c), .9, f) for c in (-4, 4)]; balken('lack_fern', (x + a, 1, z - 5), (x + a, 1, z + 5), .9, f)
        for c in (-3, 3): balken('lack_fern', (x - 15, 19.8, z + c), (x + 15, 19.8, z + c), 1., f, 1.7, True); balken('lack_fern', (x - 15, 21.6, z + c * 1.2), (x + 15, 21.6, z + c * 1.2), .07, f)
        for a in (-13, 13): balken('lack_fern', (x + a, 18.6, z - 4), (x + a, 18.6, z + 4), .8, f, 1.2); balken('lack_fern', (x + a, 9, z - 4), (x + a, 18, z + 4), .35, f); balken('lack_fern', (x + a, 9, z + 4), (x + a, 18, z - 4), .35, f); balken('lack_fern', (x + a, 9, z - 4), (x + a, 9, z + 4), .5, f)
        a = x + (r.random() - .5) * 14; kasten('lack_fern', (a - 2.4, 20.7, z - 3.6), (a + 2.4, 23, z + 3.6), (.42, .45, .46)); kasten('lack_fern', (a + 2.6, 16.2, z - 1), (a + 4.6, 18.6, z + 1.2), (.7, .7, .68)); kasten('lack_fern', (x + 13.6, 3, z - 1.5), (x + 15, 5.6, z + 1.5), (.5, .52, .52)); kasten('lack_fern', (a - .7, 13.4, z - 6), (a + .7, 13.9, z + 6), f)
        for c in (-2, 2): [balken('lack_fern', (a + e, 13.9, z + c), (a + e, 20, z + c), .06, (.05, .05, .05)) for e in (-.6, .6)]
        for q in (1, -1): ctafel('rot', (a - q * 1.22, 10.8, z + q * 6.1), (q * 2.44, 0, 0), (0, 2.56, 0), .2, 0, .6, 1, (.9, .9, .9), stoff='container_fern'); ctafel('rot', (a + q * 1.22, 10.8, z + q * 6.1), (0, 0, -q * 12.2), (0, 2.56, 0), farbe=(.9, .9, .9), stoff='container_fern')
    for x, z in ((36.5, -20), (-36.5, -20), (36.5, 18), (-36.5, 18), (0, 25.5)):                   # Lichtmasten
        rohr('lack_fern', (x, 0, z), (x, 19, z), .28, 8, (.45, .46, .47), .16); s = -1 if x > 0 else 1; kasten('lack_fern', (x - 1.4, 18.8, z - 1.4), (x + 1.4, 19, z + 1.4), (.3, .3, .3))
        for i in range(4): a = i * math.pi / 2; c, d = math.cos(a), math.sin(a); O = v3(x + c * 1.5 - d * 1.1, 18.95, z + d * 1.5 + c * 1.1); U = v3(d * 2.2, 0, -c * 2.2); V = v3(c * .25, .7, d * .25) * -1; platte('lack_fern', O + V * -1 + v3(0, 0, 0), U, V, (.2, .2, .2)); platte('lampe_leuchtet', O + V + v3(c, 0, d) * .03, U, -V, (1, 1, 1), (0, 0, 1, 1))
    schiff(); ufer(r)
def schiff():
    """Containerschiff am Kai nordöstlich, Bug nach Westen."""
    r = random.Random(5); L, B = 150, 24; rot, blau = farbe('#7c2b22'), farbe('#22384c')
    with ort(47 + L / 2, 0, -22.5 - B / 2):
        X = np.array([-L / 2 - 4, -L / 2, -L / 2 + 6, -L / 2 + 14, -L / 2 + 26, L / 2 - 12, L / 2]); br = np.array([.02, .3, .62, .88, 1, 1, .86]) * B / 2; un = np.array([.0, .02, .2, .5, .85, .9, .55]) * B / 2; dk = np.array([10.5, 10, 9, 8.4, 8, 8, 8.6])
        for s in (1, -1):
            for y0, y1, f in ((-3, .8, rot), (.8, None, blau)):
                P = []
                for i in range(6):
                    q = lambda j, y: (X[j] + (0 if j else (1.5 if y < 3 else 0)), y, s * (un[j] + (br[j] - un[j]) * min(1, max(0, (y + 3) / 9))) if y < dk[j] - .1 else s * br[j]); a, b, c, d = q(i, y0), q(i + 1, y0), q(i + 1, y1 or dk[i + 1]), q(i, y1 or dk[i]); P.append([a, b, c, d] if s > 0 else [b, a, d, c])
                gib('lack_fern', P, np.array(P)[..., :2] / 6, f)
        gib('lack_fern', [[(X[i], dk[i] - 1, br[i]), (X[i + 1], dk[i + 1] - 1, br[i + 1]), (X[i + 1], dk[i + 1] - 1, -br[i + 1]), (X[i], dk[i] - 1, -br[i])] for i in range(6)], np.zeros((6, 4, 2)), farbe('#5b3a30')); platte('lack_fern', (L / 2, -3, B * .43), (0, 0, -B * .86), (0, 11.6, 0), blau)
        ns = list(FNR)
        for i in range(8):
            x = -L / 2 + 26 + i * 13.2; n = r.randint(3, 6)
            for z0 in (-1, 1):
                for j in range(4):
                    m = max(1, n - r.randint(0, 2)); z = z0 * (1.5 + j * 2.6)
                    for y in range(m):
                        f = r.choice(ns); t = [.7 + .3 * r.random()] * 3; o = 8 + y * 2.6
                        if j == 3 or y >= n - 2:
                            for s in (1, -1): ctafel(f, (x - s * 6.1, o, z + s * 1.25), (s * 12.2, 0, 0), (0, 2.56, 0), farbe=t, stoff='container_fern')
                        ctafel(f, (x - 6.1, o, z - 1.25), (0, 0, 2.5), (0, 2.56, 0), .2, 0, .6, 1, t, stoff='container_fern'); ctafel(f, (x + 6.1, o, z + 1.25), (0, 0, -2.5), (0, 2.56, 0), .2, 0, .6, 1, t, stoff='container_fern')
                        if y == m - 1: ctafel(f, (x - 6.1, o + 2.56, z + 1.25), (12.2, 0, 0), (0, 0, -2.5), farbe=[.6] * 3, stoff='container_fern')
        z = ZEICHEN['klabauter']; q = lambda x, y, s: v3(x, y, s * ((lambda u, o: u + (o - u) * min(1, (y + 3) / 9))(np.interp(x, X, un), np.interp(x, X, br)) + .06)); xs = np.array([-69, -66, -62.5, -61]); u = (xs - xs[0]) / (xs[-1] - xs[0])         # Name am Bug
        for s in (1, -1): gib('schrift_fern', [[q(xs[i], 4.2, s), q(xs[i + 1], 4.2, s), q(xs[i + 1], 6.5, s), q(xs[i], 6.5, s)][::s] for i in range(3)], [[(z[0] + (z[2] - z[0]) * w, h) for w, h in ((u[i] if s > 0 else 1 - u[i], z[3]), (u[i + 1] if s > 0 else 1 - u[i + 1], z[3]), (u[i + 1] if s > 0 else 1 - u[i + 1], z[1]), (u[i] if s > 0 else 1 - u[i], z[1]))][::s] for i in range(3)], (1, 1, 1))
        for s in (1, -1): e = q(-73.2, 7.6, s); kasten('lack_fern', e - [.7, .7, .15], e + [.7, .5, .15], (.02, .02, .02)); balken('lack_fern', e - [0, 0, -.1 * s], e - [0, 2.4, 0], .25, (.05, .05, .05)); balken('lack_fern', e - [.9, 2.3, 0], e - [-.9, 2.3, 0], .3, (.05, .05, .05))
        for i in range(5): [balken('lack_fern', (X[i], dk[i] - .1, s * br[i]), (X[i + 1], dk[i + 1] - .1, s * br[i + 1]), .25, (.75, .74, .7)) for s in (1, -1)]
        a = L / 2 - 20; stadthaus(a, 8, 0, 9, 22, 20, (.95, .93, .9)); stadthaus(a, 30, 0, 7, 3, 27, (.95, .93, .9)); kasten('lack_fern', (a + 6, 8, -3), (a + 11, 34, 3), farbe('#b2452a')); rohr('lack_fern', (a, 33, 0), (a, 42, 0), .4, 6, (.8, .8, .8)); rohr('lack_fern', (-L / 2 + 6, 9, 0), (-L / 2 + 6, 22, 0), .35, 6, (.7, .7, .7))
def stadthaus(x, y, z, b, h, t, f, giebel=0):
    q = lambda w, hh: (0, 0, max(1, round(w / 2.6)) / 16, max(1, round(hh / 3.1)) / 12)
    for O, U, w in (((x - b / 2, y, z + t / 2), (b, 0, 0), b), ((x + b / 2, y, z - t / 2), (-b, 0, 0), b), ((x + b / 2, y, z + t / 2), (0, 0, -t), t), ((x - b / 2, y, z - t / 2), (0, 0, t), t)): platte('stadt_fern', O, U, (0, h, 0), f, q(w, h))
    dk = (.12, .1, .1)
    if giebel: o = y + h + giebel; gib('lack_fern', [[(x - b / 2, y + h, z + t / 2), (x + b / 2, y + h, z + t / 2), (x + b / 2, o, z), (x - b / 2, o, z)], [(x + b / 2, y + h, z - t / 2), (x - b / 2, y + h, z - t / 2), (x - b / 2, o, z), (x + b / 2, o, z)]], np.zeros((2, 4, 2)), dk); gib('lack_fern', [[(x + b / 2, y + h, z + t / 2), (x + b / 2, y + h, z - t / 2), (x + b / 2, o, z)], [(x - b / 2, y + h, z - t / 2), (x - b / 2, y + h, z + t / 2), (x - b / 2, o, z)]], np.zeros((2, 3, 2)), f)
    else: platte('lack_fern', (x - b / 2, y + h, z + t / 2), (b, 0, 0), (0, 0, -t), dk)
def ufer(r):
    """Anderes Ufer, rund 260 m entfernt."""
    N = -262; kasten('kai_fern', (-460, -4, N - 90), (460, -.4, N), (.3, .3, .3), 'uwe'); F = [farbe(c) for c in ('#8a5a48', '#a08a76', '#75645c', '#b7aea2', '#6b7078', '#94614c')]
    def haus(x, z, b, h, t, f, g):
        stadthaus(x, -.4, z, b, h, t, f, g)
        for _ in range(r.randrange(3)): a = x + (r.random() - .5) * b * .8; kasten('lack_fern', (a - .5, h, z - 1.6), (a + .5, h + g * .8 + 1.2 + r.random() * 1.5, z - .4), (.2, .16, .14), 'u')
        for i in range(int(b // 6) if g and r.random() < .6 else 0): a = x - b / 2 + (i + .5) * b / int(b // 6); kasten('stadt_fern', (a - .9, h, z + t * .22), (a + .9, h + g * .55, z + t * .42), f, 'un', (0, 0, .06, .08))      # Gauben
    x = -430
    while x < 430:                                                                    # vorn Speicher und Schuppen, dahinter die Stadt in zwei Reihen
        b = r.choice((14, 18, 26, 34)); f = r.choice(F[:3] + F[5:]); a = r.random()
        if a < .2: kasten('lack_fern', (x, -.4, N - 14), (x + b * 1.4, 6, N - 3), (.45, .47, .48), 'u'); b *= 1.4
        elif a < .28: [rohr('lack_fern', (x + 4 + 7 * i, -.4, N - 12), (x + 4 + 7 * i, 19, N - 12), 3.3, 10, (.55, .53, .5), deckel=True) for i in range(3)]; b = 24
        else: haus(x + b / 2, N - 12, b, 10 + r.random() * 7, 12, f, 3.5 + r.random() * 2)
        x += b + r.random() ** 2 * 14
    for z, h0, h1 in ((N - 42, 13, 12), (N - 78, 17, 17)):
        x = -440
        while x < 440: b = 7 + r.random() * 11; haus(x + b / 2, z, b, h0 + r.random() ** 2 * h1, 12, r.choice(F), r.choice((0, 3, 4, 5))); x += b + (r.random() < .12) * 9
    for x, b, h in ((-318, 15, 46), (-40, 13, 40), (-24, 19, 52), (150, 16, 58), (262, 22, 38)): stadthaus(x, -.4, N - 66, b, h, 15, r.choice(F[2:5])); kasten('lack_fern', (x - 3, h, N - 69), (x + 3, h + 3, N - 63), (.35, .36, .37), 'u'); rohr('lack_fern', (x, h + 3, N - 66), (x, h + 11, N - 66), .2, 4, (.3, .3, .3))
    for x in (-120, 200):                                                             # Hafenkräne drüben
        for a in (-5, 5): [balken('lack_fern', (x + a, 0, N + 2 - c), (x + a * .5, 24, N - 4), .7, farbe('#4a5f6d')) for c in (0, 12)]
        kasten('lack_fern', (x - 3, 24, N - 7), (x + 3, 28, N - 1), farbe('#5c6d78')); balken('lack_fern', (x + 1, 27, N - 4), (x + 30, 48, N - 4), .8, farbe('#4a5f6d')); balken('lack_fern', (x - 2, 34, N - 4), (x + 30, 48, N - 4), .2, farbe('#4a5f6d')); balken('lack_fern', (x - 1, 28, N - 4), (x - 2, 34, N - 4), .5, farbe('#4a5f6d'))
    for x, h in ((-215, 58), (92, 50)): stadthaus(x, -.4, N - 26, 9, h * .5, 9, farbe('#7a5145')); rohr('lack_fern', (x, h * .5 - .4, N - 26), (x, h * .58, N - 26), 5.6, 8, farbe('#4d7a6c'), 3.2); rohr('lack_fern', (x, h * .58, N - 26), (x, h * .66, N - 26), 2.8, 8, farbe('#7a5145')); rohr('lack_fern', (x, h * .66, N - 26), (x, h * 1.15, N - 26), 3.2, 8, farbe('#4d7a6c'), .1)
    for x, z in ((-150, N - 90), (-60, N - 120), (40, N - 100), (180, N - 110)):                    # Windräder
        rohr('lack_fern', (x, 0, z), (x, 78, z), 2, 8, (.9, .9, .9), 1.1); w = r.random() * 2
        for i in range(3): a = w + i * math.tau / 3; balken('lack_fern', (x, 78, z + 2), (x + math.cos(a) * 38, 78 + math.sin(a) * 38, z + 2), 1.3, (.92, .92, .92), .5)
    x, z = 74, -176; rohr('kai_fern', (x, -4, z), (x, 1.2, z), 9, 12, (.45, .44, .42), 7.5, deckel=True)              # Leuchtturm auf der Mole
    kasten('kai_fern', (x, -4, z - 2.5), (x + 150, .6, z + 2.5), (.4, .4, .4), 'uwe')
    for i in range(5): rohr('lack_fern', (x, 1.2 + i * 4.4, z), (x, 5.6 + i * 4.4, z), 3.1 - i * .27, 12, farbe('#a02c22') if i % 2 == 0 else (.9, .88, .84), 2.83 - i * .27)
    rohr('lack_fern', (x, 23.2, z), (x, 23.7, z), 2.6, 12, (.1, .1, .1), deckel=True); rohr('lampe_leuchtet', (x, 23.7, z), (x, 26, z), 1.1, 10, (1, 1, 1)); rohr('lack_fern', (x, 26, z), (x, 27.8, z), 1.7, 12, farbe('#a02c22'), .1)

# ---------------------------------------------------------------- Fremde Modelle
MODELLE = dict(   # Quelle, Dreiecke, Drehung (rad), Feld im Atlas (x, y, Kante) bei 2048, Texel je m für die Lichtkarte, Teile weglassen
    lastwagen=dict(q='663a0953', n=12500, dreh=0, feld=(0, 0, 1024), l=16, weg='INTERIOR|BADGES|Numberplate|Suspension|Exhaust|Cargobox_inner|Doorcard|Sweeper|Bottom_stuff|inner_UCB'), stapler=dict(q='5dc8cc11', n=4300, dreh=math.pi / 2, feld=(1024, 0, 1024), l=20), aggregat=dict(q='7a0b72c7', n=2600, dreh=0, feld=(0, 1024, 512), l=20),
    muellbox=dict(q='b0d0304c', n=1100, dreh=0, feld=(512, 1024, 512), l=18, satt=.35, hell=2.3), reifen=dict(q='19296738', n=1500, dreh=0, feld=(1024, 1024, 512), l=20, stapel=True), kiste=dict(q='19a32159', n=360, dreh=math.pi / 2, feld=(1536, 1024, 512), l=18))
LKW = {'UCB_BOTTOM': (0, 0, .5, .5), 'wheel_truck_stamp': (.5, 0, .25, .25), 'tier_1o': (.75, 0, .25, .25), 'krmlgtbdy85_headlights': (.5, .25, .25, .25), 'UCB_GLASS_CLEAN': (.75, .25, .25, .25), 'bodycolor': (0, .5, 1, .5)}     # Unterfelder
def lade_dinge():
    """Fremde Modelle verkleinern und ihre Texturen in einen gemeinsamen Atlas legen."""
    import hashlib
    fb, ra, nr = np.full((2048, 2048, 3), .2, 'f'), np.full((2048, 2048), .6, 'f'), np.tile(np.array([.5, .5, 1], 'f'), (2048, 2048, 1)); netze = {}
    for name, d in MODELLE.items():
        z = f"{ZW}/ding_{name}_{hashlib.md5((json.dumps(d, sort_keys=True) + 'v3').encode()).hexdigest()[:8]}.npz"
        if not os.path.exists(z): ding_holen(name, d, z); sag('Modell', name)
        a = np.load(z); x, y, g = d['feld']; c = a['farbe']; m = grau(c)[..., None]; fb[y:y + g, x:x + g] = np.clip((m + (c - m) * d.get('satt', 1)) * d.get('hell', 1), 0, 1); ra[y:y + g, x:x + g] = a['rau']; nr[y:y + g, x:x + g] = a['normal']; netze[name] = (a['P'], a['N'], np.array([x, y], 'f8') / 2048 + a['uv'] * g / 2048, d['l'])
    for x0, y0, x1, y1, x2, y2 in ((1922, 140, 1984, 320, 1922, 330), (1552, 126, 1606, 172, 1650, 172), (1354, 450, 1436, 506, 1290, 385), (1734, 136, 1808, 176, 1738, 176), (1740, 966, 1892, 1022, 1700, 966), (1112, 936, 1150, 1000, 1112, 880), (1360, 930, 1400, 980, 1360, 880)): fb[y0:y1, x0:x1] = fb[y2 + 2:y2 + 6, x2 + 2:x2 + 6].mean((0, 1)) * (.94 + .12 * rauschen(y1 - y0, x1 - x0, 5, 1)[..., None])        # Marken überdecken
    w = feld(bild('CorrugatedSteel003', g=1024).resize((1024, 512), Image.LANCZOS)); l = grau(feld(bild('Leaking003', 'Opacity').resize((1024, 512))))[..., None] * np.linspace(1, .1, 512)[:, None, None]; w = (.62 + .38 * w) * np.array([.86, .85, .81]) * (.8 + .3 * rauschen(512, 1024, 6, 3)[..., None]); w = w * (1 - .2 * l) + np.array([.32, .25, .18]) * .2 * l; w *= (1 - .45 * np.clip(np.linspace(-1.6, 1, 512), 0, 1))[:, None, None]
    fb[512:1024, :1024] = w; ra[512:1024, :1024] = .5; fb[256:512, 768:1024] = [.045, .06, .068]; ra[256:512, 768:1024] = .12                    # Lack des Lastwagens mit Dreck, dunkle Scheiben
    return netze, dict(farbe=als(fb), orm=orm(ra).resize((1024, 1024), Image.LANCZOS), normal=als(nr).resize((1024, 1024), Image.LANCZOS))
def ding_holen(name, d, ziel):
    import bpy, re
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; bpy.ops.import_scene.gltf(filepath=f"{S}/objav/glb/{d['q']}.glb"); [bpy.data.objects.remove(x) for x in list(s.objects) if x.type == 'MESH' and d.get('weg') and re.search(d['weg'], x.name)]; o = [x for x in s.objects if x.type == 'MESH']
    for x in s.objects: x.select_set(x in o)
    bpy.context.view_layer.objects.active = o[0]; bpy.ops.object.make_single_user(object=True, obdata=True); bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); [setattr(x.data.uv_layers[0], 'name', 'UVMap') for x in o]
    if len(o) > 1: bpy.ops.object.join()
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=max(bpy.context.object.dimensions) * 2e-5)
    if d.get('stapel'):                                                              # nur den aufrechten Stapel behalten
        bpy.ops.mesh.separate(type='LOOSE'); bpy.ops.object.mode_set(mode='OBJECT'); t = [x for x in s.objects if x.type == 'MESH']; sp = {x: np.ptp(np.array([v.co[:] for v in x.data.vertices]), 0) for x in t}; [bpy.data.objects.remove(x) for x in t if sp[x][2] > .33]; t = [x for x in s.objects if x.type == 'MESH']
        for i, x in enumerate(t): v = np.array([p.co[:] for p in x.data.vertices]); v[:, :2] -= (v[:, :2].min(0) + v[:, :2].max(0)) / 2 - [.02 * (i % 2), .015 * (i % 3)]; x.data.vertices.foreach_set('co', v.astype('f').ravel()); x.select_set(True)
        bpy.context.view_layer.objects.active = t[0]; bpy.ops.object.join()
    if bpy.context.mode != 'OBJECT': bpy.ops.object.mode_set(mode='OBJECT')
    h = bpy.context.object; n = sum(len(p.vertices) - 2 for p in h.data.polygons)
    if n > d['n']: x = h.modifiers.new('d', 'DECIMATE'); x.ratio = d['n'] / n; x.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40)); m = h.data; m.calc_loop_triangles(); T = np.array([t.loops[:] for t in m.loop_triangles]); ma = np.array([t.material_index for t in m.loop_triangles]); vi = np.array([x.vertex_index for x in m.loops]); co = np.array([x.co[:] for x in m.vertices]); no = np.array([x.vector[:] for x in m.corner_normals]); uv = np.array([x.uv[:] for x in m.uv_layers[0].data]); uv[:, 1] = 1 - uv[:, 1]
    w = d['dreh']; c, q = math.cos(w), math.sin(w); D = np.array([[c, 0, -q], [0, 1, 0], [q, 0, c]]); yo = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1) @ D; P = yo(co[vi[T]]); lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0); P = (P - [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]) / (hi - lo); N = yo(no[T]) * (hi - lo); U = uv[T]
    g = d['feld'][2]; fb, ra, nr = np.full((g, g, 3), .3, 'f'), np.full((g, g), .6, 'f'), np.tile(np.array([.5, .5, 1], 'f'), (g, g, 1))
    def quelle(sock):
        for _ in range(6):
            if not sock.links: return None
            k = sock.links[0].from_node
            if k.type == 'TEX_IMAGE': return k.image
            sock = next((i for i in k.inputs if i.links), None)
            if sock is None: return None
    for i, mt in enumerate(m.materials):
        if not (ma == i).any(): continue
        x0, y0, b, h_ = LKW[mt.name.split('.')[0]] if name == 'lastwagen' else (0, 0, 1, 1); u = U[ma == i]
        if mt.name.startswith('bodycolor'): p = P[ma == i]; nn = np.abs(N[ma == i].mean(1) / (hi - lo) ** 2); a = nn.argmax(1); u = np.where((a == 0)[:, None, None], np.stack([p[..., 2] * .4 + .5, 1 - p[..., 1]], -1), np.where((a == 1)[:, None, None], np.stack([p[..., 0] + .5, .3 + .3 * p[..., 2]], -1), np.stack([p[..., 0] + .5, 1 - p[..., 1]], -1)))
        U[ma == i] = np.array([x0, y0]) + np.clip(u, .002, .998) * [b, h_]; k = next(x for x in mt.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); X, Y, B_, H_ = int(x0 * g), int(y0 * g), int(b * g), int(h_ * g)
        for ein, ziel_ in (('Base Color', fb), ('Normal', nr), ('Roughness', ra)):
            im = quelle(k.inputs[ein])
            if im is None:
                if ein == 'Base Color': fb[Y:Y + H_, X:X + B_] = 1
                continue
            z = np.zeros(im.size[0] * im.size[1] * 4, 'f'); im.pixels.foreach_get(z); z = feld(als(z.reshape(im.size[1], im.size[0], 4)[::-1, :, :3]).resize((B_, H_), Image.LANCZOS)); ziel_[Y:Y + H_, X:X + B_] = z[..., 1] if ein == 'Roughness' else z
    np.savez_compressed(ziel, P=P, N=N, uv=U, farbe=fb, rau=ra, normal=nr, masse=hi - lo)
def ding(name, b, h, t, farbe=(1, 1, 1), x=0, y=0, z=0, dreh=0, dehn=(1, 1, 1)):
    """Fremdmodell auf Maß. Lichtkarte: Projektion auf die sechs Kastenseiten, das Äußerste zuletzt, damit es beim Backen gewinnt."""
    P, N, uv, l = DING[name]; m = np.array([b, h, t]) * dehn; Q = P * m; N = N / m; N = N / np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9); f = np.cross(Q[:, 1] - Q[:, 0], Q[:, 2] - Q[:, 0]); a = np.abs(f).argmax(1); s = np.take_along_axis(f, a[:, None], 1)[:, 0] > 0; mi = Q.mean(1)
    with ort(x, y, z, dreh):
        for i in range(3):
            j, k = [(2, 1), (0, 2), (0, 1)][i]
            for v in (True, False):
                w = np.flatnonzero((a == i) & (s == v)); w = w[np.argsort(mi[w, i] * (1 if v else -1))]
                if len(w): e = P[w][..., [j, k]] + [.5 if j != 1 else 0, .5 if k != 1 else 0]; g = 1.4 if (i, v) == (1, False) else l; gib('dinge', Q[w], uv[w], farbe, N[w], np.clip(e, 0, 1), insel(m[j] * g, m[k] * g))
DING = {}
def kiste_wahl(k):
    if k['id'] % 4 in (0, 1): return kiste(k)
    X, H, T = k['b'], k['h'], k['t'] / 2; r = random.Random(k['id'])
    for i in range(2):
        for j in range(2): h = .8 + .2 * r.random(); ding('kiste', X, H / 2, T, (h, h, h * .97), 0, i * H / 2, (j - .5) * T, math.pi * r.randrange(2))
def aggregat(k):
    X, H, T = k['b'], k['h'], k['t']; kasten('holz', (-X / 2, .09, -T / 2), (X / 2, .13, T / 2), (.8, .75, .7)); [kasten('holz', (-X / 2, 0, z - .06), (X / 2, .09, z + .06), (.7, .65, .6), 'uo') for z in (-T / 2 + .06, 0, T / 2 - .06)]; ding('aggregat', X, H - .13, T, y=.13)

def lastwagen(k):
    X, H, T = k['b'], k['h'], k['t']; ding('lastwagen', X, H, T, dehn=(1, 1, 1.12))
    for s in (1, -1): schild('moin', (-1.0 - s * 1.75, 1.5, s * (T / 2 - .0)), (s * 3.5, 0, 0), (0, .875, 0), farbe=(.12, .2, .3))
# ---------------------------------------------------------------- Alles aufstellen
BAU = dict(container40=container, container20=container, offenwand=offenwand, offendach=offendach, stahlrampe=lambda k: keil(k, 'stahl', 'lack', (.9, .9, .9)), hallentreppe=lambda k: keil(k, 'stahl', 'lack', (.9, .9, .9), 16), steg=steg, barriere=barriere, kiste=kiste_wahl, fass=fass, poller=poller, reifen=lambda k: ding('reifen', k['b'], k['h'], k['t'], (.75, .75, .75)),
           muellbox=lambda k: ding('muellbox', k['b'], k['h'], k['t']), hallenwand=hallenwand, dach=dach, oberlicht=oberlicht, podest=podest, regal=regal, bordstein=bordstein, lastwagen=lastwagen, stapler=lambda k: ding('stapler', k['b'], k['h'], k['t']), aggregat=aggregat, kranbein=lambda k: None, unsichtbar=lambda k: None)
def baue():
    boden(); markierungen()
    for k in K:
        Z.ab = 'halle' if abs(k['x']) < 11.2 and k['z'] > 9.8 else 'west' if k['x'] < -11 else 'ost' if k['x'] > 11 else 'mitte'; Z.dichte = 12
        with ort(k['x'], k['y'], k['z'], k['dreh']): BAU[k['art']](k)
    halle(); Z.ab = 'kran'; Z.dichte = 3; kran(); kulisse(); Z.licht = True

# ---------------------------------------------------------------- Lichtkarte: packen, backen
RANDTEXEL = 2
def packe():
    """Regalpacker: alle Inseln sind Rechtecke auf ganzen Texeln."""
    f = GROESSE / 2048 * 1.2
    while True:
        G = np.zeros((len(INSELN), 2), int)
        for i, (w, h, ras) in enumerate(INSELN): G[i] = ras * max(1, round(w / ras * f)) if ras else max(2, round(w * f)), max(2, round(h * f))
        R = RANDTEXEL; O = np.argsort(-(G[:, 1] * 4096 + G[:, 0])); sky, P, gut = [(0, 0, GROESSE)], np.zeros_like(G), True      # Horizont aus (x, y, Breite)
        assert f > .05, 'Lichtkarte zu klein'
        if ((G + 2 * R).prod(1)).sum() > GROESSE ** 2: f *= .985; continue
        for i in O:
            w, h = int(G[i, 0]) + 2 * R, int(G[i, 1]) + 2 * R; best = None
            for a, (x, _, _) in enumerate(sky):
                if x + w > GROESSE: break
                y, b, rest = 0, a, w
                while rest > 0: y = max(y, sky[b][1]); rest -= sky[b][2]; b += 1
                if y + h <= GROESSE and (best is None or y < best[0]):
                    best = (y, x, a)
            if best is None: gut = False; break
            y, x, a = best; P[i] = x, y; neu = [(x, y + h, w)]; b = a; ende = x + w
            while b < len(sky) and sky[b][0] + sky[b][2] <= ende: b += 1
            if b < len(sky) and sky[b][0] < ende: neu.append((ende, sky[b][1], sky[b][0] + sky[b][2] - ende)); b += 1
            sky[a:b] = neu
            for c in range(min(len(sky) - 1, a + 1), max(0, a - 2), -1):
                if sky[c][1] == sky[c - 1][1]: sky[c - 1] = (sky[c - 1][0], sky[c - 1][1], sky[c - 1][2] + sky[c][2]); del sky[c]
        if gut: break
        f *= .975
    sag(f'{len(G)} Lichtinseln, Dichte {f / (GROESSE / 2048):.2f}, genutzt {G.prod(1).sum() / GROESSE ** 2:.0%}'); return P + RANDTEXEL, G
def dehne(a, P, G, r=RANDTEXEL):
    for (x, y), (w, h) in zip(P, G):
        q = a[y:y + h, x:x + w].copy(); y0, y1, x0, x1 = max(0, y - r), min(GROESSE, y + h + r), max(0, x - r), min(GROESSE, x + w + r)
        a[y0:y1, x0:x1] = q[np.clip(np.arange(y0, y1) - y, 0, h - 1)[:, None], np.clip(np.arange(x0, x1) - x, 0, w - 1)[None]]
def fuelle(a, da, n=6):
    """Unbedeckte Texel zwischen Inselteilen aus den Nachbarn füllen."""
    da = da.copy()
    for _ in range(n):
        s, z = np.zeros_like(a), np.zeros(da.shape, 'f')
        for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)): q = np.roll(da, d, ax); s += np.roll(a, d, ax) * q[..., None]; z += q
        n_ = ~da & (z > 0); a[n_] = s[n_] / z[n_][:, None]; da |= n_
SONNE_E, SONNE_F = 9.0, (1.0, .66, .38); HIMMEL_E = .8; LAMPE_W = 600        # Verhältnis passend zu LICHT in docs/js/himmel.js
def backe(tex, P, G):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles; c.device = 'CPU'; c.samples = STRAHLEN; c.use_adaptive_sampling = False; c.max_bounces = 5; c.diffuse_bounces = 5; c.glossy_bounces = 0; c.transmission_bounces = 0; c.caustics_reflective = c.caustics_refractive = False; c.sample_clamp_indirect = 12; c.use_denoising = False
    if opt('kerne', 0): s.render.threads_mode = 'FIXED'; s.render.threads = opt('kerne', 0)
    mittel = {n: linear(feld(t['farbe'].convert('RGB').resize((1, 1), Image.BOX))[0, 0]) if 'farbe' in t else np.ones(3) for n, t in tex.items()}; cfeld = feld(tex['container']['farbe'].resize((2, 4), Image.BOX)) if 'container' in tex else None
    def netz(name, wahl):
        pos, nrm, uv, alb, gr = [], [], [], [], []
        for st, ab, p, n, u, f, l, ins in STUECKE:
            if not wahl(st, len(p), ins): continue
            o, g = P[ins][:, None], G[ins][:, None]; q = (o + l * g) / GROESSE; q[..., 1] = 1 - q[..., 1]; a = f * mittel.get(st, 1.)
            if st == 'container': a = f * linear(cfeld[np.minimum(3, (u[:, 0, 1] * 4).astype(int)), np.minimum(1, (u[:, 0, 0] * 2).astype(int))])[:, None]
            pos.append(p.reshape(-1, 3)); nrm.append(n.reshape(-1, 3)); uv.append(q.reshape(-1, 2)); alb.append(np.broadcast_to(a, p.shape).reshape(-1, 3)); gr.append(np.full(len(p), p.shape[1]))
        pos, nrm, uv, alb, gr = map(np.concatenate, (pos, nrm, uv, alb, gr)); dreh = lambda a: np.stack([a[:, 0], -a[:, 2], a[:, 1]], 1)
        me = bpy.data.meshes.new(name); n = len(pos); me.vertices.add(n); me.vertices.foreach_set('co', dreh(pos).astype('f').ravel()); me.loops.add(n); me.loops.foreach_set('vertex_index', np.arange(n, dtype='i')); me.polygons.add(len(gr)); me.polygons.foreach_set('loop_start', (np.cumsum(gr) - gr).astype('i'))
        me.update(); me.uv_layers.new(name='licht').data.foreach_set('uv', uv.astype('f').ravel()); fa = me.color_attributes.new('alb', 'FLOAT_COLOR', 'CORNER'); fa.data.foreach_set('color', np.concatenate([np.clip(alb, .02, .85), np.ones((n, 1))], 1).astype('f').ravel()); me.normals_split_custom_set(dreh(nrm).astype('f')); ob = bpy.data.objects.new(name, me); s.collection.objects.link(ob); return ob, len(gr)
    ob, zahl = netz('welt', lambda st, n, ins: st not in KEIN_LICHT and not st.endswith('_fern')); eigene = np.bincount(np.concatenate([np.unique(t[7]) for t in STUECKE if t[7].min() >= 0]), minlength=len(P)) == 1
    sb, _ = netz('schilder', lambda st, n, ins: st in KEIN_LICHT and ins.min() >= 0 and eigene[ins].all())             # Schilder mit eigener Insel: bekommen Licht, werfen aber keinen Schatten
    for a in ('camera', 'diffuse', 'glossy', 'transmission', 'volume_scatter', 'shadow'): setattr(sb, 'visible_' + a, False)
    im = bpy.data.images.new('licht', GROESSE, GROESSE, alpha=True, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
    m = bpy.data.materials.new('b'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); o = t.nodes.new('ShaderNodeOutputMaterial'); d = t.nodes.new('ShaderNodeBsdfDiffuse'); a = t.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'alb'; i = t.nodes.new('ShaderNodeTexImage'); i.image = im; t.links.new(a.outputs['Color'], d.inputs[0]); t.links.new(d.outputs[0], o.inputs[0]); t.nodes.active = i; i.select = True; ob.data.materials.append(m); sb.data.materials.append(m)
    # Umgebung: Wasser, Kai, Himmel, Sonne, Lampen
    def flaeche(x, y, z, b, h, f): bpy.ops.mesh.primitive_plane_add(size=1, location=(x, y, z)); q = bpy.context.object; q.scale = (b, h, 1); mm = bpy.data.materials.new('f'); mm.use_nodes = True; mm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*f, 1); mm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1; mm.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0; q.data.materials.append(mm)
    flaeche(0, 520, -2.6, 2000, 1000, (.09, .1, .1)); flaeche(0, -470, -.05, 1000, 980.8, (.16, .155, .15))
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; t = w.node_tree; t.nodes.clear(); so = karte['sonne']; H, B = 128, 256; el = (np.arange(H) + .5) / H * math.pi - math.pi / 2; az = (np.arange(B) + .5) / B * math.tau - math.pi
    dx, dy, dz = np.cos(el)[:, None] * np.cos(az)[None], np.cos(el)[:, None] * np.sin(az)[None], np.repeat(np.sin(el)[:, None], B, 1); zur = dx * so[0] + dy * -so[2] + dz * so[1]; h = np.clip(dz, 0, 1)[..., None]
    zen, hor, glut = np.array([.34, .5, .82]), np.array([.86, .84, .86]), np.array([1.5, .98, .55]); e = zen * h ** .55 + hor * (1 - h ** .55) + glut * (np.clip(zur, 0, 1)[..., None] ** 5) * .9 + glut * (np.clip(zur, 0, 1)[..., None] ** 40) * 1.6; e = np.where(dz[..., None] < 0, .1, e) * HIMMEL_E
    hi = bpy.data.images.new('himmel', B, H, float_buffer=True); hi.colorspace_settings.name = 'Non-Color'; hi.pixels.foreach_set(np.concatenate([e, np.ones((H, B, 1))], -1).astype('f').ravel()); et = t.nodes.new('ShaderNodeTexEnvironment'); et.image = hi; bg = t.nodes.new('ShaderNodeBackground'); wo = t.nodes.new('ShaderNodeOutputWorld'); t.links.new(et.outputs[0], bg.inputs[0]); t.links.new(bg.outputs[0], wo.inputs[0])
    from mathutils import Vector
    li = bpy.data.lights.new('s', 'SUN'); li.energy = SONNE_E; li.color = SONNE_F; li.angle = math.radians(1.1); q = bpy.data.objects.new('s', li); q.rotation_euler = Vector((-so[0], so[2], -so[1])).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(q)
    for x, y, z, st in LAMPEN: li = bpy.data.lights.new('l', 'SPOT'); li.energy = LAMPE_W * st; li.color = (1, .68, .36); li.shadow_soft_size = .16; li.spot_size = 2.5; li.spot_blend = .6; q = bpy.data.objects.new('l', li); q.location = (x, -z, y - .02); s.collection.objects.link(q)
    for k in K:                                                                      # schwaches Fülllicht im offenen Container, damit man Gegner darin erkennt
        if k['art'] == 'offendach': li = bpy.data.lights.new('f', 'AREA'); li.shape = 'RECTANGLE'; li.size, li.size_y = 5, 1.8; li.energy = 26; li.color = (.8, .88, 1); q = bpy.data.objects.new('f', li); q.location = (k['x'], -k['z'], 2.4); s.collection.objects.link(q)
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); sb.select_set(True); bpy.context.view_layer.objects.active = ob; b = s.render.bake; b.margin = 0; b.use_clear = True; c.use_auto_tile = False if hasattr(c, 'use_auto_tile') else None
    def back(art, filt=None): (bpy.ops.object.bake(type=art, pass_filter=filt, margin=0) if filt else bpy.ops.object.bake(type=art, margin=0)); r = np.zeros(GROESSE * GROESSE * 4, 'f'); im.pixels.foreach_get(r); a = r.reshape(GROESSE, GROESSE, 4)[::-1]; return a[..., :3].copy(), a[..., 3].copy()
    sag(f'backe {zahl} Flächen, {STRAHLEN} Strahlen'); r, da = back('DIFFUSE', {'DIRECT', 'INDIRECT'}); sag('Licht fertig'); c.samples = 1; no, da = back('NORMAL'); da = np.abs(no).sum(-1) > .01; fuelle(r, da); fuelle(no, da); no = no * 2 - 1; dehne(r, P, G); dehne(no, P, G); np.save(f'{ZW}/roh.npy', r)
    return entrausche(bpy, r, no)
def entrausche(bpy, r, no):
    s = bpy.data.scenes.new('k'); bpy.context.window.scene = s if bpy.context.window else s; s.render.engine = 'CYCLES'; s.cycles.samples = 1; s.render.compositor_device = 'CPU'; t = bpy.data.node_groups.new('k', 'CompositorNodeTree'); s.compositing_node_group = t; t.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor'); d = t.nodes.new('CompositorNodeDenoise')
    for a, ein in ((r, 'Image'), (no, 'Normal')):
        im = bpy.data.images.new(ein, GROESSE, GROESSE, float_buffer=True, alpha=True); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(np.concatenate([a[::-1], np.ones((*a.shape[:2], 1), 'f')], -1).astype('f').ravel()); im.update(); i = t.nodes.new('CompositorNodeImage'); i.image = im; t.links.new(i.outputs[0], d.inputs[ein])
    d.inputs['HDR'].default_value = True; o = t.nodes.new('NodeGroupOutput'); t.links.new(d.outputs[0], o.inputs[0]); s.render.resolution_x = s.render.resolution_y = GROESSE; s.render.resolution_percentage = 100; s.camera = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(s.camera)
    s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '32'; s.render.filepath = f'{ZW}/glatt.exr'; bpy.ops.render.render(write_still=True, scene='k'); i = bpy.data.images.load(s.render.filepath); i.colorspace_settings.name = 'Non-Color'; a = np.zeros(GROESSE * GROESSE * 4, 'f'); i.pixels.foreach_get(a); sag('entrauscht'); return a.reshape(GROESSE, GROESSE, 4)[::-1, :, :3].copy()

# ---------------------------------------------------------------- GLB schreiben
def glb(tex, P, G, ziel):
    j = dict(asset=dict(version='2.0', generator='hafen.py'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], textures=[], images=[], samplers=[dict(wrapS=10497, wrapT=10497, minFilter=9987, magFilter=9729)], accessors=[], bufferViews=[], extensionsUsed=['EXT_texture_webp'], extensionsRequired=['EXT_texture_webp']); bin_ = bytearray()
    def sicht(b, ziel=None): bin_.extend(b'\0' * (-len(bin_) % 4)); j['bufferViews'].append(dict(buffer=0, byteOffset=len(bin_), byteLength=len(b), **(dict(target=ziel) if ziel else {}))); bin_.extend(b); return len(j['bufferViews']) - 1
    def zugriff(a, typ, ct, ziel, **o): j['accessors'].append(dict(bufferView=sicht(a.tobytes(), ziel), componentType=ct, count=a.size if typ == 'SCALAR' else len(a), type=typ, **o)); return len(j['accessors']) - 1
    schon = {}
    def textur(name, art, b, q):
        if (name, art) not in schon: p = io.BytesIO(); b.save(p, 'WEBP', quality=q, method=5); j['images'].append(dict(mimeType='image/webp', bufferView=sicht(p.getvalue()), name=f'{name}_{art}')); j['textures'].append(dict(sampler=0, extensions=dict(EXT_texture_webp=dict(source=len(j['images']) - 1)))); schon[name, art] = len(j['textures']) - 1; BILD[f'{name}_{art}'] = len(p.getvalue())
        return dict(index=schon[name, art])
    BILD, stoffnr = {}, {}
    for n in dict.fromkeys(s[0] for s in STUECKE):
        d = STOFF[n]; q = d['t'] if isinstance(d.get('t'), str) else n; t = tex.get(q, {}); m = dict(name=n, pbrMetallicRoughness=dict(metallicFactor=1. if 'orm' in t else 0., roughnessFactor=1. if 'orm' in t else d.get('rau', .7))); p = m['pbrMetallicRoughness']
        if 'farbe' in t: p['baseColorTexture'] = textur(q, 'farbe', t['farbe'], 84 if q in ('container', 'zeichen') else 78)
        if 'farbe' in d: p['baseColorFactor'] = list(d['farbe'])
        if 'orm' in t: p['metallicRoughnessTexture'] = textur(q, 'orm', t['orm'], 74)
        if 'normal' in t and not n.endswith('_fern'): m['normalTexture'] = dict(textur(q, 'normal', t['normal'], 80), scale=d.get('tief', 1.))
        if 'leuchtet' in t: m['emissiveTexture'] = textur(q, 'leuchtet', t['leuchtet'], 70); m['emissiveFactor'] = [1, 1, 1]
        if 'leuchtet' in d: m['emissiveFactor'] = list(d['leuchtet']); m['extensions'] = dict(KHR_materials_emissive_strength=dict(emissiveStrength=d['staerke'])); j['extensionsUsed'] = sorted({*j['extensionsUsed'], 'KHR_materials_emissive_strength'})
        if d.get('blend'): m['alphaMode'] = 'BLEND'
        if d.get('maske'): m['alphaMode'] = 'MASK'; m['alphaCutoff'] = .45
        if d.get('beide'): m['doubleSided'] = True
        stoffnr[n] = len(j['materials']); j['materials'].append(m)
    gruppen, dreiecke = {}, 0
    for st in STUECKE: gruppen.setdefault((st[0], st[1]), []).append(st)
    for (n, ab), g in gruppen.items():
        T = []
        for _, _, p, no, u, f, l, ins in g:
            q = (P[ins][:, None] + l * G[ins][:, None]) / GROESSE if (ins >= 0).all() else np.zeros_like(l); a = np.concatenate([p, no, u, q, np.clip(f, 0, 1)], -1).astype('f4')
            T.append(a.reshape(-1, 13) if a.shape[1] == 3 else a[:, [0, 1, 2, 0, 2, 3]].reshape(-1, 13))
        a = np.concatenate(T); a = a.reshape(-1, 3, 13); e = np.linalg.norm(np.cross(a[:, 1, :3] - a[:, 0, :3], a[:, 2, :3] - a[:, 0, :3]), axis=1) > 1e-8; a = a[e].reshape(-1, 13); r = np.round(a * np.array([2e3] * 3 + [500] * 3 + [8192] * 2 + [GROESSE * 16] * 2 + [255] * 3)).astype('i8')
        _, erst, inv = np.unique(np.ascontiguousarray(r).view(np.dtype((np.void, r.dtype.itemsize * r.shape[1]))).ravel(), return_index=True, return_inverse=True); v = a[erst]; dreiecke += len(inv) // 3; I = inv.astype('u4')
        A = dict(POSITION=zugriff(v[:, :3].copy(), 'VEC3', 5126, 34962, min=v[:, :3].min(0).tolist(), max=v[:, :3].max(0).tolist()), NORMAL=zugriff(v[:, 3:6].copy(), 'VEC3', 5126, 34962), TEXCOORD_0=zugriff(v[:, 6:8].copy(), 'VEC2', 5126, 34962), COLOR_0=zugriff(np.concatenate([(v[:, 10:] * 65535).astype('u2'), np.full((len(v), 1), 65535, 'u2')], 1), 'VEC4', 5123, 34962, normalized=True))
        if not n.endswith('_fern'): A['TEXCOORD_1'] = zugriff(v[:, 8:10].copy(), 'VEC2', 5126, 34962)
        j['meshes'].append(dict(name=f'{n}_{ab}', primitives=[dict(attributes=A, indices=zugriff(I, 'SCALAR', 5125, 34963), material=stoffnr[n])])); j['nodes'].append(dict(mesh=len(j['meshes']) - 1, name=f'{n}_{ab}')); j['scenes'][0]['nodes'].append(len(j['nodes']) - 1); ZAHL[f'{n}_{ab}'] = len(I) // 3
    j['buffers'] = [dict(byteLength=len(bin_))]; t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4); bin_.extend(b'\0' * (-len(bin_) % 4))
    open(ziel, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(t) + len(bin_)) + struct.pack('<II', len(t), 0x4E4F534A) + t + struct.pack('<II', len(bin_), 0x004E4942) + bytes(bin_))
    sag(f"{dreiecke} Dreiecke, {len(j['meshes'])} Zeichenaufrufe, {len(j['materials'])} Stoffe, Bilder", {k: v // 1000 for k, v in BILD.items()}); sag({k: v for k, v in sorted(ZAHL.items(), key=lambda x: -x[1])[:14]})
ZAHL = {}
def lizenzen():
    ACGN = sorted({m for z in open(os.path.abspath(__file__)) for m in __import__('re').findall(r"'((?:Asphalt|Concrete|Bricks|CorrugatedSteel|DiamondPlate|Planks|PaintedMetal|ManholeCover|Rust|Leaking)\d{3}[A-Z]?)'", z)}); f = {x['uid'][:8]: x for x in json.load(open(f'{S}/objav/frei.json'))}
    L = [dict(datei='welt/hafen.glb', titel='Texturen ' + ', '.join(ACGN), urheber='ambientCG (Lennart Demes)', url='https://ambientcg.com', lizenz='CC0 1.0', geaendert='Farben angepasst, zu Atlanten zusammengesetzt')]
    for d in MODELLE.values(): x = f[d['q']]; L.append(dict(datei='welt/hafen.glb', titel=x['name'], urheber=x['user'], url=x['url'], lizenz={'by': 'CC BY 4.0', 'cc0': 'CC0 1.0'}[x['lic']], geaendert='Maße angepasst, vereinfacht, Texturen verkleinert, Marken entfernt'))
    json.dump(L, open(f'{WURZEL}/docs/lizenzen-welt.json', 'w'), ensure_ascii=False, indent=1)

if __name__ == '__main__':
    zeich = tex_zeichen(); netze, dt = lade_dinge(); DING.update(netze); baue(); sag('Netz steht:', sum(len(s[2]) for s in STUECKE), 'Flächen')
    P, G = packe(); np.savez(f'{ZW}/inseln.npz', P=P, G=G)
    tex = {n: d['t']() for n, d in STOFF.items() if callable(d.get('t'))}; tex['zeichen'] = zeich; tex['dinge'] = dt; sag('Texturen fertig')
    if '--ohne-netz' not in sys.argv:
        glb(tex, P, G, f'{ZW}/roh.glb'); subprocess.run([GLTF, 'meshopt', f'{ZW}/roh.glb', f'{ZIEL}/hafen.glb', '--quantize-position', '16', '--quantize-texcoord', '16', '--quantize-normal', '10'], check=True, capture_output=True); sag('hafen.glb', os.path.getsize(f'{ZIEL}/hafen.glb') // 1000, 'kB'); lizenzen()
    if '--ohne-licht' not in sys.argv:
        import fcntl
        with open('/tmp/freihafen-backen.sperre', 'w') as sp: sag('warte auf die Kerne'); fcntl.flock(sp, fcntl.LOCK_EX); r = backe(tex, P, G)         # gleiche Sperre wie weltbau.py
        r = np.maximum(r, 0) * math.pi; dehne(r, P, G); b = np.concatenate([r[P[f[4]][1]:P[f[4]][1] + G[f[4]][1], P[f[4]][0]:P[f[4]][0] + G[f[4]][0]].reshape(-1, 3) for f in BODEN]); b = b[(b[:, 0] < b[:, 2] * 1.25) & (b[:, 2] > .05)]; OFFEN[0] = round(float(np.median(b.mean(1))), 3); np.save(f'{ZW}/glatt.npy', r); skala = float(np.percentile(r[r.max(-1) > .01], 99.6)); a = np.clip(r / skala, 0, 1); a = np.where(a > .0031308, 1.055 * a ** (1 / 2.4) - .055, a * 12.92)
        als(a).save(f'{ZIEL}/licht.webp', quality=94, method=6); json.dump(dict(skala=round(skala, 4), sonne=dict(farbe=list(SONNE_F), staerke=SONNE_E), himmel=dict(farbe=[.72, .82, 1], staerke=HIMMEL_E, offen=OFFEN[0])), open(f'{ZIEL}/licht.json', 'w')); sag('licht.webp', os.path.getsize(f'{ZIEL}/licht.webp') // 1000, 'kB, skala', round(skala, 2))

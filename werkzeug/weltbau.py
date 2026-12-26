"""Baukasten für die weiteren Welten (gipfel, markt, palmen): Netz, Texturen, Fremdmodelle, Lichtkarte, GLB.
   Allgemeine Teile aus hafen.py, dort stehen auch viele Beispiele für ganze Bauteile.

     from weltbau import *
     K = start('gipfel')                     # liest docs/welten/gipfel/karte.json
     STOFF.update({...}); KEIN_LICHT.update({...}); BAU = {art: funktion(k)}
     def baue(): ...                         # füllt STUECKE über platte, kasten, rohr, balken, welle, gib, ding
     LICHT.update(...); LAMPEN.append(...)
     if __name__ == '__main__': fertige(baue)

     $QUELLEN/bake/venv/bin/python werkzeug/gipfel.py [--groesse 2048] [--strahlen 96] [--ziel ORDNER] [--ohne-licht] [--ohne-netz] [--kerne n]
   Ergebnis: welt.glb, licht.webp, licht.json in docs/welten/<id>/ und docs/lizenzen-<id>.json
   Lichtkarte: Texel (linear) * skala = Bestrahlung E, Kanal 1 (TEXCOORD_1). Alles in Spielachsen (y oben, -z Norden), erst beim Backen Blender (x, -z, y). """
import json, math, os, random, struct, subprocess, sys, io, time, re, hashlib, fcntl
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
WURZEL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S = os.environ.get('QUELLEN', '/tmp/claude-0/s/199668068672/scratchpad'); GLTF = f'{S}/npm/node_modules/.bin/gltf-transform'
def opt(n, s): return type(s)(sys.argv[sys.argv.index('--' + n) + 1]) if '--' + n in sys.argv else s
GROESSE, STRAHLEN = opt('groesse', 2048), opt('strahlen', 96); W = random.Random(7); T0 = time.time()
class ORT: id = acg = zw = welt = ziel = ''; karte = None
def start(id):
    """Ordner anlegen, Karte lesen. Texturen: ORT.acg (holen mit `bash $QUELLEN/hol_tex.sh ORDNER MUSTER`), Zwischenstände: ORT.zw"""
    ORT.id = id; ORT.acg, ORT.zw, ORT.welt = f'{S}/{id}/acg', f'{S}/{id}/zwischen', f'{WURZEL}/docs/welten/{id}'; ORT.ziel = opt('ziel', ORT.welt)
    for o in (ORT.acg, ORT.zw, ORT.ziel): os.makedirs(o, exist_ok=True)
    ORT.karte = json.load(open(f'{ORT.welt}/karte.json')); return ORT.karte['koerper']
def sag(*a): print(f'[{time.time() - T0:5.0f}s]', *a, flush=True)

# ---------------------------------------------------------------- Texturen
def bild(name, art='Color', g=1024): TEXTUREN.add(name); return Image.open(f'{ORT.acg}/{name}_1K-JPG_{name}_1K-JPG_{art}.jpg').convert('RGB').resize((g, g), Image.LANCZOS)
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

def tex_einfach(name, hell=1., satt=1., rau=None, rauf=1., metall=0., g=1024, ton=(1, 1, 1)):
    a = feld(bild(name, g=g)); m = grau(a)[..., None]; a = (m + (a - m) * satt) * hell * np.array(ton, 'f'); r = feld(bild(name, 'Roughness', g // 2))[..., 0]
    return dict(farbe=als(a), normal=bild(name, 'NormalGL', g), orm=orm(r * rauf if rau is None else rau + (r - r.mean()) * .8, metall))

# Stoffe: m = Kachelmaß in Metern (0 = eigene UV), t = Funktion → dict(farbe, normal, orm, leuchtet) oder Name eines anderen Stoffs, farbe = Faktor,
# leuchtet + staerke = Eigenleuchten, blend, maske, beide (beidseitig), rau. lochschatten=0…1: beim Backen wirft der Stoff Schatten nach seinem Alpha (Laub, Gitter), 1 = ganz dicht; zusammen mit KEIN_LICHT (Glas) wirft er nur Schatten und bekommt selbst kein Licht. Endungen: _fern (Kulisse ohne Lichtkarte), _glas, _leuchtet.
# backt=(r, g, b, stärke): leuchtende Fläche gibt beim Backen wirklich Licht ab (für große Flächen; kleine Lampen besser über LAMPEN).
STOFF = {}
KEIN_LICHT = set()                                       # Stoffe, die beim Backen fehlen sollen (Glas, Aufkleber, feine Gitter)
ZEICHEN = {}                                             # Name → (u0, v0, u1, v1, Breite m, Höhe m) im Atlas eines Zeichenstoffs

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
EINER = set()                                            # Stoffe, die immer in einem Stück gezeichnet werden
def abschnitt(st, ab): return 'alle' if st in EINER else ab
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
    r = 1 - .2 * t; c = np.asarray(farbe if farbe is not None else Z.ton, 'f8'); gib(stoff, np.stack([a[i], a[j], b[j], b[i]], 1), np.stack([uu[0][i], uu[0][j], uu[1][j], uu[1][i]], 1), c * np.stack([r[i], r[j], r[j], r[i]], 1)[..., None] if stoff not in KEIN_LICHT else c,
        L=np.stack([np.stack([l[i], 0 * i + 1 - unten], 1), np.stack([l[j], 0 * i + 1 - unten], 1), np.stack([l[j], 0 * i + 1 - oben], 1), np.stack([l[i], 0 * i + 1 - oben], 1)], 1), ins=-1 if ins is None else ins)
    return ins
def schild(name, O, U, V, stoff='schrift', farbe=(1, 1, 1), ins=None, L=None, dichte=6):
    z = ZEICHEN[name]; platte(stoff, O, U, V, farbe, (z[0], z[1], z[2], z[3]), dichte=dichte, ins=ins, L=L)

def boden(stoff, x0, x1, z0, z1, y=0., ton=None, dichte=20., teil=2.2):
    """Bodenfeld mit eigener Lichtinsel, in Stücke geteilt, damit ton(x, z) → (r, g, b) die Farbe großflächig abwandeln kann. Zählt für die offene Helligkeit."""
    ins = insel((x1 - x0) * dichte, (z1 - z0) * dichte); m = STOFF[stoff]['m'] or 1; xs, zs = np.linspace(x0, x1, max(2, round((x1 - x0) / teil)) + 1), np.linspace(z0, z1, max(2, round((z1 - z0) / teil)) + 1); P, U, C, L = [], [], [], []; ton = ton or (lambda x, z: (1, 1, 1))
    for a, b in zip(xs[:-1], xs[1:]):
        for c, e in zip(zs[:-1], zs[1:]): q = ((a, e), (b, e), (b, c), (a, c)); P.append([(x, y, z) for x, z in q]); U.append([(x / m, z / m) for x, z in q]); C.append([ton(x, z) for x, z in q]); L.append([((x - x0) / (x1 - x0), (z - z0) / (z1 - z0)) for x, z in q])
    BODEN.append((x0, x1, z0, z1, ins)); STUECKE.append((stoff, 'alle', np.array(P, 'f8'), np.tile(v3(0, 1, 0), (len(P), 4, 1)), np.array(U), np.array(C), np.array(L), np.full(len(P), ins))); return ins
BODEN = []

# ---------------------------------------------------------------- Fremde Modelle (Objaverse, CC BY oder CC0)
MODELLE = {}   # Name → dict(q=acht Zeichen der uid, n=Dreiecke, dreh=rad, feld=(x, y, Kante) im 2048er Atlas, l=Texel je m, weg=Regex wegzulassender Teile, satt, hell, felder={Material: (u, v, b, h)})
def lade_dinge():
    """Fremde Modelle verkleinern und ihre Texturen in einen gemeinsamen Atlas legen → Textur für den Stoff 'dinge', Netze nach DING."""
    fb, ra, nr = np.full((2048, 2048, 3), .2, 'f'), np.full((2048, 2048), .6, 'f'), np.tile(np.array([.5, .5, 1], 'f'), (2048, 2048, 1))
    for name, d in MODELLE.items():
        z = f"{ORT.zw}/ding_{name}_{hashlib.md5((json.dumps(d, sort_keys=True) + 'v3').encode()).hexdigest()[:8]}.npz"
        if not os.path.exists(z): ding_holen(name, d, z); sag('Modell', name)
        a = np.load(z); x, y, g = d['feld']; c = a['farbe']; m = grau(c)[..., None]; fb[y:y + g, x:x + g] = np.clip((m + (c - m) * d.get('satt', 1)) * d.get('hell', 1), 0, 1); ra[y:y + g, x:x + g] = a['rau']; nr[y:y + g, x:x + g] = a['normal']; DING[name] = (a['P'], a['N'], np.array([x, y], 'f8') / 2048 + a['uv'] * g / 2048, d['l'])
    return dict(farbe=als(fb), orm=orm(ra).resize((1024, 1024), Image.LANCZOS), normal=als(nr).resize((1024, 1024), Image.LANCZOS))
DING = {}

def ding_holen(name, d, ziel):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; bpy.ops.import_scene.gltf(filepath=f"{S}/objav/glb/{d['q']}.glb"); [bpy.data.objects.remove(x) for x in list(s.objects) if x.type == 'MESH' and d.get('weg') and re.search(d['weg'], x.name)]; o = [x for x in s.objects if x.type == 'MESH']
    for x in s.objects: x.select_set(x in o)
    bpy.context.view_layer.objects.active = o[0]; bpy.ops.object.make_single_user(object=True, obdata=True); bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); [setattr(x.data.uv_layers[0], 'name', 'UVMap') for x in o]
    if len(o) > 1: bpy.ops.object.join()
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=max(bpy.context.object.dimensions) * 2e-5)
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
        x0, y0, b, h_ = d['felder'][mt.name.split('.')[0]] if 'felder' in d else (0, 0, 1, 1); u = U[ma == i]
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

# ---------------------------------------------------------------- Lichtkarte: packen, backen
RANDTEXEL = 2
def packe():
    """Regalpacker: alle Inseln sind Rechtecke auf ganzen Texeln."""
    f = GROESSE / 2048 * 1.2
    while True:
        G = np.zeros((len(INSELN), 2), int)
        for i, (w, h, ras) in enumerate(INSELN): G[i] = ras * max(1, round(w / ras * f)) if ras else max(2, round(w * f)), max(2, round(h * f))
        R = RANDTEXEL; O = np.argsort(-(G[:, 1] * 4096 + G[:, 0])); sky, P, gut = [(0, 0, GROESSE)], np.zeros_like(G), True      # Horizont aus (x, y, Breite)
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

# Sonne oder Mond: Bestrahlung, Farbe, Winkeldurchmesser (Grad). Himmel: zenit/horizont/glut (Hof um die Sonne) linear, mal himmel. boden: Farbe der Ebene ringsum (None = keine), wasser: (Höhe, Farbe) statt Boden jenseits von karte.wasser.
LICHT = dict(sonne=9., farbe=(1., .66, .38), winkel=1.1, himmel=.8, zenit=(.34, .5, .82), horizont=(.86, .84, .86), glut=(1.5, .98, .55), boden=(.16, .155, .15), bodenhoehe=-.05, abprall=5)
LAMPEN = []    # dict(art='punkt'|'spot'|'flaeche', ort=(x, y, z), watt, farbe=(r, g, b), groesse=.1, winkel=2.5 (spot), weich=.6, ziel=(dx, dy, dz) Richtung (spot, flaeche), masse=(b, h) (flaeche))
def backe(tex, P, G):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles; c.device = 'CPU'; c.samples = STRAHLEN; c.use_adaptive_sampling = False; c.max_bounces = c.diffuse_bounces = LICHT['abprall']; c.glossy_bounces = 0; c.transmission_bounces = 0; c.caustics_reflective = c.caustics_refractive = False; c.sample_clamp_indirect = 12; c.use_denoising = False
    if opt('kerne', 0): s.render.threads_mode = 'FIXED'; s.render.threads = opt('kerne', 0)
    mittel = {n: linear(feld(t['farbe'].convert('RGB').resize((1, 1), Image.BOX))[0, 0]) if 'farbe' in t else np.ones(3) for n, t in tex.items()}
    pos, nrm, uv, alb, gr, glut = [], [], [], [], [], []; loch, tuv, mnr = [n for n in dict.fromkeys(q[0] for q in STUECKE) if STOFF[n].get('lochschatten')], [], []
    for st, ab, p, n, u, f, l, ins in STUECKE:
        if (st in KEIN_LICHT and st not in loch) or st.endswith('_fern'): continue
        o, g = P[ins][:, None], G[ins][:, None]; q = (o + l * g) / GROESSE; q[..., 1] = 1 - q[..., 1]; q = q * 0 - 1 if st in KEIN_LICHT else q;      # KEIN_LICHT mit lochschatten: wirft nur Schatten
        a = f * mittel.get(st if 't' not in STOFF[st] or callable(STOFF[st]['t']) else STOFF[st]['t'], np.ones(3)) * np.array(STOFF[st].get('farbe', (1, 1, 1))[:3]); gl = STOFF[st].get('backt')
        tuv.append(u.reshape(-1, 2)); mnr.append(np.full(len(p), loch.index(st) + 1 if st in loch else 0, 'i'))
        pos.append(p.reshape(-1, 3)); nrm.append(n.reshape(-1, 3)); uv.append(q.reshape(-1, 2)); alb.append(np.broadcast_to(a, p.shape).reshape(-1, 3)); gr.append(np.full(len(p), p.shape[1])); glut.append(np.broadcast_to(np.array(gl[:3]) * gl[3] if gl else np.zeros(3), p.shape).reshape(-1, 3))
    pos, nrm, uv, alb, gr, glut = map(np.concatenate, (pos, nrm, uv, alb, gr, glut)); dreh = lambda a: np.stack([a[:, 0], -a[:, 2], a[:, 1]], 1)
    me = bpy.data.meshes.new('welt'); n = len(pos); me.vertices.add(n); me.vertices.foreach_set('co', dreh(pos).astype('f').ravel()); me.loops.add(n); me.loops.foreach_set('vertex_index', np.arange(n, dtype='i')); me.polygons.add(len(gr)); me.polygons.foreach_set('loop_start', (np.cumsum(gr) - gr).astype('i'))
    me.update(); me.uv_layers.new(name='licht').data.foreach_set('uv', uv.astype('f').ravel()); fa = me.color_attributes.new('alb', 'FLOAT_COLOR', 'CORNER'); fa.data.foreach_set('color', np.concatenate([np.clip(alb, .02, .85), np.ones((n, 1))], 1).astype('f').ravel()); fg = me.color_attributes.new('glut', 'FLOAT_COLOR', 'CORNER'); fg.data.foreach_set('color', np.concatenate([glut, np.ones((n, 1))], 1).astype('f').ravel()); me.normals_split_custom_set(dreh(nrm).astype('f')); ob = bpy.data.objects.new('welt', me); s.collection.objects.link(ob)
    im = bpy.data.images.new('licht', GROESSE, GROESSE, alpha=True, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
    m = bpy.data.materials.new('b'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); o = t.nodes.new('ShaderNodeOutputMaterial'); d = t.nodes.new('ShaderNodeBsdfDiffuse'); a = t.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'alb'; i = t.nodes.new('ShaderNodeTexImage'); i.image = im; t.links.new(a.outputs['Color'], d.inputs[0]); leucht = glut.max() > 0; t.links.new(d.outputs[0], o.inputs[0])
    if leucht: ag = t.nodes.new('ShaderNodeAttribute'); ag.attribute_name = 'glut'; em = t.nodes.new('ShaderNodeEmission'); ad = t.nodes.new('ShaderNodeAddShader'); t.links.new(ag.outputs['Color'], em.inputs[0]); t.links.new(d.outputs[0], ad.inputs[0]); t.links.new(em.outputs[0], ad.inputs[1]); t.links.new(ad.outputs[0], o.inputs[0])
    t.nodes.active = i; i.select = True; me.materials.append(m)
    if loch:                                              # Stoffe mit Löchern: für Schattenstrahlen durchsichtig, für das Backen selbst (Kamerastrahl) dicht
        lu = me.uv_layers.new(name='bild', do_init=False); q = np.concatenate(tuv).astype('f'); q[:, 1] = 1 - q[:, 1]; lu.data.foreach_set('uv', q.ravel()); me.uv_layers.active = me.uv_layers['licht']; me.uv_layers['licht'].active_render = True; me.polygons.foreach_set('material_index', np.concatenate(mnr))
        for n in loch:
            b = tex[n if callable(STOFF[n]['t']) else STOFF[n]['t']]['farbe'].convert('RGBA'); b = b.resize((min(1024, b.width), min(1024, b.height)), Image.LANCZOS); bi = bpy.data.images.new('loch_' + n, b.width, b.height); bi.colorspace_settings.name = 'Non-Color'; al = feld(b)[::-1, :, 3:]; bi.pixels.foreach_set(np.concatenate([al, al, al, np.ones_like(al)], 2).astype('f').ravel()); lm = m.copy(); lm.name = 'loch_' + n; t = lm.node_tree
            uvk, ti, lp, mal, mx, tr, mi = (t.nodes.new('ShaderNode' + k) for k in ('UVMap', 'TexImage', 'LightPath', 'Math', 'Math', 'BsdfTransparent', 'MixShader')); uvk.uv_map = 'bild'; ti.image = bi; mal.operation = 'MULTIPLY'; mal.inputs[1].default_value = STOFF[n]['lochschatten']; mx.operation = 'MAXIMUM'; aus = next(k for k in t.nodes if k.type == 'OUTPUT_MATERIAL'); vor = aus.inputs[0].links[0].from_socket
            for x, y in ((uvk.outputs[0], ti.inputs[0]), (ti.outputs[0], mal.inputs[0]), (mal.outputs[0], mx.inputs[0]), (lp.outputs['Is Camera Ray'], mx.inputs[1]), (mx.outputs[0], mi.inputs[0]), (tr.outputs[0], mi.inputs[1]), (vor, mi.inputs[2]), (mi.outputs[0], aus.inputs[0])): t.links.new(x, y)
            ziel_ = next(k for k in t.nodes if k.type == 'TEX_IMAGE' and k.image == im); t.nodes.active = ziel_; ziel_.select = True; me.materials.append(lm)
        c.transparent_max_bounces = 12
    # Schilder und andere Stoffe aus KEIN_LICHT mit eigener Insel: bekommen Licht, werfen aber keinen Schatten (sonst wären sie schwarz)
    eigene = np.bincount(np.concatenate([np.unique(q[7]) for q in STUECKE if q[7].min() >= 0]), minlength=len(P)) == 1; geist = [q for q in STUECKE if q[0] in KEIN_LICHT and not re.search('_(fern|glas|leuchtet)$', q[0]) and q[7].min() >= 0 and eigene[q[7]].all()]; gb = None
    if geist:
        gp, gn, gu = (dreh(np.concatenate([q[i].reshape(-1, 3) for q in geist])).astype('f') for i in (2, 3, 3)); gu = np.concatenate([((P[q[7]][:, None] + q[6] * G[q[7]][:, None]) / GROESSE).reshape(-1, 2) for q in geist]).astype('f'); gu[:, 1] = 1 - gu[:, 1]; ge = np.concatenate([np.full(len(q[2]), q[2].shape[1]) for q in geist]); gm = bpy.data.meshes.new('geist'); gm.vertices.add(len(gp)); gm.vertices.foreach_set('co', gp.ravel()); gm.loops.add(len(gp)); gm.loops.foreach_set('vertex_index', np.arange(len(gp), dtype='i')); gm.polygons.add(len(ge)); gm.polygons.foreach_set('loop_start', (np.cumsum(ge) - ge).astype('i'))
        gm.update(); gm.uv_layers.new(name='licht').data.foreach_set('uv', gu.ravel()); gm.color_attributes.new('alb', 'FLOAT_COLOR', 'CORNER').data.foreach_set('color', np.full(len(gp) * 4, .5, 'f')); gm.normals_split_custom_set(gn); gb = bpy.data.objects.new('geist', gm); s.collection.objects.link(gb); gm.materials.append(m); [setattr(gb, 'visible_' + a, False) for a in ('camera', 'diffuse', 'glossy', 'transmission', 'volume_scatter', 'shadow')]
    # Umgebung: Wasser, Kai, Himmel, Sonne, Lampen
    def flaeche(x, y, z, b, h, f): bpy.ops.mesh.primitive_plane_add(size=1, location=(x, y, z)); q = bpy.context.object; q.scale = (b, h, 1); mm = bpy.data.materials.new('f'); mm.use_nodes = True; mm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*f, 1); mm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1; mm.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0; q.data.materials.append(mm)
    if LICHT['boden']: flaeche(0, 0, LICHT['bodenhoehe'], 2000, 2000, LICHT['boden'])
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; t = w.node_tree; t.nodes.clear(); so = ORT.karte['sonne']; H, B = 128, 256; el = (np.arange(H) + .5) / H * math.pi - math.pi / 2; az = (np.arange(B) + .5) / B * math.tau - math.pi
    dx, dy, dz = np.cos(el)[:, None] * np.cos(az)[None], np.cos(el)[:, None] * np.sin(az)[None], np.repeat(np.sin(el)[:, None], B, 1); zur = dx * so[0] + dy * -so[2] + dz * so[1]; h = np.clip(dz, 0, 1)[..., None]
    zen, hor, hof = (np.array(LICHT[k]) for k in ('zenit', 'horizont', 'glut')); e = zen * h ** .55 + hor * (1 - h ** .55) + hof * (np.clip(zur, 0, 1)[..., None] ** 5) * .9 + hof * (np.clip(zur, 0, 1)[..., None] ** 40) * 1.6; e = np.where(dz[..., None] < 0, .1, e) * LICHT['himmel']
    hi = bpy.data.images.new('himmel', B, H, float_buffer=True); hi.colorspace_settings.name = 'Non-Color'; hi.pixels.foreach_set(np.concatenate([e, np.ones((H, B, 1))], -1).astype('f').ravel()); et = t.nodes.new('ShaderNodeTexEnvironment'); et.image = hi; bg = t.nodes.new('ShaderNodeBackground'); wo = t.nodes.new('ShaderNodeOutputWorld'); t.links.new(et.outputs[0], bg.inputs[0]); t.links.new(bg.outputs[0], wo.inputs[0])
    from mathutils import Vector
    li = bpy.data.lights.new('s', 'SUN'); li.energy = LICHT['sonne']; li.color = LICHT['farbe']; li.angle = math.radians(LICHT['winkel']); q = bpy.data.objects.new('s', li); q.rotation_euler = Vector((-so[0], so[2], -so[1])).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(q)
    for a in LAMPEN:
        li = bpy.data.lights.new('l', dict(punkt='POINT', spot='SPOT', flaeche='AREA')[a['art']]); li.energy = a['watt']; li.color = a.get('farbe', (1, .8, .55)); r_ = Vector(a.get('ziel', (0, -1, 0)))
        if a['art'] == 'flaeche': li.shape = 'RECTANGLE'; li.size, li.size_y = a.get('masse', (1, 1))
        else: li.shadow_soft_size = a.get('groesse', .1)
        if a['art'] == 'spot': li.spot_size = a.get('winkel', 2.5); li.spot_blend = a.get('weich', .6)
        x, y, z = a['ort']; q = bpy.data.objects.new('l', li); q.location = (x, -z, y); q.rotation_euler = Vector((r_[0], -r_[2], r_[1])).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(q)
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); gb and gb.select_set(True); bpy.context.view_layer.objects.active = ob; b = s.render.bake; b.margin = 0; b.use_clear = True; c.use_auto_tile = False if hasattr(c, 'use_auto_tile') else None
    def back(art, filt=None): (bpy.ops.object.bake(type=art, pass_filter=filt, margin=0) if filt else bpy.ops.object.bake(type=art, margin=0)); r = np.zeros(GROESSE * GROESSE * 4, 'f'); im.pixels.foreach_get(r); a = r.reshape(GROESSE, GROESSE, 4)[::-1]; return a[..., :3].copy(), a[..., 3].copy()
    sag(f'backe {len(gr)} Flächen, {STRAHLEN} Strahlen'); r, da = back('DIFFUSE', {'DIRECT', 'INDIRECT'}); sag('Licht fertig'); c.samples = 1; no, da = back('NORMAL'); da = np.abs(no).sum(-1) > .01; fuelle(r, da); fuelle(no, da); no = no * 2 - 1; dehne(r, P, G); dehne(no, P, G); np.save(f'{ORT.zw}/roh.npy', r)
    return entrausche(bpy, r, no)

def entrausche(bpy, r, no):
    s = bpy.data.scenes.new('k'); bpy.context.window.scene = s if bpy.context.window else s; s.render.engine = 'CYCLES'; s.cycles.samples = 1; s.render.compositor_device = 'CPU'; t = bpy.data.node_groups.new('k', 'CompositorNodeTree'); s.compositing_node_group = t; t.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor'); d = t.nodes.new('CompositorNodeDenoise')
    for a, ein in ((r, 'Image'), (no, 'Normal')):
        im = bpy.data.images.new(ein, GROESSE, GROESSE, float_buffer=True, alpha=True); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(np.concatenate([a[::-1], np.ones((*a.shape[:2], 1), 'f')], -1).astype('f').ravel()); im.update(); i = t.nodes.new('CompositorNodeImage'); i.image = im; t.links.new(i.outputs[0], d.inputs[ein])
    d.inputs['HDR'].default_value = True; o = t.nodes.new('NodeGroupOutput'); t.links.new(d.outputs[0], o.inputs[0]); s.render.resolution_x = s.render.resolution_y = GROESSE; s.render.resolution_percentage = 100; s.camera = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(s.camera)
    s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '32'; s.render.filepath = f'{ORT.zw}/glatt.exr'; bpy.ops.render.render(write_still=True, scene='k'); i = bpy.data.images.load(s.render.filepath); i.colorspace_settings.name = 'Non-Color'; a = np.zeros(GROESSE * GROESSE * 4, 'f'); i.pixels.foreach_get(a); sag('entrauscht'); return a.reshape(GROESSE, GROESSE, 4)[::-1, :, :3].copy()

# ---------------------------------------------------------------- GLB schreiben
def glb(tex, P, G, ziel):
    j = dict(asset=dict(version='2.0', generator='weltbau.py'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], textures=[], images=[], samplers=[dict(wrapS=10497, wrapT=10497, minFilter=9987, magFilter=9729)], accessors=[], bufferViews=[], extensionsUsed=['EXT_texture_webp'], extensionsRequired=['EXT_texture_webp']); bin_ = bytearray()
    def sicht(b, ziel=None): bin_.extend(b'\0' * (-len(bin_) % 4)); j['bufferViews'].append(dict(buffer=0, byteOffset=len(bin_), byteLength=len(b), **(dict(target=ziel) if ziel else {}))); bin_.extend(b); return len(j['bufferViews']) - 1
    def zugriff(a, typ, ct, ziel, **o): j['accessors'].append(dict(bufferView=sicht(a.tobytes(), ziel), componentType=ct, count=a.size if typ == 'SCALAR' else len(a), type=typ, **o)); return len(j['accessors']) - 1
    schon = {}
    def textur(name, art, b, q):
        if (name, art) not in schon: p = io.BytesIO(); b.save(p, 'WEBP', quality=q, method=5); j['images'].append(dict(mimeType='image/webp', bufferView=sicht(p.getvalue()), name=f'{name}_{art}')); j['textures'].append(dict(sampler=0, extensions=dict(EXT_texture_webp=dict(source=len(j['images']) - 1)))); schon[name, art] = len(j['textures']) - 1; BILD[f'{name}_{art}'] = len(p.getvalue())
        return dict(index=schon[name, art])
    BILD, stoffnr = {}, {}
    for n in dict.fromkeys(s[0] for s in STUECKE):
        d = STOFF[n]; q = d['t'] if isinstance(d.get('t'), str) else n; t = tex.get(q, {}); m = dict(name=n, pbrMetallicRoughness=dict(metallicFactor=1. if 'orm' in t else 0., roughnessFactor=1. if 'orm' in t else d.get('rau', .7))); p = m['pbrMetallicRoughness']
        if 'farbe' in t: p['baseColorTexture'] = textur(q, 'farbe', t['farbe'], d.get('guete', 80))
        if 'farbe' in d: p['baseColorFactor'] = list(d['farbe'])
        if 'orm' in t: p['metallicRoughnessTexture'] = textur(q, 'orm', t['orm'], 74)
        if 'normal' in t and not n.endswith('_fern'): m['normalTexture'] = textur(q, 'normal', t['normal'], 80)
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

TEXTUREN = set()                                         # von bild() gelesen, für die Lizenzliste
def lizenzen():
    f = {x['uid'][:8]: x for x in json.load(open(f'{S}/objav/frei.json'))}; d = f'welten/{ORT.id}/welt.glb'
    L = [dict(datei=d, titel='Texturen ' + ', '.join(sorted(TEXTUREN)), urheber='ambientCG (Lennart Demes)', url='https://ambientcg.com', lizenz='CC0 1.0', geaendert='Farben angepasst, zu Atlanten zusammengesetzt')] if TEXTUREN else []
    for m in MODELLE.values(): x = f[m['q']]; L.append(dict(datei=d, titel=x['name'], urheber=x['user'], url=x['url'], lizenz={'by': 'CC BY 4.0', 'cc0': 'CC0 1.0'}[x['lic']], geaendert='Maße angepasst, vereinfacht, Texturen verkleinert'))
    json.dump(L + EXTRA_LIZENZEN, open(f'{WURZEL}/docs/lizenzen-{ORT.id}.json' if ORT.ziel == ORT.welt else f'{ORT.ziel}/lizenzen-{ORT.id}.json', 'w'), ensure_ascii=False, indent=1)
EXTRA_LIZENZEN = []                                      # z. B. das Himmelsfoto
def fertige(baue):
    """Alles bauen und schreiben. Backen läuft hinter einer Sperre, damit sich die Welten nicht gegenseitig die Kerne nehmen."""
    dt = lade_dinge() if MODELLE else None; baue(); sag('Netz steht:', sum(len(s[2]) for s in STUECKE), 'Flächen'); P, G = packe()
    tex = {n: d['t']() for n, d in STOFF.items() if callable(d.get('t'))}
    if dt: tex['dinge'] = dt
    sag('Texturen fertig')
    if '--ohne-netz' not in sys.argv:
        glb(tex, P, G, f'{ORT.zw}/roh.glb'); subprocess.run([GLTF, 'meshopt', f'{ORT.zw}/roh.glb', f'{ORT.ziel}/welt.glb', '--quantize-position', '16', '--quantize-texcoord', '16', '--quantize-normal', '10'], check=True, capture_output=True); sag('welt.glb', os.path.getsize(f'{ORT.ziel}/welt.glb') // 1000, 'kB'); lizenzen()
    if '--ohne-licht' not in sys.argv:
        with open('/tmp/freihafen-backen.sperre', 'w') as sp:
            sag('warte auf die Kerne'); fcntl.flock(sp, fcntl.LOCK_EX); r = backe(tex, P, G)
        r = np.maximum(r, 0) * math.pi; dehne(r, P, G); np.save(f'{ORT.zw}/glatt.npy', r); offen = 1.
        if BODEN: b = np.concatenate([r[P[f[4]][1]:P[f[4]][1] + G[f[4]][1], P[f[4]][0]:P[f[4]][0] + G[f[4]][0]].reshape(-1, 3) for f in BODEN]); b = b[b.max(-1) > .02]; offen = round(float(np.median(b.mean(1))), 3)
        skala = float(np.percentile(r[r.max(-1) > .01], 99.6)); a = np.clip(r / skala, 0, 1); a = np.where(a > .0031308, 1.055 * a ** (1 / 2.4) - .055, a * 12.92); als(a).save(f'{ORT.ziel}/licht.webp', quality=90, method=6)
        json.dump(dict(skala=round(skala, 4), sonne=dict(farbe=list(LICHT['farbe']), staerke=LICHT['sonne']), himmel=dict(farbe=[round(float(x), 3) for x in np.array(LICHT['zenit']) / max(LICHT['zenit'])], staerke=LICHT['himmel'], offen=offen)), open(f'{ORT.ziel}/licht.json', 'w')); sag('licht.webp', os.path.getsize(f'{ORT.ziel}/licht.webp') // 1000, 'kB, skala', round(skala, 2), 'offen', offen)

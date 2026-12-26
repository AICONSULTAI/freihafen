/* Eine laufende Runde: Eingabe → Zielhilfe → Bewegung → Schuss → Partie (beim Gastgeber) oder Leitung (beim Gast) → Bild und Ton.
   Fremde Figuren kommen bei allen aus dem Puffer, die eigene läuft sofort. */
import { Vector3 } from 'three';
import { FIGUR, BEWEGUNG, WAFFEN, GRANATE, REGELN, NETZ_TAKT, PROTO, TEAMNAMEN, LEITER, klemme, mische, winkel, vorwaerts } from './konfig.js';
import { bewege, trefferFigur } from './physik.js';
import { Partie } from './partie.js';
import { Bots } from './ki.js';
import { Puffer, packe, entpacke } from './abgleich.js';
import { Auftrag } from './auftrag.js';

const v = new Vector3(), v2 = new Vector3(), runde2 = z => Math.round(z * 100) / 100;

export class Spiel {
  constructor(teile) {
    Object.assign(this, teile);   // buehne karte welt figuren waffen effekte ziele klang hud steuerung hilfe einst beiRaum beiEnde
    this.zeit = 0; this.laeuft = false; this.leitung = null; this.pause = false; this.auftrag = new Auftrag(this);
    this.steuerung.el?.addEventListener('pointerdown', () => { this.getippt = true; });   // beim Zuschauen: weiter zum Nächsten
  }

  /* Andere Welt: Karte und Kollision tauschen. Nur zwischen zwei Runden. */
  neueWelt(karte, welt) { this.ende(); this.karte = karte; this.welt = welt; this.hud.karte(karte); this.klang.welt?.(karte.stimmung?.klang || 'hafen'); }
  /* Stoff eines Körpers für Einschlag, Schritt und Ton: metall beton holz glas schnee erde blatt wasser */
  stoff(k) { return !k || k.art === 'boden' ? this.karte.boden || 'beton' : k.art === 'wasser' ? 'wasser' : this.karte.stoffe?.[k.art] || 'metall'; }
  unter(x, y, z) { const h = this.welt.strahl(x, y + .3, z, 0, -1, 0, 1.2); return this.stoff(h?.koerper); }

  /* ---------- Anfang und Schluss ---------- */
  /* gaeste: Map(Leitungs-id → {name}) aus dem Wartezimmer */
  gastgeber({ name, leitung = null, gaeste = new Map(), welt: _, ...o }) {   // o.welt ist nur die Kennung, geladen hat sie schon main.js
    this._anfang(o.modus, leitung);
    this.partie = new Partie({ ...o, karte: this.karte, welt: this.welt }); this.bots = new Bots({ karte: this.karte, welt: this.welt, partie: this.partie });
    this.ich = this.partie.beitritt(name); this.gaeste = new Map();
    if (leitung) { leitung.beiPaket = (von, p) => this._vomGast(von, p); leitung.beiWeg = von => this._gastWeg(von); leitung.beiDa = () => {}; for (const [von, g] of gaeste) this._gastDa(von, g.name); }
    this._raum();
  }
  gast({ leitung, raum }) {
    this._anfang(raum.modus, leitung); this.zurueck(raum); }
  /* Neue Liste vom Gastgeber. Nach einer Unterbrechung ist man womöglich auf einem anderen Platz. */
  zurueck(raum) { if (raum.ich !== this.ich) { this.lebt = false; this.startNr = -1; this.totZeit = -9; } this.ich = raum.ich; this._nimmRaum(raum); }
  _anfang(modus, leitung) {
    this.ende(); this.modus = REGELN[modus]?.name ? modus : 'jeder'; this.regel = REGELN[this.modus]; this.teams = !!this.regel.teams; this.leitung = leitung; this.zuschau = null; this.laeuft = true; this.pause = false; this.puffer = new Puffer(); this.stand = null; this.leute = new Map(); this.partie = this.bots = null;
    this.f = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, amBoden: true }; this.blick = this.neig = 0; this.lebt = false; this.startNr = -1; this.zoom = 0; this.stoss = 0; this.rueck = 0; this.ruhig = 0;
    this.sende = 0; this.ping = 0; this.pingSeit = 0; this.schritt = 0; this.warAmBoden = true; this.fremd = new Map(); this.gefeuert = new Map(); this.tod = null; this.imVisier = 0; this.fertig = null;
    this._ausruesten(); this.funde = []; this.waffen.sichtbar(true); this.hud.zeige(true); this.klang.umgebung(true); this.auftrag.neu(); this.dabeiSeit = this.zeit;
  }
  ende() {
    if (!this.laeuft) return; this.laeuft = false; this.leitung = null; this.partie = this.bots = null;
    this.figuren.leere(); this.auftrag.leere(); this.zuschau = null; this.hud.zeige(false); this.hud.tot(null); this.hud.zuschauen?.(null); this.hud.rang(null); this.waffen.sichtbar(false); this.karte.fundorte.forEach((_, i) => this.buehne.fundZeigen(i, true));
  }
  _ausruesten(art) {
    if (this.modus === 'leiter') { this.platz = 0; this.leiterWaffe(art && WAFFEN[art] ? art : LEITER[0], true); this.naechster = 0; this.granaten = GRANATE.start; return; }
    const m = a => ({ art: a, mag: WAFFEN[a].magazin, res: WAFFEN[a].reserve });
    this.tasche = [m('gewehr'), m('pistole')]; this.platz = 0; this.laedtBis = 0; this.wechselBis = 0; this.naechster = 0; this.waffen.setze('gewehr', true); this.granaten = GRANATE.start;
  }
  /* Waffenwechsel: es gibt immer nur die eine, mit unbegrenztem Vorrat */
  leiterWaffe(art, sofort) { const h = { art, mag: WAFFEN[art].magazin, res: Infinity }; this.tasche = [h, h]; this.laedtBis = this.ladeGleich = 0; this.wechselBis = sofort ? 0 : this.zeit + .35; this.stufeSeit = this.zeit; this.waffen.setze(art, sofort); }
  get inHand() { return this.tasche[this.platz]; }

  /* ---------- Gastgeber ---------- */
  _gastDa(von, name) { const id = this.partie.beitritt(name); if (id < 0) { this.leitung.sende({ m: 'voll' }, { an: von, sicher: true }); return; } this.gaeste.set(von, id); this._raum(); }
  _gastWeg(von) { const id = this.gaeste.get(von); if (id === undefined) return; this.gaeste.delete(von); this.partie.austritt(id); this._raum(); }
  _raum() {
    const s = [...this.partie.spieler.values()].map(p => [p.id, p.name, p.bot ? 1 : 0, p.team, p.farbe]), r = { m: 'raum', welt: this.karte.id, modus: this.modus, laeuft: 1, s };
    this._nimmRaum(r); if (this.leitung) for (const [von, id] of this.gaeste) this.leitung.sende({ ...r, ich: id }, { an: von, sicher: true });
  }
  _vomGast(von, p) {
    if (!p || typeof p !== 'object') return; const id = this.gaeste.get(von);
    if (p.m === 'moin') { if (p.proto !== PROTO) this.leitung.sende({ m: 'alt' }, { an: von, sicher: true }); else if (p.welt !== this.karte.id) this.leitung.sende({ m: 'welt', welt: this.karte.id }, { an: von, sicher: true }); else if (id === undefined) this._gastDa(von, String(p.name || 'Gast').slice(0, 14)); else this._raum(); return; }
    if (id === undefined) return;
    if (p.m === 'l' && Array.isArray(p.l)) { const l = p.l; this.partie.lage(id, { x: l[0], y: l[1], z: l[2], vx: l[3], vy: l[4], vz: l[5], blick: l[6], neig: l[7], amBoden: !!(l[8] & 1), sprint: !!(l[8] & 2), zoom: !!(l[8] & 4), waffe: l[9], startNr: l[10] }); }
    else if (p.m === 's') this.partie.schuss(id, p); else if (p.m === 'g') this.partie.granate(id, p); else if (p.m === 'p') this.leitung.sende({ m: 'q', t: p.t }, { an: von });
  }
  /* Rechnet die Partie einen Schritt weiter. Läuft auch, wenn der Gastgeber die Seite kurz verlässt (main.js). */
  rechne(dt) {
    const p = this.partie; if (!p) return;
    this.bots.tick(dt); p.tick(dt); const e = p.ereignisse();
    if (e.length) {
      let neu = false; for (const x of e) if (x.e === 'da' || x.e === 'weg') neu = true;
      if (this.leitung && this.gaeste.size) { const wichtig = e.filter(x => x.e !== 'schuss'), rest = e.filter(x => x.e === 'schuss'); if (wichtig.length) this.leitung.sende({ m: 'e', e: wichtig }, { sicher: true }); if (rest.length) this.leitung.sende({ m: 'e', e: rest }); }
      if (neu) this._raum(); for (const x of e) this._ereignis(x);
    }
    this.taktRest = (this.taktRest || 0) + dt;
    if (this.taktRest >= NETZ_TAKT) { this.taktRest %= NETZ_TAKT; const s = p.stand(); this._nimmStand(s); if (this.leitung && this.gaeste.size) this.leitung.sende({ m: 'z', z: packe(s) }); }
  }

  /* ---------- Gast ---------- */
  vomGastgeber(p) {
    if (!p || typeof p !== 'object' || !this.laeuft) return;
    if (p.m === 'z') { const s = entpacke(p.z); if (s) this._nimmStand(s); }
    else if (p.m === 'e' && Array.isArray(p.e)) for (const x of p.e) { try { this._ereignis(x); } catch (f) { console.warn('Ereignis', x?.e, f); } }
    else if (p.m === 'q') this.ping = mische(this.ping || performance.now() - p.t, performance.now() - p.t, .3);
  }

  /* ---------- Gemeinsam ---------- */
  _nimmRaum(r) {
    const da = new Set();
    for (const [id, name, bot, team, farbe] of r.s) { const alt = this.leute.get(id), neu = { id, name, bot, team, farbe, ich: id === this.ich }; da.add(id); this.leute.set(id, neu); if (!alt || alt.name !== name || alt.farbe !== farbe || alt.ich !== neu.ich) { if (alt && !alt.ich) this.figuren.weg(id); if (!neu.ich) this.figuren.neu(id, { name, farbe, feind: this._feind(neu, r) }); } }
    for (const id of [...this.leute.keys()]) if (!da.has(id)) { this.leute.delete(id); this.figuren.weg(id); }
    this.beiRaum?.();
  }
  _feind(p, r) { if (!this.teams) return true; const ich = r.s.find(s => s[0] === this.ich); return !ich || ich[3] !== p.team; }
  _nimmStand(s) {
    this.stand = s; this.puffer.nimm(s, this.zeit); s.funde.forEach((da, i) => { if (this.funde[i] !== da) { this.funde[i] = da; this.buehne.fundZeigen(i, !!da); } });
    const ich = this.selbst = s.s.find(p => p.id === this.ich); if (ich) { if (Math.abs(ich.granaten - this.granaten) && this.zeit > (this.wurfZeit || 0) + .6) this.granaten = ich.granaten; if (ich.lebt && !this.lebt && ich.startNr !== this.startNr && ich.startNr >= 0 && this.zeit > (this.totZeit || 0) + 1) this._start({ x: ich.x, y: ich.y, z: ich.z, blick: ich.blick, nr: ich.startNr, w: ich.sonder }); if (this.modus === 'leiter' && ich.lebt && this.lebt && ich.sonder !== this.tasche[0].art && this.zeit > this.stufeSeit + .8) this.leiterWaffe(ich.sonder); }
    const da = new Set(); for (const g of s.g) { da.add(g.nr); this.effekte.granate(g.nr, g); } for (const nr of this.granatenDa || []) if (!da.has(nr)) this.effekte.granate(nr, null); this.granatenDa = da;
  }
  _start(e) {
    Object.assign(this.f, { x: e.x, y: e.y, z: e.z, vx: 0, vy: 0, vz: 0, amBoden: true }); this.blick = e.blick; this.neig = 0; this.lebt = true; this.startNr = e.nr; this.tod = null; this.zoom = 0; this.rueck = 0; this.zuschau = null; this.hud.zuschauen?.(null); this.hilfe.vergiss?.(); this._ausruesten(e.w); this.hud.tot(null); this.waffen.sichtbar(true); this.klang.ich('start');
  }
  _ereignis(x) {
    if (this.auftrag.ereignis(x)) return; const eigen = x.id === this.ich, F = this.fremd.get(x.id);
    switch (x.e) {
      case 'schuss': {
        this.gefeuert.set(x.id, this.zeit); if (eigen) return; this.figuren.feuer(x.id); this.klang.schuss(x.w, x.a);
        this.figuren.muendung(x.id, v); if (!F) v.set(...x.a); this.effekte.muendung(v, null);
        const farbe = this.leute.get(x.id)?.farbe; x.n.forEach((n, i) => { if (i < 4) this.effekte.spur(v, v2.set(...n), farbe); this._einschlag(x.a, n, i < 2); }); break;
      }
      case 'treffer': {
        const ziel = this.fremd.get(x.an);
        if (x.von === this.ich && x.an !== this.ich) { if (x.tot) { this.hud.treffer(x.z, true); this.klang.ich('tot'); } else if (x.z === 'knall') { this.hud.treffer('rumpf', false); this.klang.ich('treffer'); } }
        if (x.an === this.ich) { const q = this.fremd.get(x.von); if (q) this.hud.schaden(winkel(Math.atan2(-(q.x - this.f.x), -(q.z - this.f.z)) - this.blick)); this.klang.ich('getroffen'); this.buehne.stoss(klemme(x.s / 60, .15, .8)); this._brumm(30); }
        else if (ziel) { this.figuren.treffer(x.an); if (x.von !== this.ich) this.effekte.treffer(v.set(ziel.x, ziel.y + 1.25, ziel.z), this.leute.get(x.an)?.farbe); }
        break;
      }
      case 'tot': {
        const von = this.leute.get(x.von), an = this.leute.get(x.an), ziel = this.fremd.get(x.an);
        this.hud.abschuss({ von: von?.name, an: an?.name, vonFarbe: von?.farbe, anFarbe: an?.farbe, waffe: x.w, kopf: x.z === 'kopf', ich: x.von === this.ich || x.an === this.ich });
        if (x.an === this.ich) { this.lebt = false; this.totZeit = this.zeit; this.tod = { von: x.von, zeit: this.zeit, y: this.f.y }; this.waffen.sichtbar(false); this.klang.ich('ende'); this._brumm(120); this.hud.tot({ von: x.von === this.ich || x.von < 0 ? null : von?.name, farbe: von?.farbe, waffe: x.w, ...(x.platz ? { platz: x.platz, leute: this.leute.size } : {}) }); this.effekte.zerfall(v.set(this.f.x, this.f.y + 1, this.f.z), an?.farbe); }
        else if (ziel) { this.figuren.stirb(x.an, x.r || [0, 1]); this.effekte.zerfall(v.set(ziel.x, ziel.y + 1.1, ziel.z), an?.farbe); }
        break;
      }
      case 'start': if (eigen) this._start(x); break;
      case 'fund': {
        const ort = this.karte.fundorte[x.f]; if (ort) this.effekte.fund(v.set(ort.x, ort.y + .6, ort.z), x.art);
        if (!eigen) break; this.klang.ich('fund');
        if (WAFFEN[x.art]) { const w = WAFFEN[x.art]; this.tasche[1] = { art: x.art, mag: w.magazin, res: w.reserve }; this._nimm(1, true); this.hud.hinweis(`„${w.name}“ aufgenommen`, true); } else if (x.art === 'granaten') this.granaten = GRANATE.max;
        break;
      }
      case 'wurf': if (!eigen) { const q = this.fremd.get(x.id); if (q) this.klang.schritt([q.x, q.y + 1.5, q.z], 'metall', true); } break;
      case 'knall': this.effekte.granate(x.nr, null); this.effekte.knall(v.set(x.x, x.y, x.z)); this.klang.knall([x.x, x.y, x.z]); this.buehne.stoss(klemme(1.4 - v.distanceTo(this.buehne.kamera.position) / 14, 0, 1)); break;
      case 'serie': { const p = this.leute.get(x.id); if (eigen) { this.klang.ich('serie'); this.hud.hinweis(`${x.n} am Stück`); } else if (p) this.hud.hinweis(`${p.name}: ${x.n} am Stück`, true); break; }
      case 'da': case 'weg': if (!x.bot && !eigen && this.leitung && this.zeit > this.dabeiSeit + 4) this.hud.hinweis(`${x.name} ist ${x.e === 'da' ? 'dabei' : 'weg'}`, true); break;
      case 'ende': this.fertig = x; this.hud.tot(null); this.hud.zuschauen?.(null); this.waffen.sichtbar(false); this.klang.ich('ende'); break;
      case 'neu': this.fertig = null; this.zuschau = null; this.auftrag.neu(); this.hud.rang(null); this.hud.tot(null); break;
    }
  }
  _brumm(ms) { if (this.einst.vibration) try { navigator.vibrate?.(ms); } catch { /* egal */ } }
  /* Endpunkt eines Schusses: Strahl noch einmal kurz vor dem Ende, um Fläche und Stoff zu finden */
  _einschlag(a, n, ton) {
    const dx = n[0] - a[0], dy = n[1] - a[1], dz = n[2] - a[2], l = Math.hypot(dx, dy, dz) || 1, t = Math.max(0, l - .6), h = this.welt.strahl(a[0] + dx / l * t, a[1] + dy / l * t, a[2] + dz / l * t, dx / l, dy / l, dz / l, 1);
    if (!h) return;
    const s = this.stoff(h.koerper); this.effekte.einschlag(v2.set(h.x, s === 'wasser' ? h.y + .05 : h.y, h.z), { x: h.nx, y: h.ny, z: h.nz }, s); if (ton) this.klang.einschlag(s, [h.x, h.y, h.z]);
  }

  /* ---------- Schießen ---------- */
  _nimm(platz, sofort) { if ((platz === this.platz && !sofort) || this.modus === 'leiter') return; this.platz = platz; this.laedtBis = 0; this.wechselBis = this.zeit + .35; this.waffen.setze(this.inHand.art); this.klang.ich('wechsel'); }
  _lade() { const h = this.inHand, w = WAFFEN[h.art]; if (this.laedtBis || h.mag >= w.magazin || h.res <= 0) return; this.laedtBis = this.zeit + w.laden; this.waffen.laden(w.laden); this.klang.ich('laden', w.laden); }
  streuung() { const w = WAFFEN[this.inHand.art], tempo = Math.hypot(this.f.vx, this.f.vz) / BEWEGUNG.gehen; return mische(w.streuung[0] * (1 + .5 * tempo), w.streuung[1] * (1 + .8 * tempo), this.zoom) * (this.f.amBoden ? 1 : 1.7) + this.stoss; }
  _schuss() {
    const h = this.inHand, w = WAFFEN[h.art];
    if (h.mag <= 0) { if (h.res > 0) this._lade(); else { if (this.zeit > this.naechster) this.klang.ich('leer'); this.naechster = this.zeit + .3; if (this.platz === 1) this._nimm(0); } return; }
    if (this.laedtBis) { if (h.mag > 0 && h.art === 'schrot') this.laedtBis = 0; else return; }
    this.naechster = Math.max(this.naechster + w.takt, this.zeit + w.takt * .6); h.mag--; this.gefeuert.set(this.ich, this.zeit);
    const a = [this.f.x, this.f.y + FIGUR.auge, this.f.z], n = [], t = new Map(), s = this.streuung(), bild = this.buehne.kamera;
    this.waffen.muendung(v); v.add(bild.position);
    for (let k = 0; k < w.kugeln; k++) {
      const r = Math.sqrt(Math.random()) * s, phi = Math.random() * 6.283, d = vorwaerts(this.blick + Math.cos(phi) * r / Math.max(.3, Math.cos(this.neig)), this.neig + Math.sin(phi) * r);
      const wand = this.welt.strahl(...a, ...d, w.reichweite); let weit = wand ? wand.t : w.reichweite, wen = null;
      for (const [id, q] of this.fremd) { if (!q.lebt || !q.gegner) continue; const g = trefferFigur(...a, ...d, weit, q); if (g && g.t < weit) { weit = g.t; wen = [id, g.zone]; } }
      const e = [a[0] + d[0] * weit, a[1] + d[1] * weit, a[2] + d[2] * weit]; n.push(e.map(runde2));
      if (wen) { const s2 = wen.join(); t.set(s2, (t.get(s2) || 0) + 1); this.effekte.treffer(v2.set(...e), this.leute.get(wen[0])?.farbe); } else if (wand) this._einschlag(a, e, k < 2); else this._einschlag(a, e, false);
      if (k < 5) this.effekte.spur(v, v2.set(...e), '#ffd9a0');
    }
    if (t.size) { const kopf = [...t.keys()].some(k => k.endsWith('kopf')); this.hud.treffer(kopf ? 'kopf' : 'rumpf', false); this.klang.ich(kopf ? 'kopf' : 'treffer'); }
    const m = { w: h.art, a: a.map(runde2), n, t: [...t].map(([k, zahl]) => { const [id, zone] = k.split(','); return [+id, zone, zahl]; }) };
    if (this.partie) this.partie.schuss(this.ich, m); else this.leitung.sende({ m: 's', ...m }, { sicher: true });
    this.waffen.feuer(); this.klang.schuss(h.art, null); this.buehne.stoss(w.rueck * 4);
    const kick = w.rueck * (1 - .35 * this.zoom); this.neig = klemme(this.neig + kick, -1.45, 1.45); this.rueck += kick * .7; this.blick += (Math.random() - .5) * kick * .7; this.stoss = Math.min(this.stoss + w.stoss, .05); this._brumm(w.kugeln > 1 || w.schaden > 50 ? 25 : 8);
    if (h.mag <= 0 && h.res > 0) this.ladeGleich = this.zeit + .25;
  }
  _wurf() {
    if (this.granaten <= 0 || this.zeit < (this.wurfZeit || 0) + .9) return; this.granaten--; this.wurfZeit = this.zeit; this.waffen.wurf(); this.klang.ich('granate');
    const d = vorwaerts(this.blick, this.neig), m = { a: [this.f.x + d[0] * .4, this.f.y + FIGUR.auge - .1 + d[1] * .4, this.f.z + d[2] * .4].map(runde2), v: [d[0] * GRANATE.wurf + this.f.vx * .5, d[1] * GRANATE.wurf + GRANATE.hoch, d[2] * GRANATE.wurf + this.f.vz * .5].map(runde2) };
    if (this.partie) this.partie.granate(this.ich, m); else this.leitung.sende({ m: 'g', ...m }, { sicher: true });
  }

  /* ---------- Je Bild ---------- */
  bild(dt) {
    if (!this.laeuft) return; const allein = !this.leitung; if (this.pause && allein) return; this.zeit += dt;
    if (this.partie) this.rechne(dt); this._fremde(dt);
    const e = this.steuerung.lese(dt); if (e.pause) this.beiPause?.();
    this._ich(dt, this.pause ? { vor: 0, seit: 0, dBlick: 0, dNeig: 0, art: e.art } : e); this._zuschauen(e); this._kamera(dt, e); this.auftrag.bild(dt); this._anzeige(dt, e);
    if (!this.partie && this.leitung) {
      this.sende += dt; this.pingSeit += dt; if (this.pingSeit > 1) { this.pingSeit = 0; this.leitung.sende({ m: 'p', t: performance.now() }); }
      if (this.sende >= 1 / 30 && this.lebt) { this.sende %= 1 / 30; const f = this.f; this.leitung.sende({ m: 'l', l: [runde2(f.x), runde2(f.y), runde2(f.z), runde2(f.vx), runde2(f.vy), runde2(f.vz), Math.round(winkel(this.blick) * 1e3) / 1e3, Math.round(this.neig * 1e3) / 1e3, (f.amBoden ? 1 : 0) | (this.sprintet ? 2 : 0) | (this.zoom > .5 ? 4 : 0), this.inHand.art, this.startNr] }); }
    } else if (this.partie && this.lebt) this.partie.lage(this.ich, { ...this.f, blick: this.blick, neig: this.neig, sprint: this.sprintet, zoom: this.zoom > .5, waffe: this.inHand.art, startNr: this.startNr });
  }
  _fremde(dt) {
    const lagen = this.puffer.lies(this.zeit), ich = this.leute.get(this.ich); let i = 0; this.pruef = ((this.pruef || 0) + 1) % 6;
    for (const [id, l] of lagen) {
      if (id === this.ich || !this.leute.has(id)) continue; let q = this.fremd.get(id); if (!q) this.fremd.set(id, (q = { id, sicht: false, sonne: 1, licht: 1, weg: 0 }));
      const p = this.leute.get(id); Object.assign(q, l); q.gegner = !this.teams || p.team !== ich?.team;
      if (i++ % 6 === this.pruef) { const k = this.buehne.kamera.position; q.sicht = q.lebt && this.welt.sicht(k.x, k.y, k.z, q.x, q.y + 1.5, q.z); q.sonne = this.buehne.sonneAn(this.welt, q.x, q.y + 1.1, q.z); this.figuren.sichtbar?.(id, q.sicht); }
      q.licht += (q.sonne - q.licht) * Math.min(1, dt * 8); this.figuren.licht(id, q.licht); this.figuren.setze(id, q);
      if (q.lebt && q.amBoden) { q.weg += Math.hypot(q.vx, q.vz) * dt; if (q.weg > (q.sprint ? 2.5 : 2)) { q.weg = 0; if (Math.hypot(q.x - this.f.x, q.z - this.f.z) < 22) this.klang.schritt([q.x, q.y, q.z], this.unter(q.x, q.y, q.z), q.sprint); } }
    }
    for (const id of this.fremd.keys()) if (!lagen.has(id) || !this.leute.has(id)) this.fremd.delete(id);
    this.figuren.bild(dt, this.buehne.kamera);
  }
  _ich(dt, e) {
    const f = this.f, w = WAFFEN[this.inHand.art];
    if (!this.lebt || this.fertig) { this.zoom = 0; this.sprintet = false; if (this.lebt) bewege(this.welt, f, { vor: 0, seit: 0, blick: this.blick }, dt); return; }
    /* Zielen */
    const ziele = []; for (const q of this.fremd.values()) if (q.lebt && q.gegner) ziele.push(q);
    const touch = e.art === 'touch', z = this.hilfe.wende({ blick: this.blick, neig: this.neig, dBlick: e.dBlick, dNeig: e.dNeig, auge: [f.x, f.y + FIGUR.auge, f.z], ziele, bewegt: !!(e.vor || e.seit), zoom: this.zoom > .5, waffe: this.inHand.art, staerke: e.art === 'maus' ? 0 : this.einst.hilfe, dt, sicht: (...a) => this.welt.sicht(...a) });
    this.blick = winkel(z.blick); this.neig = klemme(z.neig, -1.45, 1.45); this.visier = z.imVisier;
    const zurueck = this.rueck * Math.min(1, dt * 9); this.rueck -= zurueck; this.neig = klemme(this.neig - zurueck, -1.45, 1.45); this.stoss = Math.max(0, this.stoss - dt * .09);
    /* Automatisch feuern: erst, wenn das Fadenkreuz einen Moment auf dem Ziel liegt */
    this.imVisier = z.imVisier ? this.imVisier + dt : 0; let feuer = !!e.feuer;
    if (touch && this.einst.feuern === 'auto' && this.imVisier > .07) { const q = this.fremd.get(z.ziel), d = q ? Math.hypot(q.x - f.x, q.y - f.y, q.z - f.z) : 99; if (this.inHand.art === 'schrot' ? d < 13 : this.inHand.art === 'praezision' ? this.zoom > .85 || d < 9 : d < 60) feuer = true; }
    /* Waffe */
    if (e.wechsel) this._nimm(1 - this.platz); if (e.nachladen) this._lade(); if (e.granate) this._wurf();
    if (this.ladeGleich && this.zeit > this.ladeGleich) { this.ladeGleich = 0; if (this.inHand.mag <= 0) this._lade(); }
    if (this.laedtBis && this.zeit >= this.laedtBis) { const h = this.inHand, r = Math.min(WAFFEN[h.art].magazin - h.mag, h.res); h.mag += r; h.res -= r; this.laedtBis = 0; }
    const zoomt = e.zoom && !this.laedtBis && this.zeit > this.wechselBis; this.zoom = klemme(this.zoom + (zoomt ? dt : -dt) / .16, 0, 1);
    this.sprintet = !!e.sprint && !(this.teams && this.auftrag.traegt) && !feuer && !zoomt && e.vor > .3 && f.amBoden;
    /* Laufen */
    const vy = f.vy; bewege(this.welt, f, { vor: e.vor, seit: e.seit, blick: this.blick, sprint: this.sprintet, zoom: this.zoom > .5, springen: !!e.springen }, dt); const tempo = Math.hypot(f.vx, f.vz);
    if (e.springen && this.warAmBoden && !f.amBoden) this.klang.ich('sprung');
    if (f.amBoden && !this.warAmBoden && vy < -3) { this.klang.ich('landung'); this.effekte.landung(v.set(f.x, f.y, f.z)); this.buehne.stoss(klemme(-vy / 30, 0, .4)); } this.warAmBoden = f.amBoden;
    if (f.amBoden) { this.schritt += tempo * dt; if (this.schritt > (this.sprintet ? 2.5 : 2)) { this.schritt = 0; this.klang.schritt(null, this.unter(f.x, f.y, f.z), this.sprintet); } }
    if (feuer && this.zeit >= this.naechster && this.zeit > this.wechselBis) { this.naechster = Math.max(this.naechster, this.zeit - dt); this._schuss(); }
  }
  /* Mit nur einem Leben: nach dem Umkippen den Übrigen über die Schulter schauen, Tippen wechselt */
  _zuschauen(e) {
    const tipp = this.getippt || ((e.feuer || e.springen) && !this.warTipp); this.warTipp = !!(e.feuer || e.springen); this.getippt = false;
    if (!this.regel.einLeben || this.lebt || this.fertig || !this.stand || (this.tod && this.zeit - this.tod.zeit < 3.2)) return;
    const da = [...this.fremd.values()].filter(q => q.lebt).map(q => q.id).sort((a, b) => a - b); if (!da.length) return; const alt = this.zuschau?.id, i = da.indexOf(alt); if (i >= 0 && !(tipp && this.zeit > this.zuschau.seit + .3)) return;
    const id = i >= 0 ? da[(i + 1) % da.length] : da.includes(this.tod?.von) && alt === undefined ? this.tod.von : da.find(n => n > alt) ?? da[0], p = this.leute.get(id); this.zuschau = { id, seit: this.zeit, blick: this.fremd.get(id).blick }; this.tod = null; this.hud.tot(null); this.hud.zuschauen?.({ name: p?.name, farbe: p?.farbe });
  }
  _kamera(dt, e) {
    const k = this.buehne.kamera, f = this.f, ihn = this.zuschau && this.fremd.get(this.zuschau.id);
    if (ihn) {
      const b = this.zuschau.blick += winkel(ihn.blick - this.zuschau.blick) * Math.min(1, dt * 5), y = ihn.y + 1.75, d = [Math.sin(b) * .95, .31, Math.cos(b) * .95], w = this.welt.strahl(ihn.x, y, ihn.z, ...d, 3.6), weit = w ? Math.max(.5, w.t - .3) : 3.3;
      k.position.set(ihn.x + d[0] * weit, y + d[1] * weit, ihn.z + d[2] * weit); k.rotation.set(-.2, b, 0, 'YXZ');
    } else if (this.tod) {   // Umkippen und zum Schützen schauen
      const t = Math.min(1, (this.zeit - this.tod.zeit) / .7), q = this.fremd.get(this.tod.von); if (q) { const soll = Math.atan2(-(q.x - f.x), -(q.z - f.z)); this.blick += winkel(soll - this.blick) * Math.min(1, dt * 3); this.neig += (klemme(Math.atan2(q.y + 1.2 - f.y - .6, Math.hypot(q.x - f.x, q.z - f.z)), -.6, .9) - this.neig) * Math.min(1, dt * 3); }
      k.position.set(f.x, f.y + mische(FIGUR.auge, .55, t * t), f.z); k.rotation.set(this.neig, this.blick, .35 * t, 'YXZ');
    } else {
      this.augeY = this.augeY === undefined || Math.abs(this.augeY - f.y) > 1 || !f.amBoden ? f.y : mische(this.augeY, f.y, Math.min(1, dt * 18));   // Stufen glätten
      k.position.set(f.x, this.augeY + FIGUR.auge, f.z); k.rotation.set(this.neig, this.blick, 0, 'YXZ');
    }
    this.buehne.sichtfeld(mische(1, WAFFEN[this.inHand.art].zoom, this.zoom)); k.updateMatrixWorld(); this.klang.hoerer([k.position.x, k.position.y, k.position.z], ihn ? this.zuschau.blick : this.blick);
    if ((this.lichtTakt = (this.lichtTakt || 0) + 1) % 5 === 0) this.sonneHier = this.buehne.sonneAn(this.welt, f.x, f.y + 1.4, f.z); this.sonneWeich = mische(this.sonneWeich ?? 1, this.sonneHier ?? 1, Math.min(1, dt * 7)); this.waffen.licht(this.sonneWeich);
    this.waffen.zoom(this.zoom); this.waffen.bild(dt, { tempo: this.f.amBoden ? Math.hypot(f.vx, f.vz) : 0, amBoden: f.amBoden, sprint: this.sprintet, dBlick: e.dBlick || 0, dNeig: e.dNeig || 0 }); this.effekte.bild(dt);
  }
  _anzeige(dt, e) {
    const s = this.stand, ich = this.selbst; if (!s || !ich) return; const h = this.inHand, w = WAFFEN[h.art], teams = this.teams, mein = this.leute.get(this.ich), ihn = this.zuschau && this.fremd.get(this.zuschau.id), f = ihn || this.f, { kreise, ziele, ...mehr } = this.auftrag.felder(), einLeben = this.regel.einLeben;
    const punkte = []; for (const q of this.fremd.values()) if (q.lebt && (!q.gegner || q.sicht || this.zeit - (this.gefeuert.get(q.id) ?? -9) < 2)) punkte.push({ x: q.x, z: q.z, farbe: this.leute.get(q.id)?.farbe, feind: q.gegner });
    const andere = s.s.filter(p => p.id !== this.ich).reduce((m, p) => Math.max(m, p.punkte), 0);
    this.hud.bild({ leben: this.lebt ? ich.leben : 0, panzer: ich.panzer, schutz: ich.schutz, munition: h.mag, magazin: w.magazin, reserve: h.res, waffe: h.art, laedt: this.laedtBis ? 1 - (this.laedtBis - this.zeit) / w.laden : 0, granaten: this.granaten, zoom: this.zoom, streuung: this.streuung(), visier: !!this.visier && this.lebt, lebt: this.lebt,
      rest: s.rest, modus: this.modus, punkte: teams ? s.team[mein?.team ?? 0] : ich.punkte, fuehrung: teams ? s.team[1 - (mein?.team ?? 0)] : einLeben ? s.ziel?.uebrig ?? 0 : andere, ziel: this.regel.ziel, team: mein?.team, radar: { x: f.x, z: f.z, blick: ihn ? this.zuschau.blick : this.blick, punkte, kreise, ziele }, ...mehr, ping: this.partie ? 0 : Math.round(this.ping), fps: this.einst.fps ? this.fps : 0 });
    this.steuerung.zeige({ waffen: this.modus === 'leiter' ? [h.art] : this.tasche.map(t => t.art), platz: this.platz, granaten: this.granaten, laedt: this.laedtBis ? Math.max(.01, 1 - (this.laedtBis - this.zeit) / w.laden) : 0, munition: h.mag, magazin: w.magazin });
    if (this.art !== e.art) document.body.dataset.art = this.art = e.art;
    if (!this.lebt && !this.fertig && !einLeben) this.hud.wieder(Math.max(0, ich.wiederIn || 0));
    if (this.fertig || e.tabelle) this.hud.rang(this.rangliste(), { titel: this.fertig ? this._sieger() : this.regel.name, rest: this.fertig ? s.rest : null, team: teams ? s.team : null, ...(einLeben ? { spalten: ['Abschüsse'] } : {}) }); else if (this.tabelleAn) this.hud.rang(null); this.tabelleAn = !!(this.fertig || e.tabelle);
  }
  rangliste() { const eins = this.regel.einLeben; return this.stand.s.map(p => ({ ...this.leute.get(p.id), id: p.id, punkte: p.punkte, tode: p.tode, ...(eins ? { werte: [p.punkte], platz: p.platz || '' } : {}) })).filter(p => p.name).sort((a, b) => (this.teams ? a.team - b.team : 0) || (eins ? (a.platz || 0) - (b.platz || 0) : 0) || b.punkte - a.punkte || a.tode - b.tode); }
  _sieger() { const x = this.fertig; if (this.teams) return x.sieger < 0 ? 'Unentschieden' : `${TEAMNAMEN[x.sieger]} gewinnt`; const p = this.leute.get(x.sieger); return !p ? 'Unentschieden' : p.ich ? 'Gewonnen!' : `${p.name} ${this.regel.einLeben ? 'überlebt' : 'gewinnt'}`; }
}

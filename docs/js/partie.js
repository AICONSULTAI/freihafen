/* Die Partie, wie sie beim Gastgeber läuft: Figuren, Treffer, Granaten, Fundorte, Punkte.
   Platz 1 (`sonder`) ist die Pistole oder eine gefundene Waffe; `waffe` ist die gerade gehaltene. */
import { MAX_SPIELER, SCHRITT, FIGUR, BEWEGUNG, WAFFEN, GRANATE, LEBEN, REGELN, STUFEN, FARBEN, TEAMFARBEN, BOTNAMEN, klemme, winkel, vorwaerts } from './konfig.js';
import { wurfBahn } from './physik.js';
import { regelwerk, liegtAus } from './modi.js';

const VERLAUF = .6, LUFT = .25, ZONEN = ['beine', 'rumpf', 'kopf'];
const zahl = v => typeof v === 'number' && Number.isFinite(v);
const vektor = v => Array.isArray(v) && v.length === 3 && v.every(zahl);
const cm = v => Math.round(v * 100) / 100;
const abstand = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function zurStrecke(p, a, b) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
  const t = l ? klemme(((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / l, 0, 1) : 0;
  return abstand(p, [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t]);
}

export class Partie {
  constructor({ karte, welt, modus = 'jeder', minuten = REGELN.minuten, anzahl = MAX_SPIELER, stufe = 'normal', zufall = Math.random }) {
    this.karte = karte; this.welt = welt; this.zufall = zufall;
    this.modus = REGELN[modus]?.name ? modus : 'jeder'; this.regel = REGELN[this.modus]; this.teamspiel = !!this.regel.teams;
    this.stufe = STUFEN[stufe] ? stufe : 'normal';
    this.dauer = (zahl(minuten) && minuten > 0 ? minuten : REGELN.minuten) * 60;
    this.anzahl = klemme(Math.round(zahl(anzahl) ? anzahl : MAX_SPIELER), 1, MAX_SPIELER);
    this.spieler = new Map(); this.intern = []; this.startNrn = Array(MAX_SPIELER).fill(0);
    this.phase = 'laeuft'; this.rest = this.dauer; this.t = 0; this.teamPunkte = [0, 0];
    this.funde = karte.fundorte.map(f => liegtAus(this.modus, f.art)); this.fundZeit = this.funde.map(da => (da ? 0 : Infinity));
    this.granaten = []; this.nr = 0; this.liste = [];
    this.werk = regelwerk(this); this.werk.neu();
    for (let id = 0; id < this.anzahl; id++) this._setze(id, this._botName(), true, this._kleinstesTeam());
  }

  /* ---- Plätze ---- */
  _kleinstesTeam() {
    if (!this.teamspiel) return -1;
    const n = [0, 0];
    for (const p of this.spieler.values()) n[p.team]++;
    return n[1] < n[0] ? 1 : 0;
  }

  _botName() {
    const belegt = new Set([...this.spieler.values()].map(p => p.name));
    const frei = BOTNAMEN.filter(n => !belegt.has(n));
    return frei[Math.floor(this.zufall() * frei.length)] ?? frei[0] ?? 'Bot';
  }

  /* alt: die Figur, die hier eben noch stand. Mit nur einem Leben übernimmt man sie, wie sie ist, sonst wäre Nachrücken ein zweites Leben. */
  _setze(id, name, bot, team, alt = null) {
    const p = {
      id, name, bot, team, farbe: team < 0 ? FARBEN[id] : TEAMFARBEN[team],
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, amBoden: true, sprint: false, zoom: false, blick: 0, neig: 0,
      leben: LEBEN.max, panzer: 0, lebt: false, schutz: 0, waffe: 'gewehr', sonder: 'pistole', granaten: GRANATE.start,
      punkte: 0, tode: 0, serie: 0, startNr: this.startNrn[id], wiederIn: 0, platz: 0,
    };
    this.spieler.set(id, p);
    this.intern[id] = { verlauf: [], start: -1 };
    this.liste.push({ e: 'da', id, name, bot });
    if (!this.regel.einLeben || (!alt && this.werk.zeit < 5)) this._start(p);
    else if (alt?.lebt) { this._start(p, alt); p.leben = alt.leben; p.panzer = alt.panzer; }
    else p.platz = alt?.platz || this.spieler.size;
    return p;
  }

  _raeume(id) {
    this.werk.weg(id);
    this.liste.push({ e: 'weg', id, name: this.spieler.get(id).name, bot: this.spieler.get(id).bot });
    this.spieler.delete(id);
    this.granaten = this.granaten.filter(g => g.von !== id);
  }

  beitritt(name) {
    let n = typeof name === 'string' ? name.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 16) : '';
    n ||= 'Gast';
    const alle = [...this.spieler.values()];
    for (let i = 2, grund = n; alle.some(p => !p.bot && p.name === n); i++) n = `${grund} ${i}`;
    const bots = alle.filter(p => p.bot);
    let id, team, platz = null;
    if (bots.length) {
      /* der Bot aus dem Team mit den wenigsten Menschen macht Platz */
      const menschen = t => alle.filter(p => !p.bot && p.team === t).length;
      const b = bots.sort((a, c) => (this.regel.einLeben ? c.lebt - a.lebt : 0) || menschen(a.team) - menschen(c.team) || c.id - a.id)[0];
      ({ id, team } = platz = b);
      this._raeume(id);
    } else {
      id = [...Array(MAX_SPIELER).keys()].find(i => !this.spieler.has(i));
      if (id === undefined) return -1;
      team = this._kleinstesTeam();
    }
    this._setze(id, n, false, team, platz);
    return id;
  }

  austritt(id) {
    const p = this.spieler.get(id);
    if (!p || p.bot) return;
    this._raeume(id);
    if (this.spieler.size < this.anzahl) this._setze(id, this._botName(), true, p.team, p);
    else if (this.teamspiel) {
      const in0 = t => [...this.spieler.values()].filter(q => q.team === t);
      const [a, b] = [in0(0), in0(1)], gross = a.length > b.length ? a : b;
      const bot = Math.abs(a.length - b.length) > 1 && gross.find(q => q.bot);
      if (bot) { bot.team = 1 - bot.team; bot.farbe = TEAMFARBEN[bot.team]; this.liste.push({ e: 'da', id: bot.id, name: bot.name, bot: true }); this._start(bot); }
    }
  }

  /* ---- Start ---- */
  _feind(a, b) { return a.id !== b.id && (a.team < 0 || a.team !== b.team); }

  _startpunkt(p) {
    const alle = this.karte.spawns;
    let wahl = p.team < 0 ? alle : alle.filter(s => s.team === p.team);
    if (!wahl.length) wahl = alle;
    const letzter = this.intern[p.id].start;
    if (wahl.length > 1) wahl = wahl.filter(s => alle.indexOf(s) !== letzter);
    const lebende = [...this.spieler.values()].filter(q => q.lebt && q.id !== p.id);
    let beste = wahl[0], wert = -Infinity;
    for (const s of wahl) {
      let w = this.zufall() * 6, naechster = 30;
      for (const q of lebende) {
        const dx = s.x - q.x, dz = s.z - q.z, d = Math.hypot(dx, dz);
        if (d < 1.5 && Math.abs(s.y - q.y) < 2) w -= 500;
        if (!this._feind(p, q)) continue;
        naechster = Math.min(naechster, d);
        if (!this.welt.sicht(q.x, q.y + FIGUR.auge, q.z, s.x, s.y + 1.2, s.z)) continue;
        w -= 15 + Math.max(0, 30 - d) * .5;
        const [fx, , fz] = vorwaerts(q.blick);
        if ((dx * fx + dz * fz) / (d || 1) > .85) w -= 200;
      }
      w += naechster;
      if (w > wert) { wert = w; beste = s; }
    }
    this.intern[p.id].start = alle.indexOf(beste);
    return beste;
  }

  _start(p, s = this._startpunkt(p)) {
    const i = this.intern[p.id];
    Object.assign(p, {
      x: s.x, y: s.y, z: s.z, vx: 0, vy: 0, vz: 0, amBoden: true, sprint: false, zoom: false, blick: s.blick, neig: 0,
      leben: LEBEN.max, panzer: 0, lebt: true, schutz: LEBEN.schutz, waffe: 'gewehr', sonder: 'pistole', granaten: GRANATE.start,
      serie: 0, wiederIn: 0, startNr: ++this.startNrn[p.id],
    });
    Object.assign(i, { verlauf: [{ t: this.t, x: p.x, y: p.y, z: p.z }], bereit: 0, wurfBereit: 0, getroffen: -99, lageZeit: this.t, benutzt: false });
    this.werk.start(p);
    this.liste.push({ e: 'start', id: p.id, x: p.x, y: p.y, z: p.z, blick: p.blick, nr: p.startNr, w: p.sonder });
  }

  /* ---- Eingaben ---- */
  _merkeLage(p) {
    const v = this.intern[p.id].verlauf, neu = { t: this.t, x: p.x, y: p.y, z: p.z };
    if (v.length && v[v.length - 1].t === this.t) v[v.length - 1] = neu; else v.push(neu);
    while (v.length > 1 && v[0].t < this.t - VERLAUF) v.shift();
  }

  lage(id, l) {
    const p = this.spieler.get(id);
    if (!p || !p.lebt || !l || typeof l !== 'object') return false;
    if (l.startNr !== undefined && l.startNr !== p.startNr) return false;
    if (![l.x, l.y, l.z, l.blick, l.neig].every(zahl)) return false;
    const { x, y, z } = this.karte.grenzen, i = this.intern[id];
    if (l.x < x[0] - 1 || l.x > x[1] + 1 || l.z < z[0] - 1 || l.z > z[1] + 1 || l.y < y[0] - 1 || l.y > y[1] + 2) return false;
    const zeit = this.t - i.lageZeit;
    if (Math.hypot(l.x - p.x, l.z - p.z) > BEWEGUNG.sprint * 1.6 * zeit + 2 || Math.abs(l.y - p.y) > 25 * zeit + 3) return false;
    const v = w => (zahl(w) ? klemme(w, -30, 30) : 0);
    Object.assign(p, {
      x: l.x, y: l.y, z: l.z, vx: v(l.vx), vy: v(l.vy), vz: v(l.vz), blick: winkel(l.blick % (Math.PI * 2)), neig: klemme(l.neig, -1.55, 1.55),
      amBoden: !!l.amBoden, sprint: !!l.sprint, zoom: !!l.zoom,
    });
    if (this._darf(p, l.waffe)) p.waffe = l.waffe;
    i.lageZeit = this.t;
    this._merkeLage(p);
    return true;
  }

  _darf(p, w) { return w === p.sonder || (w === 'gewehr' && this.modus !== 'leiter'); }

  /* Liegt a dort, wo die Figur eben noch den Lauf haben konnte, ohne Wand dazwischen? */
  _ursprung(p, a) {
    return [p, ...this.intern[p.id].verlauf].some(l => {
      const auge = [l.x, l.y + FIGUR.auge, l.z];
      return abstand(auge, a) <= 1.5 && this.welt.sicht(...auge, ...a);
    });
  }

  /* Jüngere Lage des Ziels, die am Strahl liegt und von der Mündung aus zu sehen ist → Entfernung, sonst null */
  _getroffen(z, a, enden) {
    for (const l of [z, ...this.intern[z.id].verlauf]) {
      const nah = enden.some(n => [.3, .75, 1.1, 1.45, FIGUR.kopf.y].some(h => zurStrecke([l.x, l.y + h, l.z], a, n) <= .75));
      if (nah && [FIGUR.kopf.y, 1.2].some(h => this.welt.sicht(...a, l.x, l.y + h, l.z))) return abstand(a, [l.x, l.y + 1.2, l.z]);
    }
    return null;
  }

  schuss(id, s) {
    const p = this.spieler.get(id);
    if (this.phase !== 'laeuft' || !p || !p.lebt || !s || typeof s !== 'object') return false;
    const { w, a, n, t = [] } = s;
    if (!this._darf(p, w)) return false;
    const W = WAFFEN[w], i = this.intern[id];
    if (!vektor(a) || !Array.isArray(n) || !n.length || n.length > W.kugeln || !n.every(e => vektor(e) && abstand(a, e) <= W.reichweite + 1)) return false;
    if (!Array.isArray(t) || t.length > W.kugeln) return false;
    let kugeln = 0;
    for (const e of t) {
      if (!Array.isArray(e) || !Number.isInteger(e[0]) || !ZONEN.includes(e[1]) || !Number.isInteger(e[2]) || e[2] < 1) return false;
      kugeln += e[2];
    }
    if (kugeln > W.kugeln || i.bereit > this.t || !this._ursprung(p, a)) return false;
    i.bereit = Math.max(i.bereit, this.t - LUFT) + W.takt;
    p.schutz = 0; p.waffe = w;
    if (w === p.sonder) i.benutzt = true;
    this.liste.push({ e: 'schuss', id, w, a: a.map(cm), n: n.map(e => e.map(cm)) });

    const opfer = new Map();
    for (const [zid, zone, anz] of t) {
      const z = this.spieler.get(zid);
      if (!z || !z.lebt || z.schutz > 0 || !this._feind(p, z)) continue;
      const d = this._getroffen(z, a, n);
      if (d === null || d > W.reichweite + 1) continue;
      const [von, bis, rest] = W.abfall, ab = 1 - (1 - rest) * klemme((d - von) / (bis - von), 0, 1);
      const o = opfer.get(z) ?? { s: 0, zone: zone };
      o.s += W.schaden * (zone === 'rumpf' ? 1 : W[zone]) * ab * anz;
      if (ZONEN.indexOf(zone) > ZONEN.indexOf(o.zone)) o.zone = zone;
      opfer.set(z, o);
    }
    for (const [z, o] of opfer) this._schade(p, z, o.s * this._kraft(p, z), o.zone, w, [z.x - p.x, z.z - p.z]);
    this._pruefeEnde();
    return true;
  }

  granate(id, g) {
    const p = this.spieler.get(id);
    if (this.phase !== 'laeuft' || !p || !p.lebt || p.granaten < 1 || !g || !vektor(g.a) || !vektor(g.v)) return false;
    const i = this.intern[id];
    if (this.t < i.wurfBereit - LUFT || !this._ursprung(p, g.a)) return false;
    const k = Math.min(1, (GRANATE.wurf + GRANATE.hoch + BEWEGUNG.sprint) / (Math.hypot(...g.v) || 1));
    i.wurfBereit = this.t + .5; p.granaten--; p.schutz = 0;
    const [x, y, z] = g.a, [vx, vy, vz] = g.v.map(v => v * k), nr = ++this.nr;
    this.granaten.push({ nr, von: id, x, y, z, vx, vy, vz, zeit: GRANATE.zuender });
    this.liste.push({ e: 'wurf', id, nr });
    return true;
  }

  /* ---- Schaden und Punkte ---- */
  _kraft(von, an) { return von.bot ? STUFEN[this.stufe].schaden * (an.bot ? this.regel.botSchaden ?? 1 : 1) : 1; }

  _schade(von, an, schaden, zone, w, [dx, dz]) {
    const panzer = Math.min(an.panzer, schaden * 2 / 3);
    an.panzer -= panzer; an.leben -= schaden - panzer;
    this.intern[an.id].getroffen = this.t;
    const tot = an.leben < .5, unfall = von === an, vid = unfall ? -1 : von.id;
    this.liste.push({ e: 'treffer', von: von.id, an: an.id, s: Math.round(schaden), z: zone, tot });
    if (!tot) return;
    this._stirbt(an, vid, w, zone, dx, dz);
    const nutzniesser = unfall ? an : von, punkt = unfall ? (this.regel.einLeben ? 0 : -1) : this.regel.abschuss ?? 1;
    nutzniesser.punkte += punkt; if (this.modus === 'leiter') nutzniesser.punkte = Math.max(0, nutzniesser.punkte);
    if (this.modus === 'teams') this.teamPunkte[nutzniesser.team] += punkt;
    this.werk.tot(an, von);
    if (!unfall && von.lebt && ++von.serie >= 3) this.liste.push({ e: 'serie', id: von.id, n: von.serie });
  }

  _stirbt(an, von, w, zone, dx, dz) {
    const l = Math.hypot(dx, dz) || 1;
    Object.assign(an, { leben: 0, panzer: 0, lebt: false, schutz: 0, serie: 0, wiederIn: this.regel.einLeben ? 0 : this.regel.wiederkehr ?? LEBEN.wiederkehr, sonder: 'pistole', waffe: 'gewehr', vx: 0, vy: 0, vz: 0 });
    an.tode++;
    this.liste.push({ e: 'tot', an: an.id, von, w, z: zone, r: [cm(dx / l), cm(dz / l)], ...(this.regel.einLeben ? { platz: 1 + [...this.spieler.values()].filter(p => p.lebt).length } : {}) });
  }

  /* Schaden, den niemand verursacht hat, etwa der Sturm. Panzer schützt davor nicht. */
  _umwelt(an, schaden, w) {
    this.intern[an.id].getroffen = this.t;
    if ((an.leben -= schaden) >= .5) return;
    this._stirbt(an, -1, w, 'rumpf', 0, 1); this.werk.tot(an, null);
  }

  _knall(g) {
    this.liste.push({ e: 'knall', nr: g.nr, x: cm(g.x), y: cm(g.y), z: cm(g.z), von: g.von });
    const von = this.spieler.get(g.von);
    if (!von) return;
    for (const p of this.spieler.values()) {
      if (!p.lebt || p.schutz > 0 || (p !== von && !this._feind(von, p))) continue;
      const d = Math.hypot(p.x - g.x, p.y + 1 - g.y, p.z - g.z);
      if (!(d < GRANATE.radius) || ![1.2, FIGUR.kopf.y].some(h => this.welt.sicht(g.x, g.y + .2, g.z, p.x, p.y + h, p.z))) continue;
      const s = GRANATE.schaden * (1 - d / GRANATE.radius) * (p === von ? .5 : 1) * this._kraft(von, p);
      this._schade(von, p, s, 'knall', 'granate', [p.x - g.x, p.z - g.z]);
    }
  }

  _pruefeEnde() {
    if (this.phase !== 'laeuft') return;
    const rang = [...this.spieler.values()].sort((a, b) => b.punkte - a.punkte || a.tode - b.tode || a.id - b.id);
    if (this.regel.einLeben) { const e = this.werk.fertig(); if (e) this._schluss(e.sieger, e.rang); return; }
    const teams = this.teamspiel, [a, b] = this.teamPunkte;
    const spitze = teams ? Math.max(a, b) : rang[0]?.punkte ?? 0;
    if (spitze < this.regel.ziel && this.rest > 0) return;
    const sieger = teams ? (a === b ? -1 : a > b ? 0 : 1)
      : !rang.length || (rang[1] && rang[1].punkte === rang[0].punkte && rang[1].tode === rang[0].tode) ? -1 : rang[0].id;
    this._schluss(sieger, rang);
  }

  _schluss(sieger, rang) {
    this.phase = 'ende'; this.rest = REGELN.pause; this.granaten = [];
    this.liste.push({ e: 'ende', sieger, rang: rang.map(p => p.id) });
  }

  /* ---- Takt ---- */
  tick(dt) {
    if (!zahl(dt) || dt <= 0) return;
    dt = Math.min(dt, .5);
    this.t += dt; this.rest = Math.max(0, this.rest - dt);
    if (this.phase === 'ende') { if (this.rest <= 0) this.neueRunde(); return; }
    for (const p of this.spieler.values()) {
      if (!p.lebt) {
        if (!this.regel.einLeben && (p.wiederIn = Math.max(0, p.wiederIn - dt)) <= 0) this._start(p);
        continue;
      }
      p.schutz = Math.max(0, p.schutz - dt);
      if (this.t - this.intern[p.id].getroffen >= LEBEN.heilAb) p.leben = Math.min(LEBEN.max, p.leben + LEBEN.heilTempo * dt);
      this._merkeLage(p);
    }
    this.karte.fundorte.forEach((f, k) => {
      if (!this.funde[k]) {
        if ((this.fundZeit[k] -= dt) <= 0) { this.funde[k] = true; this.liste.push({ e: 'fundda', f: k }); }
        return;
      }
      for (const p of this.spieler.values()) {
        if (!p.lebt || Math.hypot(p.x - f.x, p.z - f.z) > 1.1 || Math.abs(p.y - f.y) > 1.2 || !this._nimm(p, f.art)) continue;
        this.funde[k] = false; this.fundZeit[k] = this.regel.einLeben ? Infinity : f.zeit;
        this.liste.push({ e: 'fund', id: p.id, f: k, art: f.art });
        break;
      }
    });
    this.werk.tick(dt);
    this.granaten = this.granaten.filter(g => {
      for (let r = Math.min(dt, g.zeit); r > 1e-6; r -= SCHRITT) wurfBahn(this.welt, g, Math.min(r, SCHRITT));
      if ((g.zeit -= dt) > 1e-6) return true;
      if (this.phase === 'laeuft') { this._knall(g); this._pruefeEnde(); }
      return false;
    });
    if (this.phase !== 'laeuft') this.granaten = [];
    this._pruefeEnde();
  }

  _nimm(p, art) {
    const i = this.intern[p.id];
    if (art === 'leben') { if (p.leben >= LEBEN.max) return false; p.leben = Math.min(LEBEN.max, p.leben + 50); }
    else if (art === 'panzer') { if (p.panzer >= LEBEN.panzer) return false; p.panzer = LEBEN.panzer; }
    else if (art === 'granaten') { if (p.granaten >= GRANATE.max) return false; p.granaten = GRANATE.max; }
    else if (WAFFEN[art]) {
      /* dieselbe Waffe lohnt nur, wenn schon damit geschossen wurde */
      if (p.sonder === art && !i.benutzt) return false;
      if (p.waffe === p.sonder) p.waffe = art;
      p.sonder = art; i.benutzt = false;
    } else return false;
    return true;
  }

  neueRunde() {
    this.phase = 'laeuft'; this.rest = this.dauer; this.teamPunkte = [0, 0]; this.granaten = [];
    this.karte.fundorte.forEach((f, k) => { this.funde[k] = liegtAus(this.modus, f.art); if (this.funde[k]) this.fundZeit[k] = 0; });
    this.werk.neu();
    this.liste.push({ e: 'neu' });
    for (const p of this.spieler.values()) { p.punkte = p.tode = 0; p.lebt = false; }
    for (const p of this.spieler.values()) this._start(p);
  }

  ereignisse() { return this.liste.splice(0); }

  stand() {
    return {
      t: this.t, rest: this.rest, phase: this.phase, team: [...this.teamPunkte], funde: [...this.funde], ziel: this.werk.stand(),
      s: [...this.spieler.values()].sort((a, b) => a.id - b.id).map(({ id, x, y, z, vx, vz, blick, neig, amBoden, sprint, zoom, lebt, schutz, leben, panzer, waffe, sonder, granaten, punkte, tode, startNr, wiederIn, platz }) =>
        ({ id, x, y, z, vx, vz, blick, neig, amBoden, sprint, zoom, lebt, schutz, leben, panzer, waffe, sonder, granaten, punkte, tode, startNr, wiederIn, platz })),
      g: this.granaten.map(({ nr, x, y, z }) => ({ nr, x, y, z })),
    };
  }
}

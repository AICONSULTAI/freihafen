/* Die Bots: Wegenetz aus der Welt, Wahrnehmung, Zielen, Kampf. Kein DOM, kein three. */
import { FIGUR, WAFFEN, GRANATE, STUFEN, STELLUNG, klemme, winkel, vorwaerts } from './konfig.js';
import { bewege, trefferFigur } from './physik.js';

const MASCHE = 1, FALL_MAX = 3.1;

export class Wegenetz {
  constructor(welt, karte) {
    this.welt = welt;
    const [x0, x1] = karte.grenzen.x, [z0, z1] = karte.grenzen.z;
    this.x0 = Math.ceil(x0); this.z0 = Math.ceil(z0);
    this.nx = Math.floor((x1 - this.x0) / MASCHE) + 1; this.nz = Math.floor((z1 - this.z0) / MASCHE) + 1;
    this.x = []; this.y = []; this.z = []; this.zellen = [];
    for (let i = 0; i < this.nx; i++) for (let k = 0; k < this.nz; k++) this.zellen.push(this.ebenen(this.x0 + i * MASCHE, this.z0 + k * MASCHE));
    this.kanten = this.x.map(() => []);
    for (let i = 0; i < this.nx; i++) for (let k = 0; k < this.nz; k++)
      for (const a of this.zellen[i * this.nz + k])
        for (let di = -1; di <= 1; di++) for (let dk = -1; dk <= 1; dk++) {
          const j = i + di, l = k + dk;
          if ((!di && !dk) || j < 0 || l < 0 || j >= this.nx || l >= this.nz) continue;
          for (const b of this.zellen[j * this.nz + l]) {
            const dy = this.y[b] - this.y[a];
            if (dy > .8 || dy < -FALL_MAX) continue;
            const fall = this.geht(this.x[a], this.y[a], this.z[a], this.x[b], this.y[b], this.z[b]);
            if (fall < 0) continue;
            const w = Math.hypot(this.x[b] - this.x[a], dy, this.z[b] - this.z[a]);
            this.kanten[a].push(b, fall ? w * 1.5 + fall : w);
          }
        }
    /* erreichbar ist, was man von einem Startpunkt aus betreten kann (Dächer ohne Aufgang fallen weg) */
    const n = this.x.length;
    this.offen = new Uint8Array(n);
    const rest = [];
    for (const s of karte.spawns) { const a = this.naechster(s.x, s.y, s.z, true); if (a >= 0) { this.offen[a] = 1; rest.push(a); } }
    while (rest.length) { const k = this.kanten[rest.pop()]; for (let i = 0; i < k.length; i += 2) if (!this.offen[k[i]]) { this.offen[k[i]] = 1; rest.push(k[i]); } }
    this.liste = []; for (let a = 0; a < n; a++) if (this.offen[a]) this.liste.push(a);
    this.g = new Float64Array(n); this.von = new Int32Array(n); this.marke = new Int32Array(n); this.fertig = new Int32Array(n); this.lauf = 0;
  }
  /* wie bewege(): was nicht höher als eine Stufe ist, hält nicht auf */
  passt(x, y, z) {
    const g = this.welt.grenzen, r = FIGUR.radius;   // bewege() hält den Kartenrand um den Radius frei
    return x >= g.x[0] + r && x <= g.x[1] - r && z >= g.z[0] + r && z <= g.z[1] - r && this.welt.frei(x, y + FIGUR.stufe - .01, z);
  }
  ebenen(x, z) {
    const w = this.welt, ids = [];
    let y = w.boden(x, z, 12);
    for (let n = 0; n < 6; n++) {
      for (const [dx, dz] of [[0, 0], [.3, 0], [-.3, 0], [0, .3], [0, -.3]]) {
        const h = dx || dz ? w.boden(x + dx, z + dz, y) : y;
        if (Math.abs(h - y) < .3 && this.passt(x + dx, h, z + dz)) { ids.push(this.x.length); this.x.push(x + dx); this.y.push(h); this.z.push(z + dz); break; }
      }
      const tiefer = w.boden(x, z, y - FIGUR.stufe - .02);
      if (tiefer >= y - .01) break;
      y = tiefer;
    }
    return ids;
  }
  /* Kann man geradeaus von a nach b laufen? → -1 nein, sonst die Fallhöhe unterwegs (0 = ohne Sprung nach unten) */
  geht(ax, ay, az, bx, by, bz) {
    const w = this.welt, n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / .34));
    let y = ay, fall = 0;
    for (let i = 1; i <= n; i++) {
      const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n, h = w.boden(x, z, y);
      if (this.passt(x, h, z)) {
        if (y - h > FIGUR.stufe) { if (y - h > FALL_MAX) return -1; fall += y - h; }
        y = h;
      } else if (!(h < y - FIGUR.stufe && this.passt(x, y, z))) return -1;
    }
    return Math.abs(y - by) < .25 ? fall : -1;
  }
  naechster(x, y, z, alle) {
    const i0 = Math.round((x - this.x0) / MASCHE), k0 = Math.round((z - this.z0) / MASCHE);
    let best = -1, wert = Infinity;
    for (let r = 1; r <= 8 && best < 0; r += r < 2 ? 1 : 3)
      for (let i = Math.max(0, i0 - r); i <= Math.min(this.nx - 1, i0 + r); i++)
        for (let k = Math.max(0, k0 - r); k <= Math.min(this.nz - 1, k0 + r); k++)
          for (const a of this.zellen[i * this.nz + k]) {
            if (!alle && !this.offen[a]) continue;
            const d = Math.hypot(this.x[a] - x, this.z[a] - z) + Math.abs(this.y[a] - y) * 3;
            if (d < wert) { wert = d; best = a; }
          }
    return best;
  }
  punkt(a) { return { x: this.x[a], y: this.y[a], z: this.z[a] }; }
  /* A* von Lage zu Lage → Wegpunkte (geglättet) oder null */
  suche(von, nach) {
    const s = this.naechster(von.x, von.y, von.z), t = this.naechster(nach.x, nach.y, nach.z);
    if (s < 0 || t < 0) return null;
    const { g, von: eltern, marke, fertig, x, y, z } = this, lauf = ++this.lauf, haufen = [], rang = [];
    const rein = (a, f) => {
      let i = haufen.length;
      while (i > 0) { const e = (i - 1) >> 1; if (rang[e] <= f) break; haufen[i] = haufen[e]; rang[i] = rang[e]; i = e; }
      haufen[i] = a; rang[i] = f;
    };
    const raus = () => {
      const oben = haufen[0], a = haufen.pop(), f = rang.pop(), n = haufen.length;
      if (n) {
        let i = 0;
        for (;;) {
          let c = 2 * i + 1;
          if (c >= n) break;
          if (c + 1 < n && rang[c + 1] < rang[c]) c++;
          if (rang[c] >= f) break;
          haufen[i] = haufen[c]; rang[i] = rang[c]; i = c;
        }
        haufen[i] = a; rang[i] = f;
      }
      return oben;
    };
    g[s] = 0; marke[s] = lauf; eltern[s] = -1; rein(s, 0);
    while (haufen.length) {
      const a = raus();
      if (a === t) {
        const roh = []; for (let i = a; i >= 0; i = eltern[i]) roh.push(i);
        return this.glatt(roh.reverse());
      }
      if (fertig[a] === lauf) continue;
      fertig[a] = lauf;
      const k = this.kanten[a];
      for (let i = 0; i < k.length; i += 2) {
        const b = k[i], neu = g[a] + k[i + 1];
        if (marke[b] === lauf && g[b] <= neu) continue;
        marke[b] = lauf; g[b] = neu; eltern[b] = a;
        rein(b, neu + Math.hypot(x[t] - x[b], y[t] - y[b], z[t] - z[b]));
      }
    }
    return null;
  }
  glatt(roh) {
    const { x, y, z } = this, weg = [this.punkt(roh[0])];
    for (let i = 0; i < roh.length - 1;) {
      const a = roh[i];
      let j = i + 1;
      while (j + 1 < roh.length && j - i < 7) {
        const b = roh[j + 1];
        if (Math.abs(y[roh[j]] - y[a]) > .05 || Math.abs(y[b] - y[a]) > .05 || this.geht(x[a], y[a], z[a], x[b], y[b], z[b]) !== 0) break;
        j++;
      }
      weg.push(this.punkt(roh[j])); i = j;
    }
    return weg;
  }
}

/* Wegpunkt i geschafft? Vor Höhenwechseln genau anlaufen, sonst rempelt man seitlich an die Rampe. */
export function erreicht(weg, i, f) {
  const p = weg[i], q = weg[i + 1], r = q && Math.abs(q.y - p.y) > .05 ? .22 : .5;
  return Math.hypot(p.x - f.x, p.z - f.z) < r && Math.abs(p.y - f.y) < .4;
}

const ABSTAND = { gewehr: 15, pistole: 11, schrot: 4.5, praezision: 28 };

export class Bots {
  constructor({ karte, welt, partie, zufall = Math.random }) {
    this.karte = karte; this.welt = welt; this.partie = partie; this.zufall = zufall;
    this.netz = new Wegenetz(welt, karte);
    const einLeben = !!partie.regel?.einLeben; this.weitsicht = einLeben ? 26 : 65; this.hoerweite = einLeben ? 14 : 30;   // mit nur einem Leben schleichen sie eher
    this.merk = new Map(); this.schlange = []; this.t = 0;
    /* mithören: jeder Schuss macht Lärm und verrät Getroffenen die Richtung */
    const schuss = partie.schuss.bind(partie);
    partie.schuss = (id, m) => { const ok = schuss(id, m); if (ok !== false) this.gehoert(id, m); return ok; };
  }
  stufe() { return STUFEN[this.partie.stufe] || STUFEN.normal; }
  feind(a, b) { return a.id !== b.id && (a.team < 0 || a.team !== b.team); }
  /* trägt gerade, was alle wollen: fremde Flagge oder Kopfgeld */
  traegt(id) { const w = this.partie.werk; return w.von === id || !!w.f?.some(f => f.von === id); }
  w(a, b) { return a + this.zufall() * (b - a); }
  gauss() { return (this.zufall() + this.zufall() + this.zufall() - 1.5) * 1.3; }

  gehoert(id, m) {
    const von = this.partie.spieler.get(id);
    if (!von) return;
    for (const [bid, b] of this.merk) {
      const s = this.partie.spieler.get(bid);
      if (!s?.lebt || !this.feind(s, von)) continue;
      const getroffen = m.t?.some(t => t[0] === bid);
      if (!getroffen && Math.hypot(von.x - s.x, von.z - s.z) > this.hoerweite) continue;
      const alt = b.kennt.get(id), u = getroffen ? 1 : 3;
      if (getroffen && b.ziel == null) b.neuGehoert = true;
      if (alt?.sichtbar) { if (getroffen) alt.getroffen = this.t; continue; }
      b.kennt.set(id, { x: von.x + this.w(-u, u), y: von.y, z: von.z + this.w(-u, u), zeit: this.t, sichtbar: false, getroffen: getroffen ? this.t : alt?.getroffen ?? -9 });
    }
  }

  neu(s) {
    return {
      startNr: s.startNr, kennt: new Map(), ziel: null, reakt: 0, halten: 0, fehler: [0, 0], wunsch: [0, 0], wackel: 0,
      mag: {}, reserve: 0, sonder: null, laedt: 0, warte: 0, salve: 0, stoss: 0,
      weg: null, i: 0, absicht: null, neuPlan: 0, wartet: false, modus: 'bummel', seit: this.zufall() < .5 ? -1 : 1, wechsel: 0,
      lagen: [], takt: 0, loesen: 0, schauen: this.w(0, .2), denken: this.w(0, .3), pruef: { t: 0, will: 0, x: s.x, z: s.z }, ausweich: 0, ausBlick: 0, granate: this.w(3, 8),
    };
  }

  tick(dt) {
    const p = this.partie;
    if (!(dt > 0) || (p.phase && p.phase !== 'laeuft')) return;
    this.t += dt;
    for (const s of p.spieler.values()) {
      if (!s.bot) continue;
      let b = this.merk.get(s.id);
      if (!s.lebt) { if (b) b.tot = true; continue; }
      if (!b || b.tot || b.startNr !== s.startNr) { b = this.neu(s); this.merk.set(s.id, b); }
      this.bot(s, b, dt);
    }
    for (let n = 0; n < 2 && this.schlange.length;) {
      const id = this.schlange.shift(), b = this.merk.get(id), s = p.spieler.get(id);
      if (!b || !s?.lebt || !b.wartet) continue;
      b.wartet = false; n++;
      if (!b.absicht) continue;
      const weg = this.netz.suche(s, b.absicht);
      if (weg) { b.weg = weg; b.i = weg.length > 1 ? 1 : 0; } else b.absicht = null;
    }
  }

  gehe(s, b, ort) {
    const a = b.absicht;
    if (a && (b.weg || b.wartet) && Math.hypot(a.x - ort.x, a.y - ort.y, a.z - ort.z) < 2) return;
    b.absicht = { x: ort.x, y: ort.y, z: ort.z, seit: this.t }; b.neuPlan = this.t + .5;
    if (!b.wartet) { b.wartet = true; this.schlange.push(s.id); }
  }

  sehen(s, b) {
    const auge = s.y + FIGUR.auge;
    for (const z of this.partie.spieler.values()) {
      const k = b.kennt.get(z.id);
      let da = false;
      if (z.lebt && this.feind(s, z)) {
        const dx = z.x - s.x, dz = z.z - s.z, d = Math.hypot(dx, dz);
        /* wer einen eben getroffen hat oder schon im Visier ist, bleibt auch außerhalb des Blickfelds bemerkt */
        const im = d < 4 || k?.sichtbar || this.t - (k?.getroffen ?? -9) < .6 || Math.abs(winkel(Math.atan2(-dx, -dz) - s.blick)) < .96;
        da = im && d < this.weitsicht && (this.welt.sicht(s.x, auge, s.z, z.x, z.y + 1.25, z.z) || this.welt.sicht(s.x, auge, s.z, z.x, z.y + FIGUR.kopf.y, z.z));
      }
      if (da) b.kennt.set(z.id, { x: z.x, y: z.y, z: z.z, zeit: this.t, sichtbar: true, getroffen: k?.getroffen ?? -9 });
      else if (k) { k.sichtbar = false; if (!z.lebt || this.t - k.zeit > 8) b.kennt.delete(z.id); }
    }
  }

  waehle(s, b) {
    let best = null, wert = Infinity;
    for (const [id, k] of b.kennt) {
      const z = this.partie.spieler.get(id);
      if (!k.sichtbar || !z?.lebt || z.schutz > 0) continue;
      let w = Math.hypot(k.x - s.x, k.z - s.z) - (id === b.ziel ? 7 : 0) - (this.t - k.getroffen < 2 ? 8 : 0) - (this.traegt(id) ? 12 : 0);
      for (const [bid, anderer] of this.merk) if (bid !== s.id && anderer.ziel === id && !anderer.tot) w += z.bot ? 3 : 9;
      if (w < wert) { wert = w; best = id; }
    }
    if (best !== b.ziel) {
      b.ziel = best; b.halten = 0; b.salve = 0;
      if (best != null) b.reakt = this.stufe().reaktion * this.w(.8, 1.35) * (this.t - b.kennt.get(best).getroffen < 1 ? .7 : 1);
    }
  }

  waffe(s, b, d) {
    const so = s.sonder;
    if (b.sonder !== so) { b.sonder = so; b.mag[so] = WAFFEN[so].magazin; b.reserve = this.partie.modus === 'leiter' ? Infinity : WAFFEN[so].reserve; }
    let w = this.partie.modus === 'leiter' ? so : 'gewehr';
    const vorrat = b.mag[so] > 0 || b.reserve > 0;
    if (vorrat && ((so === 'schrot' && d < 10) || (so === 'praezision' && d > 13) || (so === 'pistole' && d < 18 && b.mag.gewehr === 0))) w = so;
    if (w !== s.waffe) { s.waffe = w; b.laedt = 0; b.warte = Math.max(b.warte, .45); }
    b.mag[w] ??= WAFFEN[w].magazin;
    return w;
  }

  schiesse(s, b, w) {
    const W = WAFFEN[w], auge = [s.x, s.y + FIGUR.auge, s.z];
    const streu = W.streuung[s.zoom ? 1 : 0] + b.stoss, n = [], treffer = [];
    const [fx, fy, fz] = vorwaerts(s.blick, s.neig), rx = Math.cos(s.blick), rz = -Math.sin(s.blick);
    const ux = fy * Math.sin(s.blick), uz = fy * Math.cos(s.blick), uy = Math.cos(s.neig);
    for (let i = 0; i < W.kugeln; i++) {
      const r = Math.sqrt(this.zufall()) * streu, a = this.zufall() * Math.PI * 2, c = Math.cos(a) * r, h = Math.sin(a) * r;
      let dx = fx + rx * c + ux * h, dy = fy + uy * h, dz = fz + rz * c + uz * h;
      const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
      const wand = this.welt.strahl(...auge, dx, dy, dz, W.reichweite);
      let ende = wand ? wand.t : W.reichweite, wen = null, zone;
      for (const z of this.partie.spieler.values()) {
        if (!z.lebt || !this.feind(s, z)) continue;
        const t = trefferFigur(...auge, dx, dy, dz, ende, z);
        if (t) { ende = t.t; wen = z.id; zone = t.zone; }
      }
      n.push([auge[0] + dx * ende, auge[1] + dy * ende, auge[2] + dz * ende]);
      if (wen != null) { const e = treffer.find(t => t[0] === wen && t[1] === zone); if (e) e[2]++; else treffer.push([wen, zone, 1]); }
    }
    b.mag[w]--; b.stoss = Math.min(.05, b.stoss + W.stoss);
    this.partie.schuss(s.id, { w, a: auge, n, t: treffer });
  }

  wirf(s, b, ort) {
    const dx = ort.x - s.x, dz = ort.z - s.z, d = Math.hypot(dx, dz);
    const blick = winkel(Math.atan2(-dx, -dz) + this.w(-.07, .07));
    /* Neigung so suchen, dass der Bogen ungefähr dort landet */
    let neig = 0, fehl = Infinity;
    for (let n = -.3; n <= .7; n += .1) {
      const t = d / (Math.cos(n) * GRANATE.wurf), vy = Math.sin(n) * GRANATE.wurf + GRANATE.hoch;
      const f = Math.abs(FIGUR.auge + vy * t - 8.5 * t * t - (ort.y - s.y + .3));
      if (f < fehl) { fehl = f; neig = n; }
    }
    const [vx, vy, vz] = vorwaerts(blick, neig).map(v => v * GRANATE.wurf);
    s.blick = blick; s.neig = neig;
    this.partie.granate(s.id, { a: [s.x, s.y + FIGUR.auge, s.z], v: [vx, vy + GRANATE.hoch, vz] });
  }

  /* Wohin, wenn niemand zu sehen ist */
  /* Ein begehbarer Ort nahe der Mitte: der mittigste von vier zufälligen */
  mitte() {
    const n = this.netz, g = this.karte.grenzen, mx = (g.x[0] + g.x[1]) / 2, mz = (g.z[0] + g.z[1]) / 2; let best = -1, d = 1e9;
    for (let i = 0; i < 4; i++) { const a = n.liste[this.zufall() * n.liste.length | 0], e = Math.hypot(n.x[a] - mx, n.z[a] - mz); if (e < d) { d = e; best = a; } }
    return n.punkt(best);
  }
  /* Ein begehbarer Punkt im Umkreis r. Liegt das alte Ziel noch darin, bleibt es dabei. */
  um(b, ort, r) {
    const a = b.absicht, n = this.netz; if (a && Math.hypot(a.x - ort.x, a.z - ort.z) < r && Math.abs(a.y - (ort.y ?? a.y)) < 2) return a;
    for (let i = 0; i < 8; i++) { const w = this.zufall() * 6.283, d = Math.sqrt(this.zufall()) * r * .85, k = n.naechster(ort.x + Math.cos(w) * d, ort.y ?? 0, ort.z + Math.sin(w) * d); if (k >= 0 && Math.hypot(n.x[k] - ort.x, n.z[k] - ort.z) < r && Math.abs(n.y[k] - (ort.y ?? n.y[k])) < 2) return n.punkt(k); }
    return { x: ort.x, y: ort.y ?? 0, z: ort.z };
  }
  /* Was der Modus von diesem Bot will → null | {ort, eilig}. eilig = auch unter Feuer weiterlaufen */
  auftrag(s, b) {
    const W = this.partie.werk, weit = o => Math.hypot(o.x - s.x, o.z - s.z);
    switch (this.partie.modus) {
      case 'royale': {
        const k = W.schrumpft || W.rest < 9 ? W.naechster : W.kreis, eilig = W.draussen(s, W.kreis, 1.5) || (W.schrumpft && W.draussen(s, k)); if (!W.draussen(s, k, 1)) return null;
        /* von wenigen Punkten im Kreis der nächste, damit niemand quer hindurch muss */
        const a = b.absicht; if (a && !W.draussen(a, k, Math.min(1.5, k.r / 2))) return { ort: a, eilig };
        let ort = null, d = 1e9; for (let i = 0; i < 5; i++) { const o = this.um({}, k, Math.max(1.2, k.r * .8)), e = weit(o); if (e < d) { d = e; ort = o; } } return { ort, eilig };
      }
      case 'flagge': {
        const eigen = W.f[s.team], fremd = W.f[1 - s.team], basis = this.karte.basen[s.team];
        if (fremd.von === s.id) return { ort: eigen.ort === 'heim' ? basis : this.um(b, basis, 6), eilig: true };
        if (eigen.ort === 'liegt' && weit(eigen) < 22) return { ort: eigen, eilig: weit(eigen) < 9 };
        const wache = ![...this.partie.spieler.values()].some(q => q.bot && q.team === s.team && q.id < s.id);   // je Team bleibt ein Bot hinten
        if (eigen.ort === 'weg' && (wache || weit(eigen) < 20)) return { ort: eigen, eilig: false };
        if (wache) return { ort: this.um(b, basis, 9), eilig: false };
        if (fremd.ort === 'weg') return weit(fremd) > 6 ? { ort: this.um(b, fremd, 5), eilig: false } : null;
        return { ort: fremd, eilig: weit(fremd) < 14 };
      }
      case 'stellung': {
        const o = this.karte.stellungen[W.rest < 7 ? W.naechste : W.nr], drin = W.drin(s, o); return { ort: this.um(b, o, STELLUNG.radius - .8), eilig: !drin && weit(o) < 12 };
      }
      case 'kopfgeld': {
        const t = this.partie.spieler.get(W.von); return t && t !== s && weit(t) > 8 ? { ort: this.um(b, t, 5), eilig: false } : null;
      }
      default: return null;
    }
  }
  /* Orte außerhalb der Zone zählen nicht */
  sicherOrt(o) { const W = this.partie.werk; return this.partie.modus !== 'royale' || !W.draussen(o, W.schrumpft || W.rest < 9 ? W.naechster : W.kreis, 1); }

  bummeln(s, b) {
    const a = b.absicht;
    if (a && this.t - a.seit < 14 && Math.hypot(a.x - s.x, a.z - s.z) > 1.3) return;
    const wahl = [], netz = this.netz;
    this.karte.fundorte.forEach((f, i) => {
      if ((this.partie.funde && !this.partie.funde[i]) || !this.sicherOrt(f)) return;
      const nutzen = f.art === 'schrot' || f.art === 'praezision' ? (s.sonder !== f.art ? 3 : 0) : f.art === 'leben' ? (100 - s.leben) / 12 : f.art === 'panzer' ? (s.panzer < 40 ? 3 : 0) : s.granaten < GRANATE.max ? 1.2 : 0;
      if (nutzen > 0) wahl.push([f, nutzen * 14 / (14 + Math.hypot(f.x - s.x, f.z - s.z))]);
    });
    /* Battle Royale: in der Nähe bleiben, die Zone treibt alle zusammen. Sonst zieht die Mitte, sonst verliert man sich. */
    if (this.partie.modus === 'royale') { const da = wahl.filter(([o]) => this.sicherOrt(o) && Math.hypot(o.x - s.x, o.z - s.z) < 14), o = this.um({}, s, 8); da.push([this.sicherOrt(o) ? o : this.um({}, this.partie.werk.naechster, 2), 2]); wahl.length = 0; wahl.push(...da); }
    else wahl.push([this.mitte(), 1.6], [netz.punkt(netz.liste[this.zufall() * netz.liste.length | 0]), .8]);
    if (this.partie.modus !== 'royale') for (const z of this.partie.spieler.values()) if (z.lebt && this.feind(s, z)) wahl.push([{ x: z.x + this.w(-7, 7), y: z.y, z: z.z + this.w(-7, 7) }, .3]);
    let r = this.zufall() * wahl.reduce((n, w) => n + w[1], 0);
    for (const [ort, g] of wahl) if ((r -= g) <= 0) { b.absicht = null; this.gehe(s, b, ort); return; }
  }

  heilung(s) {
    let best = null, wert = 40;
    this.karte.fundorte.forEach((f, i) => {
      if (f.art !== 'leben' || (this.partie.funde && !this.partie.funde[i]) || !this.sicherOrt(f)) return;
      const d = Math.hypot(f.x - s.x, f.z - s.z) + Math.abs(f.y - s.y) * 3;
      if (d < wert) { wert = d; best = f; }
    });
    return best;
  }

  deckung(s, feind) {
    const n = this.netz;
    for (let i = 0; i < 12; i++) {
      const a = n.naechster(s.x + this.w(-9, 9), s.y, s.z + this.w(-9, 9));
      if (a >= 0 && !this.welt.sicht(feind.x, feind.y + FIGUR.auge, feind.z, n.x[a], n.y[a] + 1.4, n.z[a])) return n.punkt(a);
    }
    return null;
  }

  /* ein Schritt in Richtung (dx,dz): frei und kein tiefer Absturz? */
  sicher(s, dx, dz) {
    const x = s.x + dx * .9, z = s.z + dz * .9, y = this.welt.boden(x, z, s.y);
    return s.y - y < 1 && this.netz.passt(x, y, z);
  }

  /* ein Ziel ein paar Meter weiter; bis dahin zählt nur der Weg, nicht das Ausweichen im Kampf */
  loese(s, b) {
    const n = this.netz;
    for (let i = 0; i < 20; i++) {
      const a = n.liste[this.zufall() * n.liste.length | 0], d = Math.hypot(n.x[a] - s.x, n.z[a] - s.z);
      if (d < 3 || d > 9 || Math.abs(n.y[a] - s.y) > 1.5) { if (i < 19) continue; }
      b.absicht = null; b.weg = null; this.gehe(s, b, n.punkt(a));
      b.modus = 'weg'; b.loesen = 1.6; b.ausweich = 0; b.pruef.will = 0;
      return;
    }
  }

  denke(s, b, ziel, spur, d) {
    const heil = s.leben < 55 ? this.heilung(s) : null, schwach = s.leben < 40, a = this.auftrag(s, b);
    if (a?.eilig) { this.gehe(s, b, a.ort); b.modus = 'weg'; }
    else if (heil && (schwach || !ziel)) { this.gehe(s, b, heil); b.modus = 'weg'; }
    else if (schwach && (ziel || spur)) {
      if (b.modus !== 'weg' || !b.absicht) { const o = this.deckung(s, ziel || spur); if (o) { this.gehe(s, b, o); b.modus = 'weg'; } else b.modus = 'kampf'; }
    } else if (ziel) {
      if (d > (s.waffe === 'praezision' ? 55 : 28)) { this.gehe(s, b, ziel); b.modus = 'weg'; } else { b.modus = 'kampf'; b.absicht = null; b.weg = null; }
    } else if (spur && !a && this.t - spur.zeit < (this.partie.modus === 'royale' ? 2 : 6) && Math.hypot(spur.x - s.x, spur.z - s.z) > 2.5) { this.gehe(s, b, spur); b.modus = 'jagd'; }
    else {
      if (b.modus === 'kampf') b.absicht = null;
      b.modus = a ? 'weg' : 'bummel';
      if (spur) for (const [id, e] of b.kennt) if (e === spur) b.kennt.delete(id);
      if (a) this.gehe(s, b, a.ort); else this.bummeln(s, b);
    }
  }

  bot(s, b, dt) {
    const st = this.stufe(), leicht = st === STUFEN.leicht;
    if ((b.schauen -= dt) <= 0 || b.neuGehoert) { b.schauen = Math.max(0, b.schauen + .15); b.neuGehoert = false; this.sehen(s, b); this.waehle(s, b); }
    let ziel = b.ziel != null ? this.partie.spieler.get(b.ziel) : null;
    if (ziel && !ziel.lebt) { b.kennt.delete(b.ziel); b.ziel = null; b.absicht = null; ziel = null; }
    const k = ziel ? b.kennt.get(b.ziel) : null;
    if (!k) ziel = null;
    const d = ziel ? Math.hypot(ziel.x - s.x, ziel.z - s.z) : 20;
    const w = this.waffe(s, b, d), W = WAFFEN[w];

    let spur = null;   // letzte bekannte Lage eines Gegners, den man gerade nicht sieht
    for (const e of b.kennt.values()) if (!e.sichtbar && (!spur || e.zeit > spur.zeit)) spur = e;

    b.loesen -= dt;
    if ((b.denken -= dt) <= 0 && b.loesen <= 0) { b.denken = .3; this.denke(s, b, ziel, spur, d); }

    /* Laufrichtung in Weltkoordinaten */
    let mx = 0, mz = 0, springen = false, sprint = false, tempo = 1;
    if (b.ausweich > 0) {
      b.ausweich -= dt; mx = -Math.sin(b.ausBlick); mz = -Math.cos(b.ausBlick);
    } else if (b.modus === 'kampf' && ziel) {
      const fx = (ziel.x - s.x) / (d || 1), fz = (ziel.z - s.z) / (d || 1);
      if ((b.wechsel -= dt) <= 0) { b.wechsel = this.w(.45, 1.4); if (this.zufall() < .65) b.seit = -b.seit; if (!leicht && this.zufall() < .13) springen = true; }
      const soll = ABSTAND[w], vor = d > soll + 3 ? 1 : d < soll - 3 ? -.8 : 0, quer = w === 'praezision' ? .4 : 1;
      mx = fx * vor - fz * b.seit * quer; mz = fz * vor + fx * b.seit * quer;
      const l = Math.hypot(mx, mz) || 1;
      if (s.amBoden && !this.sicher(s, mx / l, mz / l)) {
        b.seit = -b.seit; b.wechsel = .6; mx = -fz * b.seit; mz = fx * b.seit;
        if (!this.sicher(s, mx, mz)) { mx = fx * .7; mz = fz * .7; if (!this.sicher(s, mx, mz)) mx = mz = 0; }
      }
      if (leicht) tempo = .6;
    } else if (b.weg) {
      let p = b.weg[b.i];
      while (p && erreicht(b.weg, b.i, s)) p = b.weg[++b.i];
      if (!p) { b.weg = null; b.absicht = null; b.denken = 0; }
      else {
        const dx = p.x - s.x, dz = p.z - s.z, l = Math.hypot(dx, dz), letzter = b.i === b.weg.length - 1;
        if (l > .05) { mx = dx / l; mz = dz / l; }
        if (!letzter && l < 1) tempo = .8;
        sprint = (!ziel || (b.modus === 'weg' && this.partie.modus === 'royale')) && b.modus !== 'bummel' && (l > 2.5 || !letzter) && !this.partie.werk.f?.some(f => f.von === s.id);   // mit der Flagge rennt man nicht
        /* vom Weg abgekommen (etwa heruntergefallen): neu planen */
        if (s.amBoden && this.t > b.neuPlan && (p.y - s.y > 1.2 || (l < .4 && s.y - p.y > .9))) { const a = b.absicht; b.weg = null; b.absicht = null; if (a) this.gehe(s, b, a); }
      }
    }

    /* Blick */
    let wb = s.blick, wn = 0;
    if (ziel) {
      const dx = ziel.x - s.x, dz = ziel.z - s.z, dy = ziel.y + 1.15 - (s.y + FIGUR.auge);
      b.halten = k.sichtbar ? b.halten + dt : Math.max(0, b.halten - dt * 2);
      if ((b.wackel -= dt) <= 0) {
        b.wackel = this.w(.25, .55);
        const quer = Math.abs((ziel.vx || 0) * -dz + (ziel.vz || 0) * dx) / (d || 1);
        const groesse = st.fehler * (1 + quer / 4) * (.7 + Math.min(d, 45) / 35) * (.75 + 1.6 * Math.exp(-b.halten / .8)) * (W.kugeln > 1 ? .7 : w === 'praezision' ? .8 : 1) * (ziel.bot && st === STUFEN.schwer ? 1.4 : 1);   // untereinander etwas schlampiger, sonst sterben sie zu schnell
        b.wunsch = [this.gauss() * groesse, this.gauss() * groesse * .6];
      }
      const t = Math.min(1, dt * 6);
      b.fehler[0] += (b.wunsch[0] - b.fehler[0]) * t; b.fehler[1] += (b.wunsch[1] - b.fehler[1]) * t;
      wb = Math.atan2(-dx, -dz) + b.fehler[0]; wn = Math.atan2(dy, d) + b.fehler[1];
    } else if (spur && this.t - spur.zeit < 3) wb = Math.atan2(s.x - spur.x, s.z - spur.z);
    else if (mx || mz) wb = Math.atan2(-mx, -mz);
    const reagiert = !ziel || (b.reakt -= dt) <= 0;
    if (reagiert) {
      const max = (ziel ? st.tempo * 1.3 : 6) * dt, t = 1 - Math.exp(-dt * (ziel ? st.tempo * 1.6 : 7));
      s.blick = winkel(s.blick + klemme(winkel(wb - s.blick) * t, -max, max));
      s.neig += klemme((wn - s.neig) * t, -max, max);
    }
    s.zoom = !!(ziel && reagiert && b.modus === 'kampf' && (w === 'praezision' || (w === 'gewehr' && d > 20)));

    /* Schießen und Nachladen */
    b.warte -= dt; b.stoss = Math.max(0, b.stoss - dt * .05);
    if (b.laedt > 0 && (b.laedt -= dt) <= 0) {
      const menge = Math.min(W.magazin - b.mag[w], w === 'gewehr' || W.reserve === Infinity ? Infinity : b.reserve);
      b.mag[w] += menge; if (W.reserve !== Infinity) b.reserve -= menge;
    }
    if (b.laedt <= 0 && (b.mag[w] <= 0 || (!ziel && b.mag[w] < W.magazin * .5)) && (W.reserve === Infinity || b.reserve > 0)) b.laedt = W.laden;
    if (ziel && reagiert && k.sichtbar && b.warte <= 0 && b.laedt <= 0 && b.mag[w] > 0 && d < W.reichweite * .8
      && Math.abs(winkel(wb - s.blick)) < .07 + .5 / (d + 1) && (w !== 'praezision' || b.halten > st.reaktion + .25)) {
      /* Rest aus dem letzten Bild mitnehmen, damit der Takt auch bei groben Schritten stimmt */
      const rest = Math.max(b.warte, -dt), lahm = 1 + st.reaktion;
      this.schiesse(s, b, w);
      b.warte = rest + W.takt * (W.auto ? 1 : this.w(1, 1.35) * lahm);
      if (W.auto) {
        if (b.salve <= 0) b.salve = 3 + (this.zufall() * 5 | 0);
        if (--b.salve <= 0) b.warte = this.w(.35, .7) * lahm;
      }
    }

    /* Granate auf jemanden, der eben hinter Deckung verschwunden ist */
    b.granate -= dt;
    if (!ziel && spur && b.granate <= 0 && s.granaten > 0 && this.t - spur.zeit > .4 && this.t - spur.zeit < 2.5) {
      const gx = spur.x - s.x, gz = spur.z - s.z, gd = Math.hypot(gx, gz);
      b.granate = this.w(4, 9);
      if (gd > 7 && gd < 19 && this.zufall() < (leicht ? .25 : .6) && this.welt.sicht(s.x, s.y + FIGUR.auge, s.z, s.x + gx * .3, s.y + 2.6, s.z + gz * .3)) this.wirf(s, b, spur);
    }

    /* Pendeln an Kisten und Kanten (auch springend): nach gut einer Sekunde übers Wegenetz woandershin */
    const lagen = b.lagen;   // Lagen der letzten zwei Sekunden, alle 0,2 s
    if ((b.takt += dt) >= .2) {
      b.takt -= .2;
      lagen.push(s.x, s.z);
      if (lagen.length > 20) lagen.splice(0, 2);
      let weit = 0;
      for (let i = 0; i < lagen.length; i += 2) weit = Math.max(weit, Math.hypot(s.x - lagen[i], s.z - lagen[i + 1]));
      if (lagen.length === 20 && weit < 1.5) { lagen.length = 0; this.loese(s, b); springen = false; }
    }

    /* Festhängen: Wunsch ohne Weg */
    const pr = b.pruef;
    if ((mx || mz) && b.loesen <= 0) pr.will += dt;
    if ((pr.t += dt) >= .8) {
      if (pr.will > .6 && Math.hypot(s.x - pr.x, s.z - pr.z) < .6) {
        b.ausweich = this.w(.25, .6); b.ausBlick = this.w(-Math.PI, Math.PI); springen = true;
        b.seit = -b.seit; b.weg = null; b.absicht = null; b.denken = b.ausweich;
      }
      pr.t = 0; pr.will = 0; pr.x = s.x; pr.z = s.z;
    }

    const fx = -Math.sin(s.blick), fz = -Math.cos(s.blick), l = Math.max(1, Math.hypot(mx, mz)) / tempo;
    const vor = (mx * fx + mz * fz) / l, seit = (mx * -fz + mz * fx) / l;
    s.sprint = sprint && vor > .7;
    bewege(this.welt, s, { vor, seit, blick: s.blick, sprint: s.sprint, zoom: s.zoom, springen }, dt);
  }
}

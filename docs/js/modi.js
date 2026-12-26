/* Die Regeln der einzelnen Modi. Jede Klasse kennt die Partie, partie.js ruft nur auf:
   neu() Rundenbeginn · tick(dt) · start(p) Figur kommt ins Spiel · tot(an, von|null) nach der Wertung · weg(id) Platz wird frei · fertig() → null | {sieger, rang} · stand() reist zu allen Gästen */
import { WAFFEN, LEBEN, FLAGGE, STELLUNG, ZONE, LEITER, KOPFGELD, klemme, mische } from './konfig.js';

const flach = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

class Modus {
  constructor(partie) { this.p = partie; }
  neu() {} tick() {} start() {} tot() {} weg() {} fertig() { return null; } stand() { return null; }
  lebende() { return [...this.p.spieler.values()].filter(q => q.lebt); }
  melde(e) { this.p.liste.push(e); }
}

/* Flagge der anderen zur eigenen Basis tragen. Zählt nur, wenn die eigene zu Hause ist. */
class Flaggenraub extends Modus {
  neu() { this.f = [0, 1].map(t => this.heim(t)); }
  heim(t) { const { x, y, z } = this.p.karte.basen[t]; return { ort: 'heim', von: -1, x, y, z, rest: 0 }; }
  nah(p, o) { return flach(p, o) < FLAGGE.nahe && Math.abs(p.y - o.y) < 1.6; }
  verliere(t, q) { this.f[t] = { ort: 'liegt', von: -1, x: q.x, y: this.p.welt.boden(q.x, q.z, q.y), z: q.z, rest: FLAGGE.liegt }; this.melde({ e: 'flagge', was: 'verloren', team: t, id: q.id }); }
  tot(an) { const t = this.f.findIndex(f => f.von === an.id); if (t >= 0) this.verliere(t, an); }
  weg(id) { const q = this.p.spieler.get(id); if (q) this.tot(q); }
  tick(dt) {
    this.f.forEach((f, t) => {
      if (f.ort === 'weg') {
        const q = this.p.spieler.get(f.von); if (!q?.lebt) { this.f[t] = this.heim(t); return; }
        f.x = q.x; f.y = q.y; f.z = q.z;
        if (this.f[q.team].ort === 'heim' && this.nah(q, this.p.karte.basen[q.team])) { this.f[t] = this.heim(t); this.p.teamPunkte[q.team]++; q.punkte += FLAGGE.punkte; this.melde({ e: 'flagge', was: 'erobert', team: t, id: q.id }); }
        return;
      }
      if (f.ort === 'liegt' && (f.rest -= dt) <= 0) { this.f[t] = this.heim(t); this.melde({ e: 'flagge', was: 'zurueck', team: t, id: -1 }); return; }
      for (const q of this.p.spieler.values()) {
        if (!q.lebt || (q.team === t && f.ort === 'heim') || !this.nah(q, f)) continue;
        if (q.team === t) { this.f[t] = this.heim(t); q.punkte += FLAGGE.rettung; this.melde({ e: 'flagge', was: 'zurueck', team: t, id: q.id }); }
        else { f.ort = 'weg'; f.von = q.id; q.schutz = 0; this.melde({ e: 'flagge', was: 'genommen', team: t, id: q.id }); }
        return;
      }
    });
  }
  stand() { return { art: 'flagge', f: this.f.map(f => ({ ...f })) }; }
}

/* Ein Kreis, der alle 45 Sekunden wandert. Wer ihn ohne Gegner hält, bekommt jede Sekunde einen Punkt. */
class Stellung extends Modus {
  neu() { this.n = this.p.karte.stellungen.length; this.nr = this.p.zufall() * this.n | 0; this.rest = STELLUNG.dauer; this.halter = -1; this.teil = 0; }
  get ort() { return this.p.karte.stellungen[this.nr]; }
  get naechste() { return (this.nr + 1) % this.n; }
  drin(q, o = this.ort) { return flach(q, o) < STELLUNG.radius && Math.abs(q.y - o.y) < STELLUNG.hoehe; }
  tick(dt) {
    const drin = this.lebende().filter(q => this.drin(q)), da = [0, 1].map(t => drin.some(q => q.team === t)), h = da[0] ? (da[1] ? 2 : 0) : da[1] ? 1 : -1;
    if (h !== this.halter) { if (h === 0 || h === 1) this.teil = 0; this.halter = h; this.melde({ e: 'halter', team: h }); }
    if (h === 0 || h === 1) for (this.teil += dt; this.teil >= 1; this.teil--) { this.p.teamPunkte[h]++; for (const q of drin) q.punkte++; }
    if ((this.rest -= dt) <= 0) { this.nr = this.naechste; this.rest += STELLUNG.dauer; this.halter = -1; this.melde({ e: 'stellung', nr: this.nr }); }
  }
  stand() { return { art: 'stellung', nr: this.nr, halter: this.halter, rest: this.rest, naechste: this.naechste }; }
}

/* Ein Leben, schrumpfender Kreis. Sind nur noch Bots übrig, wird nach acht Sekunden abgerechnet. */
class Royale extends Modus {
  neu() {
    const { x, z } = this.p.karte.grenzen, mass = Math.hypot(x[1] - x[0], z[1] - z[0]) / 2, w = this.p.zufall, mx = (x[0] + x[1]) / 2, mz = (z[0] + z[1]) / 2;
    /* Der letzte Punkt liegt an einem begehbaren Ort zu ebener Erde, nicht ganz am Rand. Von dort rückwärts: jeder Kreis enthält den nächsten. */
    const orte = [...this.p.karte.fundorte, ...this.p.karte.spawns].filter(o => o.y < .5 && Math.abs(o.x - mx) < (x[1] - x[0]) * .33 && Math.abs(o.z - mz) < (z[1] - z[0]) * .36), o = orte[w() * orte.length | 0] || { x: mx, z: mz };
    let k = { x: o.x, z: o.z, r: 0 }; this.kreise = [k];
    for (let i = ZONE.length - 2; i >= 0; i--) { const r = ZONE[i].r * mass, a = w() * Math.PI * 2, d = Math.sqrt(w()) * (r - k.r) * .75; k = { x: klemme(k.x + Math.cos(a) * d, ...x), z: klemme(k.z + Math.sin(a) * d, ...z), r }; this.kreise.unshift(k); }
    this.kreis = { x: k.x, z: k.z, r: Math.max(...x.flatMap(a => z.map(b => Math.hypot(a - k.x, b - k.z)))) + 1 };
    this.zeit = 0; this.stufe = 0; this.schrumpft = false; this.rest = ZONE[0].warte * this.p.dauer; this.schlag = 1; this.nurBots = 0; for (const q of this.p.spieler.values()) q.platz = 0;
  }
  get naechster() { return this.kreise[Math.min(this.stufe, this.kreise.length - 1)]; }
  draussen(q, k = this.kreis, rand = 0) { return flach(q, k) > k.r - rand; }
  tick(dt) {
    this.zeit += dt; const Z = ZONE[this.stufe];
    if (Z) {
      this.rest -= dt;
      if (this.schrumpft) { const t = klemme(1 - this.rest / (Z.zu * this.p.dauer), 0, 1), a = this.alt, b = this.naechster; this.kreis = { x: mische(a.x, b.x, t), z: mische(a.z, b.z, t), r: mische(a.r, b.r, t) }; }
      if (this.rest <= 0) { if (this.schrumpft) { this.stufe++; this.schrumpft = false; this.rest += (ZONE[this.stufe]?.warte || 0) * this.p.dauer; } else { this.schrumpft = true; this.alt = this.kreis; this.rest += Z.zu * this.p.dauer; } this.melde({ e: 'zone', schrumpft: this.schrumpft }); }
    }
    if ((this.schlag -= dt) <= 0) {
      this.schlag += 1; const s = ZONE[Math.min(this.stufe, ZONE.length - 1)].schaden;
      for (const q of this.lebende().sort((a, b) => a.leben + a.panzer - b.leben - b.panzer)) { if (!this.draussen(q)) continue; if (this.lebende().length < 2 && this.p.spieler.size > 1) break; this.p._umwelt(q, s, 'zone'); this.melde({ e: 'sturm', id: q.id, s }); }
    }
    const alle = [...this.p.spieler.values()], menschen = alle.filter(q => !q.bot); this.nurBots = menschen.length && !menschen.some(q => q.lebt) ? this.nurBots + dt : 0;
  }
  start(q) { q.panzer = LEBEN.panzer; }
  tot(an, von) { an.platz = this.lebende().length + 1; if (von && von !== an && von.lebt) von.panzer = Math.min(LEBEN.panzer, von.panzer + LEBEN.panzer / 2); }
  fertig() {
    const l = this.lebende(); if (l.length > 1 && this.nurBots < 8) return null; if (l.length === 1 && this.p.spieler.size < 2) return null;
    l.sort((a, b) => b.punkte - a.punkte || b.leben + b.panzer - a.leben - a.panzer || a.id - b.id).forEach((q, i) => { q.platz = i + 1; });
    const rang = [...this.p.spieler.values()].sort((a, b) => (a.platz || 99) - (b.platz || 99)); return { sieger: rang[0]?.id ?? -1, rang };
  }
  stand() { const { kreis: k, naechster: n } = this; return { art: 'royale', x: k.x, z: k.z, r: k.r, nx: n.x, nz: n.z, nr: n.r, rest: this.rest, schrumpft: this.schrumpft, uebrig: this.lebende().length }; }
}

/* Jeder Abschuss ist eine Stufe, die Stufe bestimmt die Waffe. */
class Leiter extends Modus {
  waffe(q) { return LEITER[klemme(q.punkte, 0, LEITER.length - 1)]; }
  start(q) { q.sonder = q.waffe = this.waffe(q); }
  tot(an, von) {
    if (!von || von === an) return; const w = this.waffe(von), neu = von.sonder !== w;
    if (von.lebt) von.sonder = von.waffe = w; if (neu) this.melde({ e: 'stufe', id: von.id, w, n: von.punkte });
  }
  stand() { return { art: 'leiter' }; }
}

/* Wer das Kopfgeld trägt, bekommt jede Sekunde einen Punkt. Der Abschuss des Trägers übergibt es. */
class Kopfgeld extends Modus {
  neu() { this.von = -1; this.teil = 0; }
  tot(an, von) {
    const war = this.von; if (war >= 0 && war !== an.id) return; this.von = -1;
    if (von && von !== an && von.lebt) { this.von = von.id; this.teil = 0; von.leben = LEBEN.max; von.panzer = LEBEN.panzer; if (war >= 0) von.punkte += KOPFGELD.uebernahme; }
    if (war !== this.von) this.melde({ e: 'kopfgeld', id: this.von, von: war });
  }
  weg(id) { if (this.von === id) { this.von = -1; this.melde({ e: 'kopfgeld', id: -1, von: id }); } }
  tick(dt) { const q = this.p.spieler.get(this.von); if (q?.lebt) for (this.teil += dt; this.teil >= 1; this.teil--) q.punkte++; }
  stand() { return { art: 'kopfgeld', von: this.von }; }
}

const KLASSEN = { flagge: Flaggenraub, stellung: Stellung, royale: Royale, leiter: Leiter, kopfgeld: Kopfgeld };
export const regelwerk = partie => new (KLASSEN[partie.modus] || Modus)(partie);
/* Liegt dieser Fund in diesem Modus aus? Beim Waffenwechsel keine Waffen */
export const liegtAus = (modus, art) => modus !== 'leiter' || !WAFFEN[art];

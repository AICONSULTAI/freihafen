/* Was der Modus der Person zeigt: Zeichen in der Welt (ziele.js), Marken, Auftragszeile und Radar (hud.js), Ansagen und Töne. Rechnet nichts, liest nur stand.ziel. */
import { Vector3 } from 'three';
import { TEAMFARBEN, TEAMNAMEN, STELLUNG, LEITER, WAFFEN, klemme, mische } from './konfig.js';

const v = new Vector3(), HELL = '#f5e9d3', GOLD = '#f2c230', STURM = '#b49bff', flach = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Auftrag {
  constructor(spiel) { this.s = spiel; }
  neu() { const { ziele, modus, karte } = this.s; ziele.leere(); this.kreis = null; if (modus === 'flagge') karte.basen.forEach((b, t) => ziele.basis(t, b)); }
  leere() { this.s.ziele.leere(); this.kreis = null; }
  get z() { const z = this.s.stand?.ziel; return z?.art === this.s.modus ? z : null; }
  get team() { return this.s.leute.get(this.s.ich)?.team ?? 0; }
  name(id) { return this.s.leute.get(id)?.name || 'Jemand'; }
  lage(id) { const s = this.s; return id === s.ich ? { ...s.f, blick: s.blick } : s.fremd.get(id); }
  /* Wer die Flagge trägt, kann nicht rennen */
  get traegt() { const z = this.z; return !!z && (z.art === 'flagge' ? z.f[1 - this.team].von === this.s.ich : z.von === this.s.ich); }
  get draussen() { const k = this.kreis, s = this.s; return !!k && s.lebt && flach(s.f, k) > k.r; }

  bild(dt) {
    const { ziele, karte, ich } = this.s, z = this.z; if (!z) return;
    if (z.art === 'flagge') z.f.forEach((f, t) => {
      if (f.ort !== 'weg') { const b = karte.basen[t], o = f.ort === 'heim' ? b : f; ziele.flagge(t, { x: o.x, y: o.y, z: o.z, blick: Math.atan2(b.x, b.z), art: f.ort }); return; }
      const q = f.von === ich ? null : this.lage(f.von); ziele.flagge(t, q ? { x: q.x, y: q.y, z: q.z, blick: q.blick, art: 'getragen' } : null);
    });
    else if (z.art === 'stellung') { const o = karte.stellungen[z.nr]; ziele.stellung({ x: o.x, y: o.y, z: o.z, r: STELLUNG.radius, farbe: TEAMFARBEN[z.halter] || HELL, streit: z.halter === 2 }); }
    else if (z.art === 'royale') {
      const k = this.kreis; if (!k || Math.abs(k.r - z.r) > 4) this.kreis = { x: z.x, z: z.z, r: z.r }; else { const t = Math.min(1, dt * 6); for (const n of ['x', 'z', 'r']) k[n] = mische(k[n], z[n], t); }
      ziele.zone(this.kreis, z.nr > 0 ? { x: z.nx, z: z.nz, r: z.nr } : null);
    } else if (z.art === 'kopfgeld') { const q = z.von >= 0 && z.von !== ich ? this.lage(z.von) : null; ziele.kopfgeld(q?.lebt ? { x: q.x, y: q.y, z: q.z } : null); }
    ziele.bild(dt, this.s.buehne.kamera);
  }

  /* Weltpunkt → Zeichen im Bild, notfalls am Rand mit Pfeilrichtung */
  marke(id, art, farbe, x, y, z) {
    const k = this.s.buehne.kamera, B = innerWidth, H = innerHeight, meter = Math.round(v.set(x, y, z).distanceTo(k.position)); v.project(k);
    const hinten = v.z > 1 ? -1 : 1, nx = v.x * hinten, ny = v.y * hinten, rand = hinten < 0 || Math.abs(nx) > .88 || Math.abs(ny) > .74, s = rand ? Math.min(.88 / Math.max(1e-3, Math.abs(nx)), .74 / Math.max(1e-3, Math.abs(ny))) : 1;
    if (art !== 'zone' && meter < 14 && !rand && this.s.welt.sicht(k.position.x, k.position.y, k.position.z, x, y, z)) return null;   // nah und frei zu sehen: das Zeichen in der Welt genügt
    return { id, art, farbe, x: (nx * s + 1) / 2 * B, y: (1 - ny * s) / 2 * H, rand, winkel: Math.atan2(-ny * H, nx * B), meter };
  }

  /* Zusatzfelder für hud.bild() */
  felder() {
    const { karte, modus, ich, selbst } = this.s, z = this.z, m = [], kreise = [], ziele = [], aus = { marken: m, kreise, ziele, auftrag: null, traegt: null, draussen: this.draussen }; if (!z) return aus;
    const sag = (text, farbe, eilig = false) => { aus.auftrag = { text, farbe, eilig }; };
    if (modus === 'flagge') {
      const t = this.team, eigen = z.f[t], fremd = z.f[1 - t], ort = f => (f.ort === 'weg' ? this.lage(f.von) : f) || f, traegt = fremd.von === ich;
      z.f.forEach((f, i) => { ziele.push({ ...(({ x, z }) => ({ x, z }))(karte.basen[i]), farbe: TEAMFARBEN[i], art: 'basis' }); if (f.von !== ich) { const o = ort(f); ziele.push({ x: o.x, z: o.z, farbe: TEAMFARBEN[i], art: 'flagge' }); } });
      if (traegt) { const b = karte.basen[t]; m.push(this.marke('basis', 'basis', TEAMFARBEN[t], b.x, b.y + 2.2, b.z)); aus.traegt = { art: 'flagge', farbe: TEAMFARBEN[1 - t] }; } else { const o = ort(fremd); m.push(this.marke('ihre', 'flagge', TEAMFARBEN[1 - t], o.x, o.y + 2.6, o.z)); }
      if (eigen.ort !== 'heim') { const o = ort(eigen); m.push(this.marke('unsere', 'flagge', TEAMFARBEN[t], o.x, o.y + 2.6, o.z)); }
      if (traegt && eigen.ort !== 'heim') sag('Erst muss eure Flagge zurück', TEAMFARBEN[t], true); else if (traegt) sag('Bring die Flagge zu eurer Basis', TEAMFARBEN[1 - t]);
      else if (eigen.ort === 'weg') sag(`${this.name(eigen.von)} hat eure Flagge`, TEAMFARBEN[1 - t], true); else if (eigen.ort === 'liegt') sag('Eure Flagge liegt frei', TEAMFARBEN[t], true);
      else if (fremd.ort === 'weg') sag(`${this.name(fremd.von)} hat ihre Flagge`, TEAMFARBEN[t]); else sag('Holt ihre Flagge', TEAMFARBEN[1 - t]);
    } else if (modus === 'stellung') {
      const o = karte.stellungen[z.nr], farbe = TEAMFARBEN[z.halter] || HELL, noch = `noch ${Math.ceil(z.rest)} s`; m.push(this.marke('stellung', 'stellung', farbe, o.x, o.y + 1.6, o.z)); kreise.push({ x: o.x, z: o.z, r: STELLUNG.radius, farbe, art: 'stellung' });
      sag(z.halter === 2 ? `Umkämpft, ${noch}` : z.halter < 0 ? `Stellung ist frei, ${noch}` : z.halter === this.team ? `Ihr haltet, ${noch}` : `${TEAMNAMEN[z.halter]} hält, ${noch}`, farbe, z.halter >= 0 && z.halter !== this.team);
      if (z.rest < 9) { const n = karte.stellungen[z.naechste]; kreise.push({ x: n.x, z: n.z, r: STELLUNG.radius, farbe: HELL, art: 'naechste' }); m.push(this.marke('naechste', 'stellung', HELL, n.x, n.y + 1.6, n.z)); }
    } else if (modus === 'royale') {
      const k = this.kreis || z, n = { x: z.nx, z: z.nz, r: z.nr }, f = this.s.f, hin = this.s.lebt && flach(f, n) > n.r && (z.schrumpft || z.rest < 12 || aus.draussen);
      kreise.push({ x: k.x, z: k.z, r: k.r, farbe: STURM, art: 'zone' }); if (n.r > 0) kreise.push({ ...n, farbe: HELL, art: 'naechste' });
      if (hin) { const d = flach(f, n) || 1, t = Math.max(0, d - n.r * .8) / d; m.push(this.marke('zone', 'zone', HELL, mische(f.x, n.x, t), 1.4, mische(f.z, n.z, t))); }
      aus.namen = ['Abschüsse', 'übrig']; sag(aus.draussen ? 'Raus aus dem Sturm' : z.schrumpft ? 'Die Zone schrumpft' : n.r > 0 || z.rest > 0 ? `Zone schrumpft in ${Math.ceil(z.rest)} s` : 'Der Sturm ist überall', aus.draussen ? STURM : HELL, aus.draussen || (!z.schrumpft && z.rest < 6));
    } else if (modus === 'leiter') {
      const n = klemme(selbst?.punkte || 0, 0, LEITER.length - 1), w = LEITER[n], bis = LEITER.findIndex((a, i) => i > n && a !== w); sag(bis < 0 ? `Letzte Waffe, noch ${LEITER.length - n}` : `Noch ${bis - n} bis ${WAFFEN[LEITER[bis]].name}`, HELL, bis < 0);
    } else if (modus === 'kopfgeld') {
      if (z.von === ich) { sag('Alle jagen dich', GOLD, true); aus.traegt = { art: 'kopfgeld', farbe: GOLD }; }
      else if (z.von >= 0) { sag(`${this.name(z.von)} trägt das Kopfgeld`, GOLD); const q = this.lage(z.von); if (q?.lebt) { m.push(this.marke('kopfgeld', 'kopfgeld', GOLD, q.x, q.y + 2.5, q.z)); ziele.push({ x: q.x, z: q.z, farbe: GOLD, art: 'kopfgeld' }); } }
      else sag('Der nächste Abschuss holt das Kopfgeld', GOLD);
    }
    aus.marken = m.filter(Boolean); return aus;
  }

  ereignis(x) {
    const { hud, klang, ich, buehne } = this.s, ton = n => klang.ich(n), eigen = x.id === ich;
    switch (x.e) {
      case 'flagge': {
        const unsere = x.team === this.team, wer = this.name(x.id), f = TEAMFARBEN[x.team];
        if (x.was === 'genommen') { if (eigen) hud.hinweis('Du hast die Flagge', false, f); ton(unsere ? 'alarm' : 'gong'); }   // den Rest sagt schon die Auftragszeile
        else if (x.was === 'verloren') { if (!unsere) hud.hinweis('Ihre Flagge liegt am Boden', true, f); }
        else if (x.was === 'zurueck') { hud.hinweis(unsere ? (eigen ? 'Flagge gerettet' : 'Eure Flagge ist wieder da') : 'Ihre Flagge ist wieder dort', !(unsere && eigen), f); if (unsere) ton('fund'); }
        else { hud.hinweis(unsere ? `${TEAMNAMEN[1 - x.team]} hat eure Flagge erobert` : eigen ? 'Flagge erobert!' : `${wer} hat die Flagge erobert`, false, TEAMFARBEN[1 - x.team]); ton(unsere ? 'alarm' : 'erobert'); }
        return true;
      }
      case 'stellung': hud.hinweis('Neue Stellung', false, HELL); ton('gong'); return true;
      case 'halter': if (x.team === 0 || x.team === 1) { if (x.team === this.team) ton('fund'); else ton('alarm'); } return true;
      case 'zone': if (x.schrumpft) { hud.hinweis('Die Zone schrumpft', false, STURM); ton('warnung'); } return true;
      case 'sturm': if (eigen) { ton('sturm'); buehne.stoss(klemme(x.s / 40, .15, .5)); this.s._brumm(20); } return true;
      case 'stufe': if (eigen) { this.s.leiterWaffe(x.w); hud.hinweis(WAFFEN[x.w].name, false, HELL); ton('stufe'); } return true;
      case 'kopfgeld': {
        if (eigen) hud.hinweis('Du trägst das Kopfgeld', false, GOLD); if (x.id >= 0) ton(eigen ? 'muenzen' : 'gong');
        return true;
      }
      default: return false;
    }
  }
}

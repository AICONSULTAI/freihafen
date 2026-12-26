/* Zielhilfe für Touch und Gamepad: bremst nahe am Ziel, geht mit dem Ziel mit, zieht sanft heran.
   Rechnet in festen kleinen Schritten, damit 30 und 120 Bilder dasselbe ergeben. */
import { FIGUR, WAFFEN, klemme, mische, winkel, vorwaerts } from './konfig.js';

const G = Math.PI / 180, TAKT = 1 / 120, NEIG_MAX = 1.5;
/* je Stärke 0 … 3 */
const BREMSE = [0, .32, .48, .62];        // Anteil, den die eigene Drehung auf dem Ziel verliert
const MITGEHEN = [0, .3, .5, .68];        // Anteil der Winkelbewegung des Ziels
const KEGEL = [0, 5 * G, 8 * G, 12 * G];  // Reichweite des Ziehens neben dem Umriss
const ZUG = [0, 1.9, 3.6, 5.6];           // Annäherung je Sekunde
const ZUG_MAX = [0, 24 * G, 44 * G, 70 * G];
const RUCK = [0, 9, 13, 17], RUCK_MAX = 165 * G, RUCK_DAUER = .26;  // kurzer Zug beim Anlegen
const SPIEL = [0, .2 * G, .35 * G, .55 * G];  // Großzügigkeit beim Fadenkreuz
const { rumpf, kopf } = FIGUR, SCHEITEL = kopf.y + kopf.r, BRUST = 1.3, TIEF = 1.1, HALS = 1.45;

const glatt = t => { t = klemme(t, 0, 1); return t * t * (3 - 2 * t); };
const nach = (t, zeit) => 1 - Math.exp(-t / zeit);

export class Zielhilfe {
  constructor() { this.vergiss(); }
  vergiss() { this.id = null; this.w = null; this.h = 0; this.verloren = 0; this.weg = 0; this.tempo = 0; this.regung = 0; this.ruck = 0; this.zoom = false; }

  wende({ blick, neig, dBlick = 0, dNeig = 0, auge, ziele = [], bewegt = false, zoom = false, waffe = 'gewehr', staerke = 2, dt = 1 / 60, sicht = () => true }) {
    const W = WAFFEN[waffe] || WAFFEN.gewehr, s = klemme(Math.round(staerke), 0, 3), zoomt = +zoom > .3;
    let z = null;
    if (!s || !(dt > 0)) { this.vergiss(); this.zoom = zoomt; blick += dBlick; neig = klemme(neig + dNeig, -NEIG_MAX, NEIG_MAX); }
    else {
      if (zoomt && !this.zoom) this.ruck = RUCK_DAUER;
      this.zoom = zoomt;
      // Mit Fernrohr wirkt jeder Winkel größer, der Kegel schrumpft mit. Beim Anlegen zählt noch der weite.
      const eng = zoomt && !(this.ruck > 0) ? W.zoom ** -.7 : 1;
      z = this.waehle(blick, neig, auge, ziele, KEGEL[s] * W.hilfe * eng, W.reichweite, sicht, dt);
      [blick, neig] = this.fuehre(blick, neig, dBlick, dNeig, z, { s, hilfe: W.hilfe, eng, bewegt: klemme(+bewegt || 0, 0, 1), zoomt, dt });
    }
    const v = this.visier(blick, neig, auge, ziele, s, W.reichweite, sicht);
    return { blick, neig, ziel: v ?? z?.id ?? null, imVisier: v !== null };
  }

  /* Bestes sichtbares Ziel im Kegel. Das bisherige hat Vorrang, sonst flattert der Blick zwischen zweien. */
  waehle(blick, neig, [ax, ay, az], ziele, kegel, weit, sicht, dt) {
    const liste = [];
    for (const f of ziele) {
      const dx = f.x - ax, dz = f.z - az, flach = Math.max(.6, Math.hypot(dx, dz));
      if (flach > weit) continue;
      const w = Math.atan2(-dx, -dz), hoch = h => Math.atan2(f.y + h - ay, flach), breit = Math.atan(rumpf.r / flach);
      const k = kegel * mische(1.5, .6, klemme((flach - 5) / 40, 0, 1));
      const rand = Math.hypot(Math.max(0, Math.abs(winkel(w - blick)) * Math.cos(neig) - breit), Math.max(0, hoch(.1) - neig, neig - hoch(SCHEITEL)));
      const eigen = f.id === this.id;
      if (rand > k * (eigen ? 1.2 : 1)) continue;
      liste.push({ id: f.id, f, w, flach, breit, k, hoch, wert: rand / k + flach / 130 - (eigen ? .4 : 0) });
    }
    liste.sort((a, b) => a.wert - b.wert);
    let z = null;
    for (const c of liste) {
      const { f } = c; c.brust = sicht(ax, ay, az, f.x, f.y + BRUST, f.z);
      if (c.brust || sicht(ax, ay, az, f.x, f.y + kopf.y, f.z)) { z = c; break; }
    }
    if (this.id !== null && z?.id !== this.id) {   // eben verdeckt: kurz abwarten statt gleich springen
      const da = liste.some(c => c.id === this.id) && !(z && z.wert < liste.find(c => c.id === this.id).wert);
      this.verloren += dt; if (da && this.verloren < .18) { this.w = null; return null; }
    }
    this.verloren = 0;
    if (!z) { this.id = this.w = null; return null; }
    const neu = z.id !== this.id || this.w === null, h = z.hoch(BRUST);
    z.dw = neu ? 0 : winkel(z.w - this.w); z.dh = neu ? 0 : h - this.h;
    const denkbar = 32 * dt / z.flach + .02; if (Math.abs(z.dw) > denkbar || Math.abs(z.dh) > denkbar) z.dw = z.dh = 0;   // Versatz im Netz oder Neustart, kein Lauf
    this.id = z.id; this.w = z.w; this.h = h;
    return z;
  }

  fuehre(blick, neig, dBlick, dNeig, z, { s, hilfe, eng, bewegt, zoomt, dt }) {
    const n = Math.max(1, Math.ceil(dt / TAKT - 1e-6)), t = dt / n, eb = dBlick / n, en = dNeig / n, eigen = Math.hypot(eb, en) / t;
    const fern = z ? klemme((z.flach - 4) / 38, 0, 1) : 0, naehe = mische(1.2, .32, fern);
    const [fuss, tief, brust, hals, oben, kopfmitte] = z ? [.1, TIEF, BRUST, HALS, SCHEITEL, kopf.y].map(z.hoch) : [];
    for (let i = 1; i <= n; i++) {
      this.tempo += (eigen - this.tempo) * nach(t, .05);
      const rege = Math.max(bewegt, zoomt ? .55 : 0, klemme(eigen / .05, 0, 1));
      this.regung += (rege - this.regung) * nach(t, rege > this.regung ? .05 : .3);
      this.ruck = Math.max(0, this.ruck - t);
      if (!z) { this.weg *= Math.exp(-t / .22); blick += eb; neig = klemme(neig + en, -NEIG_MAX, NEIG_MAX); continue; }

      const rest = 1 - i / n, cos = Math.max(.2, Math.cos(neig)), vh = -z.dh * rest;   // wo das Ziel in diesem Teilschritt stand
      const rb = winkel(z.w - z.dw * rest - blick) * cos;
      const rand = Math.hypot(Math.max(0, Math.abs(rb) - z.breit), Math.max(0, fuss + vh - neig, neig - oben - vh));
      // Wunschhöhe: Rumpf. Wer auf den Kopf zielt, wird kaum heruntergezogen.
      let rn;
      if (!z.brust) rn = kopfmitte + vh - neig;
      else if (neig < tief + vh) rn = tief + vh - neig;
      else if (neig <= hals + vh) rn = 0;
      else rn = (brust + vh - neig) * (neig < oben + vh ? .18 : 1);
      const ab = Math.hypot(rb, rn);

      // Zieht der Finger vom Ziel weg? Dann loslassen, und das noch kurz nachwirken lassen.
      const fort = ab > 1e-5 ? -(eb * cos * rb + en * rn) / ab * Math.min(1, ab / z.breit) : 0, fortTempo = Math.max(0, fort / t);
      this.weg += (fortTempo - this.weg) * nach(t, fortTempo > this.weg ? .025 : .22);
      const frei = 1 - glatt((this.weg - .02) / .16);

      // 1 Bremse: schnelle Schwünge bleiben ungebremst
      const nah = 1 - glatt(rand / (z.breit * 1.2 + 1.3 * G * eng)), schwung = glatt((this.tempo - 2) / 3.2);
      const b = 1 - Math.min(.75, BREMSE[s] * hilfe) * nah * (1 - schwung) * (fort > 0 ? .4 : 1);
      blick += eb * b; neig += en * b;

      // 2 Mitgehen
      const drin = Math.max(0, 1 - (rand / z.k) ** 2), m = Math.min(.8, MITGEHEN[s] * hilfe) * drin * frei * (.65 + .35 * this.regung), weit = 130 * G * t;
      blick += klemme(z.dw / n * m, -weit, weit); neig += klemme(z.dh / n * m, -weit, weit);

      // 3 Heranziehen
      const gb = Math.sign(rb) * Math.max(0, Math.abs(rb) - z.breit * .3), g = Math.hypot(gb, rn);
      if (g > 1e-6) {
        const ein = this.ruck > 0 ? Math.min(1, (RUCK_DAUER - this.ruck) / .05) * Math.min(1, this.ruck / .05) : 0;
        const k = (ZUG[s] * naehe * this.regung * (1 - .5 * schwung) + RUCK[s] * ein) * hilfe * drin * frei;
        let zug = Math.min(g * (1 - Math.exp(-k * t)), mische(ZUG_MAX[s] * mische(1.2, .4, fern), RUCK_MAX, ein) * t);
        if (fort > 0) zug = Math.min(zug, fort * .3);   // Wegwischen gewinnt immer
        blick += gb / g * zug / cos; neig += rn / g * zug;
      }
      neig = klemme(neig, -NEIG_MAX, NEIG_MAX);
    }
    return [blick, neig];
  }

  /* Liegt das Fadenkreuz auf Kopf oder Rumpf? → id | null */
  visier(blick, neig, [ax, ay, az], ziele, s, weit, sicht) {
    const [dx, dy, dz] = vorwaerts(blick, neig), fl = Math.hypot(dx, dz); let nah = weit, id = null;
    if (fl < .05) return null;
    for (const f of ziele) {
      const x = f.x - ax, z = f.z - az, t = (x * dx + z * dz) / (fl * fl);   // t = Strecke auf dem Strahl bis zur größten Nähe
      if (t <= 0 || t >= nah) continue;
      const seite = Math.abs(x * dz - z * dx) / fl, h = ay + dy * t - f.y, spiel = Math.min(.14, t * Math.tan(SPIEL[s]));
      if (!(seite <= rumpf.r + spiel && h >= rumpf.von - spiel && h <= rumpf.bis + spiel) && Math.hypot(seite, (h - kopf.y) * fl) > kopf.r + spiel) continue;
      if (sicht(ax, ay, az, ax + dx * t, ay + dy * t, az + dz * t)) { nah = t; id = f.id; }
    }
    return id;
  }
}

/* Stand knapp über die Leitung und fremde Figuren geglättet wieder heraus. Zeiten in Sekunden. */
import { NETZ_TAKT, MAX_SPIELER, klemme, mische, winkel } from './konfig.js';

const ARTEN = ['gewehr', 'pistole', 'schrot', 'praezision'];
/* je Figur, in dieser Reihenfolge: [Feld, Faktor, min, max] in gepackten Einheiten */
const ZAHLEN = [['x', 100, -1e5, 1e5], ['y', 100, -1e5, 1e5], ['z', 100, -1e5, 1e5], ['vx', 10, -999, 999], ['vz', 10, -999, 999],
  ['blick', 1000, -3200, 3200], ['neig', 1000, -1600, 1600], ['schutz', 10, 0, 999], ['leben', 1, 0, 999], ['panzer', 1, 0, 999],
  ['granaten', 1, 0, 99], ['punkte', 1, -9999, 9999], ['tode', 1, 0, 9999], ['startNr', 1, 0, 1e9], ['wiederIn', 10, 0, 999], ['platz', 1, 0, 99]];
const SCHALTER = ['amBoden', 'sprint', 'zoom', 'lebt'];

/* Zustand des Modus als Zahlenfeld, erste Zahl = Art */
const ORT = ['heim', 'weg', 'liegt'], c = v => Math.round(v * 100) || 0, auf = v => Math.max(0, Math.ceil(v || 0));
function packeZiel(z) {
  switch (z?.art) {
    case 'flagge': return [1, ...z.f.flatMap(f => [ORT.indexOf(f.ort), f.von, c(f.x), c(f.y), c(f.z), auf(f.rest)])];
    case 'stellung': return [2, z.nr, z.halter, auf(z.rest), z.naechste];
    case 'royale': return [3, c(z.x), c(z.z), c(z.r), c(z.nx), c(z.nz), c(z.nr), auf(z.rest), z.schrumpft ? 1 : 0, z.uebrig];
    case 'leiter': return [4];
    case 'kopfgeld': return [5, z.von];
    default: return [0];
  }
}
const LAENGE = [1, 13, 5, 10, 1, 2];
function entpackeZiel(l) {   // → undefined, wenn etwas nicht stimmt
  if (!Array.isArray(l) || !l.every(v => ganz(v, -1e6, 1e6)) || l.length !== LAENGE[l[0]]) return undefined;
  switch (l[0]) {
    case 0: return null;
    case 1: { const f = [0, 1].map(t => { const [o, von, x, y, z, rest] = l.slice(1 + t * 6, 7 + t * 6); return { ort: ORT[o], von, x: x / 100, y: y / 100, z: z / 100, rest }; }); return f.every(e => e.ort) ? { art: 'flagge', f } : undefined; }
    case 2: return { art: 'stellung', nr: l[1], halter: l[2], rest: l[3], naechste: l[4] };
    case 3: return { art: 'royale', x: l[1] / 100, z: l[2] / 100, r: l[3] / 100, nx: l[4] / 100, nz: l[5] / 100, nr: l[6] / 100, rest: l[7], schrumpft: !!l[8], uebrig: l[9] };
    case 4: return { art: 'leiter' };
    default: return { art: 'kopfgeld', von: l[1] };
  }
}

export function packe(st) {
  return [Math.round(st.t * 1000), Math.round(st.rest * 10), st.phase === 'ende' ? 1 : 0, st.team[0], st.team[1],
    st.funde.map(f => (f ? 1 : 0)).join(''),
    st.s.map(p => [p.id, SCHALTER.reduce((m, k, i) => m | (p[k] ? 1 << i : 0), 0), ARTEN.indexOf(p.waffe), ARTEN.indexOf(p.sonder),
      ...ZAHLEN.map(([k, f]) => (k === 'leben' || k === 'panzer' || k === 'schutz' || k === 'wiederIn' ? Math.ceil((p[k] || 0) * f - 1e-6) : Math.round((p[k] || 0) * f) || 0))]),
    st.g.map(g => [g.nr, Math.round(g.x * 100), Math.round(g.y * 100), Math.round(g.z * 100)]), packeZiel(st.ziel)];
}

const ganz = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;

export function entpacke(feld) {
  if (!Array.isArray(feld) || feld.length !== 9) return null;
  const [t, rest, phase, a, b, funde, s, g, o] = feld, ziel = entpackeZiel(o);
  if (ziel === undefined) return null;
  if (!ganz(t, 0, 1e12) || !ganz(rest, 0, 1e7) || !ganz(phase, 0, 1) || !ganz(a, -1e5, 1e5) || !ganz(b, -1e5, 1e5)) return null;
  if (typeof funde !== 'string' || funde.length > 64 || !/^[01]*$/.test(funde)) return null;
  if (!Array.isArray(s) || s.length > MAX_SPIELER || !Array.isArray(g) || g.length > 64) return null;
  const figuren = [], ids = new Set();
  for (const e of s) {
    if (!Array.isArray(e) || e.length !== 4 + ZAHLEN.length) return null;
    const [id, m, w, so] = e;
    if (!ganz(id, 0, MAX_SPIELER - 1) || ids.has(id) || !ganz(m, 0, 15) || !ganz(w, 0, 3) || !ganz(so, 0, 3)) return null;
    ids.add(id);
    const p = { id, waffe: ARTEN[w], sonder: ARTEN[so] };
    SCHALTER.forEach((k, i) => { p[k] = !!(m & (1 << i)); });
    for (let i = 0; i < ZAHLEN.length; i++) {
      const [k, f, min, max] = ZAHLEN[i];
      if (!ganz(e[4 + i], min, max)) return null;
      p[k] = e[4 + i] / f;
    }
    figuren.push(p);
  }
  if (!g.every(e => Array.isArray(e) && e.length === 4 && e.every(v => ganz(v, -1e9, 1e9)))) return null;
  return {
    t: t / 1000, rest: rest / 10, phase: phase ? 'ende' : 'laeuft', team: [a, b], funde: [...funde].map(c => c === '1'), ziel,
    s: figuren, g: g.map(([nr, x, y, z]) => ({ nr, x: x / 100, y: y / 100, z: z / 100 })),
  };
}

const WEITER = .12, SPRUNG = 4;
const versetzt = (a, b) => a.startNr !== b.startNr || Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > SPRUNG;

export class Puffer {
  constructor() { this.leere(); }
  leere() { this.staende = []; this.proben = []; this.verzug = .1; this.ziel = .1; this.zeit = null; this.zuletzt = null; }

  nimm(stand, jetzt) {
    if (!stand || !Number.isFinite(stand.t) || !Array.isArray(stand.s) || !Number.isFinite(jetzt)) return;
    const l = this.staende;
    if (l.length && stand.t < l[l.length - 1].t - 2) this.leere();   // neuer Gastgeber oder neue Uhr
    const q = this.staende;
    let i = q.length;
    while (i && q[i - 1].t > stand.t) i--;
    if (i && q[i - 1].t === stand.t) return;   // doppelt
    q.splice(i, 0, stand);
    if (q.length > 40) q.shift();

    this.proben.push({ d: jetzt - stand.t, t: stand.t });
    if (this.proben.length > 60) this.proben.shift();
    this.versatz = Math.min(...this.proben.map(p => p.d));
    const schwankung = this.proben.map(p => p.d - this.versatz).sort((a, b) => a - b)[Math.floor((this.proben.length - 1) * .95)];
    const zeiten = this.proben.map(p => p.t).sort((a, b) => a - b);
    const luecken = zeiten.slice(1).map((t, k) => t - zeiten[k]).sort((a, b) => a - b);
    const takt = luecken.length ? luecken[luecken.length >> 1] : NETZ_TAKT;
    this.ziel = klemme(2 * takt + schwankung, .06, .25);
  }

  lies(jetzt) {
    const aus = new Map(), l = this.staende;
    if (!l.length) return aus;
    const dt = this.zuletzt === null ? 0 : klemme(jetzt - this.zuletzt, 0, .25);
    this.zuletzt = jetzt;
    /* Abstand langsam nachführen: schnell größer, gemächlich kleiner */
    this.verzug += klemme(this.ziel - this.verzug, -.05 * dt, .25 * dt);
    let T = jetzt - this.versatz - this.verzug;
    if (this.zeit !== null && T < this.zeit && this.zeit - T < .5) T = this.zeit;
    this.zeit = T;

    let k = l.length - 1;
    while (k > 0 && l[k].t > T) k--;
    if (k > 1) { l.splice(0, k - 1); k = 1; }
    const a = l[k], b = l[k + 1];
    if (!b || T <= a.t) {
      const d = klemme(T - a.t, 0, WEITER);
      for (const p of a.s) aus.set(p.id, p.lebt ? { ...p, x: p.x + p.vx * d, z: p.z + p.vz * d } : { ...p });
      return aus;
    }
    const f = klemme((T - a.t) / (b.t - a.t), 0, 1), vorher = new Map(a.s.map(p => [p.id, p]));
    for (const q of b.s) {
      const p = vorher.get(q.id);
      if (!p || versetzt(p, q)) { aus.set(q.id, { ...q }); continue; }
      const n = { ...(f < .5 ? p : q) };
      for (const c of ['x', 'y', 'z', 'vx', 'vz', 'neig']) n[c] = mische(p[c], q[c], f);
      n.blick = winkel(p.blick + winkel(q.blick - p.blick) * f);
      aus.set(q.id, n);
    }
    return aus;
  }
}

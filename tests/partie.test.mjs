import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Partie } from '../docs/js/partie.js';
import { FIGUR, LEBEN, WAFFEN, GRANATE, REGELN, BOTNAMEN, TEAMFARBEN } from '../docs/js/konfig.js';

const karte = JSON.parse(readFileSync(new URL('../docs/welt/karte.json', import.meta.url)));

/* ebener Boden ohne Körper; `wand` sperrt jede Sicht */
const attrappe = () => ({
  wand: false,
  strahl(ox, oy, oz, dx, dy, dz, max) {
    if (dy >= 0 || oy < 0) return null;
    const t = oy / -dy;
    return t > max ? null : { t, x: ox + dx * t, y: 0, z: oz + dz * t, nx: 0, ny: 1, nz: 0, koerper: null };
  },
  sicht() { return !this.wand; },
  boden: () => 0,
  frei: () => true,
  _nah() {}, liste: [], anzahl: 0, grenzen: karte.grenzen,   // braucht wurfBahn
});
const zufall = (s = 1) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const neu = (o = {}) => new Partie({ karte, welt: attrappe(), anzahl: 2, stufe: 'schwer', zufall: zufall(), ...o });
const warte = (p, s) => { for (let i = 0; i < Math.round(s / .05); i++) p.tick(.05); };
const stelle = (p, id, x, z) => { Object.assign(p.spieler.get(id), { x, y: 0, z, schutz: 0 }); p.intern[id].verlauf = [{ t: p.t, x, y: 0, z }]; };
const schiesse = (p, von, an, o = {}) => {
  const a = p.spieler.get(von), b = p.spieler.get(an), w = o.w ?? 'gewehr';
  return p.schuss(von, { w, a: [a.x, a.y + FIGUR.auge, a.z], n: [[b.x, b.y + 1.2, b.z]], t: [[an, o.zone ?? 'rumpf', o.anz ?? 1]], ...o.paket });
};
const duell = o => { const p = neu(o); stelle(p, 0, 0, 0); stelle(p, 1, 0, -8); p.ereignisse(); return p; };

test('Bots füllen auf, beitritt und austritt', () => {
  const p = neu({ anzahl: 6, modus: 'teams' });
  const team = t => [...p.spieler.values()].filter(q => q.team === t).length;
  assert.equal(p.spieler.size, 6);
  const namen = [...p.spieler.values()].map(q => q.name);
  assert.equal(new Set(namen).size, 6);
  assert.ok(namen.every(n => BOTNAMEN.includes(n)));
  const a = p.beitritt('Ada'), b = p.beitritt('Ben');
  assert.equal(p.spieler.size, 6);
  assert.notEqual(p.spieler.get(a).team, p.spieler.get(b).team);
  assert.equal(p.spieler.get(a).farbe, TEAMFARBEN[p.spieler.get(a).team]);
  assert.equal(team(0), 3); assert.equal(team(1), 3);
  const nr = p.spieler.get(a).startNr;
  p.austritt(a);
  assert.ok(p.spieler.get(a).bot);
  assert.ok(p.spieler.get(a).startNr > nr);
  assert.equal(team(0), 3);
  for (let i = 0; i < 7; i++) assert.ok(p.beitritt('X') >= 0);
  assert.equal(p.spieler.size, 8);
  assert.equal(p.beitritt('zu viel'), -1);
  for (const q of [...p.spieler.values()]) p.austritt(q.id);
  assert.equal(p.spieler.size, 6);
  assert.ok(Math.abs(team(0) - team(1)) <= 1);
});

test('Startpunkte: Teamseite, nie zweimal derselbe, nicht vor die Mündung', () => {
  const p = neu({ anzahl: 8, modus: 'teams' });
  for (const q of p.spieler.values()) assert.ok(karte.spawns.some(s => s.team === q.team && s.x === q.x && s.z === q.z));
  const q = p.spieler.get(0);
  let zuletzt = '';
  for (let i = 0; i < 30; i++) {
    q.lebt = false; q.wiederIn = .01; p.tick(.05);
    assert.notEqual(`${q.x} ${q.z}`, zuletzt);
    zuletzt = `${q.x} ${q.z}`;
  }
  const e = neu();
  const feind = e.spieler.get(1), s = karte.spawns[13];
  Object.assign(feind, { x: s.x, y: 0, z: s.z + 4, blick: 0 });
  const ich = e.spieler.get(0);
  for (let i = 0; i < 20; i++) { ich.lebt = false; ich.wiederIn = .01; e.tick(.05); assert.ok(Math.hypot(ich.x - s.x, ich.z - s.z) > 5); }
});

test('lage: prüft Werte, Tempo, Grenzen, startNr und Tod', () => {
  const p = duell(), q = p.spieler.get(0);
  const gut = { x: .2, y: 0, z: 0, vx: 4, vy: 0, vz: 0, blick: 1, neig: 0, amBoden: true, sprint: false, zoom: false, waffe: 'pistole', startNr: q.startNr };
  warte(p, .05);
  assert.ok(p.lage(0, gut));
  assert.equal(q.waffe, 'pistole');
  for (const kaputt of [null, 5, {}, { ...gut, x: NaN }, { ...gut, blick: '1' }, { ...gut, z: Infinity }, { ...gut, x: 25 }, { ...gut, x: 99 }, { ...gut, startNr: q.startNr - 1 }]) {
    assert.equal(p.lage(0, kaputt), false);
  }
  assert.equal(p.lage(7, gut), false);
  assert.ok(p.lage(0, { ...gut, vx: NaN, waffe: 'praezision' }));
  assert.equal(q.vx, 0); assert.equal(q.waffe, 'pistole');
  q.lebt = false;
  assert.equal(p.lage(0, gut), false);
});

test('schuss: Schaden, Zonen, Panzer, Takt, Prüfungen', () => {
  const p = duell(), z = p.spieler.get(1);
  assert.ok(schiesse(p, 0, 1));
  assert.equal(z.leben, LEBEN.max - WAFFEN.gewehr.schaden);
  warte(p, 1);
  z.panzer = 50; z.leben = 100;
  schiesse(p, 0, 1, { zone: 'kopf' });
  const d = WAFFEN.gewehr.schaden * WAFFEN.gewehr.kopf;
  assert.ok(Math.abs(z.panzer - (50 - d * 2 / 3)) < 1e-9);
  assert.ok(Math.abs(z.leben - (100 - d / 3)) < 1e-9);

  warte(p, 1);
  let ok = 0;
  for (let i = 0; i < 40; i++) ok += schiesse(p, 0, 1) ? 1 : 0;
  assert.ok(ok >= 2 && ok <= 4, `Takt: ${ok}`);

  warte(p, 1);
  z.leben = 100; z.panzer = 0;
  assert.equal(schiesse(p, 0, 1, { w: 'schrot' }), false);
  assert.equal(schiesse(p, 0, 1, { paket: { a: [9, 1.6, 0] } }), false);
  assert.equal(schiesse(p, 0, 1, { paket: { a: [NaN, 1.6, 0] } }), false);
  assert.equal(schiesse(p, 0, 1, { paket: { n: [[0, 1, -500]] } }), false);
  assert.equal(schiesse(p, 0, 1, { anz: 5 }), false);
  assert.equal(schiesse(p, 0, 1, { paket: { t: [[1, 'bauch', 1]] } }), false);
  for (const kaputt of [null, 'x', {}, { w: 'toString', a: [], n: [] }]) assert.equal(p.schuss(0, kaputt), false);
  schiesse(p, 0, 1, { paket: { n: [[8, 1.2, 0]] } });   // am Ziel vorbei
  assert.equal(z.leben, 100);
  warte(p, 1);
  p.welt.wand = true;
  schiesse(p, 0, 1);
  assert.equal(z.leben, 100);
});

test('schuss: Verlauf, Startschutz, Team, Abfall', () => {
  const p = duell(), z = p.spieler.get(1);
  warte(p, .1);
  const alt = [z.x, z.y + 1.2, z.z];
  for (let i = 1; i <= 4; i++) { warte(p, .05); p.lage(1, { x: i * .4, y: 0, z: -8, blick: 0, neig: 0 }); }
  schiesse(p, 0, 1, { paket: { n: [alt] } });
  assert.ok(z.leben < 100, 'Treffer auf jüngere Lage');

  stelle(p, 1, 0, -8); z.leben = 100; z.schutz = 2;
  warte(p, .5);
  schiesse(p, 0, 1);
  assert.equal(z.leben, 100);
  p.spieler.get(0).schutz = 2; z.schutz = 0; warte(p, .5);
  schiesse(p, 0, 1);
  assert.equal(p.spieler.get(0).schutz, 0);

  stelle(p, 0, -20, 0); stelle(p, 1, 28, 0); z.leben = 100; warte(p, .5);
  schiesse(p, 0, 1);
  assert.ok(Math.abs(z.leben - (100 - WAFFEN.gewehr.schaden * .65)) < 1e-9);

  const t = duell({ anzahl: 4, modus: 'teams' });
  t.spieler.get(1).team = t.spieler.get(0).team;
  schiesse(t, 0, 1);
  assert.equal(t.spieler.get(1).leben, 100);
});

test('Abschuss, Serie, Wiederkehr, Heilung, Bot-Schaden', () => {
  const p = duell();
  const a = p.spieler.get(0), z = p.spieler.get(1);
  const ev = [];
  for (let k = 0; k < 3; k++) {
    stelle(p, 1, 0, -8); z.leben = 1; a.schutz = 0; warte(p, .3);
    schiesse(p, 0, 1);
    assert.ok(!z.lebt);
    ev.push(...p.ereignisse());
    warte(p, LEBEN.wiederkehr + .1);
    assert.ok(z.lebt);
  }
  assert.equal(a.punkte, 3); assert.equal(z.tode, 3);
  assert.ok(ev.some(e => e.e === 'serie' && e.n === 3));
  const tot = ev.find(e => e.e === 'tot');
  assert.deepEqual([tot.von, tot.an, tot.w], [0, 1, 'gewehr']);
  assert.ok(tot.r.every(Number.isFinite));

  a.leben = 40; p.intern[0].getroffen = p.t;
  warte(p, LEBEN.heilAb - 1);
  assert.equal(a.leben, 40);
  warte(p, 10);
  assert.equal(a.leben, LEBEN.max);

  const l = duell({ stufe: 'leicht' });
  schiesse(l, 0, 1);
  assert.ok(Math.abs(l.spieler.get(1).leben - (100 - WAFFEN.gewehr.schaden * .6)) < 1e-9);
});

test('Granaten: Zünder, Sicht, Selbstschaden, Unfall', () => {
  const wurf = p => p.granate(0, { a: [0, 1.6, 0], v: [0, 0, 0] });
  const p = duell(), a = p.spieler.get(0), z = p.spieler.get(1);
  stelle(p, 1, 1, 0);
  assert.equal(p.granate(0, { a: [0, 1.6, 0], v: [NaN, 0, 0] }), false);
  assert.ok(wurf(p));
  assert.equal(a.granaten, GRANATE.start - 1);
  assert.equal(wurf(p), false);
  assert.equal(p.stand().g.length, 1);
  warte(p, GRANATE.zuender - .2);
  assert.equal(z.leben, 100);
  warte(p, .3);
  const ev = p.ereignisse();
  assert.ok(ev.some(e => e.e === 'knall' && e.von === 0));
  assert.equal(p.stand().g.length, 0);
  assert.ok(z.leben < 100 && a.leben < 100);

  const u = duell();
  stelle(u, 1, 30, 18);
  u.spieler.get(0).leben = 2;
  wurf(u); warte(u, GRANATE.zuender + .1);
  assert.equal(u.spieler.get(0).punkte, -1);
  assert.equal(u.ereignisse().find(e => e.e === 'tot').von, -1);

  const w = duell();
  stelle(w, 1, 1, 0);
  wurf(w); w.welt.wand = true; warte(w, GRANATE.zuender + .1);
  assert.equal(w.spieler.get(1).leben, 100);
});

test('Fundorte: nur wenn nützlich, kommen wieder, Sonderwaffe geht bei Tod verloren', () => {
  const p = duell(), a = p.spieler.get(0);
  const geh = k => { const f = karte.fundorte[k]; stelle(p, 0, f.x, f.z); a.y = f.y; p.tick(.05); };
  geh(5);
  assert.ok(p.funde[5], 'volles Leben nimmt nichts');
  a.leben = 30; p.intern[0].getroffen = p.t; geh(5);
  assert.ok(!p.funde[5]); assert.equal(a.leben, 80);
  geh(0);
  assert.equal(a.sonder, 'praezision');
  assert.ok(p.ereignisse().some(e => e.e === 'fund' && e.art === 'praezision'));
  stelle(p, 0, 0, 10);
  warte(p, 41);
  assert.ok(p.funde[0] && p.funde[5]);
  assert.ok(p.ereignisse().some(e => e.e === 'fundda' && e.f === 0));
  stelle(p, 1, 0, 3); a.leben = 1; a.schutz = 0; stelle(p, 0, 0, 10);
  schiesse(p, 1, 0);
  assert.equal(a.sonder, 'pistole');
});

test('Ende nach Ziel oder Zeit, dann neue Runde', () => {
  const p = duell();
  p.spieler.get(0).punkte = REGELN.jeder.ziel - 1;
  p.spieler.get(1).leben = 1;
  schiesse(p, 0, 1);
  assert.equal(p.phase, 'ende');
  const e = p.ereignisse().find(x => x.e === 'ende');
  assert.equal(e.sieger, 0); assert.equal(e.rang[0], 0);
  assert.equal(p.rest, REGELN.pause);
  assert.equal(schiesse(p, 0, 1), false);
  warte(p, REGELN.pause + .2);
  assert.equal(p.phase, 'laeuft');
  assert.ok([...p.spieler.values()].every(q => q.punkte === 0 && q.tode === 0 && q.lebt));
  assert.ok(p.ereignisse().some(x => x.e === 'neu'));
  const k = neu({ minuten: .01 });
  warte(k, .7);
  assert.equal(k.phase, 'ende');
});

test('simulierte Runde mit Zufallspaketen: nie NaN, nie ein Wurf', () => {
  const r = zufall(7);
  const p = neu({ anzahl: 8, modus: 'teams', minuten: .5, zufall: r });
  const muell = () => [NaN, Infinity, -1e30, null, undefined, 'a', {}, [], [1, 2], true, 1e9, -3, 0, 1, 2.5][Math.floor(r() * 15)];
  const wahl = (v, q = .1) => (r() < q ? muell() : v);
  let ids = [];
  for (let i = 0; i < 3000; i++) {
    p.tick(r() < .01 ? muell() : .05);
    if (r() < .02) ids.push(p.beitritt(wahl('Gast', .5)));
    if (r() < .01) p.austritt(wahl(ids.shift()));
    for (const q of [...p.spieler.values()]) {
      const g = [...p.spieler.values()][Math.floor(r() * p.spieler.size)];
      if (r() < .5) p.lage(q.id, wahl({ x: wahl(q.x + r() - .5, .02), y: wahl(q.y, .02), z: wahl(q.z + r() - .5, .02), vx: wahl(1), blick: wahl(r() * 20 - 10, .02), neig: wahl(r() - .5, .02), waffe: wahl(q.sonder), startNr: q.startNr }, .02));
      if (r() < .3) {
        const a = [q.x, q.y + 1.66, q.z], n = [g.x, g.y + 1.2, g.z];
        p.schuss(q.id, wahl({ w: wahl(r() < .7 ? 'gewehr' : q.sonder), a: wahl(a), n: wahl([wahl(n)]), t: wahl([wahl([wahl(g.id), wahl('kopf'), wahl(1)])]) }, .05));
      }
      if (r() < .02) p.granate(q.id, wahl({ a: wahl([q.x, q.y + 1.6, q.z]), v: wahl([r() * 10 - 5, 3, r() * 10 - 5]) }, .05));
    }
    p.ereignisse();
  }
  p.lage(muell(), muell()); p.schuss(muell(), muell()); p.granate(muell(), muell()); p.austritt(muell());
  const pruefe = v => { if (typeof v === 'number') assert.ok(Number.isFinite(v)); else if (v && typeof v === 'object') Object.values(v).forEach(pruefe); };
  pruefe(p.stand());
  assert.equal(p.spieler.size, 8);
});

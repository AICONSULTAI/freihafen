import { test } from 'node:test';
import assert from 'node:assert/strict';
import { packe, entpacke, Puffer } from '../docs/js/abgleich.js';

const figur = (id, o = {}) => ({
  id, x: -31.99, y: 2.59, z: -20.25, vx: -6.9, vz: 6.9, blick: -3.1, neig: -1.5, amBoden: true, sprint: true, zoom: false, lebt: true, schutz: 1.9,
  leben: 100, panzer: 50, waffe: 'praezision', sonder: 'praezision', granaten: 2, punkte: 25, tode: 25, startNr: 123, wiederIn: 2.9, platz: 0, ...o,
});
const stand = (t, s = [figur(0)]) => ({ t, rest: 300, phase: 'laeuft', team: [50, 49], funde: Array(15).fill(true), s, g: [], ziel: null });
const lauf = (t, o = {}) => stand(t, [figur(0, { x: t * 5, y: 0, z: 0, vx: 5, vz: 0, blick: 0, neig: 0, ...o })]);

test('packe und entpacke: hin und zurück, knapp', () => {
  const s = stand(1234.567, [...Array(8).keys()].map(i => figur(i)));
  s.g = [{ nr: 3, x: 1.25, y: .1, z: -2 }];
  const text = JSON.stringify(packe(s));
  assert.ok(text.length < 900, `${text.length} Zeichen`);
  const r = entpacke(JSON.parse(text));
  assert.deepEqual(r, s);
});

test('entpacke liefert bei Unsinn null', () => {
  const gut = packe(stand(1, [figur(0), figur(1)]));
  for (const u of [null, undefined, 5, 'x', {}, [], [1, 2, 3], Array(8).fill(null), Array(9).fill(null)]) assert.equal(entpacke(u), null);
  for (let i = 0; i < gut.length; i++) for (const u of [null, NaN, {}, 'z', -1.5, [null]]) {
    const k = structuredClone(gut); k[i] = u;
    assert.equal(entpacke(k), null, `Feld ${i}`);
  }
  for (let i = 0; i < gut[6][0].length; i++) {
    const k = structuredClone(gut); k[6][0][i] = null;
    assert.equal(entpacke(k), null);
  }
  const k = structuredClone(gut); k[6][1][0] = 0;
  assert.equal(entpacke(k), null, 'doppelte id');
});

test('Puffer: rund 100 ms hinterher, glatt', () => {
  const p = new Puffer();
  let x = 0;
  for (let i = 0; i <= 200; i++) {
    const jetzt = 100 + i * .01;
    if (i % 5 === 0) p.nimm(lauf(i * .01), jetzt);
    const q = p.lies(jetzt).get(0);
    if (i > 30) { assert.ok(Math.abs(q.x - (i * .01 - .1) * 5) < .02); assert.ok(q.x >= x); }
    x = q.x;
  }
});

test('Puffer: Abstand folgt der Schwankung, Grenzen 60 bis 250 ms', () => {
  const messe = (streu, takt = .05) => {
    const p = new Puffer();
    let s = 3;
    const post = [];
    for (let i = 0; i < 200; i++) post.push([i * takt + .03 + ((s = (s * 75) % 65537) / 65537) * streu, i * takt]);
    post.sort((a, b) => a[0] - b[0]);
    let x = -1;
    for (let j = 0; j < 8 / .016; j++) {
      const jetzt = j * .016;
      while (post.length && post[0][0] <= jetzt) { const [an, t] = post.shift(); p.nimm(lauf(t), an); }
      const q = p.lies(jetzt).get(0);
      if (q && jetzt > 2) { assert.ok(q.x >= x - .15, 'läuft nicht zurück'); x = q.x; }
    }
    assert.ok(p.verzug >= .06 && p.verzug <= .25);
    return p.verzug;
  };
  assert.ok(Math.abs(messe(0) - .1) < .02);
  assert.ok(messe(.08) > .14);
  assert.equal(messe(.6), .25);
  assert.ok(messe(0, .02) < .08);
});

test('Puffer: Winkel, Lücken, Sprünge, doppelt und überholt', () => {
  const p = new Puffer();
  p.nimm(lauf(0, { blick: 3.1 }), 0);
  p.nimm(lauf(.1, { blick: -3.1 }), .1);
  p.lies(.1);
  p.verzug = p.ziel = .05;
  assert.ok(Math.abs(p.lies(.1).get(0).blick) > 3.09);

  const l = new Puffer();
  for (const t of [0, .05, .1]) l.nimm(lauf(t), t);
  l.verzug = l.ziel = .1;
  assert.ok(Math.abs(l.lies(.25).get(0).x - .75) < 1e-9, 'rechnet weiter');
  assert.ok(Math.abs(l.lies(2).get(0).x - (.5 + 5 * .12)) < 1e-9, 'höchstens 120 ms');

  const s = new Puffer();
  s.nimm(lauf(0), 0); s.nimm(lauf(.05, { x: 20 }), .05);
  s.verzug = s.ziel = .1;
  assert.equal(s.lies(.125).get(0).x, 20);
  const n = new Puffer();
  n.nimm(lauf(0), 0); n.nimm(lauf(.05, { x: 1, startNr: 124 }), .05);
  n.verzug = n.ziel = .1;
  assert.equal(n.lies(.11).get(0).x, 1);

  const d = new Puffer();
  for (const [t, an] of [[0, 0], [.1, .1], [.1, .11], [.05, .12], [0, .13]]) d.nimm(lauf(t), an);
  assert.equal(d.staende.length, 3);
  d.verzug = d.ziel = .1;
  assert.ok(Math.abs(d.lies(.175).get(0).x - .375) < 1e-9);
  d.nimm(null, 1); d.nimm(lauf(.15), NaN);
  assert.equal(d.staende.length <= 3, true);
  assert.equal(new Puffer().lies(1).size, 0);
});

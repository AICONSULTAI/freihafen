import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Welt, bewege, trefferFigur, wurfBahn } from '../docs/js/physik.js';
import { FIGUR, BEWEGUNG, GRANATE } from '../docs/js/konfig.js';

const karte = JSON.parse(fs.readFileSync(new URL('../docs/welt/karte.json', import.meta.url)));
const welt = new Welt(karte);
const figur = (x, y, z) => ({ x, y, z, vx: 0, vy: 0, vz: 0, amBoden: true });
const blickNach = (f, x, z) => Math.atan2(-(x - f.x), -(z - f.z));
const zufall = (s => () => ((s = (s * 48271) % 2147483647) / 2147483647))(12345);

/* läuft die Wegpunkte ab; liefert die Zahl der Sprünge in der Höhe, die kein Gehen mehr sind */
function laufe(f, punkte, { dt = 1 / 60, sprint = false } = {}) {
  for (const [x, z] of punkte) {
    let n = 0;
    while (Math.hypot(x - f.x, z - f.z) > .25) {
      const alt = f.y;
      bewege(welt, f, { vor: 1, seit: 0, blick: blickNach(f, x, z), sprint }, dt);
      assert.ok(welt.frei(f.x, f.y, f.z), `im Körper bei ${f.x.toFixed(2)} ${f.y.toFixed(2)} ${f.z.toFixed(2)}`);
      assert.ok(f.y - alt < FIGUR.stufe + 1e-6, 'Sprung nach oben');
      assert.ok(++n < 1200, `hängt vor ${x},${z} bei ${f.x.toFixed(2)} ${f.y.toFixed(2)} ${f.z.toFixed(2)}`);
    }
  }
}

test('Startpunkte und Fundorte sind frei', () => {
  for (const s of karte.spawns) assert.ok(welt.frei(s.x, s.y, s.z), `Start ${s.x},${s.z}`);
  for (const f of karte.fundorte) {
    assert.ok(welt.frei(f.x, f.y, f.z), `Fund ${f.id}`);
    assert.ok(Math.abs(welt.boden(f.x, f.z, f.y) - f.y) < .02, `Fund ${f.id} schwebt`);
  }
});

test('Rampe, Containerdach, Steg, offenes Dach (beide Seiten)', () => {
  for (const s of [1, -1]) for (const dt of [1 / 60, .1]) {
    const f = figur(31.2 * s, 0, 5);
    laufe(f, [[24 * s, 5]], { dt });
    assert.ok(Math.abs(f.y - 2.59) < .02 && f.amBoden, `Dach y=${f.y}`);
    laufe(f, [[14.4 * s, 5], [14.4 * s, -1]], { dt });
    assert.ok(Math.abs(f.y - 2.65) < .02, `Steg y=${f.y}`);
    laufe(f, [[14.4 * s, -3], [16.5 * s, -3]], { dt });
    assert.ok(Math.abs(f.y - 2.59) < .02 && f.amBoden, `offenes Dach y=${f.y}`);
  }
});

test('Rampe bergab ohne Hüpfen', () => {
  const f = figur(24, 2.59, 5);
  let luft = 0;
  while (f.x < 31) { bewege(welt, f, { vor: 1, seit: 0, blick: -Math.PI / 2, sprint: true }, 1 / 60); if (!f.amBoden) luft++; }
  assert.equal(luft, 0);
  assert.ok(f.y < .01);
});

test('Hallentreppe aufs Podest', () => {
  for (const s of [1, -1]) {
    const f = figur(10.4 * s, 0, 18);
    laufe(f, [[10.4 * s, 20.8], [0, 20.8]]);
    assert.ok(Math.abs(f.y - 2.8) < .02 && f.amBoden, `Podest y=${f.y}`);
  }
});

test('durch den offenen Container und durch die Hallentüren', () => {
  for (const s of [1, -1]) {
    const f = figur(19.5 * s, 0, -3);
    laufe(f, [[10.5 * s, -3]], { sprint: true });
    assert.ok(f.y === 0);
    laufe(figur(14 * s, 0, 18.1), [[9.6 * s, 18.1]]);
    laufe(figur(5.8 * s, 0, 8), [[5.8 * s, 12]]);
  }
});

test('Sprint mit dt=0.1 durchdringt nichts', () => {
  for (let i = 0; i < 700; i++) {
    let x, z;
    do { x = -31 + 62 * zufall(); z = -19.5 + 41 * zufall(); } while (!welt.frei(x, 0, z));
    const f = figur(x, 0, z), blick = zufall() * 7;
    for (let s = 0; s < 15; s++) {
      const [ax, ay, az] = [f.x, f.y, f.z];
      bewege(welt, f, { vor: 1, seit: 0, blick, sprint: true }, .1);
      assert.ok(welt.frei(f.x, f.y, f.z), `im Körper ${f.x} ${f.y} ${f.z}`);
      assert.ok(welt.sicht(ax, ay + 1, az, f.x, f.y + 1, f.z), `durch die Wand ${ax},${az} → ${f.x},${f.z}`);
    }
  }
});

test('Zufallslauf bleibt in den Grenzen und nie in einem Körper', () => {
  const g = karte.grenzen;
  for (const start of karte.spawns) {
    const f = figur(start.x, 0, start.z), w = { vor: 1, seit: 0, blick: start.blick };
    for (let i = 0; i < 1500; i++) {
      if (i % 40 === 0) Object.assign(w, { vor: zufall() * 2.4 - 1, seit: zufall() * 2 - 1, blick: zufall() * 7, sprint: zufall() < .5, zoom: zufall() < .1 });
      w.springen = zufall() < .05;
      bewege(welt, f, w, zufall() < .1 ? .1 : 1 / 60);
      assert.ok(f.x >= g.x[0] && f.x <= g.x[1] && f.z >= g.z[0] && f.z <= g.z[1] && f.y >= 0 && f.y < g.y[1]);
      assert.ok(welt.frei(f.x, f.y, f.z), `im Körper ${f.x.toFixed(3)} ${f.y.toFixed(3)} ${f.z.toFixed(3)}`);
    }
  }
});

test('Sprung, Decke, Tempo, Herausschieben', () => {
  let f = figur(0, 0, -16), hoch = 0;
  bewege(welt, f, { vor: 0, seit: 0, blick: 0, springen: true }, 1 / 60);
  for (let i = 0; i < 60; i++) { bewege(welt, f, { vor: 0, seit: 0, blick: 0 }, 1 / 60); hoch = Math.max(hoch, f.y); }
  assert.ok(hoch > .8 && hoch < 1.1 && f.amBoden && f.y === 0);
  const tempo = w => { const g = figur(0, 0, -12); for (let i = 0; i < 20; i++) bewege(welt, g, { vor: 0, seit: 0, blick: Math.PI / 2, ...w }, 1 / 60); return Math.hypot(g.vx, g.vz); };
  assert.ok(Math.abs(tempo({ vor: 1, sprint: true }) - BEWEGUNG.sprint) < 1e-6);
  assert.ok(Math.abs(tempo({ vor: -1, sprint: true }) - BEWEGUNG.gehen * BEWEGUNG.zurueck) < 1e-6);
  assert.ok(Math.abs(tempo({ seit: 1, zoom: true }) - BEWEGUNG.zoom) < 1e-6);
  f = figur(-2.6, 0, -4.4);
  for (let i = 0; i < 200; i++) bewege(welt, f, { vor: 0, seit: 0, blick: 0 }, 1 / 60);
  assert.ok(welt.frei(f.x, f.y, f.z));
});

test('Strahlen', () => {
  const w = welt.strahl(19, 1, 0, 0, 0, 1, 50);
  assert.ok(Math.abs(w.z - 3.78) < .01 && w.nz === -1);
  const r = welt.strahl(27.9, 5, 5, 0, -1, 0, 20);
  assert.ok(Math.abs(r.y - 1.295) < .01 && r.nx > .3 && r.ny > .8);
  assert.equal(welt.strahl(0, 1, -18, 0, .1, -1, 30), null);   // durch die unsichtbare Wand
  assert.equal(welt.strahl(0, 2, -16, 0, -1, 0, 9).koerper.art, 'boden');
  assert.ok(!welt.sicht(19, 1, 0, 19, 1, 10));
  /* Gitter gegen Vollsuche */
  for (let i = 0; i < 3000; i++) {
    const o = [-33 + 66 * zufall(), 7 * zufall(), -20 + 44 * zufall()], d = [zufall() - .5, (zufall() - .5) * .5, zufall() - .5], l = Math.hypot(...d);
    d.forEach((v, j) => (d[j] = v / l));
    let best = 40;
    for (const q of welt.koerper) if (!q.luft) best = welt._schnitt(q, ...o, ...d, best);
    welt._lauf(...o, ...d, 40, false);
    assert.ok(Math.abs(welt.tn - best) < 1e-9);
  }
});

test('strahl() ist schnell', () => {
  const n = 200000, r = new Float64Array(6 * 1024);
  for (let i = 0; i < 1024; i++) {
    const a = zufall() * 7, e = (zufall() - .5) * .3;
    r.set([-30 + 60 * zufall(), 1.6, -19 + 40 * zufall(), Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)], i * 6);
  }
  const t = performance.now();
  for (let i = 0; i < n; i++) { const k = (i % 1024) * 6; welt.strahl(r[k], r[k + 1], r[k + 2], r[k + 3], r[k + 4], r[k + 5], 60); }
  const rate = n / (performance.now() - t) * 1000;
  console.log('Strahlen je Sekunde:', Math.round(rate));
  assert.ok(rate > 200000);
});

test('trefferFigur', () => {
  const p = { x: 0, y: 0, z: -10 };
  const schuss = (y, x = 0) => trefferFigur(x, y, 0, 0, 0, -1, 50, p)?.zone ?? null;
  assert.equal(schuss(1.68), 'kopf');
  assert.equal(schuss(1.2), 'rumpf');
  assert.equal(schuss(.75, .2), 'rumpf');
  assert.equal(schuss(.5), 'beine');
  assert.equal(schuss(2.1), null);
  assert.equal(schuss(1.2, .5), null);
  assert.equal(trefferFigur(0, 1.2, 0, 0, 0, -1, 5, p), null);
  assert.equal(trefferFigur(0, 4, -10, 0, -1, 0, 9, p).zone, 'kopf');
});

test('Granaten prallen ab, bleiben draußen und kommen zur Ruhe', () => {
  for (let i = 0; i < 300; i++) {
    const s = karte.spawns[i % karte.spawns.length], a = zufall() * 7, e = zufall() * 1.2 - .3;
    const g = { x: s.x, y: 1.6, z: s.z, vx: Math.cos(a) * Math.cos(e) * GRANATE.wurf, vy: Math.sin(e) * GRANATE.wurf + GRANATE.hoch, vz: Math.sin(a) * Math.cos(e) * GRANATE.wurf };
    for (let t = 0; t < 6; t += 1 / 30) {
      wurfBahn(welt, g, 1 / 30);
      assert.ok(g.y > .08 && g.z > -20.6 && Math.abs(g.x) <= 32 && g.z <= 22, `${g.x} ${g.y} ${g.z}`);
    }
    assert.ok(Math.hypot(g.vx, g.vz) < .5, `rollt noch ${g.vx} ${g.vz} bei ${g.x} ${g.y} ${g.z}`);
  }
});

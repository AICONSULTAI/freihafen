import test from 'node:test'; import assert from 'node:assert/strict';
import { Zielhilfe } from '../docs/js/zielhilfe.js';
import { winkel, vorwaerts } from '../docs/js/konfig.js';

const G = Math.PI / 180, auge = [0, 1.66, 0];
const bei = (id, grad, weit, mehr = {}) => { const [x, , z] = vorwaerts(grad * G); return { id, x: x * weit, y: 0, z: z * weit, vx: 0, vy: 0, vz: 0, ...mehr }; };
/* Spielt sek Sekunden mit bps Bildern. lage(t) → Ziele, finger(t) → [Grad/s, Grad/s] */
function spiele({ bps = 60, sek = 1, blick = 0, neig = 0, lage, finger = () => [0, 0], auf = () => auge, jedesBild, ...rest }) {
  const h = new Zielhilfe(), dt = 1 / bps, n = Math.round(sek * bps); let a = { blick, neig };
  h.wende({ blick, neig, auge: auf(0), ziele: lage(0), staerke: 2, ...rest, zoom: false, bewegt: false, dt: 1e-6 });
  for (let i = 1; i <= n; i++) {
    const t = i * dt, [fb, fn] = finger(t - dt / 2), vor = a;
    a = h.wende({ blick: a.blick, neig: a.neig, dBlick: fb * G * dt, dNeig: fn * G * dt, auge: auf(t), ziele: lage(t), staerke: 2, bewegt: true, ...rest, dt });
    jedesBild?.(a, vor, dt, t);
  }
  return { ...a, grad: a.blick / G, hoch: a.neig / G };
}
const fest = (...z) => () => z;

test('zieht beim Laufen heran, bis der Schuss säße', () => {
  const a = spiele({ lage: fest(bei('a', 6, 10)), sek: 1.5 });
  assert.ok(Math.abs(a.grad - 6) < 1.9, `steht bei ${a.grad}`); assert.equal(a.ziel, 'a'); assert.ok(a.imVisier);
});
test('je näher der Gegner, desto kräftiger', () => {
  const weg = w => spiele({ lage: fest(bei('a', 6, w)), sek: .25 }).grad;
  assert.ok(weg(6) > weg(18) * 1.15 && weg(18) > weg(40), `${weg(6)} ${weg(18)} ${weg(40)}`);
});
test('ruht ohne Zutun', () => { const a = spiele({ lage: fest(bei('a', 5, 10)), bewegt: false }); assert.ok(Math.abs(a.grad) < .05, `${a.grad}`); });
test('greift nicht hinter dem Rücken oder weit daneben', () => { for (const g of [25, 90, 180]) assert.equal(spiele({ lage: fest(bei('a', g, 10)), staerke: 3 }).grad, 0); });
test('nicht durch Wände', () => {
  const a = spiele({ lage: fest(bei('a', 4, 10)), sicht: () => false, finger: () => [3, 0] });
  assert.ok(Math.abs(a.grad - 3) < 1e-6); assert.equal(a.imVisier, false); assert.equal(a.ziel, null);
});
test('nur der Kopf schaut heraus: zieht zum Kopf', () => {
  const a = spiele({ lage: fest(bei('a', 3, 9)), neig: -2 * G, sek: 2, sicht: (ax, ay, az, bx, by) => by > 1.5 });
  assert.ok(Math.abs(a.hoch - Math.atan2(.02, 9) / G) < .6, `${a.hoch}`);
});
test('Stärke 0 lässt den Blick unverändert, meldet aber das Visier', () => {
  const a = spiele({ lage: fest(bei('a', 4, 10)), staerke: 0, finger: () => [4, 0], zoom: true });
  assert.ok(Math.abs(a.grad - 4) < 1e-9); assert.ok(a.imVisier);
});
test('30, 60 und 120 Bilder ergeben dasselbe', () => {
  const faelle = {
    ziehen: { lage: fest(bei('a', 7, 12)), sek: .5 },
    zoom: { lage: fest(bei('a', 5, 20)), sek: .3, zoom: true, bewegt: false },
    bremse: { lage: fest(bei('a', 5, 12)), sek: .5, finger: () => [22, 0] },
    mitgehen: { lage: t => [bei('a', 2 + 18 * t, 12)], sek: 1 },
    seitwaerts: { lage: fest(bei('a', 0, 9)), sek: 1, auf: t => [3 * t, 1.66, 0], finger: t => [4 * Math.sin(t * 9), 0] },
  };
  for (const [name, f] of Object.entries(faelle)) {
    const [a, b, c] = [30, 60, 120].map(bps => spiele({ ...f, bps }).grad), spanne = Math.max(a, b, c) - Math.min(a, b, c);
    assert.ok(spanne <= Math.max(.12, Math.abs(c) * .04), `${name}: ${a} ${b} ${c}`);
  }
});
test('Wegwischen gewinnt, langsam wie schnell, in jeder Stärke', () => {
  for (const staerke of [1, 2, 3]) for (const tempo of [8, 20, 60, 200]) {
    const lage = fest(bei('a', 3, 7)), a = spiele({ lage, staerke, sek: .4, finger: () => [-tempo, 0], jedesBild: (n, v) => assert.ok(n.blick < v.blick, 'zieht zurück') });
    assert.ok(a.grad < -tempo * .4 * .45, `Stärke ${staerke}, ${tempo}°/s: ${a.grad}`);
  }
});
test('nach dem Wegwischen kein sofortiges Zurückschnappen', () => {
  const bis = sek => spiele({ lage: fest(bei('a', 0, 10)), sek, finger: t => [t < .2 ? -35 : 0, 0] }).grad;
  assert.ok(bis(.3) - bis(.2) < .5, `${bis(.2)} → ${bis(.3)}`);
});
test('bremst auf dem Ziel, schnelle Schwünge nicht', () => {
  const quer = (v, staerke) => { let zeit = 0; spiele({ lage: fest(bei('a', 0, 10)), staerke, bewegt: false, blick: -4 * G, sek: 8 / v * 3, finger: () => [v, 0], jedesBild: (a, _, dt) => { if (Math.abs(a.blick / G) < 1.5) zeit += dt; } }); return zeit; };
  assert.ok(quer(20, 2) > quer(20, 0) * 1.35); assert.ok(quer(400, 2) < quer(400, 0) * 1.25 + .02);
});
test('geht mit einem laufenden Ziel mit, aber nicht ganz', () => {
  const mit = spiele({ lage: t => [bei('a', 20 * t, 14)], sek: 1, bewegt: false, staerke: 2 }).grad;
  assert.ok(mit > 3 && mit < 16, `${mit}`);
});
test('kein Flattern zwischen zwei Zielen', () => {
  let wechsel = 0, letztes; const wackel = t => 1.2 * Math.sin(t * 40);
  spiele({ lage: t => [bei('a', -3 + wackel(t), 12), bei('b', 3 + wackel(t + .3), 12)], sek: 3, jedesBild: a => { if (letztes && a.ziel !== letztes) wechsel++; letztes = a.ziel; } });
  assert.equal(wechsel, 0);
});
test('Anlegen rastet kurz ein, ohne zu springen', () => {
  let max = 0; const o = { lage: fest(bei('a', 5, 15)), sek: .3, bewegt: false };
  const a = spiele({ ...o, zoom: true, jedesBild: (n, v, dt) => { max = Math.max(max, Math.abs(n.blick - v.blick) / dt / G); } });
  assert.ok(a.grad > 2.6, `${a.grad}`); assert.ok(max < 170, `${max}°/s`); assert.ok(a.grad > spiele({ ...o, bewegt: true }).grad * 1.4);
});
test('Drehtempo der Hilfe bleibt begrenzt, auch wenn das Ziel springt', () => {
  let max = 0; spiele({ staerke: 3, lage: t => [bei('a', t < .5 ? 0 : 9, 6)], jedesBild: (n, v, dt) => { max = Math.max(max, Math.abs(n.blick - v.blick) / dt / G); } });
  assert.ok(max < 90, `${max}°/s`);
});
test('arbeitet über die Nahtstelle bei 180° hinweg', () => {
  const a = spiele({ blick: 178 * G, lage: fest(bei('a', -178, 10)), sek: 1.5 }); assert.ok(Math.abs(winkel(a.blick - 182 * G)) < 2 * G, `${a.grad}`);
});
test('Visier: Umriss von Kopf und Rumpf, nicht daneben und nicht die Beine', () => {
  const h = new Zielhilfe(), v = (blick, neig, staerke = 0) => h.wende({ blick: blick * G, neig: neig * G, auge, ziele: [bei('a', 0, 10)], staerke, dt: 1 / 60 }).imVisier;
  assert.ok(v(0, 0)); assert.ok(v(0, -3)); assert.ok(v(1.7, -3)); assert.ok(!v(2.2, -3)); assert.ok(!v(1.5, 0)); assert.ok(!v(0, 3)); assert.ok(!v(0, -8)); assert.ok(!v(180, 0));
  assert.ok(!v(2.1, -3) && v(2.1, -3, 2), 'Großzügigkeit');
});

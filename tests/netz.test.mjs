import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { starte } from '../server/local.mjs';
import { ZEIT, sauberCode, neuerCode, gastgeben, beitreten, eigenerServer } from '../docs/js/netz.js';
import { qrFeld, qrSvg } from '../docs/js/qr.js';

let server;
before(async () => {
  server = await starte(0);
  globalThis.location = new URL(`http://127.0.0.1:${server.port}/`);
  Object.assign(ZEIT, { ping: 100, still: 600, wieder: 2500, auf: 3000, versuch: 2000 });
});
after(() => server.zu());

const warte = ms => new Promise(ok => setTimeout(ok, ms));
async function bis(tu, ms = 4000) { for (const ende = Date.now() + ms; !tu();) { assert.ok(Date.now() < ende, 'Zeit um: ' + tu); await warte(10); } }
function hoere(L) {
  const p = { da: [], weg: [], pakete: [], aus: null };
  L.beiDa = id => p.da.push(id); L.beiWeg = id => p.weg.push(id); L.beiPaket = (id, o) => p.pakete.push([id, o]); L.beiAus = t => { p.aus = t; };
  return p;
}
/* Gast von Hand, der nie ein Lebenszeichen schickt */
function stumm(code, wer) {
  const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws/${code}?g=${wer}`), von = [];
  ws.onmessage = m => von.push(JSON.parse(m.data));
  return { ws, von };
}

test('sauberCode', () => {
  for (const [ein, aus] of [['0042', '0042'], [' 00 42 ', '0042'], ['00-42', '0042'], [7, ''], ['123', ''], ['12345', ''], ['', ''], [null, ''],
    ['https://wer.github.io/freihafen/?code=0042', '0042'], ['https://wer.github.io/freihafen/#0907', '0907'], ['http://192.168.178.20:8080/?raum=1234', '1234'],
    ['Komm rein: https://x.de/freihafen/#c=0001 !', '0001'], ['http://192.168.178.20:8080/', ''], ['Raum 5555', '5555']]) assert.equal(sauberCode(ein), aus, String(ein));
  for (let i = 0; i < 200; i++) assert.match(neuerCode(), /^\d{4}$/);
});

test('Server liefert docs/ und nichts außerhalb', async () => {
  assert.equal((await eigenerServer()).freihafen, 1);
  const hol = p => fetch(`http://127.0.0.1:${server.port}${p}`);
  const k = await hol('/welt/karte.json');
  assert.equal(k.status, 200); assert.equal(k.headers.get('content-type'), 'application/json');
  for (const p of ['/..%2fpackage.json', '/%2e%2e/%2e%2e/package.json', '/js/..%2f..%2fpackage.json', '/gibtsnicht']) assert.notEqual((await hol(p)).status, 200, p);
});

test('Beitreten, beide Wege, Reihenfolge, gezielt, Gast weg, Gastgeber weg', async () => {
  const h = await gastgeben(), ph = hoere(h);
  assert.match(h.code, /^\d{4}$/); assert.equal(h.gastgeber, true);
  const a = await beitreten(h.code), pa = hoere(a);
  const b = await beitreten(` ${h.code} `), pb = hoere(b);
  await bis(() => ph.da.length === 2 && pa.da.length === 1 && pb.da.length === 1);
  assert.equal(a.gastgeber, false); assert.equal(pa.da[0], 'h');
  for (let i = 0; i < 50; i++) a.sende({ i }, { sicher: true });
  a.sende({ lage: 1 });
  await bis(() => ph.pakete.length === 51);
  assert.deepEqual(ph.pakete.slice(0, 50).map(p => p[1].i), [...Array(50).keys()]);
  assert.equal(ph.pakete[50][0], ph.da[0]);
  h.sende({ alle: 1 }, { sicher: true }); h.sende({ nur: 'b' }, { an: ph.da[1], sicher: true }); h.sende({ gross: 'x'.repeat(30000) });
  await bis(() => pa.pakete.length === 2 && pb.pakete.length === 3);
  assert.equal(pa.pakete[0][0], 'h'); assert.equal(pb.pakete[1][1].nur, 'b');
  await warte(900);                                   // länger als „still“: die Lebenszeichen halten die Leitung
  assert.deepEqual([ph.weg, pa.weg], [[], []]);
  a.schliesse();
  await bis(() => ph.weg.length === 1);
  assert.equal(ph.weg[0], ph.da[0]); assert.equal(pa.aus, null);
  h.schliesse();
  await bis(() => pb.aus);
  assert.match(pb.aus, /beendet/);
});

test('falscher Code und voller Raum', async () => {
  const h = await gastgeben(), ph = hoere(h);
  const frei = h.code === '0000' ? '0001' : '0000';
  await assert.rejects(beitreten(frei), { art: 'kein', message: /keinen Raum/ });
  await assert.rejects(beitreten('12'), { art: 'kein' });
  const gaeste = [];
  for (let i = 0; i < 7; i++) gaeste.push(await beitreten(h.code));
  await assert.rejects(beitreten(h.code), { art: 'voll', message: 'Der Raum ist voll.' });
  assert.equal(ph.da.length, 7);
  h.schliesse();
});

test('belegter Code: es wird ein anderer genommen', async () => {
  const alt = globalThis.crypto.getRandomValues.bind(globalThis.crypto);
  const erster = await gastgeben();
  let gezogen = 0;
  globalThis.crypto.getRandomValues = a => { if (a instanceof Uint32Array) { a[0] = gezogen++ ? 4321 : +erster.code; return a; } return alt(a); };
  try {
    const zweiter = await gastgeben();
    assert.equal(zweiter.code, '4321'); assert.equal(gezogen, 2);
    zweiter.schliesse();
  } finally { globalThis.crypto.getRandomValues = alt; erster.schliesse(); }
});

test('stille Leitung gilt als weg', async () => {
  const h = await gastgeben(), ph = hoere(h);
  const s = stumm(h.code, 'stummergast1');
  await bis(() => ph.da.length === 1);
  await bis(() => ph.weg.length === 1, 2000);
  await bis(() => s.von.some(m => m.d?._fh === 'neu'));
  s.ws.close(); h.schliesse();
});

test('Gast verbindet sich nach einer Unterbrechung wieder', async () => {
  const h = await gastgeben(), ph = hoere(h);
  const a = await beitreten(h.code), pa = hoere(a);
  await bis(() => ph.da.length === 1 && pa.da.length === 1);
  h.sende({ _fh: 'neu' }, { sicher: true });          // wie nach „du warst zu lange still“
  await bis(() => pa.da.length === 2 && ph.da.length === 2);
  assert.deepEqual(pa.weg, ['h']); assert.equal(pa.aus, null); assert.equal(ph.da[0], ph.da[1]);
  a.sende({ wieder: 1 }, { sicher: true });
  await bis(() => ph.pakete.length === 1);
  a.schliesse(); h.schliesse();
});

test('Gastgeber verschwindet ohne Abschied', async () => {
  const roh = new WebSocket(`ws://127.0.0.1:${server.port}/ws/7777?h=rohergastgeber`);
  roh.onmessage = m => { const d = JSON.parse(m.data); if (d.da) roh.send(JSON.stringify([d.da, 1, { _fh: 'hallo' }])); };
  await new Promise(ok => { roh.onopen = ok; });
  await warte(50);
  const a = await beitreten('7777'), pa = hoere(a);
  await bis(() => pa.da.length === 1);
  roh.close();
  await bis(() => pa.aus, 6000);
  assert.deepEqual(pa.weg, ['h']); assert.match(pa.aus, /Gastgeber ist weg/);
});

test('QR als SVG', () => {
  const svg = qrSvg('http://192.168.178.20:8080/?raum=0042');
  assert.match(svg, /^<svg .*<\/svg>$/);
  const q = qrFeld('a');
  assert.equal(q.length, 21); assert.equal(q[0].slice(0, 7).every(Boolean), true);
  assert.equal(qrSvg('x'.repeat(400)), '');
});

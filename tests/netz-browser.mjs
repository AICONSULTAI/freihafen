/* Beide Netzwege echt in Chromium, drei Seiten:  node tests/netz-browser.mjs
   Direktweg: erst 0.peerjs.com (FH_LOKAL=1 lässt ihn aus), sonst das Paket `peer` aus $FH_PEERSERVER (Ordner mit node_modules), sonst übersprungen. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { starte } from '../server/local.mjs';

const hol = createRequire(import.meta.url);
let chromium, diene, gesperrt;
try { ({ chromium } = hol('playwright')); ({ diene, gesperrt } = await import('../werkzeug/knipse.mjs')); }
catch { console.log('übersprungen: Playwright fehlt'); process.exit(0); }

const PEERDIR = process.env.FH_PEERSERVER || '/tmp/claude-0/s/199668068672/scratchpad/peerserver';
const ARGS = ['--disable-features=WebRtcHideLocalIpsWithMdns'];
const warte = ms => new Promise(ok => setTimeout(ok, ms));

async function seite(b, url, peer) {
  const c = await b.newContext(), p = await c.newPage();
  p.on('pageerror', e => console.log('FEHLER', e.message));
  await p.addInitScript(o => {
    if (o) globalThis.FH_PEER = o;
    globalThis.kanaele = [];
    const P = globalThis.RTCPeerConnection, alt = P.prototype.createDataChannel;
    P.prototype.createDataChannel = function (name, o) { const k = alt.call(this, name, o); globalThis.kanaele.push(k); return k; };
  }, peer);
  await p.goto(url);
  await p.evaluate(async () => {
    globalThis.netz = await import(new URL('../js/netz.js', location.href).href);
    globalThis.hoere = L => {
      const P = globalThis.p = { da: [], weg: [], pakete: [], aus: null };
      globalThis.L = L;
      L.beiDa = id => P.da.push(id); L.beiWeg = id => P.weg.push(id); L.beiPaket = (id, o) => P.pakete.push([id, o]); L.beiAus = t => { P.aus = t; };
      return L.code;
    };
  });
  return p;
}
const bis = (p, ausdruck, ms = 15000) => p.waitForFunction(ausdruck, null, { timeout: ms, polling: 50 });
const fehlerVon = (p, code) => p.evaluate(c => netz.beitreten(c).then(() => null, e => [e.art, e.message]), code);

async function pruefe(name, b, url, peer, vermittlung) {
  console.log('—', name);
  const [h, a, z] = [await seite(b, url, peer), await seite(b, url, peer), await seite(b, url, peer)];
  const code = await h.evaluate(async () => hoere(await netz.gastgeben()));
  assert.match(code, /^\d{4}$/);
  for (const g of [a, z]) { await g.evaluate(async c => hoere(await netz.beitreten(c)), code); await bis(g, () => p.da.length === 1); }
  await bis(h, () => p.da.length === 2);
  console.log('  ok Beitreten');

  if (peer !== null) {
    const k = await a.evaluate(() => kanaele.filter(k => k.id >= 100).map(k => [k.label, k.ordered, k.maxRetransmits, k.readyState]));
    assert.deepEqual(k, [['sicher', true, null, 'open'], ['schnell', false, 0, 'open']]);
  }
  await a.evaluate(() => { for (let i = 0; i < 200; i++) L.sende({ i }, { sicher: true }); });
  await bis(h, () => p.pakete.length === 200);
  assert.deepEqual(await h.evaluate(() => p.pakete.map(x => x[1].i)), [...Array(200).keys()]);
  await h.evaluate(() => { L.sende({ lage: 1 }); L.sende({ gross: 'x'.repeat(30000) }); L.sende({ nur: 2 }, { an: p.da[1], sicher: true }); });
  await bis(a, () => p.pakete.length === 2);
  await bis(z, () => p.pakete.length === 3);
  console.log('  ok beide Kanäle, Reihenfolge, großes Paket, gezielt');

  assert.equal((await fehlerVon(a, code === '0000' ? '0001' : '0000'))[0], 'kein');
  console.log('  ok falscher Code');

  await a.evaluate(async c => { globalThis.mehr = []; for (let i = 0; i < 5; i++) mehr.push(await netz.beitreten(c)); }, code);
  assert.deepEqual(await fehlerVon(a, code), ['voll', 'Der Raum ist voll.']);
  await a.evaluate(() => mehr.forEach(l => l.schliesse()));
  await bis(h, () => p.weg.length === 5);
  console.log('  ok Raum voll');

  if (vermittlung) {
    await vermittlung.aus();
    await warte(2500);
    await a.evaluate(() => L.sende({ ohne: 1 }, { sicher: true }));
    await bis(h, () => p.pakete.length === 201);
    await vermittlung.an();
    await warte(5000);
    await a.evaluate(async c => { const l = await netz.beitreten(c); l.schliesse(); }, code);
    await bis(h, () => p.weg.length === 6);
    assert.equal(await h.evaluate(() => p.aus), null);
    console.log('  ok Vermittlung weg: Leitung läuft, Gastgeber meldet sich wieder an');
  }

  const vorher = await h.evaluate(() => p.weg.length);
  await a.close();
  await h.waitForFunction(n => p.weg.length === n + 1, vorher, { timeout: 12000 });
  console.log('  ok Gast weg');
  await h.evaluate(() => L.schliesse());
  await bis(z, () => p.aus);
  assert.match(await z.evaluate(() => p.aus), /beendet/);
  console.log('  ok Gastgeber weg');
  for (const s of [h, z]) await s.context().close();
}

/* Kommt Chromium an die öffentliche Vermittlung heran? */
async function oeffentlich() {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  for (const o of [{}, proxy && { proxy: { server: proxy } }]) {
    if (!o) continue;
    const b = await chromium.launch({ args: ARGS, ...o });
    const p = await b.newPage();
    const ok = await p.evaluate(() => new Promise(ok => {
      const ws = new WebSocket(`wss://0.peerjs.com/peerjs?key=peerjs&id=fhprobe${Date.now()}&token=probe&version=1.5.5`);
      setTimeout(() => ok(false), 6000);
      ws.onmessage = m => ok(m.data.includes('OPEN')); ws.onerror = () => ok(false);
    }));
    if (ok) return b;
    await b.close();
  }
  return null;
}

async function eigeneVermittlung() {
  let PeerServer; try { ({ PeerServer } = hol(PEERDIR + '/node_modules/peer')); } catch { return null; }
  let server, port = 0, offen = new Set();
  const an = () => new Promise(ok => {
    PeerServer({ port, host: '127.0.0.1' }, s => { server = s; port = s.address().port; s.on('connection', c => { offen.add(c); c.on('close', () => offen.delete(c)); }); ok(); });
  });
  const aus = () => new Promise(ok => { server.close(() => ok()); for (const c of offen) c.destroy(); });
  await an();
  return { an, aus, optionen: { host: '127.0.0.1', port, secure: false, path: '/', config: { iceServers: [] } } };
}

await gesperrt(async () => {
  const datei = await diene(), statisch = `http://localhost:${datei.port}/docs/welt/karte.json`;
  let b, v;
  try {
    const lan = await starte(0);
    b = await chromium.launch({ args: ARGS });
    try { await pruefe('eigener Server (WebSocket)', b, `http://localhost:${lan.port}/welt/karte.json`, null); }
    finally { lan.zu(); }
    await b.close();

    b = process.env.FH_LOKAL ? null : await oeffentlich();
    if (b) await pruefe('direkt über 0.peerjs.com', b, statisch, undefined);
    else if ((v = await eigeneVermittlung())) {
      console.log('ohne 0.peerjs.com, mit dem lokalen PeerServer');
      b = await chromium.launch({ args: ARGS });
      await pruefe('direkt (WebRTC, lokale Vermittlung)', b, statisch, v.optionen, v);
    } else console.log('Direktweg übersprungen: weder 0.peerjs.com noch das Paket `peer`');
  } finally { await b?.close(); datei.zu(); await v?.aus(); }
});
console.log('fertig');
process.exit(0);

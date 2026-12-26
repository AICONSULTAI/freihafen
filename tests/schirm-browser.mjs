/* Bleiben Stick und Knöpfe am Platz? Spielt nach, was sie verschieben könnte: Zoom mit zwei Fingern (iPhone hat kein
   Vollbild, das ihn zurücksetzt), wandernder Daumen, Drehen, Tastatur.   node tests/schirm-browser.mjs [fall …] */
import assert from 'node:assert/strict'; import { createRequire } from 'node:module'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const { devices } = createRequire(import.meta.url)('playwright'), wurzel = process.env.WURZEL || path.resolve(import.meta.dirname, '..'), { diene, browser } = await import(pathToFileURL(path.join(wurzel, 'werkzeug/knipse.mjs')));
const FAELLE = {
  async zoom(h) { await h.finger(h.auf(560, 200)); await h.los(); const l = await h.lage(); assert.equal(l.zoom, 1, 'Seite bleibt im Spiel vergrößert'); h.amPlatz(l); },
  async pause(h) { await h.los(); await h.p.evaluate(() => FH.spiel.beiPause()); await h.warte(200); await h.finger(h.auf(560, 200)); await h.knopf(/Weiter/); await h.warte(400); const l = await h.lage(); assert.equal(l.zoom, 1, 'Seite bleibt nach der Pause vergrößert'); h.amPlatz(l); },
  async daumen(h) {   // eine Minute Laufen in klein: der Daumen kriecht nach links oben
    await h.los(); const a = (await h.lage()).stick, weg = Array.from({ length: 40 }, (_, i) => [[a[0] + 40 - i * 4, a[1] + 20 - i * 6]]); await h.halte(weg); const l = await h.lage(), w = Math.hypot(l.stick[0] - weg[0][0][0], l.stick[1] - weg[0][0][1]);
    await h.lass(); await h.warte(500); const n = await h.lage(); assert.ok(w <= l.r * .75, `Stick ist ${w.toFixed(0)} px mitgewandert, Radius ${l.r}`); h.amPlatz(n); },
  async oben(h) { await h.los(); await h.halte([[[300, 60]], [[300, 30]]]); const l = await h.lage(); await h.lass(); assert.ok(l.stick[1] > l.fenster[1] * .35, `Stick sitzt oben am Radar: ${l.stick}`); },
  async drehen(h) { await h.los(); await h.p.setViewportSize({ width: 360, height: 780 }); await h.warte(500); await h.p.setViewportSize({ width: 863, height: 360 }); await h.warte(900); h.amPlatz(await h.lage()); },
  async tastatur(h) { await h.p.setViewportSize({ width: 863, height: 130 }); await h.warte(200); await h.los(); await h.p.setViewportSize({ width: 863, height: 360 }); await h.warte(900); h.amPlatz(await h.lage()); },
  async verschoben(h) { await h.los(); await h.p.evaluate(() => { for (const e of document.querySelectorAll('.steuerung > .st-knopf, .st-stick')) e.style.transform = 'translate(3px, 5px)'; }); await h.warte(1600); h.amPlatz(await h.lage()); },   // was immer die Ursache ist: es rückt sich zurecht
};
const faelle = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(FAELLE), s = await diene(), b = await browser(); let schlecht = 0;
const spiele = async fall => {
  const c = await b.newContext({ ...devices['Pixel 7 landscape'], defaultBrowserType: undefined }), p = await c.newPage(), l = []; p.on('pageerror', e => l.push(e.message));
  await p.addInitScript(() => { Element.prototype.requestFullscreen = undefined; });
  await p.goto(`http://localhost:${s.port}/docs/index.html`); await p.waitForFunction('window.FH && FH.menue?.offen && FH.welt', null, { timeout: 60000 }); await p.evaluate(() => { FH.buehne.bild = () => {}; });
  const cdp = await c.newCDPSession(p), sende = (type, punkte) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: punkte.map(([x, y], id) => ({ x, y, id })) }), h = { p, warte: ms => p.waitForTimeout(ms),
    lage: () => p.evaluate(() => { const v = visualViewport, r = q => { const e = document.querySelector(q).getBoundingClientRect(); return [(e.left + e.width / 2 - v.offsetLeft) * v.scale, (e.top + e.height / 2 - v.offsetTop) * v.scale].map(Math.round); }; return { zoom: +v.scale.toFixed(2), versatz: [v.offsetLeft, v.offsetTop].map(Math.round), fenster: [innerWidth, innerHeight], r: document.querySelector('.st-stick').offsetHeight / 2, stick: r('.st-stick'), feuer: r('.st-feuer'), springen: r('.st-springen') }; }),
    halte: async weg => { for (let i = 0; i < weg.length; i++) { await sende(i ? 'touchMove' : 'touchStart', weg[i]); await p.waitForTimeout(16); } await p.waitForTimeout(120); }, lass: () => sende('touchEnd', []),
    finger: async weg => { await h.halte(weg); await h.lass(); await p.waitForTimeout(200); }, auf: (x, y) => Array.from({ length: 14 }, (_, i) => [[x - 30 - i * 9, y], [x + 30 + i * 9, y]]),
    knopf: re => p.evaluate(q => [...document.querySelectorAll('#menue button')].find(k => new RegExp(q).test(k.textContent) && k.offsetParent).click(), re.source),
    los: async () => { await h.knopf(/Allein spielen/); await p.waitForFunction("document.querySelector('.steuerung.st-an')", null, { timeout: 30000 }); await p.waitForTimeout(400); },
    amPlatz: l => { const [w, hh] = l.fenster; assert.ok(Math.abs(l.stick[0] - 109) < 6 && Math.abs(l.stick[1] - (hh - 104)) < 8, `Stick falsch: ${JSON.stringify(l)}`); assert.ok(w - l.feuer[0] > 90 && w - l.feuer[0] < 150 && hh - l.feuer[1] > 80 && hh - l.feuer[1] < 135, `Feuer falsch: ${JSON.stringify(l)}`); assert.ok(w - l.springen[0] < 75 && hh - l.springen[1] < 90, `Springen falsch: ${JSON.stringify(l)}`); } };
  try { await FAELLE[fall](h); assert.deepEqual(l, []); console.log('ok   ', fall); } catch (e) { schlecht++; console.log('FEHLT', fall, '–', e.message.split('\n')[0].slice(0, 260)); }
  await c.close();
};
const rest = [...faelle]; await Promise.all([1, 2].map(async () => { while (rest.length) await spiele(rest.shift()); }));   // zwei zugleich, mehr überlastet den Rechner
await b.close(); s.zu(); process.exit(schlecht ? 1 : 0);

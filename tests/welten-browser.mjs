/* Alle Welten im echten Spiel: laden, kurze Runde, Weltwechsel ohne Reste im Speicher, dazu ein Gast, der aus einer anderen Welt kommt.
     node tests/welten-browser.mjs [allein|gast] [welt …]    Bilder nach $BILDER */
import assert from 'node:assert/strict'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { diene, browser, gesperrt } from '../werkzeug/knipse.mjs'; import { WELTEN } from '../docs/js/welten.js';
const A = process.argv.slice(2), teil = ['allein', 'gast'].includes(A[0]) ? A.shift() : null, ids = A.length ? A : WELTEN.map(w => w.id), ziel = process.env.BILDER, ruhig = p => p.evaluate(() => { FH.zeichne ??= FH.buehne.bild.bind(FH.buehne); FH.buehne.bild = () => {}; });
const lausche = (p, l) => { p.on('pageerror', e => l.push(e.message)); p.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) l.push(r.status() + ' ' + r.url()); }); p.on('console', m => { if ((m.type() === 'error' && !/Failed to load resource/.test(m.text())) || /Klötze/.test(m.text())) l.push(m.text().slice(0, 300)); }); };
async function allein() {
  const s = await diene(), b = await browser(), fehler = []; try {
    const p = await (await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 })).newPage(); lausche(p, fehler); await p.goto(`http://localhost:${s.port}/docs/`); await p.waitForFunction(() => globalThis.FH?.fertig, null, { timeout: 40000 }); await ruhig(p); const mass = {};
    /* Die erste Runde wärmt auf: Waffen und Figuren laden erst, wenn sie zu sehen sind. Verglichen wird die dritte mit der zweiten Ankunft. */
    const n = {}, reihe = ids.length > 1 ? [...ids, ids[0], ids[1], ids[0]] : [ids[0], 'hafen', ids[0], 'hafen', ids[0]]; for (const id of reihe) {
      n[id] = (n[id] || 0) + 1;
      const t = Date.now(); assert.equal(await p.evaluate(id => FH.nimmWelt(id), id), true, id); await p.evaluate(id => { FH.spiel.gastgeber({ modus: 'jeder', stufe: 'normal', anzahl: 6, minuten: 5, name: 'Probe', welt: id }); FH.menue.zeige('aus'); }, id); await p.waitForFunction(() => FH.spiel.lebt, null, { timeout: 8000 });
      const z = await p.evaluate(() => { const i = FH.buehne.zeichner.info; FH.zeichne(1 / 60, FH.spiel.waffen); return { aufrufe: i.render.calls, dreiecke: i.render.triangles, texturen: i.memory.textures, netze: i.memory.geometries, karte: FH.spiel.karte.id, leute: FH.spiel.partie.spieler.size }; }); console.log(id, Date.now() - t, 'ms', JSON.stringify(z)); assert.equal(z.karte, id); assert.equal(z.leute, 6);
      if (n[id] === 3) { assert.ok(z.texturen <= mass[id].texturen + 10 && z.netze <= mass[id].netze + 14, `Reste nach dem Wechsel: ${JSON.stringify([mass[id], z])}`); } if (n[id] < 3) mass[id] = z; if (ziel && n[id] === 1) await p.screenshot({ path: path.join(ziel, `welt-${id}.png`) }); await p.evaluate(() => FH.spiel.ende());
    } assert.deepEqual(fehler, []); console.log('ok');
  } finally { if (fehler.length) console.log(fehler); await b.close(); s.zu(); }
}
/* Gastgeber in der letzten Welt, Gast kommt mit der ersten: einmal ins Wartezimmer, einmal mitten in die Runde */
async function gast() {
  const port = 18900 + process.pid % 90, srv = spawn(process.execPath, ['server/local.mjs'], { cwd: path.resolve(import.meta.dirname, '..'), env: { ...process.env, PORT: port }, stdio: 'ignore' }), b = await browser(), fehler = []; const welt = ids.at(-1); try {
    await new Promise(r => setTimeout(r, 500)); const neu = async () => { const p = await (await b.newContext({ viewport: { width: 480, height: 270 } })).newPage(); lausche(p, fehler); await p.goto(`http://localhost:${port}/`); await p.waitForFunction(() => globalThis.FH?.fertig, null, { timeout: 45000 }); await ruhig(p); return p; };
    const H = await neu(), G = await neu(); await H.evaluate(w => FH.probe.eroeffne({ modus: 'teams', stufe: 'leicht', anzahl: 6, minuten: 5, welt: w }), welt); const c = await H.evaluate(() => FH.probe.code()); assert.match(c, /^\d{4}$/);
    await G.evaluate(c => { FH.probe.tritt(c); }, c); await H.waitForFunction(() => FH.probe.gaeste() === 1, null, { timeout: 15000 }); await H.evaluate(() => FH.probe.starte()); await G.waitForFunction(w => FH.spiel.laeuft && FH.spiel.lebt && FH.spiel.karte.id === w, welt, { timeout: 25000 }); console.log('aus dem Wartezimmer ok');
    const N = await neu(); await N.evaluate(c => { FH.probe.tritt(c); }, c); await N.waitForFunction(w => FH.spiel.laeuft && FH.spiel.lebt && FH.spiel.karte.id === w, welt, { timeout: 25000 }); const m = await H.evaluate(() => [...FH.spiel.partie.spieler.values()].filter(p => !p.bot).length); assert.equal(m, 3); assert.deepEqual(fehler, []); console.log('mitten in die Runde ok');
  } finally { if (fehler.length) console.log(fehler); await b.close(); srv.kill(); }
}
await gesperrt(async () => { if (teil !== 'gast') await allein(); if (teil !== 'allein') await gast(); });

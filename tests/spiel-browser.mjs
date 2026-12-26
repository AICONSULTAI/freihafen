/* Ganze Runden im echten Browser: allein am Handy, dann Gastgeber plus Gast über den WLAN-Server.
     node tests/spiel-browser.mjs [allein|zusammen]   Bilder landen in BILDER oder im Temp-Ordner */
import { spawn } from 'node:child_process'; import os from 'node:os'; import path from 'node:path'; import assert from 'node:assert/strict';
import { diene, browser, gesperrt } from '../werkzeug/knipse.mjs';
const was = process.argv[2] || 'beides', ziel = process.env.BILDER || os.tmpdir(), HANDY = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };
const fehler = []; const horch = (p, wer) => { p.on('pageerror', e => fehler.push(`${wer}: ${e.message} ${(e.stack || '').split('\n')[1] || ''}`)); p.on('console', m => { if (m.type() === 'error') fehler.push(`${wer}: ${m.text()}`); }); };
const bereit = p => p.waitForFunction(() => globalThis.FH?.fertig, null, { timeout: 40000 });
async function allein(b, port) {
  const c = await b.newContext(HANDY), p = await c.newPage(); horch(p, 'allein'); await p.goto(`http://localhost:${port}/docs/`); await bereit(p); await p.evaluate(() => { FH.einst.grafik = 'niedrig'; FH.buehne.guete('niedrig'); }); await p.waitForTimeout(500); await p.screenshot({ path: path.join(ziel, 'spiel-start.png') });
  await p.evaluate(() => { const s = FH.spiel; s.gastgeber({ name: 'Probe', modus: 'jeder', stufe: 'normal', anzahl: 8, minuten: 5 }); FH.menue.zeige('aus'); s.steuerung.an(); });
  await p.waitForFunction(() => FH.spiel.lebt, null, { timeout: 15000 }); await p.waitForTimeout(2500); await p.screenshot({ path: path.join(ziel, 'spiel-allein.png') });
  /* Zeitraffer: die Rechnung ohne Bild laufen lassen, Spieler zielt auf den nächsten Gegner */
  const r = await p.evaluate(() => { const s = FH.spiel; let schuesse = 0; for (let i = 0; i < 60 * 45; i++) { s.zeit += 1 / 60; s.rechne(1 / 60); s._fremde(1 / 60); if (!s.lebt) continue; const q = [...s.fremd.values()].filter(q => q.lebt && FH.welt.sicht(s.f.x, s.f.y + 1.66, s.f.z, q.x, q.y + 1.3, q.z))[0]; s._ich(1 / 60, { vor: 1, seit: 0, dBlick: 0, dNeig: 0, art: 'touch' }); if (q) { s.blick = Math.atan2(-(q.x - s.f.x), -(q.z - s.f.z)); s.neig = Math.atan2(q.y + 1.2 - s.f.y - 1.66, Math.hypot(q.x - s.f.x, q.z - s.f.z)); if (s.zeit > s.naechster && !s.laedtBis) { s._schuss(); schuesse++; } } s.partie.lage(s.ich, { ...s.f, blick: s.blick, neig: s.neig, waffe: s.inHand.art, startNr: s.startNr }); }
    return { schuesse, rang: s.rangliste().map(p => [p.name, p.punkte, p.tode, p.ich]), ich: s.selbst, rest: s.stand.rest }; });
  console.log(JSON.stringify(r)); assert.ok(r.schuesse > 5, 'es wurde geschossen'); assert.ok(r.rang.reduce((s, x) => s + x[1], 0) > 3, 'es gab Abschüsse'); assert.ok(r.rang.find(x => x[3])[1] > 0, 'eigene Treffer zählen');
  await p.waitForTimeout(1500); await p.screenshot({ path: path.join(ziel, 'spiel-gefecht.png') }); const info = await p.evaluate(() => FH.buehne.renderer?.info?.render); console.log('Zeichnen', JSON.stringify(info)); await c.close();
}
async function zusammen(b) {
  const port = 18000 + (Math.random() * 1000 | 0), srv = spawn(process.execPath, ['server/local.mjs'], { cwd: path.resolve(import.meta.dirname, '..'), env: { ...process.env, PORT: port }, stdio: 'ignore' });
  try {
    await new Promise(r => setTimeout(r, 700)); const u = `http://localhost:${port}/`, H = await (await b.newContext({ viewport: { width: 640, height: 360 } })).newPage(), G = await (await b.newContext({ ...HANDY, viewport: { width: 667, height: 375 } })).newPage(); horch(H, 'Gastgeber'); horch(G, 'Gast');
    await Promise.all([H.goto(u), G.goto(u)]); await Promise.all([bereit(H), bereit(G)]); /* Zwei Seiten mit Software-Grafik nehmen sich gegenseitig die Zeit weg: Zeichnen aus, nur fürs Foto an */
    for (const p of [H, G]) await p.evaluate(() => { FH.zeichne = FH.buehne.bild.bind(FH.buehne); FH.buehne.guete('niedrig'); FH.buehne.bild = () => {}; }); const foto = async (p, n) => { await p.evaluate(() => { FH.buehne.bild = FH.zeichne; }); await p.waitForTimeout(400); await p.screenshot({ path: path.join(ziel, n) }); await p.evaluate(() => { FH.buehne.bild = () => {}; }); };
    await H.evaluate(() => FH.probe.eroeffne({ modus: 'teams', stufe: 'leicht', anzahl: 6, minuten: 5 })); const code = await H.evaluate(() => FH.probe.code()); assert.match(code, /^\d{4}$/, 'Code hat vier Ziffern');
    await G.evaluate(c => { FH.probe.tritt(c); }, code); await H.waitForFunction(() => FH.probe.gaeste() === 1, null, { timeout: 15000 }); await foto(H, 'spiel-raum.png');
    await H.evaluate(() => FH.probe.starte()); await G.waitForFunction(() => FH.spiel.laeuft && FH.spiel.lebt, null, { timeout: 20000 });
    const vor = await G.evaluate(() => [FH.spiel.f.x, FH.spiel.f.z]); await G.evaluate(() => { const s = FH.spiel, l = s.steuerung.lese.bind(s.steuerung); s.steuerung.lese = dt => ({ ...l(dt), vor: 1, sprint: false }); }); await G.waitForTimeout(4000);
    const g = await G.evaluate(() => ({ ich: FH.spiel.ich, f: [FH.spiel.f.x, FH.spiel.f.z], leute: FH.spiel.leute.size, fremde: FH.spiel.fremd.size, ping: FH.spiel.ping })), h = await H.evaluate(id => { const p = FH.spiel.partie.spieler.get(id); return [p.x, p.z, p.bot, p.name]; }, g.ich);
    console.log(JSON.stringify({ code, vor, g, h })); assert.equal(g.leute, 6); assert.ok(g.fremde >= 4); assert.equal(h[2], false); assert.ok(Math.hypot(g.f[0] - vor[0], g.f[1] - vor[1]) > 1.5, 'Gast läuft'); assert.ok(Math.hypot(h[0] - g.f[0], h[1] - g.f[1]) < 4, 'Gastgeber sieht den Gast am richtigen Ort');
    await foto(G, 'spiel-gast.png'); await G.close(); await H.waitForFunction(() => [...FH.spiel.partie.spieler.values()].filter(p => !p.bot).length === 1, null, { timeout: 15000 });
  } finally { srv.kill(); }
}
await gesperrt(async () => { const s = await diene(), b = await browser(); try { if (was !== 'zusammen') await allein(b, s.port); if (was !== 'allein') await zusammen(b); assert.deepEqual(fehler, []); console.log('ok'); } catch (e) { console.log(fehler.slice(0, 12).join('\n')); throw e; } finally { await b.close(); s.zu(); } });

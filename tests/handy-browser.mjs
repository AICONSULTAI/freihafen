/* Der Weg einer Person am Handy mit echten Fingertipps: Startseite → Allein spielen → laufen, umsehen, automatisch feuern → Pause.
     node tests/handy-browser.mjs */
import assert from 'node:assert/strict'; import { diene, browser, gesperrt } from '../werkzeug/knipse.mjs';
await gesperrt(async () => {
  const s = await diene(), b = await browser(), fehler = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 })).newPage(); p.on('pageerror', e => fehler.push(e.message));
    await p.goto(`http://localhost:${s.port}/docs/`); await p.waitForFunction(() => globalThis.FH?.fertig, null, { timeout: 40000 }); await p.evaluate(() => { FH.zeichne = FH.buehne.bild; FH.buehne.bild = () => {}; });
    await p.getByRole('button', { name: 'Allein spielen' }).tap(); await p.waitForFunction(() => FH.spiel.lebt && !FH.menue.offen, null, { timeout: 8000 });
    /* Gegner stillhalten, damit nur die Steuerung geprüft wird; die eigene Figur an einen freien Ort in den Hof */
    await p.evaluate(() => { const S = FH.spiel; S.bots.tick = () => {}; Object.assign(S.f, { x: 0, y: 0, z: 8.5 }); S.blick = 0; for (const q of S.partie.spieler.values()) if (q.bot) Object.assign(q, { x: 28, y: 0, z: -18, vx: 0, vz: 0, schutz: 0, leben: 100 }); });
    const c = await p.context().newCDPSession(p), T = (type, ...f) => c.send('Input.dispatchTouchEvent', { type, touchPoints: f.map(([x, y, id]) => ({ x, y, id })) }), lage = () => p.evaluate(() => ({ x: FH.spiel.f.x, z: FH.spiel.f.z, blick: FH.spiel.blick, neig: FH.spiel.neig, mag: FH.spiel.inHand.mag }));
    const a = await lage(); await T('touchStart', [150, 280, 1]); for (let i = 1; i <= 5; i++) { await T('touchMove', [150, 280 - i * 9, 1]); await p.waitForTimeout(16); } await p.waitForTimeout(700); const m = await lage(); assert.ok(a.z - m.z > 1, `läuft nach vorn: ${a.z} → ${m.z}`);
    await T('touchStart', [150, 235, 1], [560, 120, 2]); for (let i = 1; i <= 10; i++) { await T('touchMove', [150, 235, 1], [560 - i * 10, 120, 2]); await p.waitForTimeout(16); } await p.waitForTimeout(100); const u = await lage(); assert.ok(u.blick - m.blick > .25, `Wisch nach links dreht nach links: ${m.blick} → ${u.blick}`); await T('touchEnd'); await p.waitForTimeout(250);
    /* Ein Gegner 12 m voraus, etwas neben dem Fadenkreuz: beim Umsehen zieht die Zielhilfe hin und es feuert von selbst */
    await p.evaluate(() => { const S = FH.spiel; Object.assign(S.f, { x: 5.9, y: 0, z: 8.5 }); S.blick = .07; S.neig = 0; const q = [...S.partie.spieler.values()].find(q => q.bot); Object.assign(q, { x: 5.9, y: 0, z: -5, leben: 100, lebt: true, schutz: 0 }); S.gegner = q.id; }); await p.waitForTimeout(350);
    await T('touchStart', [560, 120, 3]); for (let i = 1; i <= 24; i++) { await T('touchMove', [560 + i * .8, 120, 3]); await p.waitForTimeout(30); } await p.waitForTimeout(900); await T('touchEnd');
    const z = await p.evaluate(() => { const S = FH.spiel, q = S.partie.spieler.get(S.gegner); return { blick: S.blick, mag: S.inHand.mag, leben: q.leben, punkte: S.selbst.punkte }; }); console.log(JSON.stringify({ a, m, u, z })); assert.ok(z.mag < 30, 'feuert automatisch'); assert.ok(z.leben < 100 || z.punkte > 0, 'trifft');
    const k = await p.evaluate(() => { const e = [...document.querySelectorAll('#steuerung button, #steuerung [aria-label]')].find(e => /pause/i.test(e.getAttribute('aria-label') || e.title || e.dataset.k || '')); const r = e?.getBoundingClientRect(); return r && [r.x + r.width / 2, r.y + r.height / 2]; }); assert.ok(k, 'Pauseknopf da'); await T('touchStart', [...k, 5]); await p.waitForTimeout(60); await T('touchEnd'); await p.waitForFunction(() => FH.menue.offen, null, { timeout: 4000 });
    assert.deepEqual(fehler, []); console.log('ok');
  } finally { if (fehler.length) console.log(fehler); await b.close(); s.zu(); }
});

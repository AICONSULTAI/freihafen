/* Mehrere Ansichten einer Welt auf einen Bogen.  node werkzeug/bogen.mjs ZIEL.png [--p 'id=gipfel&nur=licht'] [--q werkzeug/probe-welten.html] [--b 700 --h 340 --s 2] "x,y,z,blick,neig[,sichtfeld]" …
   Die Seite bietet entweder window.fertig und window.zeige(x, y, z, blick, neig, sichtfeld) an oder, wie probe-buehne.html, window.stelle([x, y, z, blick, neig], zoom) und den Bildzähler window.bilder. */
import { diene, browser, gesperrt } from './knipse.mjs';
const A = process.argv.slice(2), opt = (n, s) => { const i = A.indexOf('--' + n); return i < 0 ? s : A.splice(i, 2)[1]; }, B = +opt('b', 700), H = +opt('h', 340), S = +opt('s', 2), P = opt('p', 'id=gipfel'), Q = opt('q', 'werkzeug/probe-welten.html'), ziel = A.shift();
await gesperrt(async () => {
  const s = await diene(), b = await browser(); try {
    const c = await b.newContext({ viewport: { width: B, height: H } }), p = await c.newPage(); p.on('pageerror', e => console.log('FEHLER', e.message)); p.on('console', m => { if (m.type() === 'error') console.log(m.text().slice(0, 400)); }); await p.goto(`http://localhost:${s.port}/${Q}?${P}`); await p.waitForFunction('window.fertig || (window.stelle && window.bilder > 1)', null, { timeout: 120000 }); const bilder = [];
    for (const a of A) { const f = await p.evaluate(a => window.zeige ? window.zeige(...a) : window.stelle(a.slice(0, 5), a[5] || 1), a.split(',').map(Number)); if (!await p.evaluate('!!window.zeige')) await p.waitForFunction('window.bilder > 3', null, { timeout: 60000 }); if (!bilder.length) console.log(JSON.stringify(f)); bilder.push((await p.screenshot({ type: 'jpeg', quality: 92 })).toString('base64')); }
    const w = Math.min(S, bilder.length), z = await (await b.newContext({ viewport: { width: w * B, height: Math.ceil(bilder.length / w) * H } })).newPage(); await z.setContent(`<style>body{margin:0;display:flex;flex-wrap:wrap}img{display:block;width:${B}px}</style>` + bilder.map(x => `<img src="data:image/jpeg;base64,${x}">`).join('')); await z.waitForTimeout(150); await z.screenshot({ path: ziel });
  } finally { await b.close(); s.zu(); }
});

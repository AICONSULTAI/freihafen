/* Seite öffnen, warten, knipsen.  node werkzeug/knipse.mjs SEITE ZIEL.png [--b 844 --h 390 --warte "js-ausdruck" --tu "js" --nach ms --handy]
   Läuft hinter einer Sperre, damit nur ein Browser zugleich rechnet. */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), wurzel = path.resolve(import.meta.dirname, '..');
const A = process.argv.slice(2), opt = (n, s) => { const i = A.indexOf('--' + n); return i < 0 ? s : A[i + 1]; };
const ART = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2' };
export const diene = () => new Promise(ok => { const s = http.createServer((q, a) => { const f = path.join(wurzel, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f.endsWith('/') ? f + 'index.html' : f, (e, b) => { a.writeHead(e ? 404 : 200, { 'content-type': ART[path.extname(f)] || (f.endsWith('/') ? 'text/html' : 'application/octet-stream') }); a.end(b); }); }).listen(0, () => ok({ port: s.address().port, zu: () => s.close() })); });
export const browser = () => chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const sperre = path.join(process.env.TMPDIR || '/tmp', 'freihafen-browser.sperre');
const lebt = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
export async function gesperrt(tu) {
  for (;;) { try { fs.writeFileSync(sperre, String(process.pid), { flag: 'wx' }); break; } catch { try { if (!lebt(+fs.readFileSync(sperre, 'utf8') || -1)) { fs.unlinkSync(sperre); continue; } } catch { /* gerade frei geworden */ } await new Promise(r => setTimeout(r, 300)); } }
  try { return await tu(); } finally { try { fs.unlinkSync(sperre); } catch { /* weg */ } }
}
if (process.argv[1] === import.meta.filename) await gesperrt(async () => {
  const s = await diene(), b = await browser(), handy = A.includes('--handy');
  try {
    const c = await b.newContext({ viewport: { width: +opt('b', 844), height: +opt('h', 390) }, hasTouch: handy, isMobile: handy }), p = await c.newPage();
    p.on('pageerror', e => console.log('FEHLER', e.message)); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text().slice(0, 300)); });
    await p.goto(`http://localhost:${s.port}/${A[0]}`); if (opt('warte')) await p.waitForFunction(opt('warte'), null, { timeout: 60000 });
    if (opt('tu')) console.log(JSON.stringify(await p.evaluate(opt('tu')))); if (opt('nach')) await p.waitForTimeout(+opt('nach')); await p.screenshot({ path: A[1] });
  } finally { await b.close(); s.zu(); }
});

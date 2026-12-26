// Spielserver fürs eigene WLAN, ohne Pakete:  node server/local.mjs [Port]   (oder PORT=…)
// Liefert docs/ aus und vermittelt Räume per WebSocket. Nachrichten eines Geräts: [an|null, sicher, daten].
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const WURZEL = fileURLToPath(new URL('../docs/', import.meta.url));
const TYP = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8' };
const MAX_LEITUNGEN = 16, MAX_BYTES = 64 * 1024, VIEL_JE_SEKUNDE = 600, ZU_VIEL_JE_SEKUNDE = 3000, MAX_RAEUME = 200;

export function starte(port = 8080) {
  const raeume = new Map();   // code → { geheim, chef, leute: Map(id → leitung) }
  const lan = () => Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => `http://${i.address}:${server.address().port}/`);

  const server = http.createServer((req, res) => {
    let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
    if (p === '/ws/da') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify({ freihafen: 1, lan: lan() })); return; }
    if (p.endsWith('/')) p += 'index.html';
    const datei = path.join(WURZEL, p);
    if (!datei.startsWith(WURZEL) || p.includes('\0') || p.includes('\\')) { res.writeHead(403).end(); return; }
    fs.readFile(datei, (err, daten) => {
      if (err) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Nicht gefunden'); return; }
      res.writeHead(200, { 'content-type': TYP[path.extname(datei)] || 'application/octet-stream', 'cache-control': 'no-cache' }).end(daten);
    });
  });

  const rahmen = (inhalt, op = 1) => {
    const b = Buffer.from(inhalt), n = b.length;
    let h;
    if (n < 126) h = Buffer.from([0x80 | op, n]); else if (n < 65536) h = Buffer.from([0x80 | op, 126, n >> 8, n & 255]);
    else { h = Buffer.alloc(10); h[0] = 0x80 | op; h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); }
    return Buffer.concat([h, b]);
  };

  const socks = new Set();
  server.on('upgrade', (req, sock) => {
    const m = req.url.match(/^\/ws\/(\d{4})\?(h|g)=([a-z0-9]{6,20})$/), key = req.headers['sec-websocket-key'], herkunft = req.headers.origin;
    let fremd = false; try { fremd = !!herkunft && new URL(herkunft).host !== req.headers.host; } catch { fremd = true; }
    sock.on('error', () => sock.destroy());
    if (!m || !key || fremd) { sock.destroy(); return; }
    sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n');
    sock.setNoDelay(true); sock.setKeepAlive(true, 15000);
    socks.add(sock); sock.on('close', () => socks.delete(sock));
    const [, code, rolle, kennung] = m, chef = rolle === 'h';
    // sicher: kommt an. Sonst fällt es weg, wenn die Leitung nicht nachkommt.
    const sag = (t, sicher = true) => { if (!sock.writable) return; if (sock.writableLength > 4e6) sock.destroy(); else if (sicher || sock.writableLength < 64 * 1024) sock.write(rahmen(t)); };
    const absage = x => { sag(JSON.stringify({ x })); sock.end(rahmen([0x03, 0xe8], 8)); };
    let raum = raeume.get(code);
    const ich = { sag, sock };
    if (chef) {
      if (raum && raum.geheim !== kennung) { absage('belegt'); return; }
      if (!raum) { if (raeume.size >= MAX_RAEUME) { absage('voll'); return; } raeume.set(code, raum = { geheim: kennung, chef: null, leute: new Map() }); }
      const alt = raum.chef; raum.chef = ich; alt?.sock.destroy();
    } else {
      if (!raum?.chef) { absage('kein'); return; }
      const alt = raum.leute.get(kennung);
      if (!alt && raum.leute.size >= MAX_LEITUNGEN) { absage('voll'); return; }
      raum.leute.set(kennung, ich);
      if (alt) { alt.sock.destroy(); raum.chef.sag(JSON.stringify({ l: kennung })); }
    }
    sag(JSON.stringify({ id: chef ? 'h' : kennung }));
    if (!chef) raum.chef.sag(JSON.stringify({ da: kennung }));

    let weg = false;
    const tschuess = () => {
      if (weg) return; weg = true; sock.destroy();
      if (chef) { if (raum.chef === ich) { raum.chef = null; for (const p of raum.leute.values()) p.sag('{"l":"h"}'); } }
      else if (raum.leute.get(kennung) === ich) { raum.leute.delete(kennung); raum.chef?.sag(JSON.stringify({ l: kennung })); }
      if (!raum.chef && !raum.leute.size && raeume.get(code) === raum) raeume.delete(code);
    };

    const weiter = text => {
      let n; try { n = JSON.parse(text); } catch { return; }
      if (!Array.isArray(n) || n.length !== 3 || !n[2] || typeof n[2] !== 'object') return;
      const [an, sicher, d] = n, daten = JSON.stringify(d);
      if (!chef) raum.chef?.sag(`{"f":"${kennung}","d":${daten}}`, !!sicher);
      else if (raum.chef === ich) for (const [id, p] of raum.leute) if (an === null || an === id) p.sag(`{"d":${daten}}`, !!sicher);
    };

    let puffer = Buffer.alloc(0), teile = [], sek = 0, zahl = 0;
    sock.on('data', d => {
      puffer = Buffer.concat([puffer, d]);
      for (;;) {
        if (weg || puffer.length < 2) return;
        const fin = puffer[0] & 128, op = puffer[0] & 15, maskiert = puffer[1] & 128; let len = puffer[1] & 127, o = 2;
        if (len === 126) { if (puffer.length < 4) return; len = puffer.readUInt16BE(2); o = 4; } else if (len === 127) { if (puffer.length < 10) return; len = Number(puffer.readBigUInt64BE(2)); o = 10; }
        if (len > MAX_BYTES || !maskiert) { tschuess(); return; }
        if (puffer.length < o + 4 + len) return;
        const maske = puffer.subarray(o, o + 4), inhalt = Buffer.from(puffer.subarray(o + 4, o + 4 + len));
        for (let i = 0; i < len; i++) inhalt[i] ^= maske[i & 3];
        puffer = puffer.subarray(o + 4 + len);
        if (op === 8) { tschuess(); return; }
        if (op === 9) { sock.write(rahmen(inhalt, 10)); continue; }
        if (op !== 1 && op !== 0) continue;
        teile.push(inhalt);
        if (teile.reduce((s, b) => s + b.length, 0) > MAX_BYTES) { tschuess(); return; }
        if (!fin) continue;
        const text = Buffer.concat(teile).toString(); teile = [];
        const s = Math.floor(Date.now() / 1000); if (s !== sek) { sek = s; zahl = 0; }
        if (++zahl > ZU_VIEL_JE_SEKUNDE) { tschuess(); return; }
        if (zahl > VIEL_JE_SEKUNDE && /^\[[^,]*,0,/.test(text)) continue;
        weiter(text);
      }
    });
    sock.on('close', tschuess); sock.on('end', tschuess); sock.on('error', tschuess);
  });

  return new Promise((ok, no) => {
    server.once('error', no);
    server.listen(port, () => ok({ port: server.address().port, lan: lan(), zu() { for (const s of socks) s.destroy(); server.closeAllConnections(); server.close(); } }));
  });
}

if (process.argv[1] === import.meta.filename) {
  const port = +(process.argv[2] || process.env.PORT || 8080);
  try {
    const s = await starte(port);
    console.log(`\n  Freihafen läuft.\n\n  Dieser Rechner:  http://localhost:${s.port}/`);
    for (const a of s.lan) console.log(`  Handys im WLAN:  ${a}`);
    console.log('\n  Beenden mit Strg+C.\n');
  } catch (e) {
    console.error(e.code === 'EADDRINUSE' ? `\n  Port ${port} ist schon belegt. Versuch es mit:  PORT=8090 node server/local.mjs\n` : e);
    process.exit(1);
  }
}

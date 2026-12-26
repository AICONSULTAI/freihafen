/* Jede Welt, die es schon gibt: Karte prüfen (siehe werkzeug/pruefe-karte.mjs), Dateien vollständig */
import { test } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import { WELTEN } from '../docs/js/welten.js'; import { pruefe, kartenPfad } from '../werkzeug/pruefe-karte.mjs';
for (const w of WELTEN) test(`Welt ${w.name}`, { skip: !fs.existsSync(kartenPfad(w.id)) && 'noch nicht gebaut' }, () => {
  const e = pruefe(JSON.parse(fs.readFileSync(kartenPfad(w.id), 'utf8')), { schnell: true }); console.log(`# ${w.id} ${JSON.stringify(e.info)}`); assert.deepEqual(e.fehler, []);
  const o = path.dirname(kartenPfad(w.id)); for (const d of [w.glb, 'licht.json', 'licht.webp', 'himmel.webp']) assert.ok(fs.existsSync(path.join(o, d)), `${w.id}: ${d} fehlt`);
});

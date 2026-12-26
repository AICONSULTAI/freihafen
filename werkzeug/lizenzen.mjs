/* Fasst docs/lizenzen-*.json zu docs/lizenzen.json zusammen (Anzeige im Spiel unter Mitwirkende). */
import fs from 'node:fs'; import path from 'node:path';
const docs = path.resolve(import.meta.dirname, '../docs'), l = fs.readdirSync(docs).filter(f => /^lizenzen-.+\.json$/.test(f)).sort().flatMap(f => JSON.parse(fs.readFileSync(path.join(docs, f), 'utf8')));
const fremd = l.filter(e => !e.titel || !e.urheber || !e.url || !e.lizenz); if (fremd.length) { console.error('Angaben fehlen:', fremd); process.exit(1); }
fs.writeFileSync(path.join(docs, 'lizenzen.json'), JSON.stringify(l, null, 1) + '\n'); console.log(l.length, 'Einträge');

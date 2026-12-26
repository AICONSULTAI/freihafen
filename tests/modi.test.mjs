/* Regeln der Modi und Bots, die sie spielen */
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { Partie } from '../docs/js/partie.js'; import { Bots } from '../docs/js/ki.js'; import { Welt } from '../docs/js/physik.js'; import { packe, entpacke } from '../docs/js/abgleich.js';
import { FIGUR, LEBEN, REGELN, MODI, FLAGGE, STELLUNG, LEITER, KOPFGELD } from '../docs/js/konfig.js';
const karte = JSON.parse(readFileSync(new URL('../docs/welt/karte.json', import.meta.url))), echt = new Welt(karte), DT = 1 / 60;
const zufall = (s = 1) => () => (s = (s * 16807) % 2147483647) / 2147483647, leer = { sicht: () => true, boden: () => 0, strahl: () => null, frei: () => true, _nah() {}, liste: [], anzahl: 0, grenzen: karte.grenzen };
const neu = (modus, o = {}) => { const p = new Partie({ karte, welt: leer, modus, anzahl: 4, stufe: 'schwer', zufall: zufall(3), ...o }); for (const q of p.spieler.values()) stelle(p, q.id, -8 + q.id * 4, 12); p.ereignisse(); return p; };
const stelle = (p, id, x, z, y = 0) => { Object.assign(p.spieler.get(id), { x, y, z, schutz: 0 }); p.intern[id].verlauf = [{ t: p.t, x, y, z }]; }, warte = (p, s) => { for (let i = 0; i < Math.round(s / .05); i++) p.tick(.05); };
const toete = (p, von, an) => { const a = p.spieler.get(von), b = p.spieler.get(an); b.schutz = 0; b.leben = 1; b.panzer = 0; p.intern[von].bereit = 0; const w = p.modus === 'leiter' ? a.sonder : 'gewehr'; assert.equal(p.schuss(von, { w, a: [a.x, a.y + FIGUR.auge, a.z], n: [[b.x, b.y + 1.2, b.z]], t: [[an, 'rumpf', 1]] }), true); assert.equal(b.lebt, false); };
const arten = l => l.map(e => e.e + (e.was ? ':' + e.was : ''));

test('jeder Modus: Name, Satz, Vorschlag, Stand geht heil über die Leitung', () => {
  for (const m of MODI) { assert.ok(REGELN[m].name && REGELN[m].satz && REGELN[m].vorschlag, m); const p = neu(m); p.tick(.05); const s = p.stand(), r = entpacke(JSON.parse(JSON.stringify(packe(s)))); assert.ok(r, m); assert.equal(r.ziel?.art, s.ziel?.art, m); for (const u of [[1, 2], [3, 'x'], [9], [5, 1, 2]]) { const k = packe(s); k[8] = u; assert.equal(entpacke(k), null); } }
});
test('Flaggenraub: nehmen, verlieren, retten, erobern', () => {
  const p = neu('flagge'), [a, , b] = [0, 1, 2].map(i => p.spieler.get(i)); assert.deepEqual([...p.spieler.values()].map(q => q.team), [0, 1, 0, 1]); const [B0, B1] = karte.basen, W = p.werk;
  stelle(p, 0, B1.x, B1.z); p.tick(.05); assert.equal(W.f[1].von, 0); stelle(p, 0, 3, 3); p.tick(.05); toete(p, 1, 0); assert.deepEqual(arten(p.ereignisse()).filter(x => x.startsWith('flagge')), ['flagge:genommen', 'flagge:verloren']); assert.equal(W.f[1].ort, 'liegt'); assert.deepEqual([W.f[1].x, W.f[1].z], [3, 3]);
  stelle(p, 3, 3, 3); p.tick(.05); assert.equal(W.f[1].ort, 'heim'); assert.equal(p.spieler.get(3).punkte, FLAGGE.rettung); stelle(p, 3, 20, 15);
  /* eigene Flagge weg: Abliefern zählt nicht */
  stelle(p, 2, B1.x, B1.z); p.tick(.05); stelle(p, 1, B0.x, B0.z); p.tick(.05); stelle(p, 1, 0, 0); stelle(p, 2, B0.x, B0.z); p.tick(.05); assert.deepEqual(p.teamPunkte, [0, 0]); assert.equal(W.f[1].von, 2);
  toete(p, 2, 1); stelle(p, 2, 0, 0); p.tick(.05); assert.equal(W.f[0].ort, 'heim'); stelle(p, 2, B0.x, B0.z); p.tick(.05); assert.deepEqual(p.teamPunkte, [1, 0]); assert.ok(b.punkte >= FLAGGE.punkte); assert.equal(p.phase, 'laeuft');
  for (let i = 0; i < 2; i++) { stelle(p, 2, B1.x, B1.z); p.tick(.05); stelle(p, 2, B0.x, B0.z); p.tick(.05); } const e = p.ereignisse().find(x => x.e === 'ende'); assert.equal(e?.sieger, 0); assert.equal(a.team, 0);
});
test('Flaggenraub: liegen gelassene Flagge kehrt heim, wer geht, verliert sie', () => {
  const p = neu('flagge'); const g = p.beitritt('Anna'), t = p.spieler.get(g).team; stelle(p, g, karte.basen[1 - t].x, karte.basen[1 - t].z); p.tick(.05); assert.equal(p.werk.f[1 - t].von, g); stelle(p, g, 1, 9); p.tick(.05); p.austritt(g); assert.equal(p.werk.f[1 - t].ort, 'liegt');
  for (const q of p.spieler.values()) stelle(p, q.id, 25, 18); for (let i = 0; i < FLAGGE.liegt * 20 + 5; i++) p.tick(.05); assert.equal(p.werk.f[1 - t].ort, 'heim');
});
test('Stellung: allein zählt, umkämpft nicht, wandert weiter', () => {
  const p = neu('stellung'), W = p.werk, o = W.ort; stelle(p, 0, o.x, o.z); stelle(p, 1, 28, -18); stelle(p, 2, -28, -18); stelle(p, 3, 28, 18); warte(p, 5.02); assert.equal(p.teamPunkte[0], 5); assert.equal(p.spieler.get(0).punkte, 5);
  stelle(p, 1, o.x + 1, o.z); warte(p, 3); assert.deepEqual(p.teamPunkte, [5, 0]); assert.equal(p.stand().ziel.halter, 2); const nr = W.nr; warte(p, STELLUNG.dauer); assert.notEqual(W.nr, nr); assert.ok(arten(p.ereignisse()).includes('stellung'));
});
test('Battle Royale: ein Leben, Zone tötet, Kreise liegen ineinander', () => {
  for (let s = 1; s < 60; s++) { const k = neu('royale', { zufall: zufall(s) }).werk.kreise; for (let i = 1; i < k.length; i++) assert.ok(Math.hypot(k[i].x - k[i - 1].x, k[i].z - k[i - 1].z) <= k[i - 1].r - k[i].r + 1e-6, `Kreis ${i}`); }
  const p = neu('royale', { minuten: 2 }), rand = [[-31, -19], [31, -19], [-31, 21], [31, 21]]; [...p.spieler.values()].forEach((q, i) => stelle(p, q.id, ...rand[i])); warte(p, 10); assert.ok([...p.spieler.values()].every(q => q.lebt && q.leben === 100), 'am Anfang ist überall sicher');
  p.spieler.get(0).panzer = 0; toete(p, 0, 1); let e = p.ereignisse(); assert.equal(e.find(x => x.e === 'tot').platz, 4); assert.equal(p.spieler.get(0).panzer, LEBEN.panzer / 2); warte(p, 6); assert.equal(p.spieler.get(1).lebt, false, 'kein zweites Leben'); for (let i = 0; i < 2400 && p.phase === 'laeuft'; i++) p.tick(.05); e = p.ereignisse(); assert.ok(arten(e).includes('sturm')); const ende = e.find(x => x.e === 'ende'); assert.ok(ende, 'Zone beendet die Runde'); assert.equal(new Set(ende.rang).size, 4); assert.equal(p.spieler.get(ende.sieger).platz, 1);
  warte(p, REGELN.pause + .2); assert.ok([...p.spieler.values()].every(q => q.lebt && !q.platz), 'nächste Runde');
});
test('Battle Royale: Nachrücken übernimmt einen Bot, tote Plätze schauen zu', () => {
  const p = neu('royale'); warte(p, 8); const q = p.spieler.get(3); Object.assign(q, { leben: 40 }); stelle(p, 3, 5, 5); const g = p.beitritt('Anna'), a = p.spieler.get(g); assert.equal(g, 3); assert.deepEqual([a.x, a.z, a.leben], [5, 5, 40]);
  for (const i of [1, 2]) toete(p, 0, i); const h = p.beitritt('Ben'); assert.equal(h, 0, 'nur noch Bot 0 lebt'); const c = p.beitritt('Cem'); assert.equal(p.spieler.get(c).lebt, false); assert.ok(p.spieler.get(c).platz >= 3); p.tick(.05); assert.equal(p.phase, 'laeuft'); toete(p, 0, 3); assert.equal(p.phase, 'ende');
});
test('Battle Royale: sind nur Bots übrig, wird bald abgerechnet', () => { const p = neu('royale'), g = p.beitritt('Anna'), b = [...p.spieler.keys()].find(i => i !== g); warte(p, 3); toete(p, b, g); warte(p, 7); assert.equal(p.phase, 'laeuft'); warte(p, 2); assert.equal(p.phase, 'ende'); });
test('Waffenwechsel: Stufe bestimmt die Waffe, zehn gewinnen', () => {
  const p = neu('leiter', { anzahl: 2 }), a = p.spieler.get(0); assert.ok(p.funde.every((da, i) => da === !['schrot', 'praezision'].includes(karte.fundorte[i].art)));
  for (let i = 0; i < LEITER.length; i++) { assert.equal(a.sonder, LEITER[i]); if (a.sonder !== 'gewehr') assert.equal(p.schuss(0, { w: 'gewehr', a: [a.x, a.y + FIGUR.auge, a.z], n: [[0, 1, 0]], t: [] }), false); if (!p.spieler.get(1).lebt) warte(p, LEBEN.wiederkehr + .2); stelle(p, 0, 0, 8); stelle(p, 1, 0, 3); toete(p, 0, 1); } assert.equal(p.phase, 'ende'); assert.equal(p.ereignisse().find(x => x.e === 'ende').sieger, 0);
});
test('Kopfgeld: erster Abschuss holt es, Zeit bringt Punkte, Abschuss übergibt es', () => {
  const p = neu('kopfgeld'), W = p.werk; toete(p, 0, 1); assert.equal(W.von, 0); assert.equal(p.spieler.get(0).punkte, 0); warte(p, 3.02); assert.equal(p.spieler.get(0).punkte, 3); toete(p, 3, 2); assert.equal(W.von, 0); toete(p, 3, 0); assert.equal(W.von, 3); assert.equal(p.spieler.get(3).punkte, KOPFGELD.uebernahme); assert.equal(p.spieler.get(3).panzer, LEBEN.panzer);
  assert.deepEqual(p.ereignisse().filter(e => e.e === 'kopfgeld').map(e => [e.id, e.von]), [[0, -1], [3, 0]]);
});

/* Ganze Runden der Bots in der echten Welt */
function spiele(modus, sek, seed, stufe = 'normal') {
  const p = new Partie({ karte, welt: echt, modus, anzahl: 8, stufe, minuten: REGELN[modus].vorschlag.minuten, zufall: zufall(seed) }), b = new Bots({ karte, welt: echt, partie: p, zufall: zufall(seed + 7) }), n = {}; let i = 0, sturm = 0;
  for (; i < sek / DT && p.phase === 'laeuft'; i++) { b.tick(DT); p.tick(DT); for (const e of p.ereignisse()) { const k = e.e + (e.was ? ':' + e.was : ''); n[k] = (n[k] || 0) + 1; if (e.e === 'tot' && e.w === 'zone') sturm++; } }
  return { p, n, sek: i * DT, sturm };
}
test('Bots spielen Flaggenraub', () => { const l = [5, 6].map(s => spiele('flagge', 240, s)); for (const r of l) console.log('flagge', r.p.teamPunkte, JSON.stringify(r.n), r.sek.toFixed(0)); assert.ok(l.every(r => r.n['flagge:genommen'] >= 3), 'holen die Flagge'); assert.ok(l.some(r => r.n['flagge:erobert'] >= 1), 'bringen sie heim'); });
test('Bots spielen Stellung', () => { const r = spiele('stellung', 180, 4); console.log('stellung', r.p.teamPunkte, JSON.stringify(r.n)); assert.ok(r.p.teamPunkte[0] + r.p.teamPunkte[1] > 40); });
test('Bots spielen Battle Royale', () => { const l = [2, 3, 4, 5].map(s => spiele('royale', 200, s)); for (const r of l) console.log('royale', r.sek.toFixed(0), 's, Sturmtote', r.sturm, JSON.stringify(r.n)); assert.ok(l.every(r => r.p.phase === 'ende')); assert.ok(l.reduce((n, r) => n + r.sturm, 0) <= 8, 'laufen nicht reihenweise in den Sturm'); });
test('Bots spielen Waffenwechsel und Kopfgeld', () => { for (const m of ['leiter', 'kopfgeld']) { const r = spiele(m, 240, 8); console.log(m, r.sek.toFixed(0), [...r.p.spieler.values()].map(q => q.punkte).join(' '), JSON.stringify(r.n)); assert.ok(Math.max(...[...r.p.spieler.values()].map(q => q.punkte)) >= (m === 'leiter' ? 5 : 20), m); } });

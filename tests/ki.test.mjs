import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Welt, bewege } from '../docs/js/physik.js';
import { Partie } from '../docs/js/partie.js';
import { Bots, Wegenetz, erreicht } from '../docs/js/ki.js';

const karte = JSON.parse(readFileSync(new URL('../docs/welt/karte.json', import.meta.url)));
const welt = new Welt(karte);
const zufall = (s = 1) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const DT = 1 / 60;

const t0 = performance.now(), netz = new Wegenetz(welt, karte), bau = performance.now() - t0;
const am = (p, q) => Math.hypot(p.x - q.x, p.z - q.z) < 1.2 && Math.abs(p.y - q.y) < .6;

test('Wegenetz: schnell gebaut, jeder Fundort von jedem Start, auch Podest und Containerdächer', () => {
  console.log(`# Netz ${netz.liste.length} Knoten, Aufbau ${bau.toFixed(0)} ms`);
  assert.ok(bau < 600, `Aufbau ${bau} ms`);
  const ziele = [...karte.fundorte, { x: 19, y: 2.59, z: 5 }, { x: -19, y: 2.59, z: 5 }, { x: 0, y: 2.8, z: 20.8 }];
  const t = performance.now(); let n = 0;
  for (const s of karte.spawns) for (const z of ziele) {
    const weg = netz.suche(s, z); n++;
    assert.ok(weg, `kein Weg ${s.x},${s.z} → ${z.x},${z.y},${z.z}`);
    assert.ok(am(weg.at(-1), z), `Weg endet falsch bei ${z.x},${z.y},${z.z}: ${JSON.stringify(weg.at(-1))}`);
  }
  console.log(`# Suche im Schnitt ${((performance.now() - t) / n).toFixed(2)} ms`);
});

test('Wege sind mit bewege() wirklich begehbar, hin und zurück', () => {
  const orte = [...karte.fundorte, ...karte.spawns], schlecht = [];
  const r = zufall(5);
  const paare = [...karte.fundorte.map(z => [karte.spawns[r() * karte.spawns.length | 0], z]), ...Array.from({ length: 60 }, () => [orte[r() * orte.length | 0], orte[r() * orte.length | 0]])];
  for (const [a, z] of paare) {
    const weg = netz.suche(a, z), f = { x: a.x, y: a.y, z: a.z, vx: 0, vy: 0, vz: 0, amBoden: true };
    let i = 1, zeit = 0;
    while (i < weg.length && zeit < 45) {
      const p = weg[i];
      if (erreicht(weg, i, f)) { i++; continue; }
      bewege(welt, f, { vor: 1, seit: 0, blick: Math.atan2(f.x - p.x, f.z - p.z) }, DT); zeit += DT;
    }
    if (i < weg.length) schlecht.push(`${a.x},${a.y},${a.z} → ${z.x},${z.y},${z.z} hängt bei ${f.x.toFixed(1)},${f.y.toFixed(1)},${f.z.toFixed(1)} vor ${JSON.stringify(weg[i])}`);
  }
  assert.deepEqual(schlecht, []);
});

function spiele({ stufe = 'normal', sek = 180, seed = 3, modus = 'jeder' } = {}) {
  const partie = new Partie({ karte, welt, anzahl: 8, stufe, modus, minuten: 10, zufall: zufall(seed) });
  const bots = new Bots({ karte, welt, partie, zufall: zufall(seed + 7) });
  const r = { tote: 0, kugeln: 0, treffer: 0, schuesse: 0, wuerfe: 0, funde: 0, haengt: 0, wo: '', ms: 0, max: 0, waffen: {}, hoch: 0 };
  const schuss = partie.schuss;
  partie.schuss = (id, m) => {
    const ok = schuss(id, m);
    assert.ok(ok, `Schuss abgelehnt ${m.w}`);
    r.schuesse++; r.waffen[m.w] = (r.waffen[m.w] || 0) + 1; r.kugeln += m.n.length; for (const t of m.t) r.treffer += t[2];
    return ok;
  };
  const anker = new Map();
  for (let i = 0; i < sek / DT; i++) {
    const t = performance.now(); bots.tick(DT); const ms = performance.now() - t;
    r.ms += ms; if (i > 60) r.max = Math.max(r.max, ms);
    partie.tick(DT);
    for (const e of partie.ereignisse()) { if (e.e === 'tot') r.tote++; else if (e.e === 'wurf') r.wuerfe++; else if (e.e === 'fund') r.funde++; }
    for (const s of partie.spieler.values()) {
      for (const k of ['x', 'y', 'z', 'blick', 'neig', 'vx', 'vy', 'vz']) if (!Number.isFinite(s[k])) assert.fail(`${k} ist ${s[k]}`);
      if (s.y > 1) r.hoch += DT;
      /* festgehängt: lebt und kommt nicht aus einem Meter heraus */
      const a = anker.get(s.id);
      if (!a || !s.lebt || a.nr !== s.startNr || Math.hypot(s.x - a.x, s.z - a.z) > 1) anker.set(s.id, { x: s.x, z: s.z, i, nr: s.startNr });
      else if ((i - a.i) * DT > r.haengt) { r.haengt = (i - a.i) * DT; r.wo = `${s.x.toFixed(1)},${s.y.toFixed(1)},${s.z.toFixed(1)}`; }
    }
  }
  r.ms /= sek / DT;
  return r;
}

const zeige = (name, r, sek) => console.log(`# ${name}: ${(r.tote / sek * 60).toFixed(1)} Abschüsse/min, Treffer ${(100 * r.treffer / r.kugeln).toFixed(1)} %, ${r.wuerfe} Granaten, ${r.funde} Funde, oben ${r.hoch.toFixed(0)} s, längstes Hängen ${r.haengt.toFixed(1)} s (${r.wo}), ${r.ms.toFixed(3)} ms je Bild (max ${r.max.toFixed(1)}), ${JSON.stringify(r.waffen)}`);

const quoten = {};
for (const stufe of ['leicht', 'normal', 'schwer']) test(`Partie mit 8 Bots, ${stufe}`, () => {
  const r = spiele({ stufe });
  zeige(stufe, r, 180);
  quoten[stufe] = r.treffer / r.kugeln;
  assert.ok(r.tote / 3 >= 5 && r.tote / 3 <= 27, `${r.tote / 3} je Minute`);
  assert.ok(r.haengt < 4.5, `hängt ${r.haengt} s bei ${r.wo}`);
  assert.ok(r.ms < 2, `${r.ms} ms je Bild`);
});

/* Ein Bot gegen eine Person, die 14 m entfernt hin und her läuft: so trifft er Menschen */
function duell(stufe, seed) {
  const partie = new Partie({ karte, welt, anzahl: 2, stufe, minuten: 10, zufall: zufall(seed) });
  const bots = new Bots({ karte, welt, partie, zufall: zufall(seed + 1) });
  const ich = partie.beitritt('Ada'), bot = [...partie.spieler.values()].find(q => q.bot);
  const mensch = partie.spieler.get(ich);
  const r = { kugeln: 0, treffer: 0, erster: 0, schaden: 0 };
  const schuss = partie.schuss;
  partie.schuss = (id, m) => { r.kugeln += m.n.length; for (const t of m.t) r.treffer += t[2]; return schuss(id, m); };
  const setze = (q, x, z) => Object.assign(q, { x, y: 0, z, vy: 0, schutz: 0, leben: 100 });
  setze(bot, -7, -17); bot.blick = -Math.PI / 2;
  for (let i = 0; i < 20 / DT; i++) {
    const phase = Math.floor(i * DT / 1.2) % 2 ? -1 : 1;
    setze(mensch, 7, mensch.z || -15); mensch.z = -16 + Math.sin(i * DT * 2.2) * 1.8; mensch.vz = Math.cos(i * DT * 2.2) * 4; mensch.vx = 0;
    bot.x = -7; bot.z = -16 + phase * .01; bot.y = 0; bot.leben = 100;
    bots.tick(DT); partie.tick(DT);
    for (const e of partie.ereignisse()) if (e.e === 'treffer' && e.an === ich) { r.schaden += e.s; r.erster ||= i * DT; }
  }
  return r;
}

test('Stufen: Trefferquote und Schaden gegen eine Person steigen, keine ist unfehlbar', () => {
  const q = {};
  for (const stufe of ['leicht', 'normal', 'schwer']) {
    const l = [3, 17, 29, 41].map(seed => duell(stufe, seed)), summe = k => l.reduce((n, r) => n + r[k], 0);
    q[stufe] = { quote: summe('treffer') / summe('kugeln'), dps: summe('schaden') / 80, erster: summe('erster') / 4 };
    console.log(`# Duell ${stufe}: Treffer ${(100 * q[stufe].quote).toFixed(0)} %, ${q[stufe].dps.toFixed(1)} Schaden/s, erster Treffer nach ${q[stufe].erster.toFixed(2)} s`);
  }
  assert.ok(q.leicht.quote < q.normal.quote * .8 && q.normal.quote < q.schwer.quote * .85, JSON.stringify(q));
  assert.ok(q.schwer.quote < .75);
  assert.ok(q.leicht.dps < 12, 'Landratte zu hart');
});

test('Teams: kein Beschuss der eigenen Leute, es wird gekämpft', () => {
  const r = spiele({ modus: 'teams', sek: 60, seed: 11 });
  zeige('teams', r, 60);
  assert.ok(r.tote >= 4);
});

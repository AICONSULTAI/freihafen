/* Einstieg: laden, Menü und Raum, Bildschleife. */
import { PROTO, einstellungen, merke, klemme } from './konfig.js';
import { Welt } from './physik.js';
import { Buehne } from './buehne.js';
import { Figuren } from './figuren.js';
import { WaffenAnsicht } from './waffen.js';
import { Effekte } from './effekte.js';
import { Klang } from './klang.js';
import { Steuerung } from './steuerung.js';
import { Zielhilfe } from './zielhilfe.js';
import { Ziele } from './ziele.js';
import { Hud } from './hud.js';
import { Menue } from './menue.js';
import { Spiel } from './spiel.js';
import { weltVon, weltOrt } from './welten.js';
import { gastgeben, beitreten, sauberCode, eigenerServer } from './netz.js';

const $ = s => document.querySelector(s), einst = einstellungen(), F = globalThis.FH = { einst };
const menue = new Menue($('#menue'), {
  allein: async o => { bereit(); raumZu(); if (await nimmWelt(o.welt)) { await tonFertig(); spiel.gastgeber({ ...o, name: einst.name }); insSpiel(); } },
  welt: id => { setTimeout(() => { if (menue.o.welt === id) nimmWelt(id, true, () => menue.offen && menue.o.welt === id); }, 350); },   // angetippt: hinter dem Menü schon dorthin wechseln
  eroeffnen: o => eroeffne(o), beitreten: c => tritt(c), starten: () => { bereit(); starte(); }, raumWahl: o => raumWahl(o), zumRaum: () => zumRaum(),
  weiter: () => insSpiel(), verlassen: () => { spiel.ende(); raumZu(); steuerung.aus(); blick.z = 0; menue.zeige('start'); verlasseVoll(); },
  einstellung: () => { klang.laut(einst.laut); steuerung.neueEinstellungen(); buehne.guete(einst.grafik); buehne.groesse(); },
  anordnen: () => { menue.zeige('aus'); steuerung.bearbeite(() => menue.zeige(spiel.laeuft ? 'pause' : 'start')); },
});
const klang = new Klang(), steuerung = new Steuerung($('#steuerung'), einst), hud = new Hud($('#hud')), blick = { z: 0 };
let buehne, spiel, waffen, effekte, leitung = null, warteraum = null, wach = null;

/* ---------- Welt ---------- */
/* Lädt eine Welt und tauscht sie aus. Wer während des Ladens eine andere verlangt, bekommt die letzte. leise: ohne Ladebalken, im Wartezimmer */
let da = null, laedt = null;
async function nimmWelt(id, leise = false, noch = () => true) {
  const w = weltVon(id); while (laedt) { if (!leise) menue.laden(null, w.laden); await laedt.catch(() => {}); } if (!noch()) return false; if (da === w.id) { menue.laden(1); return true; }
  const zeige = a => { if (!leise) menue.laden(a, w.laden); }; zeige(0);
  laedt = (async () => { const r = await fetch(weltOrt(w, 'karte.json')); if (!r.ok) throw new Error('karte.json ' + r.status); const karte = await r.json(), welt = new Welt(karte); await buehne.lade(karte, w, zeige); buehne.funde(karte.fundorte, a => waffen.modell(a)); effekte.leere(); effekte.stimmung({ hell: karte.stimmung?.rauch?.hell || [1, .569, .3], boden: karte.boden }); spiel?.neueWelt(karte, welt); Object.assign(F, { karte, welt }); da = w.id; blick.z = 0; })();
  try { await laedt; return true; } catch (e) { console.error(e); menue.meldung(`„${w.name}“ konnte nicht geladen werden. Prüfe die Verbindung und versuch es noch einmal.`); return false; } finally { laedt = null; if (!leise) menue.laden(1); }
}

/* ---------- Raum ---------- */
const raumZu = () => { leitung?.schliesse(); leitung = warteraum = null; };
let lan = null;   // läuft das Spiel über den Server im WLAN, zeigt der Link auf dessen Adresse statt auf localhost
const link = code => { const u = new URL(lan && /^(localhost|127\.)/.test(location.hostname) ? lan : location.href); u.search = ''; u.hash = code; return u.href; };
async function eroeffne(o) {
  bereit(); raumZu(); if (!await nimmWelt(o.welt)) return; menue.laden(null, 'Raum wird aufgemacht …');
  try { leitung = await gastgeben(); lan = (await eigenerServer())?.lan?.[0] || null; } catch (e) { menue.laden(1); menue.meldung(e.message); return; }
  menue.laden(1); wartezimmer(o, new Map());
}
function wartezimmer(o, gaeste) {
  const L = leitung; warteraum = { o, gaeste }; L.beiAus = t => { if (leitung === L && !spiel.laeuft) { raumZu(); menue.meldung(t); menue.zeige('start'); } };
  L.beiPaket = (von, p) => { if (p?.m === 'moin' && warteraum) { if (p.proto !== PROTO) { L.sende({ m: 'alt' }, { an: von, sicher: true }); return; } warteraum.gaeste.set(von, { name: String(p.name || 'Gast').slice(0, 14) }); zeigeRaum(); } };
  L.beiWeg = von => { if (warteraum?.gaeste.delete(von)) zeigeRaum(); }; L.beiDa = () => {}; zeigeRaum(); menue.zeige('raum');
}
function zeigeRaum() {
  if (!warteraum) return; const s = [{ name: einst.name, ich: true }, ...warteraum.gaeste.values()]; menue.raum({ code: leitung.code, link: link(leitung.code), spieler: s, gastgeber: true, welt: da, modus: warteraum.o.modus });
  leitung.sende({ m: 'warte', welt: da, modus: warteraum.o.modus, s: s.map(p => p.name) }, { sicher: true });
}
let letzte = null;   // womit die laufende Runde gestartet wurde
function starte() { const w = warteraum; if (!w) return; warteraum = null; letzte = w.o; spiel.gastgeber({ ...w.o, name: einst.name, leitung, gaeste: w.gaeste }); insSpiel(); }
const raumWahl = o => { if (!warteraum) return; Object.assign(warteraum.o, o); zeigeRaum(); };
/* Aus der laufenden Runde mit allen zurück ins Wartezimmer, etwa für einen anderen Modus */
function zumRaum() {
  if (!leitung?.gastgeber || !spiel.partie) return; const gaeste = new Map([...spiel.gaeste].map(([von, id]) => [von, { name: spiel.partie.spieler.get(id)?.name || 'Gast' }]));
  spiel.ende(); steuerung.aus(); blick.z = 0; wartezimmer(letzte, gaeste);
}
async function tritt(code) {
  bereit(); raumZu(); menue.laden(null, `Raum ${code} wird gesucht …`);
  try { leitung = await beitreten(code); } catch (e) { menue.laden(1); menue.meldung(e.message); return; }
  const L = leitung, moin = () => L.sende({ m: 'moin', name: einst.name, proto: PROTO, welt: da }, { sicher: true }), raus = t => { if (leitung !== L) return; spiel.ende(); raumZu(); steuerung.aus(); menue.laden(1); menue.zeige('start'); menue.meldung(t); };
  L.beiAus = raus; L.beiWeg = () => { if (spiel.laeuft) hud.hinweis('Verbindung unterbrochen …', true); }; L.beiDa = () => moin();   // auch nach einer Unterbrechung
  L.beiPaket = (_, p) => {
    /* Der Gastgeber spielt woanders: erst laden, dann neu anmelden. Er schickt daraufhin den frischen Stand. */
    if (p?.welt && (p.welt !== da || laedt) && p.m !== 'warte') { if (spiel.laeuft) spiel.ende(); nimmWelt(p.welt).then(gut => { if (leitung !== L) return; if (gut && da === weltVon(p.welt).id) moin(); else raus('Die Welt konnte nicht geladen werden.'); }); return; }
    if (p?.m === 'warte' && spiel.laeuft) { spiel.ende(); steuerung.aus(); blick.z = 0; }
    if (p?.m === 'raum' && spiel.laeuft && spiel.leitung === L) spiel.zurueck(p); else if (spiel.laeuft && p?.m !== 'voll' && p?.m !== 'alt') spiel.vomGastgeber(p);
    else if (p?.m === 'warte') { menue.laden(1); menue.raum({ code, link: link(code), spieler: p.s.map(name => ({ name, ich: name === einst.name })), gastgeber: false, welt: p.welt, modus: p.modus }); menue.zeige('raum'); if (p.welt !== da || laedt) nimmWelt(p.welt, true); }
    else if (p?.m === 'raum') { menue.laden(1); spiel.gast({ leitung: L, raum: p }); insSpiel(); }
    else if (p?.m === 'voll') raus('Der Raum ist voll.'); else if (p?.m === 'alt') raus('Ihr habt verschiedene Fassungen des Spiels. Ladet beide die Seite neu.');
  };
}

/* ---------- Bildschirm ---------- */
function bereit() {   // aus einem Tipp heraus: Ton, Vollbild, Querformat, Bildschirm wach halten
  klang.entsperre(); if (!matchMedia('(pointer: coarse)').matches) return; const d = document.documentElement;
  (d.requestFullscreen?.({ navigationUI: 'hide' }) || Promise.resolve()).then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); wachhalten();
}
const wachhalten = () => { navigator.wakeLock?.request('screen').then(w => (wach = w)).catch(() => {}); };
const verlasseVoll = () => { wach?.release?.().catch(() => {}); wach = null; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
function insSpiel() { menue.zeige('aus'); spiel.pause = false; steuerung.an(); }

/* Töne werden im Browser ausgerechnet. Vor der ersten Runde kurz darauf warten, damit es im Gefecht nicht ruckelt, höchstens drei Sekunden */
async function tonFertig() { menue.laden(null, 'Gleich geht es los …'); await Promise.race([Promise.resolve(klang.entsperre()).then(() => klang.vorbereite(F.karte.stimmung.klang)).catch(() => {}), new Promise(r => setTimeout(r, 3000))]); menue.laden(1); }

/* ---------- Schleife ---------- */
let vor = 0, sekunde = 0, bilder = 0;
function bild(jetzt) {
  requestAnimationFrame(bild); const roh = (jetzt - vor) / 1000; vor = jetzt; if (!(roh > 0)) return; const dt = Math.min(roh, .1);
  bilder++; if (jetzt - sekunde > 1000) { spiel.fps = Math.round(bilder * 1000 / (jetzt - sekunde)); bilder = 0; sekunde = jetzt; effekte.menge = buehne.stufe === 'niedrig' ? .5 : 1; }
  if (spiel.laeuft) spiel.bild(dt); else rundflug(dt);
  buehne.bild(dt, spiel.laeuft && spiel.lebt && !spiel.fertig ? spiel.waffen : null);
}
/* Hinter dem Menü: langsame Fahrt durch die Welt, Stützpunkte [x, y, z, blick, neig] aus der Karte, weich verbunden */
function rundflug(dt) {
  const p = F.karte?.flug; if (!p) return; blick.z += dt / 11; const n = p.length, i = Math.floor(blick.z) % n, t = blick.z % 1, g = j => p[(i + j + n) % n], k = buehne.kamera;
  const w = j => { const a = g(-1)[j], b = g(0)[j], c = g(1)[j], d = g(2)[j]; return ((-a + 3 * b - 3 * c + d) * t * t * t + (2 * a - 5 * b + 4 * c - d) * t * t + (c - a) * t + 2 * b) / 2; };
  k.position.set(w(0), w(1), w(2)); k.rotation.set(w(4), w(3), 0, 'YXZ'); buehne.sichtfeld(1);
}

async function los() {
  const code = sauberCode(location.hash), erste = weltVon(menue.o?.welt); menue.laden(0, erste.laden); buehne = new Buehne($('#leinwand'), einst); waffen = new WaffenAnsicht(buehne.kamera);
  const figuren = new Figuren(buehne.szene); effekte = new Effekte(buehne.szene, buehne.kamera); await waffen.lade(buehne.hol); await figuren.lade(buehne.hol, a => waffen.modell(a));
  if (!await nimmWelt(erste.id) && !await nimmWelt('hafen')) throw new Error('keine Welt');
  const { karte, welt } = F; figuren.boden = effekte.boden = (x, z, y) => spiel.welt.boden(x, z, y);
  spiel = new Spiel({ buehne, karte, welt, waffen, figuren, effekte, ziele: new Ziele(buehne.szene), klang, hud, steuerung, hilfe: new Zielhilfe(), einst }); spiel.neueWelt(karte, welt);
  spiel.beiPause = () => { if (menue.offen) return; spiel.pause = true; steuerung.aus(); menue.zeige('pause'); };
  waffen.sichtbar(false); klang.laut(einst.laut); Object.assign(F, { spiel, buehne, menue, merke, nimmWelt, probe: { eroeffne, tritt, starte, raumWahl, zumRaum, code: () => leitung?.code, gaeste: () => warteraum?.gaeste.size } });
  addEventListener('resize', () => buehne.groesse()); document.addEventListener('visibilitychange', () => { if (!document.hidden && spiel.laeuft) wachhalten(); if (document.hidden && spiel.laeuft && !spiel.leitung) spiel.beiPause(); });
  /* Verlässt der Gastgeber die Seite kurz, rechnet ein Wecker im Worker weiter, sonst stünde die Runde für alle */
  let zuletzt = 0; try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),40)'], { type: 'text/javascript' }))); w.onmessage = () => { const j = performance.now(); if (document.hidden && spiel.leitung && spiel.partie) { const dt = klemme((j - zuletzt) / 1000, 0, .1); spiel.zeit += dt; spiel.rechne(dt); } zuletzt = j; }; } catch { /* dann eben nicht */ }
  menue.laden(1); menue.zeige('start'); requestAnimationFrame(j => { vor = j; bild(j); }); F.fertig = true;
  if (code) { history.replaceState(null, '', location.pathname); menue.codeVorlegen ? menue.codeVorlegen(code) : tritt(code); }
}
los().catch(e => { console.error(e); menue.laden(1); menue.meldung('Das Laden ist gescheitert. Lade die Seite neu. (' + e.message + ')'); });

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
import { Hud } from './hud.js';
import { Menue } from './menue.js';
import { Spiel } from './spiel.js';
import { gastgeben, beitreten, sauberCode, eigenerServer } from './netz.js';

const $ = s => document.querySelector(s), einst = einstellungen(), F = globalThis.FH = { einst };
const menue = new Menue($('#menue'), {
  allein: o => { bereit(); raumZu(); spiel.gastgeber({ ...o, name: einst.name }); insSpiel(); },
  eroeffnen: o => eroeffne(o), beitreten: c => tritt(c), starten: () => { bereit(); starte(); },
  weiter: () => insSpiel(), verlassen: () => { spiel.ende(); raumZu(); steuerung.aus(); blick.z = 0; menue.zeige('start'); verlasseVoll(); },
  einstellung: () => { klang.laut(einst.laut); steuerung.neueEinstellungen(); buehne.guete(einst.grafik); buehne.groesse(); },
  anordnen: () => { menue.zeige('aus'); steuerung.bearbeite(() => menue.zeige(spiel.laeuft ? 'pause' : 'start')); },
});
const klang = new Klang(), steuerung = new Steuerung($('#steuerung'), einst), hud = new Hud($('#hud')), blick = { z: 0 };
let buehne, spiel, leitung = null, warteraum = null, wach = null;

/* ---------- Raum ---------- */
const raumZu = () => { leitung?.schliesse(); leitung = warteraum = null; };
let lan = null;   // läuft das Spiel über den Server im WLAN, zeigt der Link auf dessen Adresse statt auf localhost
const link = code => { const u = new URL(lan && /^(localhost|127\.)/.test(location.hostname) ? lan : location.href); u.search = ''; u.hash = code; return u.href; };
async function eroeffne(o) {
  bereit(); raumZu(); menue.laden(null, 'Raum wird aufgemacht …');
  try { leitung = await gastgeben(); lan = (await eigenerServer())?.lan?.[0] || null; } catch (e) { menue.laden(1); menue.meldung(e.message); return; }
  menue.laden(1); const L = leitung; warteraum = { o, gaeste: new Map() }; L.beiAus = t => { if (leitung === L && !spiel.laeuft) { raumZu(); menue.meldung(t); menue.zeige('start'); } };
  L.beiPaket = (von, p) => { if (p?.m === 'moin' && warteraum) { if (p.proto !== PROTO) { L.sende({ m: 'alt' }, { an: von, sicher: true }); return; } warteraum.gaeste.set(von, { name: String(p.name || 'Gast').slice(0, 14) }); zeigeRaum(); } };
  L.beiWeg = von => { if (warteraum?.gaeste.delete(von)) zeigeRaum(); }; L.beiDa = () => {}; zeigeRaum(); menue.zeige('raum');
}
function zeigeRaum() {
  if (!warteraum) return; const s = [{ name: einst.name, ich: true }, ...warteraum.gaeste.values()]; menue.raum({ code: leitung.code, link: link(leitung.code), spieler: s, gastgeber: true });
  leitung.sende({ m: 'warte', s: s.map(p => p.name) }, { sicher: true });
}
function starte() { const w = warteraum; if (!w) return; warteraum = null; spiel.gastgeber({ ...w.o, name: einst.name, leitung, gaeste: w.gaeste }); insSpiel(); }
async function tritt(code) {
  bereit(); raumZu(); menue.laden(null, `Raum ${code} wird gesucht …`);
  try { leitung = await beitreten(code); } catch (e) { menue.laden(1); menue.meldung(e.message); return; }
  const L = leitung, raus = t => { if (leitung !== L) return; spiel.ende(); raumZu(); steuerung.aus(); menue.laden(1); menue.zeige('start'); menue.meldung(t); };
  L.beiAus = raus; L.beiWeg = () => { if (spiel.laeuft) hud.hinweis('Verbindung unterbrochen …', true); }; L.beiDa = () => L.sende({ m: 'moin', name: einst.name, proto: PROTO }, { sicher: true });   // auch nach einer Unterbrechung
  L.beiPaket = (_, p) => {
    if (p?.m === 'raum' && spiel.laeuft && spiel.leitung === L) spiel.zurueck(p); else if (spiel.laeuft && p?.m !== 'voll' && p?.m !== 'alt') spiel.vomGastgeber(p);
    else if (p?.m === 'warte') { menue.laden(1); menue.raum({ code, link: link(code), spieler: p.s.map(name => ({ name, ich: name === einst.name })), gastgeber: false }); menue.zeige('raum'); }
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

/* ---------- Schleife ---------- */
let vor = 0, sekunde = 0, bilder = 0;
function bild(jetzt) {
  requestAnimationFrame(bild); const roh = (jetzt - vor) / 1000; vor = jetzt; if (!(roh > 0)) return; const dt = Math.min(roh, .1);
  bilder++; if (jetzt - sekunde > 1000) { spiel.fps = Math.round(bilder * 1000 / (jetzt - sekunde)); bilder = 0; sekunde = jetzt; }
  if (spiel.laeuft) spiel.bild(dt); else rundflug(dt);
  buehne.bild(dt, spiel.laeuft && spiel.lebt && !spiel.fertig ? spiel.waffen : null);
}
/* Hinter dem Menü: langsame Fahrt durch den Hof, der Sonne entgegen */
function rundflug(dt) { blick.z += dt; const t = blick.z * .05, k = buehne.kamera; k.position.set(Math.sin(t) * 9 + 3, 3.1 + Math.sin(t * .7) * .5, 7 + Math.cos(t * .8) * 2.5); k.rotation.set(.02, .32 + Math.sin(t * .6) * .3, 0, 'YXZ'); buehne.sichtfeld(1); }

async function los() {
  menue.laden(0, 'Der Hafen wird aufgebaut …');
  const karte = await (await fetch(new URL('../welt/karte.json?v=' + ($('meta[name=fassung]')?.content || ''), import.meta.url))).json(), welt = new Welt(karte); buehne = new Buehne($('#leinwand'), einst);
  await buehne.lade(karte, a => menue.laden(a * .8, 'Der Hafen wird aufgebaut …'));
  const waffen = new WaffenAnsicht(buehne.kamera), figuren = new Figuren(buehne.szene), effekte = new Effekte(buehne.szene, buehne.kamera);
  await waffen.lade(buehne.hol); menue.laden(.9, 'Roboter werden geölt …'); await figuren.lade(buehne.hol, a => waffen.modell(a)); buehne.funde(karte.fundorte, a => waffen.modell(a));
  spiel = new Spiel({ buehne, karte, welt, waffen, figuren, effekte, klang, hud, steuerung, hilfe: new Zielhilfe(), einst });
  spiel.beiPause = () => { if (menue.offen) return; spiel.pause = true; steuerung.aus(); menue.zeige('pause'); };
  waffen.sichtbar(false); klang.laut(einst.laut); Object.assign(F, { spiel, buehne, welt, menue, merke, probe: { eroeffne, tritt, starte, code: () => leitung?.code, gaeste: () => warteraum?.gaeste.size } });
  addEventListener('resize', () => buehne.groesse()); document.addEventListener('visibilitychange', () => { if (!document.hidden && spiel.laeuft) wachhalten(); if (document.hidden && spiel.laeuft && !spiel.leitung) spiel.beiPause(); });
  /* Verlässt der Gastgeber die Seite kurz, rechnet ein Wecker im Worker weiter, sonst stünde die Runde für alle */
  let zuletzt = 0; try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),40)'], { type: 'text/javascript' }))); w.onmessage = () => { const j = performance.now(); if (document.hidden && spiel.leitung && spiel.partie) { const dt = klemme((j - zuletzt) / 1000, 0, .1); spiel.zeit += dt; spiel.rechne(dt); } zuletzt = j; }; } catch { /* dann eben nicht */ }
  menue.laden(1); menue.zeige('start'); requestAnimationFrame(j => { vor = j; bild(j); }); F.fertig = true;
  const code = sauberCode(location.hash); if (code) { history.replaceState(null, '', location.pathname); menue.codeVorlegen ? menue.codeVorlegen(code) : tritt(code); }
}
los().catch(e => { console.error(e); menue.laden(1); menue.meldung('Das Laden ist gescheitert. Lade die Seite neu. (' + e.message + ')'); });

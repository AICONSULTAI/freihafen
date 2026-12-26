/* Startseite, Raum, Einstellungen, Pause, Ladebalken und Meldungen. Die Fläche ist eine Containertür, die beim Losspielen aufschwingt.
   laden(0…1, text) = Vorhang mit echtem Fortschritt, laden(null, text) = kurz warten, laden(1) = fertig. codeVorlegen(code) = Einladung aus einem Link. */
import { STANDARD, MODI, REGELN, STUFEN, MAX_SPIELER, FARBEN, einstellungen, merke } from './konfig.js';
import { WELTEN, weltVon } from './welten.js';
import { qrSvg } from './qr.js';
import { sauberCode } from './netz.js';
import { zeichen } from './hud.js';

const NAMEN = ['Hinnerk', 'Frauke', 'Onno', 'Geeske', 'Sönke', 'Levke', 'Enno', 'Okka', 'Wilko', 'Inken', 'Tede', 'Gesche', 'Eike', 'Tomke', 'Boje', 'Silke', 'Haye', 'Telse', 'Jelto', 'Meike'], MAX_NAME = 14;
const mach = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const bild = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const I = {
  rad: bild('M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM10.6 2.5h2.8l.5 2.7 1.9.8 2.3-1.6 2 2-1.6 2.3.8 1.9 2.7.5v2.8l-2.7.5-.8 1.9 1.6 2.3-2 2-2.3-1.6-1.9.8-.5 2.7h-2.8l-.5-2.7-1.9-.8-2.3 1.6-2-2 1.6-2.3-.8-1.9L2 13.9v-2.8l2.7-.5.8-1.9-1.6-2.3 2-2 2.3 1.6 1.9-.8z'),
  neu: bild('M19 5v5h-5M5 19v-5h5M18.2 10A7 7 0 0 0 6 8M5.8 14A7 7 0 0 0 18 16'), zurueck: bild('M14.5 5L7.5 12l7 7'), teilen: bild('M12 15V3.5m0 0L8 7.5m4-4l4 4M5 12v8h14v-8'), raus: bild('M14 4h5v16h-5M4 12h11m0 0l-4-4m4 4l-4 4'),
};
const los = p => { try { const x = localStorage.getItem('freihafen-partie'); return { ...p, ...JSON.parse(x || '{}') }; } catch { return p; } };
/* Was der Modus erlaubt. Gespeicherte Werte können alt, fremd oder kaputt sein: Unbekanntes wird zum Vorschlag des Modus, Unpassendes zum nächsten erlaubten Wert */
const ANZAHL = m => (REGELN[m].teams ? [2, 4, 6, 8] : m === 'royale' ? [4, 5, 6, 7, 8] : [2, 3, 4, 5, 6, 7, 8]).filter(z => z <= MAX_SPIELER), MINUTEN = m => (m === 'royale' ? [2, 3, 4, 5] : [3, 4, 5, 6, 8, 10, 15]);
const passend = (liste, v) => liste.find(w => w >= v) ?? liste.at(-1);
function saubere(o) {
  if (!MODI.includes(o.modus)) o.modus = 'jeder'; if (!Object.keys(STUFEN).includes(o.stufe)) o.stufe = 'normal'; o.welt = weltVon(o.welt).id; const v = REGELN[o.modus].vorschlag;
  o.anzahl = passend(ANZAHL(o.modus), Number.isFinite(o.anzahl) ? o.anzahl : v.anzahl); o.minuten = passend(MINUTEN(o.modus), Number.isFinite(o.minuten) ? o.minuten : v.minuten); return o;
}
const LIZENZ = { 'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/deed.de', 'CC0 1.0': 'https://creativecommons.org/publicdomain/zero/1.0/deed.de', 'OFL 1.1': 'https://openfontlicense.org' };
/* Fehlt das Bild, bleibt der Farbverlauf der Welt darunter stehen */
const weltbild = id => { const n = new Image(); n.alt = ''; n.decoding = 'async'; n.onerror = () => n.remove(); n.src = new URL(`../bilder/welt-${id}.webp`, import.meta.url).href; return n; };
const prozent = v => `${Math.round(v * 100)} %`;

/* ---------- Bedienteile: jedes kennt hol() und setz(v) und führt sich mit nach() selbst nach ---------- */
function wahl(name, werte, hol, setz) {
  return waehlbar(mach(`<div class="wahl" role="radiogroup" aria-label="${name}">${werte.map(w => `<button type="button" role="radio">${w[1]}</button>`).join('')}</div>`), werte.map(w => w[0]), hol, setz);
}
function waehlbar(n, werte, hol, setz) {
  const k = [...n.children]; n.nach = () => k.forEach((b, i) => { const an = hol() === werte[i]; b.setAttribute('aria-checked', an); b.tabIndex = an ? 0 : -1; });
  k.forEach((b, i) => { b.onclick = () => { setz(werte[i]); n.nach(); }; b.onkeydown = e => { const r = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (r) { e.preventDefault(); const z = k[(i + r + k.length) % k.length]; z.click(); z.focus(); } }; }); n.nach(); return n;
}
/* Alle Modi nebeneinander, jeder mit Zeichen und Namen in zwei Zeilen */
const ZEILEN = { jeder: 'Jeder gegen<br>jeden', flagge: 'Flaggen-<br>raub', leiter: 'Waffen-<br>wechsel' };
function modi(hol, setz) {
  return waehlbar(mach(`<div class="modi" role="radiogroup" aria-label="Modus">${MODI.map(m => `<button type="button" role="radio" data-modus="${m}" aria-label="${REGELN[m].name}">${zeichen(m)}<span>${ZEILEN[m] || REGELN[m].name.replace(' ', '<br>')}</span></button>`).join('')}</div>`), MODI, hol, setz);
}
function stufen(name, werte, text, hol, setz) {
  const n = mach(`<div class="stufen" role="group" aria-label="${name}"><button type="button" aria-label="${name}: weniger">−</button><output></output><button type="button" aria-label="${name}: mehr">+</button></div>`), [minus, o, plus] = n.children;
  const liste = () => (typeof werte === 'function' ? werte() : werte), stelle = () => { const l = liste(); let i = l.indexOf(hol()); if (i < 0) { i = l.findIndex(w => w >= hol()); if (i < 0) i = l.length - 1; setz(l[i]); } return i; };
  n.nach = () => { const i = stelle(), l = liste(); o.innerHTML = text(l[i]); minus.disabled = i < 1; plus.disabled = i > l.length - 2; };
  minus.onclick = () => { setz(liste()[stelle() - 1]); n.nach(); }; plus.onclick = () => { setz(liste()[stelle() + 1]); n.nach(); }; n.nach(); return n;
}
function schalter(name, hol, setz) {
  const n = mach(`<button type="button" class="schalter" role="switch" aria-label="${name}"><i></i></button>`);
  n.nach = () => n.setAttribute('aria-checked', !!hol()); n.onclick = async () => { await setz(!hol()); n.nach(); }; n.nach(); return n;
}
function regler(name, von, bis, schritt, text, hol, setz) {
  const n = mach(`<label class="regler"><input type="range" min="${von}" max="${bis}" step="${schritt}" aria-label="${name}"><output></output></label>`), [r, o] = n.children;
  const zeig = () => { o.textContent = text(hol()); r.style.setProperty('--p', (hol() - von) / (bis - von)); r.setAttribute('aria-valuetext', o.textContent); };
  n.nach = () => { r.value = hol(); zeig(); }; r.oninput = () => { setz(+r.value); zeig(); }; n.nach(); return n;
}

export class Menue {
  constructor(wurzel, rueckruf) {
    this.ruf = rueckruf; this.w = wurzel; this.einst = einstellungen(); this.o = saubere(los({})); this.seite = 'aus'; this.gast = null;
    if (!this.einst.name) merke({ name: NAMEN[Math.random() * NAMEN.length | 0] });
    wurzel.innerHTML = `<div class="tor" data-seite="aus" inert><div class="blech"></div><div class="holm"><i></i><b></b><i></i></div><div class="inhalt"></div></div>
<div class="vorhang" hidden><h1>Freihafen</h1><div class="stapel" role="progressbar" aria-label="Laden" aria-valuemin="0" aria-valuemax="100">${'<i></i>'.repeat(14)}</div><p></p></div>
<div class="welten" role="radiogroup" aria-label="Welt"></div>
<div class="warten" role="status" hidden><i></i><span></span></div><div class="meldungen" role="status" aria-live="polite"></div>`;
    [this.tor, this.vorhang, this.welten, this.warten, this.toast] = wurzel.children; this.inhalt = this.tor.querySelector('.inhalt'); this.s = {};
    this._start(); this._welten(); this._einladung(); this._raum(); this._einstellungen(); this._pause();
    for (const [k, n] of Object.entries(this.s)) { n.classList.add('seite', k); n.hidden = true; this.inhalt.append(n); }
    addEventListener('paste', e => { if (this.seite !== 'start' || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return; const c = sauberCode(e.clipboardData?.getData('text') || ''); if (c) this._verbinde(c); });
    addEventListener('keydown', e => { if (e.key === 'Escape' && this.offen) { if (this.seite === 'einstellungen') this.zeige(this.her); else if (this.seite === 'einladung') this.zeige('start'); } });
  }
  get offen() { return this.seite !== 'aus'; }

  zeige(seite) {
    if (seite === 'einstellungen' && this.seite !== 'einstellungen') this.her = this.seite;
    const war = this.seite; this.seite = seite; this.tor.dataset.seite = seite; this.tor.inert = seite === 'aus'; this.w.classList.toggle('offen', this.offen); if (document.activeElement && this.w.contains(document.activeElement)) document.activeElement.blur();
    this.welten.classList.toggle('da', seite === 'start'); this.welten.inert = seite !== 'start'; if (seite === 'start') this._weltbilder();
    if (seite === 'aus') return;   // die alte Seite bleibt stehen, bis die Tür auf ist
    for (const [k, n] of Object.entries(this.s)) n.hidden = k !== seite;
    if (seite === 'start') { this.r = null; this._leere(); } if (seite === 'pause') this._pauseNach(); this.s[seite].querySelectorAll('.modi, .wahl, .stufen, .schalter, .regler').forEach(n => n.nach()); this._name(); if (war === 'aus') this.inhalt.scrollTop = 0;
  }

  /* ---------- Startseite ---------- */
  _start() {
    const n = this.s.start = mach(`<section><header><h1>Freihafen</h1><div class="name"><label><span>Name</span><input data-name maxlength="${MAX_NAME}" autocomplete="off" autocorrect="off" autocapitalize="words" spellcheck="false" enterkeyhint="done"></label><button type="button" class="rund" data-tu="wuerfeln" aria-label="Anderer Name">${I.neu}</button></div><button type="button" class="rund" data-tu="einstellungen" aria-label="Einstellungen">${I.rad}</button></header>
<div class="modus"><p class="satz" aria-live="polite"></p></div><div class="partie"></div>
<div class="tasten"><button type="button" class="taste haupt" data-tu="allein">Allein spielen</button><button type="button" class="taste" data-tu="eroeffnen">Raum aufmachen</button></div>
<div class="beitritt"><div><h2>Beitreten</h2><p>Code vom Gastgeber</p></div><label class="ziffern"><input name="raumcode" inputmode="numeric" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="go" aria-label="Raumcode, vier Ziffern"><b></b><b></b><b></b><b></b></label></div></section>`);
    const o = this.o, k = n.querySelector('.partie'), setz = s => v => { if (o[s] === v) return; o[s] = v; this._merkeO(); }, feld = (titel, text) => `<small>${titel}</small><b>${text}</b>`, zeile = n.querySelector('.satz');
    const minuten = stufen('Dauer', () => MINUTEN(o.modus), v => feld(o.modus === 'royale' ? 'Zone zu nach' : 'Dauer', `${v} min`), () => o.minuten, setz('minuten')), figuren = stufen('Figuren', () => ANZAHL(o.modus), v => feld('Figuren', v), () => o.anzahl, setz('anzahl'));
    k.append(minuten, figuren, stufen('Stärke der Bots', Object.keys(STUFEN), v => feld('Bots', STUFEN[v].name), () => o.stufe, setz('stufe')));
    const wahl = modi(() => o.modus, m => this._modus(m)), nach = wahl.nach; wahl.nach = () => { nach(); zeile.textContent = REGELN[o.modus].satz; minuten.nach(); figuren.nach(); }; n.querySelector('.modus').prepend(wahl); wahl.nach();
    this._hoere(n); const e = this.ziffern = n.querySelector('.ziffern input'), felder = [...n.querySelectorAll('.ziffern b')];
    this._male = () => { felder.forEach((f, i) => { f.textContent = e.value[i] || ''; f.classList.toggle('hier', i === e.value.length); }); };
    e.oninput = () => { const c = sauberCode(e.value) || e.value.replace(/\D/g, '').slice(0, 4); e.value = c; this._male(); if (c.length === 4) this._verbinde(c); };
    e.onfocus = () => { e.setSelectionRange(9, 9); this._male(); };
  }
  /* Ein anderer Modus bringt seinen Vorschlag für Figuren und Dauer mit, danach ist beides frei */
  _modus(m) { if (m === this.o.modus) return false; Object.assign(this.o, { modus: m }, REGELN[m].vorschlag); this._merkeO(); return true; }
  _merkeO() { try { localStorage.setItem('freihafen-partie', JSON.stringify(this.o)); } catch { /* privat */ } }
  _leere() { this.ziffern.value = ''; this._male(); }
  _verbinde(c) { this.ziffern.value = c; this._male(); this.ziffern.blur(); this.r = { code: c }; this.ruf.beitreten(c); }

  /* ---------- Welten: ein Stapel Bilder am rechten Rand, unter dem rechten Daumen ---------- */
  _welten() {
    this.welten.append(...WELTEN.map(w => mach(`<button type="button" role="radio" data-welt="${w.id}" aria-label="${w.name}: ${w.unter}"><b>${w.name}</b><small>${w.unter}</small></button>`)));
    waehlbar(this.welten, WELTEN.map(w => w.id), () => this.o.welt, id => { if (id === this.o.welt) return; this.o.welt = id; this._merkeO(); this.ruf.welt?.(id); });
  }
  _weltbilder() { this.welten.nach(); for (const b of this.welten.children) if (!b.dataset.bild) { b.dataset.bild = 1; b.prepend(weltbild(b.dataset.welt)); } }

  /* ---------- Einladung: wer dem Link folgt, muss einmal tippen, sonst bleiben Ton und Vollbild aus ---------- */
  _einladung() {
    this.s.einladung = mach(`<section><header><h2>Einladung in Raum</h2></header><p class="code"></p>
<div class="name"><label><span>Name</span><input data-name maxlength="${MAX_NAME}" autocomplete="off" autocorrect="off" autocapitalize="words" spellcheck="false" enterkeyhint="done"></label><button type="button" class="rund" data-tu="wuerfeln" aria-label="Anderer Name">${I.neu}</button></div>
<div class="tasten"><button type="button" class="taste haupt" data-tu="annehmen">Beitreten</button><button type="button" class="taste" data-tu="start">Zur Startseite</button></div></section>`); this._hoere(this.s.einladung);
  }
  codeVorlegen(code) { this.vorlage = code; this.s.einladung.querySelector('.code').textContent = code; this.zeige('einladung'); }

  /* ---------- Raum ---------- */
  _raum() {
    const n = this.s.raum = mach(`<section><header><button type="button" class="leise" data-tu="verlassen">${I.zurueck}Raum verlassen</button><p class="ort"><i></i><b></b></p><button type="button" class="rund" data-tu="einstellungen" aria-label="Einstellungen">${I.rad}</button></header>
<div class="aushang"><p class="code"></p><button type="button" class="taste" data-tu="teilen">${I.teilen}<span>Link teilen</span></button><div class="qr"></div></div>
<div class="gilt"><i class="schild"></i><h2></h2><p class="satz" aria-live="polite"></p></div>
<div class="leute"><h2></h2><ol></ol><p class="spaeter"></p><button type="button" class="taste haupt" data-tu="starten">Los geht’s</button><p class="abwarten"><i></i>Der Gastgeber startet die Runde.</p></div></section>`); this.raumModi = modi(() => this.r?.modus ?? this.o.modus, m => { if (!this._modus(m)) return; const { modus, anzahl, minuten } = this.o; this.raum({ ...this.r, modus }); this.ruf.raumWahl?.({ modus, anzahl, minuten }); }); n.querySelector('.gilt').prepend(this.raumModi); this._hoere(n);
  }
  raum(r) {
    this.r = { ...this.r, ...r }; const n = this.s.raum, { code, link, spieler = [], gastgeber } = this.r; n.classList.toggle('gastgeber', !!gastgeber); n.querySelector('.code').textContent = code;
    const welt = r.welt || (gastgeber ? this.o.welt : this.r.welt), ort = n.querySelector('.ort'); ort.hidden = !welt; if (welt && this.ortVon !== welt) { const w = weltVon(this.ortVon = welt); ort.firstChild.dataset.welt = w.id; ort.firstChild.replaceChildren(weltbild(w.id)); ort.lastChild.textContent = w.name; }
    if (link && this.qrVon !== link) { this.qrVon = link; n.querySelector('.qr').innerHTML = qrSvg(link, { dunkel: '#071820', hell: '#f5e9d3', rand: 2 }); }
    /* Modus: der Gastgeber wählt, alle anderen sehen, was gilt */
    const o = this.o, m = MODI.includes(this.r.modus) ? this.r.modus : gastgeber ? o.modus : null, gilt = n.querySelector('.gilt'), war = this.giltVon; gilt.hidden = !m; this.giltVon = m;
    if (m) { this.r.modus = m; this.raumModi.nach(); if (war !== m) { gilt.querySelector('.schild').innerHTML = zeichen(m); gilt.querySelector('h2').textContent = REGELN[m].name; gilt.querySelector('.satz').textContent = REGELN[m].satz; if (war && !gastgeber && this.seite === 'raum') gilt.querySelector('.schild').animate([{ transform: 'scale(1.3)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' }); } }
    n.querySelector('.spaeter').textContent = gastgeber && o.modus === m ? `${spieler.length < o.anzahl ? `Bots füllen auf ${o.anzahl} auf. ` : ''}${m === 'royale' ? `Nach ${o.minuten}\u00a0Minuten ist die Zone zu.` : `Eine Runde dauert ${o.minuten}\u00a0Minuten.`}` : 'Wer den Code hat, kommt jederzeit dazu.';
    n.querySelector('.leute h2').textContent = spieler.length < 2 ? 'Noch allein hier' : `${spieler.length} von ${MAX_SPIELER} da`;
    n.querySelector('ol').replaceChildren(...spieler.map((p, i) => { const l = mach('<li><i></i><span></span></li>'); l.firstChild.style.background = p.farbe || FARBEN[i % FARBEN.length]; l.lastChild.textContent = p.name; if (p.ich) l.append(mach('<small>du</small>')); else if (p.bot) l.append(mach('<small>Bot</small>')); return l; }));
  }
  async _teile() {
    const url = this.r?.link || (() => { const u = new URL(location.href); u.search = ''; u.hash = this.r.code; return u.href; })();
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: 'Freihafen', text: `Spiel mit im Freihafen, Raum ${this.r.code}`, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(url); this.meldung('Link kopiert'); } catch { this.meldung(url); }
  }

  /* ---------- Pause ---------- */
  _pause() {
    this.s.pause = mach(`<section><header><h1>Pause</h1></header><div class="tasten"><button type="button" class="taste haupt" data-tu="weiter">Weiter</button><button type="button" class="taste" data-tu="einstellungen">${I.rad}Einstellungen</button></div>
<div class="nachruecken"><div><h2>Raum</h2><p class="code"></p></div><button type="button" class="taste" data-tu="teilen">${I.teilen}<span>Link teilen</span></button><p class="nach">Wer den Code hat, rückt jederzeit nach.</p><button type="button" class="taste raumhin" data-tu="zumRaum">Zurück in den Raum</button><p class="raumhin">Alle kommen mit, und du kannst den Modus wechseln.</p></div><button type="button" class="leise" data-tu="verlassen">${I.raus}<span></span></button></section>`); this._hoere(this.s.pause);
  }
  _pauseNach() { const n = this.s.pause, c = this.r?.code; n.querySelector('.nachruecken').hidden = !c; n.querySelector('.code').textContent = c || ''; n.querySelector('.leise span').textContent = !c ? 'Runde beenden' : this.r.gastgeber ? 'Raum schließen, für alle' : 'Raum verlassen'; n.classList.toggle('imRaum', !!c); const wirt = !!(c && this.r.gastgeber); n.classList.toggle('wirt', wirt); for (const k of n.querySelectorAll('.raumhin')) k.hidden = !wirt; }

  /* ---------- Einstellungen ---------- */
  _einstellungen() {
    const n = this.s.einstellungen = mach(`<section><header><button type="button" class="leise" data-tu="zurueck">${I.zurueck}Zurück</button><div class="reiter" role="tablist"></div></header><div class="blatt"></div></section>`);
    const E = this.einst, hol = k => () => E[k], setz = k => v => { merke({ [k]: v }); this.ruf.einstellung(k, v); }, zeile = (text, teil, hinweis) => { const z = mach('<div class="zeile"><span></span></div>'); z.firstChild.textContent = text; if (hinweis) z.firstChild.append(mach(`<small>${hinweis}</small>`)); z.append(teil); return z; };
    const W = (t, k, w) => zeile(t, wahl(t, w, hol(k), setz(k))), S = (t, k, h) => zeile(t, schalter(t, hol(k), setz(k)), h), R = (t, k, a, b, s, f = prozent) => zeile(t, regler(t, a, b, s, f, hol(k), setz(k)));
    const kreisel = zeile('Kreisel', schalter('Kreisel', hol('kreisel'), async v => { if (v) { try { if (await globalThis.DeviceMotionEvent?.requestPermission?.() === 'denied') throw 0; } catch { this.meldung('Der Browser gibt den Kreisel nicht frei. Erlaube „Bewegung“ für diese Seite.'); return; } } setz('kreisel')(v); tempo.classList.toggle('aus', !v); }), 'fein zielen durch Neigen'), tempo = R('Tempo Kreisel', 'kreiselTempo', .3, 2.5, .05); tempo.classList.toggle('aus', !E.kreisel);
    const taste = (t, tu) => { const b = mach(`<button type="button" class="taste klein">${t}</button>`); b.onclick = tu; return b; }, d = document.documentElement;
    const zurueck = taste('Zurücksetzen', () => { merke({ anordnung: STANDARD.anordnung, knopf: STANDARD.knopf, deckung: STANDARD.deckung }); this.ruf.einstellung('anordnung', null); this.s.einstellungen.querySelectorAll('.regler').forEach(r => r.nach()); this.meldung('Knöpfe liegen wieder am alten Platz.'); }), ordnen = zeile('Lage der Knöpfe', mach('<div class="paar"></div>')); ordnen.lastChild.append(taste('Anordnen', () => this.ruf.anordnen()), zurueck);
    const voll = d.requestFullscreen ? zeile('Vollbild', schalter('Vollbild', () => !!document.fullscreenElement, async v => { try { await (v ? d.requestFullscreen({ navigationUI: 'hide' }) : document.exitFullscreen()); } catch { this.meldung('Vollbild lässt der Browser hier nicht zu.'); } })) : navigator.standalone ? null : zeile('Vollbild', mach('<p class="rat">Teilen, dann „Zum Home-Bildschirm“</p>'));
    const blaetter = {
      Zielen: [W('Schießen', 'feuern', [['auto', 'automatisch'], ['knopf', 'per Knopf']]), W('Zielhilfe', 'hilfe', [[0, 'aus'], [1, 'leicht'], [2, 'normal'], [3, 'stark']]), R('Tempo Umsehen', 'tempo', .3, 2.5, .05), R('Tempo beim Zoomen', 'tempoZoom', .3, 1.5, .05),
        S('Beschleunigung', 'beschleunigung', 'schneller Wisch dreht weiter'), S('Zoom halten', 'zoomHalten', 'sonst antippen'), kreisel, tempo, S('Hoch und runter umkehren', 'umkehren')],
      Knöpfe: [W('Laufstick', 'stick', [['schwebend', 'schwebend'], ['fest', 'fest']]), S('Linkshänder', 'links', 'Stick rechts, Knöpfe links'), R('Größe', 'knopf', .7, 1.5, .05), R('Deckkraft', 'deckung', .2, 1, .05), ordnen, S('Vibration', 'vibration', navigator.vibrate ? '' : 'kann dieser Browser nicht'), ...(matchMedia('(pointer: fine)').matches ? [mach('<p class="tastatur"><b>Tastatur und Maus</b> W A S D laufen, Umschalt rennen, Leertaste springen, linke Maustaste schießen, rechte zielen, R nachladen, G Granate, Q oder Mausrad Waffe wechseln, Tab Rangliste, Esc Pause</p>')] : [])],
      'Bild und Ton': [R('Lautstärke', 'laut', 0, 1, .05), W('Grafik', 'grafik', [['auto', 'auto'], ['hoch', 'hoch'], ['mittel', 'mittel'], ['niedrig', 'niedrig']]), R('Sichtfeld', 'sichtfeld', 60, 95, 1, v => `${v}°`), S('Bilder pro Sekunde', 'fps', 'Zahl unter dem Radar'), ...(voll ? [voll] : [])],
      Mitwirkende: [this.mit = mach('<div class="mitwirkende"></div>')],
    };
    const reiter = n.querySelector('.reiter'), blatt = n.querySelector('.blatt'), waehle = t => { for (const b of reiter.children) b.setAttribute('aria-selected', b.textContent === t); blatt.replaceChildren(...blaetter[t]); blatt.scrollTop = 0; if (t === 'Mitwirkende') this._lizenzen(); };
    for (const t of Object.keys(blaetter)) { const b = mach(`<button type="button" role="tab">${t}</button>`); b.onclick = () => waehle(t); reiter.append(b); } waehle('Zielen'); this._hoere(n);
  }
  async _lizenzen() {
    if (this.mit.childElementCount) return; const fest = [{ titel: 'three.js', urheber: 'three.js authors', lizenz: 'MIT', url: 'https://threejs.org' }, { titel: 'PeerJS', urheber: 'Michelle Bu, Eric Zhang und andere', lizenz: 'MIT', url: 'https://peerjs.com' }, { titel: 'Saira Stencil One', urheber: 'Omnibus-Type', lizenz: 'OFL 1.1', url: 'https://github.com/Omnibus-Type/Saira' }, { titel: 'Sofia Sans', urheber: 'Lettersoup', lizenz: 'OFL 1.1', url: 'https://github.com/lettersoup/Sofia-Sans' }];
    const zeig = l => this.mit.replaceChildren(...l.map(x => { const z = mach('<p><a target="_blank" rel="noopener"></a> <span></span></p>'), a = z.firstChild; a.textContent = x.titel || x.datei; if (/^https?:/.test(x.url)) a.href = x.url; z.lastChild.append(`${x.urheber}, `); const l = LIZENZ[x.lizenz]; if (l) { const b = mach(`<a class="lizenz" target="_blank" rel="noopener" href="${l}"></a>`); b.textContent = x.lizenz; z.lastChild.append(b); } else z.lastChild.append(x.lizenz || ''); if (x.geaendert) z.lastChild.append(', bearbeitet'); return z; })); zeig(fest);
    try { const l = await (await fetch(new URL('../lizenzen.json', import.meta.url))).json(); if (Array.isArray(l)) zeig([...l, ...fest.filter(f => !l.some(x => x.titel?.toLowerCase().includes(f.titel.toLowerCase())))]); } catch { /* gibt es noch nicht */ }
  }

  /* ---------- Gemeinsames ---------- */
  _hoere(n) {
    n.addEventListener('click', e => { const b = e.target.closest('[data-tu]'); if (b) this._tu(b.dataset.tu); });
    for (const e of n.querySelectorAll('[data-name]')) { e.oninput = () => merke({ name: e.value.trim() || NAMEN[0] }); e.onblur = () => { if (!e.value.trim()) merke({ name: NAMEN[Math.random() * NAMEN.length | 0] }); this._name(); scrollTo(0, 0); }; e.onkeydown = t => { if (t.key === 'Enter') e.blur(); }; }
  }
  _name() { for (const e of this.w.querySelectorAll('[data-name]')) e.value = this.einst.name; }
  _tu(was) {
    const o = { ...this.o };
    switch (was) {
      case 'allein': this.r = null; this.ruf.allein(o); break;
      case 'eroeffnen': this.r = null; this.ruf.eroeffnen(o); break;
      case 'annehmen': this._verbinde(this.vorlage); break;
      case 'wuerfeln': { let x; do x = NAMEN[Math.random() * NAMEN.length | 0]; while (x === this.einst.name); merke({ name: x }); this._name(); break; }
      case 'zurueck': this.zeige(this.her || 'start'); break;
      case 'einstellungen': case 'start': this.zeige(was); break;
      case 'teilen': this._teile(); break;
      default: this.ruf[was]?.();   // starten, weiter, verlassen, zumRaum
    }
  }
  laden(teil, text = '') {
    const wartet = teil === null && !!text; this.warten.hidden = !wartet; this.tor.classList.toggle('wartet', wartet); if (wartet) { this.warten.lastChild.textContent = text; return; }
    const v = this.vorhang; if (teil === null || teil >= 1) { if (!v.hidden && !v.classList.contains('auf')) { v.classList.add('auf'); setTimeout(() => { v.hidden = true; v.classList.remove('auf'); }, 450); } return; }
    v.hidden = false; v.classList.remove('auf'); const st = v.children[1], n = st.children.length; [...st.children].forEach((c, i) => c.style.setProperty('--v', Math.max(0, Math.min(1, teil * n - i)).toFixed(2))); st.setAttribute('aria-valuenow', Math.round(teil * 100)); v.lastElementChild.textContent = text;
  }
  meldung(text) {
    if (this.seite === 'start') this._leere(); const n = mach('<p></p>'); n.textContent = text; this.toast.replaceChildren(n);
    n.animate([{ opacity: 0, transform: 'translateY(-12px)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'ease-out' }); setTimeout(() => n.animate([{ opacity: 1 }, { opacity: 0 }], 300).finished.then(() => n.remove(), () => n.remove()), 2600 + text.length * 45);
  }
}

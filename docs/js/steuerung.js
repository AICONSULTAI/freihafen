/* Bedienung: Daumen (schwebender Stick, Wischen, Knöpfe), Kreisel, Maus und Tastatur, Gamepad.
   Alle Lagen in CSS-Pixeln von einer Bildschirmecke aus, so liegen die Knöpfe auf jedem Handy gleich unter dem Daumen. */
import { WAFFEN, STANDARD, merke, klemme, mische } from './konfig.js';

const G = Math.PI / 180;
/* 120° auf einer halben Bildschirmbreite (422 px bei 844) */
const WISCHEN = 120 / 422 * G, HOCH = .85, MAUS = .0021;
const TOT = .12, VOLL = .86;                                  // Stick: tote Zone, ab hier volles Tempo
const SPRINT_AN = 1.22, SPRINT_AUS = 1.02, SCHLOSS = 1.52;    // in Stick-Radien über der Mitte
const WANDERN = .55, STICK_OBEN = .36;                        // so weit darf der Stick dem Daumen folgen (in Radien); höher als dieser Anteil des Schirms sitzt er nie
const PAD_TOT = .14, PAD_TEMPO = 185 * G;

/* e = Ecke (o/u + l/r), x/y = Mitte ab Ecke, g = Höhe, b = Breite, starr = wird für Linkshänder nicht gespiegelt,
   unter = nicht höher als so (darüber liegt das Radar), weg = so weit muss der Finger auf dem Knopf rutschen, bis er umsieht */
const LAGE = {
  stick: { e: 'ul', x: 114, y: 108, g: 116, name: 'Laufen' },
  feuer: { e: 'ur', x: 126, y: 112, g: 84, weg: 3, name: 'Feuer' },
  zoom: { e: 'ur', x: 157, y: 205, g: 62, weg: 5, name: 'Zielen' },
  springen: { e: 'ur', x: 47, y: 68, g: 62, weg: 9, name: 'Springen' },
  granate: { e: 'ur', x: 52, y: 166, g: 54, weg: 9, name: 'Granate' },
  nachladen: { e: 'ur', x: 176, y: 40, g: 50, weg: 9, name: 'Nachladen' },
  wechsel: { e: 'ur', x: 258, y: 47, g: 66, b: 96, name: 'Waffe wechseln' },
  feuer2: { e: 'ul', x: 60, y: 206, g: 60, weg: 5, unter: 126, name: 'Feuer links' },
  pause: { e: 'ol', x: 152, y: 30, g: 48, starr: true, name: 'Pause' },
  tabelle: { e: 'ol', x: 202, y: 30, g: 48, starr: true, name: 'Rangliste' },
};
const KNOEPFE = Object.keys(LAGE).filter(k => k !== 'stick');
const EINMAL = ['springen', 'nachladen', 'granate', 'wechsel', 'pause'];

const zeichen = (inhalt, kasten = '0 0 24 24') => `<svg viewBox="${kasten}" aria-hidden="true">${inhalt}</svg>`;
const PATRONE = zeichen('<g transform="rotate(42 12 12)" class="voll"><path d="M12 1.8c2.5 2.1 3.6 4.9 3.6 8.4v4.3H8.4v-4.3c0-3.5 1.1-6.3 3.6-8.4Z"/><path d="M8.4 16h7.2v4.4h.6v1.8H7.8v-1.8h.6z"/></g>');
const BILD = {
  feuer: PATRONE, feuer2: PATRONE,
  zoom: zeichen('<circle cx="12" cy="12" r="6.6"/><path d="M12 2.2v5.4M12 16.4v5.4M2.2 12h5.4M16.4 12h5.4"/><circle cx="12" cy="12" r="1.1" class="voll"/>'),
  springen: zeichen('<path d="m5.8 11.4 6.2-6.2 6.2 6.2M5.8 17.2 12 11l6.2 6.2"/><path d="M7 21h10"/>'),
  nachladen: zeichen('<path d="M19.6 13.4a7.8 7.8 0 1 1-2-6.7"/><path d="M18.4 2.8v4.4H14"/><path class="voll" d="M10.1 9.4h3.8v6.2h-3.8z"/>'),
  granate: zeichen('<path class="voll" d="M7.6 8.2h6c3.2 1.1 5.2 3.6 5.2 6.8 0 4.3-3.4 7.5-8.2 7.5S2.4 19.3 2.4 15c0-3.2 2-5.7 5.2-6.8ZM7.6 2.6h6v4h-6z"/><path d="M14.6 3.5h2.2c2.200.4 3.6 2.2 4 5.4"/><path d="M10.6 8.8v13M3 15.2h15" style="stroke:#14242f;stroke-width:1.5"/>'),
  pause: zeichen('<path d="M8.6 6v12M15.4 6v12"/>'),
  tabelle: zeichen('<path d="M4 19.4v-5.6h5.3v5.6M9.3 19.4V6h5.4v13.4M14.7 19.4v-8.6H20v8.6"/>'),
  schloss: zeichen('<path class="voll" d="M6 11h12v8.6H6z"/><path d="M8.6 11V8a3.4 3.4 0 0 1 6.8 0v3"/>'),
  sprint: zeichen('<path d="m6 13.4 6-6 6 6M6 19l6-6 6 6"/>'),
  tausch: zeichen('<path d="M4 8.6h14.4M14.6 4.6l4 4-4 4M20 15.6H5.6M9.4 11.6l-4 4 4 4"/>'),
};
/* Seitenansichten, Lauf nach rechts */
const UMRISS = {
  gewehr: 'M1.5 8.2 12 7.6l1.6-1.4h7.2l.9-2.6h8.6l.9 2.6h13.2v1.2h10.4V6.2h2.2v1.2h5v2h-5v.8h-2.2v-.8H44.4l-.8 2.4h-9.4l-.5 1.3 2.2 7.5-5 1.2-2.7-8.3h-3.4l-2.2 5.9h-5l1.9-6.4h-4.7L7.5 15.8H1.5Z',
  pistole: 'M17.5 5.4 45 5v-.9h2v.9h1v6H34.6l-1.5 3.6h-6.4L23.9 22h-8.2l2.9-9.8-2.3-1.6Z',
  schrot: 'M1.5 9.4 13 7.2l3-1.4h44V4.6h1.6v5.8H45.4v2.3H31.8v-2.3h-4.3l-1 2.6h-6.2l-1.2-1.8-3.3.4-6.5 4.6H1.5Z',
  praezision: 'M1 9.2 13 8l1.8-.9h4.4V5.8h-1.6V2.2h4.2l1 .9h9.4l1-.9h4.4v3.6h-1.7l-.7 1.3h3.2v1.1h19.8v-.6H63v2.7h-4.8v-.6H39.6l-1 1.6H30l.6 4.9h-4.8l-.7-4.6h-2.7l-1.9 4.9h-4.6l1.5-5.3h-3.2l-3.9 3.6H1Z',
};
const umriss = art => zeichen(`<path class="voll" d="${UMRISS[art] || UMRISS.gewehr}"/>`, '0 0 64 24');

const glatt = t => { t = klemme(t, 0, 1); return t * t * (3 - 2 * t); };
const baue = (klasse, inhalt = '', art = 'div') => { const e = document.createElement(art); e.className = klasse; e.innerHTML = inhalt; return e; };
const setze = (e, prop, wert) => { if (e[prop] !== wert) e[prop] = wert; };

export class Steuerung {
  constructor(wurzel, einst) {
    this.wurzel = wurzel; this.einst = einst;
    this.aktiv = false; this.bau = null; this.art = matchMedia('(pointer: coarse)').matches ? 'touch' : 'maus';
    this.finger = new Map(); this.tasten = new Set(); this.einmal = {}; this.kurz = {};
    this.b = this.n = 0; this.zoomAn = false; this.ort = {}; this.stand = {}; this.padAlt = []; this.padSchub = 0;
    this.stick = { x: 0, y: 0, r: 58, id: null, sprint: false, schloss: false, auto: false };
    this.baueAuf(); this.lausche(); this.neueEinstellungen(false);
  }

  /* ---------- Aufbau ---------- */
  baueAuf() {
    const el = this.el = baue('steuerung'); el.dataset.art = this.art;
    this.fuehler = el.appendChild(baue('st-fuehler'));
    this.ring = el.appendChild(baue('st-stick', `<div class="st-ring">${BILD.sprint}</div>`));
    this.riegel = el.appendChild(baue('st-riegel', BILD.schloss)); this.knauf = el.appendChild(baue('st-knauf', '<i></i>'));
    this.knopf = {};
    for (const k of KNOEPFE) {
      const e = this.knopf[k] = el.appendChild(baue(`st-knopf st-${k}`, `<div class="st-glas">${BILD[k] || ''}</div>`));
      e.setAttribute('role', 'button'); e.setAttribute('aria-label', LAGE[k].name);
    }
    this.knopf.nachladen.insertAdjacentHTML('beforeend', '<svg class="st-lauf" viewBox="0 0 50 50"><circle cx="25" cy="25" r="23.4" pathLength="100"/></svg>');
    this.knopf.granate.insertAdjacentHTML('beforeend', '<b class="st-zahl">1</b>');
    this.knopf.wechsel.firstChild.innerHTML = `<div class="st-w1"><span></span><b>30</b></div><div class="st-w2"><span></span>${BILD.tausch}</div><i class="st-fuell"></i>`;
    this.wurzel.append(el);
  }

  /* tipp: Aufruf kommt aus einem Tipp heraus, dann darf iOS nach dem Kreisel fragen */
  neueEinstellungen(tipp = true) {
    const e = this.einst;
    this.el.style.setProperty('--deckung', klemme(e.deckung ?? STANDARD.deckung, .15, 1));
    this.el.classList.toggle('st-links', !!e.links); this.miss(); this.kreiselRegeln(tipp);
  }

  /* Stimmt noch alles? Vergleicht Schirm und Feuerknopf mit dem, was zuletzt gelegt wurde, und legt sonst neu */
  pruefe() {
    const r = this.el.getBoundingClientRect(), S = this.schirm, o = this.ort.feuer; if (!S || !o || r.width !== S.w || r.height !== S.h || r.left !== S.l || r.top !== S.o) return this.miss();
    if (this.bau) return; const k = this.knopf.feuer.getBoundingClientRect(); if (Math.abs(k.left + k.width / 2 - r.left - o.x) > 1.5 || Math.abs(k.top + k.height / 2 - r.top - o.y) > 1.5) this.miss();
  }
  /* Vergrößerte oder von der Tastatur verschobene Seite zurücksetzen */
  gerade() {
    const v = globalThis.visualViewport, a = document.activeElement, tippt = a && /INPUT|TEXTAREA/.test(a.tagName) && a.type !== 'range'; if (tippt) { if (!this.aktiv) return; a.blur(); }
    if (scrollX || scrollY) scrollTo(0, 0); const D = document.scrollingElement; if (D && (D.scrollTop || D.scrollLeft)) D.scrollTop = D.scrollLeft = 0; if (document.body.scrollTop || document.body.scrollLeft) document.body.scrollTop = document.body.scrollLeft = 0;
    if (!v || v.scale < 1.01) return; const m = document.querySelector('meta[name=viewport]'), alt = m.content; if (this.richtet) return; this.richtet = true;   // ein geänderter Eintrag lässt den Browser neu ansetzen
    m.content = 'width=device-width,initial-scale=1,minimum-scale=1,maximum-scale=1.001'; setTimeout(() => { m.content = alt; this.richtet = false; }, 60);
  }

  /* Schirm ausmessen und alles an seinen Platz setzen */
  miss() {
    const r = this.el.getBoundingClientRect(), c = getComputedStyle(this.fuehler), p = s => parseFloat(c['padding' + s]) || 0;
    if (!r.width || (this.schirm && (r.width < 240 || r.height < 110))) return;   // Zwischenstand beim Drehen oder mit offener Tastatur
    this.schirm = { l: r.left, o: r.top, w: r.width, h: r.height, rl: p('Left'), rr: p('Right'), ro: p('Top'), ru: Math.min(p('Bottom'), 14) };
    this.mass = klemme(Math.min(Math.max(r.width, r.height) / 667, Math.min(r.width, r.height) / 375), .82, 1.25) * klemme(this.einst.knopf || 1, .6, 1.6);
    for (const k in LAGE) this.lege(k);
    const s = this.stick, o = this.ort.stick; s.r = o.h / 2; if (s.id === null) { s.x = o.x; s.y = o.y; } this.malStick(true);
  }
  lege(k) {
    const S = this.schirm, L = LAGE[k], a = { ...L, faktor: 1, ...this.einst.anordnung?.[k] }, f = L.starr ? Math.min(1, this.mass) : this.mass;
    const h = Math.max(48, L.g * f * a.faktor), b = L.b ? h * L.b / L.g : h, links = (a.e[1] === 'l') !== (!!this.einst.links && !L.starr);
    const x = klemme(links ? S.rl + a.x * f : S.w - S.rr - a.x * f, S.rl + b / 2 + 4, S.w - S.rr - b / 2 - 4);
    const y = klemme(a.e[0] === 'o' ? S.ro + a.y * f : S.h - S.ru - a.y * f, S.ro + h / 2 + (this.einst.anordnung?.[k] ? 4 : L.unter || 4), S.h - h / 2 - 8);
    this.ort[k] = { x, y, b, h };
    const e = k === 'stick' ? this.ring : this.knopf[k];
    e.style.width = b + 'px'; e.style.height = h + 'px'; e.style.fontSize = h + 'px'; e.style.transform = `translate(${x - b / 2}px,${y - h / 2}px)`;
    if (k === 'stick') { this.knauf.style.fontSize = this.riegel.style.fontSize = h + 'px'; }
  }
  /* Nächster Knopf unter dem Finger, mit etwas Rand. */
  trifft(x, y, namen = KNOEPFE, rand = 9) {
    let nah = rand, wer = null;
    for (const k of namen) {
      const o = this.ort[k], d = o.b > o.h ? Math.hypot(Math.max(0, Math.abs(x - o.x) - o.b / 2), Math.max(0, Math.abs(y - o.y) - o.h / 2)) : Math.hypot(x - o.x, y - o.y) - o.h / 2;
      if (d < nah) { nah = d; wer = k; }
    }
    return wer;
  }

  /* ---------- An und aus ---------- */
  an() {
    if (this.aktiv) return; this.aktiv = true; this.losAlle(); this.leere();
    this.el.classList.add('st-an'); this.miss(); this.spaeter(); this.kreiselRegeln();
    this.padAlt = this.pad()?.buttons.map(b => b.pressed) || [];
    if (this.art === 'maus') this.fange();
  }
  aus() {
    if (!this.aktiv) return; this.aktiv = false; this.losAlle(); this.leere(); this.stick.auto = this.zoomAn = false; this.malStick(true);
    this.el.classList.remove('st-an'); if (document.pointerLockElement === this.el) document.exitPointerLock();
  }
  leere() { this.einmal = {}; this.kurz = {}; this.b = this.n = 0; }
  /* App-Wechsel, Anruf, Drehen: kein Finger und keine Taste bleibt hängen */
  losAlle() {
    for (const f of this.finger.values()) if (f.k) this.knopf[f.k].classList.remove('druck');
    this.finger.clear(); this.tasten.clear(); this.maus = {};
    Object.assign(this.stick, { id: null, sprint: false, schloss: false }); if (this.ort.stick) { this.stick.x = this.ort.stick.x; this.stick.y = this.ort.stick.y; }
  }
  nimmArt(art) { if (this.art === art) return; this.art = this.el.dataset.art = art; if (art !== 'touch') { this.stick.auto = this.zoomAn = false; } }
  gedrueckt(k) { for (const f of this.finger.values()) if (f.k === k) return true; return false; }
  zoomt() { return !!this.maus.zoom || !!this.padZoom || (this.einst.zoomHalten ? this.gedrueckt('zoom') : this.zoomAn); }
  /* Mit Fernrohr ist jeder Winkel im Bild größer, das Tempo passt sich der Vergrößerung an. */
  zoomBremse() { const w = this.stand.waffen?.[this.stand.platz], v = WAFFEN[w]?.zoom || 1.35; return this.zoomt() ? (this.einst.tempoZoom ?? .75) / mische(1, v, .75) : 1; }
  tippe(was) { this.einmal[was] = true; if (was === 'nachladen' || was === 'wechsel') this.zoomAn = false; }
  ruettle(ms) { if (this.einst.vibration && navigator.vibrate && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate(ms); }

  /* ---------- Finger ---------- */
  lausche() {
    const el = this.el, nein = e => { if (this.aktiv || this.bau) e.preventDefault(); }, nie = e => { if (e.cancelable) e.preventDefault(); };
    // Zwei Finger dürfen die Seite nie vergrößern, auch nicht im Menü: am iPhone käme man im Spiel nicht mehr zurück
    for (const n of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(n, nie, { passive: false });
    document.addEventListener('touchmove', e => { if (e.touches.length > 1) nie(e); }, { passive: false });
    // iOS: hält Doppeltipp-Zoom, Lupe, Auswahl und Randwischen fern
    el.addEventListener('touchstart', nein, { passive: false }); el.addEventListener('touchmove', nein, { passive: false }); el.addEventListener('contextmenu', nein);
    for (const n of ['selectstart', 'dragstart']) document.addEventListener(n, nein, { passive: false });
    el.addEventListener('pointerdown', e => this.runter(e));
    addEventListener('pointermove', e => this.zieht(e)); addEventListener('pointerup', e => this.hoch(e)); addEventListener('pointercancel', e => this.hoch(e, true));
    // Falls ein System-Wisch das Loslassen verschluckt: kein Finger mehr auf dem Glas heißt alles los
    addEventListener('touchend', e => { if (!e.touches.length) for (const id of [...this.finger.keys()]) this.hoch({ pointerId: id }, true); if (this.kreiselOffen) this.kreiselRegeln(true); });
    const weg = () => { this.losAlle(); this.kurz = {}; };
    addEventListener('blur', weg); addEventListener('pagehide', weg); document.addEventListener('visibilitychange', () => { if (document.hidden) weg(); });
    new ResizeObserver(() => this.pruefe()).observe(el);
    // Drehen, Vollbild, Tastatur zu: manche Browser melden die neue Größe verspätet, darum mehrmals nachsehen
    const spaeter = () => { for (const ms of [0, 150, 500, 1200]) setTimeout(() => { this.gerade(); this.pruefe(); }, ms); };
    for (const n of ['orientationchange', 'pageshow', 'resize']) addEventListener(n, spaeter); document.addEventListener('fullscreenchange', spaeter); document.addEventListener('focusout', spaeter); this.spaeter = spaeter;
    this.lauscheMaus();
  }
  runter(e) {
    if (!this.bau && (e.pointerType === 'mouse' || !this.aktiv)) return;
    const S = this.schirm, x = e.clientX - S.l, y = e.clientY - S.o;
    if (this.bau) return this.bauRunter(e.pointerId, x, y);
    const sichtbar = this.art === 'touch'; this.nimmArt('touch');
    const f = { x, y, x0: x, y0: y, t: e.timeStamp, v: 0, lose: false, weg: 0, k: null, stick: false }, k = sichtbar ? this.trifft(x, y) : null, laufseite = (x < S.w / 2) !== !!this.einst.links;
    if (k) { f.k = k; f.weg = LAGE[k].weg ?? 1e9; this.finger.set(e.pointerId, f); this.druecke(k); }
    else if (laufseite) {
      const s = this.stick, fest = this.einst.stick === 'fest';
      if (s.id !== null || (fest && Math.hypot(x - this.ort.stick.x, y - this.ort.stick.y) > s.r * 1.7)) return;
      if (!fest && y < S.h * STICK_OBEN - s.r) return;   // oben links liegt das Radar
      f.stick = true; s.id = e.pointerId; s.auto = s.sprint = s.schloss = false; if (!fest) { s.x = s.x0 = x; s.y = s.y0 = Math.max(y, S.h * STICK_OBEN); }
      this.finger.set(e.pointerId, f); this.malStick();
    } else this.finger.set(e.pointerId, f);
  }
  druecke(k) {
    this.knopf[k].classList.add('druck'); this.ruettle(k === 'feuer' || k === 'feuer2' ? 7 : 11);
    if (k === 'feuer' || k === 'feuer2') this.kurz.feuer = true;
    else if (k === 'zoom') { if (this.einst.zoomHalten) this.kurz.zoom = true; else this.zoomAn = !this.zoomAn; }
    else if (EINMAL.includes(k) && k !== 'pause') this.tippe(k);
  }
  zieht(e) {
    if (this.bau) return this.bauZieht(e);
    if (e.pointerType === 'mouse') return;
    const f = this.finger.get(e.pointerId); if (!f) return;
    const S = this.schirm; if (f.stick) { f.x = e.clientX - S.l; f.y = e.clientY - S.o; return; }
    const alle = e.getCoalescedEvents?.(); for (const m of alle?.length ? alle : [e]) this.wische(f, m.clientX - S.l, m.clientY - S.o, m.timeStamp);
  }
  wische(f, x, y, t) {
    if (!f.lose && Math.hypot(x - f.x0, y - f.y0) < f.weg) return;
    let dx = x - f.x, dy = y - f.y; f.x = x; f.y = y; const d = Math.hypot(dx, dy), dt = klemme(t - f.t, 1, 60); f.t = t;
    if (!f.lose) { f.lose = true; if (d > 3) { dx *= 3 / d; dy *= 3 / d; } return this.drehe(dx, dy, 1); }   // Browser halten die ersten Pixel zurück und liefern sie auf einmal
    f.v += (d / dt * 1000 - f.v) * (1 - Math.exp(-dt / 35));
    this.drehe(dx, dy, this.einst.beschleunigung ? mische(.86, 1, klemme(f.v / 140, 0, 1)) + .55 * glatt((f.v - 420) / 1300) : 1);
  }
  drehe(dx, dy, schub) {
    const w = WISCHEN * (this.einst.tempo || 1) * this.zoomBremse() * schub;
    this.b -= dx * w; this.n -= dy * w * HOCH * (this.einst.umkehren ? -1 : 1);
  }
  hoch(e, abbruch = false) {
    if (this.bau) { this.bau.finger.delete(e.pointerId); if (!this.bau.finger.size) this.bau.tafel.classList.remove('st-blass'); return; }
    const f = this.finger.get(e.pointerId); if (!f) return; this.finger.delete(e.pointerId);
    if (f.stick) {
      const s = this.stick; s.auto = s.schloss && !abbruch; if (s.auto) this.ruettle(14);
      Object.assign(s, { id: null, sprint: false, schloss: false, x: this.ort.stick.x, y: this.ort.stick.y }); this.malStick();
    } else if (f.k) {
      if (!this.gedrueckt(f.k)) this.knopf[f.k].classList.remove('druck');
      if (f.k === 'pause' && !abbruch) this.tippe('pause');   // erst beim Loslassen, sonst trifft der Finger das Menü darunter
    }
  }

  /* Stick auswerten: [vor, seit] */
  laufe() {
    const s = this.stick, f = this.finger.get(s.id), fest = this.einst.stick === 'fest';
    if (!f?.stick) return s.auto ? [1, 0] : [0, 0];
    let dx = f.x - s.x, dy = f.y - s.y, d = Math.hypot(dx, dy); const auf = d ? -dy / d : 0;
    if (!fest) {   // wandert ein kleines Stück mit; nach oben bleibt Raum für Sprint und Schloss
      const leine = s.r * mische(1.04, 1.95, glatt((auf - .62) / .28));
      if (d > leine) {
        const z = 1 - leine / d; let wx = s.x + dx * z - s.x0, wy = s.y + dy * z - s.y0; const w = Math.hypot(wx, wy), max = s.r * WANDERN; if (w > max) { wx *= max / w; wy *= max / w; }
        s.x = s.x0 + wx; s.y = Math.max(s.y0 + wy, this.schirm.h * STICK_OBEN); dx = f.x - s.x; dy = f.y - s.y; d = Math.hypot(dx, dy);
      }
    }
    const S = this.schirm, rand = (platz, r) => (fest ? r : klemme(platz - 5, 24, r));   // am Schirmrand reicht ein kürzerer Weg
    const nx = dx / rand(dx < 0 ? s.x : S.w - s.x, s.r), ny = dy / rand(dy < 0 ? s.y : S.h - s.y, s.r), m = Math.hypot(nx, ny);
    const hoch = -dy / s.r;
    s.sprint = s.sprint ? hoch > SPRINT_AUS && auf > .6 : hoch > SPRINT_AN && auf > .77;
    s.schloss = hoch > SCHLOSS && Math.abs(dx) < s.r * .62;
    if (s.schloss && !s.warSchloss) this.ruettle(8); s.warSchloss = s.schloss;
    if (m < TOT) return [0, 0];
    const kraft = Math.min(1, (m - TOT) / (VOLL - TOT)), vor = -ny / m; let seit = nx / m;
    if (Math.abs(vor) > .8) seit = Math.sign(seit) * Math.max(0, Math.abs(seit) - .1) / .9;   // geradeaus bleibt geradeaus
    return [vor * kraft, seit * kraft];
  }
  malStick(neu = false) {
    const s = this.stick, f = this.finger.get(s.id), o = this.ort.stick; if (!o) return;
    let kx = 0, ky = s.auto ? -s.r * .8 : 0;
    if (f?.stick) { kx = f.x - s.x; ky = f.y - s.y; const d = Math.hypot(kx, ky), max = s.r * (ky < -Math.abs(kx) * 1.2 ? 1.72 : 1); if (d > max) { kx *= max / d; ky *= max / d; } }
    const hier = `${s.x | 0},${s.y | 0},${kx | 0},${ky | 0},${s.id !== null},${s.sprint},${s.schloss},${s.auto}`; if (!neu && hier === this.gemalt) return; this.gemalt = hier;
    this.ring.style.transform = `translate(${s.x - s.r}px,${s.y - s.r}px)`; this.knauf.style.transform = `translate(${s.x + kx}px,${s.y + ky}px)`;
    this.riegel.style.transform = `translate(${s.x}px,${s.y - s.r * 1.72}px)`;
    const c = this.el.classList; c.toggle('st-laeuft', s.id !== null); c.toggle('st-sprint', s.sprint || s.auto); c.toggle('st-hoch', s.id !== null && -ky > s.r * .72); c.toggle('st-schloss', s.schloss || s.auto); c.toggle('st-auto', s.auto);
  }

  /* ---------- Kreisel ---------- */
  kreiselRegeln(tipp = false) {
    const M = globalThis.DeviceMotionEvent; this.kreiselOffen = false;
    if (!M || !this.einst.kreisel) { if (this.dreht) removeEventListener('devicemotion', this.dreht); this.dreht = null; return; }
    if (this.dreht) return;
    if (M.requestPermission && !this.kreiselFrei) {   // iOS fragt nach, aber nur aus einem Tipp heraus. Sonst beim nächsten Tipp.
      if (!tipp) { this.kreiselOffen = true; return; }
      M.requestPermission().then(a => { this.kreiselFrei = a === 'granted'; if (this.kreiselFrei) this.kreiselRegeln(); }, () => { this.kreiselOffen = true; }); return;
    }
    let vorher = 0;
    this.dreht = e => {
      const r = e.rotationRate, dt = klemme((e.timeStamp - vorher) / 1000, 0, .05); vorher = e.timeStamp;
      if (!this.aktiv || !r || r.alpha === null || this.art !== 'touch') return;
      const w = (window.orientation ?? screen.orientation?.angle ?? 0) * G, c = Math.cos(w), s = Math.sin(w);   // Achsen des Geräts auf den gedrehten Schirm legen
      const ruhig = v => Math.sign(v) * Math.max(0, Math.abs(v) - .35), t = G * dt * (this.einst.kreiselTempo || 1) * (this.zoomt() ? this.zoomBremse() / (this.einst.tempoZoom || .75) : 1);
      this.b += ruhig(r.alpha * s + r.beta * c) * t; this.n += ruhig(r.alpha * c - r.beta * s) * t;
    };
    addEventListener('devicemotion', this.dreht);
  }

  /* ---------- Maus und Tastatur ---------- */
  fange() {
    const el = this.el; if (!el.requestPointerLock) { this.ohneFang = true; return; }
    const fehl = () => { this.ohneFang = true; };
    try { const p = el.requestPointerLock({ unadjustedMovement: true }); p?.catch(() => { try { el.requestPointerLock()?.catch?.(fehl); } catch { fehl(); } }); } catch { fehl(); }
  }
  lauscheMaus() {
    const el = this.el, gefangen = () => document.pointerLockElement === el; this.maus = {};
    document.addEventListener('pointerlockchange', () => {
      if (gefangen()) { this.ohneFang = false; this.warFang = true; return; }
      if (this.warFang && this.aktiv) { this.losAlle(); this.tippe('pause'); this.pauseUm = performance.now(); } this.warFang = false;   // Esc löst die Maus, ohne als Taste anzukommen
    });
    el.addEventListener('mousedown', e => {
      if (!this.aktiv) return; e.preventDefault(); this.nimmArt('maus');
      if (!gefangen()) { this.fange(); if (!this.ohneFang) return; }
      if (e.button === 0) this.maus.feuer = this.kurz.feuer = true; if (e.button === 2) this.maus.zoom = this.kurz.zoom = true;
    });
    addEventListener('mouseup', e => { if (e.button === 0) this.maus.feuer = false; if (e.button === 2) this.maus.zoom = false; });
    document.addEventListener('mousemove', e => {
      if (!this.aktiv || !(gefangen() || (this.ohneFang && this.art === 'maus'))) return;
      if (Math.abs(e.movementX) > 500 || Math.abs(e.movementY) > 500) return;   // Ausreißer mancher Treiber
      this.nimmArt('maus'); const w = MAUS * (this.einst.tempo || 1) * this.zoomBremse(); this.b -= e.movementX * w; this.n -= e.movementY * w * (this.einst.umkehren ? -1 : 1);
    });
    let rad = 0; el.addEventListener('wheel', e => { if (!this.aktiv) return; e.preventDefault(); if (e.timeStamp - rad > 220 && Math.abs(e.deltaY) > 2) { rad = e.timeStamp; this.tippe('wechsel'); } }, { passive: false });
    const TIPP = { Space: 'springen', KeyR: 'nachladen', KeyG: 'granate', KeyQ: 'wechsel' }, HALT = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Tab'];
    addEventListener('keydown', e => {
      if (!this.aktiv || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.metaKey) return;
      const c = e.code; if (TIPP[c] || HALT.includes(c) || c === 'Digit1' || c === 'Digit2') { e.preventDefault(); this.nimmArt('maus'); } else if (c !== 'Escape') return;
      if (e.repeat) return; this.tasten.add(c);
      if (TIPP[c]) this.tippe(TIPP[c]); else if (c.startsWith('Digit')) { if (this.stand.platz !== +c[5] - 1) this.tippe('wechsel'); }
      else if (c === 'Escape' && performance.now() - (this.pauseUm || 0) > 400) this.tippe('pause');
    });
    addEventListener('keyup', e => this.tasten.delete(e.code));
  }

  /* ---------- Gamepad, Standardbelegung ---------- */
  pad() { for (const p of navigator.getGamepads?.() || []) if (p?.connected && p.buttons.length > 9) return p; return null; }
  lesePad(dt) {
    const p = this.pad(); if (!p) { this.padZoom = false; return null; }
    const hebel = (x, y) => { const m = Math.hypot(x, y); if (m < PAD_TOT) return [0, 0, 0]; const k = Math.min(1, (m - PAD_TOT) / (.96 - PAD_TOT)); return [x / m * k, y / m * k, k]; };
    const [lx, ly, lm] = hebel(p.axes[0], p.axes[1]), [rx, ry, rm] = hebel(p.axes[2] || 0, p.axes[3] || 0), an = i => (p.buttons[i]?.value || 0) > .3 || !!p.buttons[i]?.pressed, jetzt = p.buttons.map((_, i) => an(i));
    if (lm || rm || jetzt.some(Boolean)) this.nimmArt('pad');
    const neu = i => jetzt[i] && !this.padAlt[i];
    for (const [i, was] of [[0, 'springen'], [2, 'nachladen'], [3, 'wechsel'], [5, 'granate'], [9, 'pause']]) if (neu(i)) this.tippe(was);
    if (neu(10)) this.padSprint = !this.padSprint; if (ly > -.5) this.padSprint = false;
    this.padAlt = jetzt; this.padZoom = jetzt[6];
    // Kennlinie: feine Mitte, voller Ausschlag; hält man ganz außen, dreht es nach kurzer Zeit schneller
    this.padSchub = rm > .97 && this.einst.beschleunigung ? Math.min(1, this.padSchub + dt / .4) : 0;
    const w = rm ? PAD_TEMPO * (.3 + .7 * rm * rm) * (1 + .5 * this.padSchub) * (this.einst.tempo || 1) * this.zoomBremse() * dt : 0;
    this.b -= rx * w; this.n -= ry * w * .62 * (this.einst.umkehren ? -1 : 1);
    return { vor: -ly, seit: lx, sprint: !!this.padSprint, feuer: jetzt[7], tabelle: jetzt[8] };
  }

  /* ---------- Je Bild ---------- */
  lese(dt = 1 / 60) {
    const p = this.lesePad(dt), t = c => this.tasten.has(c), s = this.stick;
    if ((this.nachsehen = (this.nachsehen || 0) + dt) > 1) { this.nachsehen = 0; this.gerade(); this.pruefe(); }   // einmal je Sekunde
    let [vor, seit] = this.laufe(); this.malStick();
    let tv = (t('KeyW') || t('ArrowUp')) - (t('KeyS') || t('ArrowDown')), ts = (t('KeyD') || t('ArrowRight')) - (t('KeyA') || t('ArrowLeft')); if (tv && ts) { tv *= Math.SQRT1_2; ts *= Math.SQRT1_2; }
    vor += tv + (p?.vor || 0); seit += ts + (p?.seit || 0); const m = Math.hypot(vor, seit); if (m > 1) { vor /= m; seit /= m; }
    const feuer = !!(this.kurz.feuer || this.maus.feuer || this.gedrueckt('feuer') || this.gedrueckt('feuer2') || p?.feuer), zoom = this.zoomt() || !!this.kurz.zoom;
    const sprint = !feuer && !zoom && vor > .3 && !!(s.sprint || s.auto || t('ShiftLeft') || t('ShiftRight') || p?.sprint), an = this.knopf.zoom.classList;
    if (an.contains('st-gesetzt') !== zoom) an.toggle('st-gesetzt', zoom);
    const a = { vor, seit, sprint, dBlick: this.b, dNeig: this.n, feuer, zoom, tabelle: t('Tab') || this.gedrueckt('tabelle') || !!p?.tabelle, art: this.art };
    for (const k of EINMAL) a[k] = !!this.einmal[k];
    this.leere(); return a;
  }

  /* Knopfbilder nachführen; laedt: false | true | Fortschritt 0 … 1 */
  zeige(neu) {
    const alt = this.stand, K = this.knopf; this.stand = { ...alt, ...neu }; const { waffen = ['gewehr', 'pistole'], platz = 0, granaten = 0, laedt = false, munition = 0, magazin = 1 } = this.stand;
    if (alt.platz !== platz || alt.waffen?.[0] !== waffen[0] || alt.waffen?.[1] !== waffen[1]) {
      const [a, b] = [K.wechsel.querySelector('.st-w1 span'), K.wechsel.querySelector('.st-w2 span')], zweite = waffen[1 - platz];
      a.innerHTML = umriss(waffen[platz]); b.innerHTML = zweite ? umriss(zweite) : ''; if (alt.waffen) { K.wechsel.classList.remove('st-neu'); void K.wechsel.offsetWidth; K.wechsel.classList.add('st-neu'); }
    }
    if (alt.munition !== munition || alt.magazin !== magazin) {
      setze(K.wechsel.querySelector('.st-w1 b'), 'textContent', String(munition)); K.wechsel.querySelector('.st-fuell').style.transform = `scaleX(${klemme(munition / magazin, 0, 1)})`;
      const knapp = munition <= magazin * .25; K.nachladen.classList.toggle('st-knapp', knapp); K.wechsel.classList.toggle('st-knapp', knapp); K.nachladen.classList.toggle('st-matt', munition >= magazin);
    }
    if (alt.granaten !== granaten) { setze(K.granate.querySelector('.st-zahl'), 'textContent', String(granaten)); K.granate.classList.toggle('st-matt', !granaten); }
    if (alt.laedt !== laedt) {
      const an = laedt !== false && laedt !== null, c = K.nachladen.classList; if (an && !(alt.laedt !== false && alt.laedt != null)) this.zoomAn = false;
      c.toggle('st-laedt', an); c.toggle('st-kreist', laedt === true); if (typeof laedt === 'number') K.nachladen.querySelector('circle').style.strokeDashoffset = 100 - 100 * klemme(laedt, 0, 1);
    }
  }

  /* ---------- Knöpfe anordnen ---------- */
  bearbeite(fertig) {
    if (this.bau) return; this.losAlle(); this.stick.auto = this.zoomAn = false; this.el.classList.add('st-bau');
    const T = baue('st-tafel', `<p><b>Knöpfe anordnen</b><span></span></p><label><i>Größe</i><input type="range" min="60" max="170" step="5" aria-label="Größe"><output></output></label><div><button type="button">Zurücksetzen</button><button type="button" class="st-ja">Fertig</button></div>`);
    this.wurzel.append(T); const [regler, zahl, satz] = ['input', 'output', 'span'].map(q => T.querySelector(q)), [zurueck, ja] = T.querySelectorAll('button');
    const bau = this.bau = { finger: new Map(), wahl: null, tafel: T };
    const passe = () => {
      const k = bau.wahl, f = this.einst.anordnung?.[k]?.faktor ?? 1; satz.textContent = k ? LAGE[k].name : 'Ziehen verschiebt, Antippen wählt aus.';
      regler.disabled = !k; regler.value = f * 100; zahl.textContent = k ? Math.round(f * 100) + ' %' : '';
      for (const n in LAGE) (n === 'stick' ? this.ring : this.knopf[n]).classList.toggle('st-wahl', n === k); this.zeigeEnge();
    };
    bau.waehle = k => { bau.wahl = k; passe(); };
    regler.oninput = () => { if (bau.wahl) { this.merkeLage(bau.wahl, { faktor: regler.value / 100 }); passe(); } };
    zurueck.onclick = () => { this.einst.anordnung = null; merke({ anordnung: null }); this.miss(); bau.waehle(null); };
    ja.onclick = () => { this.bau = null; T.remove(); this.el.classList.remove('st-bau'); for (const e of this.el.querySelectorAll('.st-wahl,.st-eng')) e.classList.remove('st-wahl', 'st-eng'); merke({ anordnung: this.einst.anordnung }); this.miss(); fertig?.(); };
    let griff = null; const kopf = T.firstChild;   // die Tafel lässt sich am Titel beiseite schieben
    kopf.onpointerdown = e => { const r = T.getBoundingClientRect(); griff = [r.left + r.width / 2 - e.clientX, r.top + r.height / 2 - e.clientY]; kopf.setPointerCapture(e.pointerId); };
    kopf.onpointermove = e => { if (griff) { T.style.left = klemme(e.clientX + griff[0], 90, innerWidth - 90) + 'px'; T.style.top = klemme(e.clientY + griff[1], 60, innerHeight - 40) + 'px'; } };
    kopf.onpointerup = kopf.onpointercancel = () => { griff = null; };
    this.miss(); passe();
  }
  bauRunter(id, x, y) { const k = this.trifft(x, y, Object.keys(LAGE), 14); this.bau.waehle(k); if (k) { this.bau.finger.set(id, { k, dx: this.ort[k].x - x, dy: this.ort[k].y - y }); this.bau.tafel.classList.add('st-blass'); } }
  bauZieht(e) {
    const f = this.bau.finger.get(e.pointerId), S = this.schirm; if (!f) return;
    const x = klemme(e.clientX - S.l + f.dx, S.rl, S.w - S.rr), y = klemme(e.clientY - S.o + f.dy, S.ro, S.h - S.ru), m = LAGE[f.k].starr ? Math.min(1, this.mass) : this.mass, links = x < S.w / 2, oben = y < S.h / 2;
    const gespiegelt = !!this.einst.links && !LAGE[f.k].starr;   // gemerkt wird immer die Lage für Rechtshänder
    this.merkeLage(f.k, { e: (oben ? 'o' : 'u') + (links !== gespiegelt ? 'l' : 'r'), x: (links ? x - S.rl : S.w - S.rr - x) / m, y: (oben ? y - S.ro : S.h - S.ru - y) / m }); this.zeigeEnge();
  }
  merkeLage(k, neu) {
    const { e, x, y } = LAGE[k], a = this.einst.anordnung || {}; this.einst.anordnung = { ...a, [k]: { e, x, y, faktor: 1, ...a[k], ...neu } };
    this.lege(k); if (k === 'stick') { const o = this.ort.stick; Object.assign(this.stick, { x: o.x, y: o.y, r: o.h / 2 }); this.malStick(true); }
  }
  /* Knöpfe, die sich berühren, rot umranden */
  zeigeEnge() {
    const eng = new Set(), O = this.ort;
    KNOEPFE.forEach((a, i) => KNOEPFE.slice(i + 1).forEach(b => { const p = O[a], q = O[b]; if (Math.hypot(Math.max(0, Math.abs(p.x - q.x) - (p.b - p.h + q.b - q.h) / 2), p.y - q.y) < (p.h + q.h) / 2 - 1) { eng.add(a); eng.add(b); } }));
    for (const k of KNOEPFE) this.knopf[k].classList.toggle('st-eng', eng.has(k));
  }
}

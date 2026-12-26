/* Anzeige im Spiel. Das DOM wird nur angefasst, wenn sich ein Wert ändert.
   bild({leben, panzer, schutz, munition, magazin, reserve, waffe, laedt 0…1, granaten, zoom 0…1, streuung rad, visier, lebt, rest s, modus,
         punkte (eigene oder die des eigenen Teams), fuehrung (bester anderer oder anderes Team), ziel, team 0|1, radar:{x,z,blick,punkte}, ping, fps})
   schaden(w): w in Radiant, 0 = von vorn, positiv = von links (wie blick). */
import { WAFFEN, TEAMFARBEN, TEAMNAMEN, LEBEN, einstellungen, klemme, mische } from './konfig.js';

const BILD = {   // Schattenrisse, Mündung rechts
  gewehr: 'M1 5h10l2-2h9l1 2h9v1h12v3H32v1h-6l-1 5h-4l1-5h-4l-2 5h-4l2-5h-4l-5 3H1z', pistole: 'M13 4h21v5H24l-1 2h-3l-2 5h-6l3-7h-2z',
  schrot: 'M1 6l10-2h33v2H34v2h9v2H20l-3 1-7-1-5 4H1z', praezision: 'M1 7l9-2h3V3h-1V1h12v2h-1v2h7v1h17v2H30v2h-8l-1 4h-3l1-4h-5l-5 3H1z',
  granate: 'M20 2h6v2h4l4 5-2 1-3-3h-1a6 6 0 1 1-8 0V4z',
};
export const waffenbild = art => `<svg class="wbild" viewBox="0 0 48 16" aria-hidden="true"><path d="${BILD[art] || BILD.granate}"/></svg>`;
const KOPF = '<svg class="kopf" viewBox="0 0 12 13" role="img" aria-label="Kopftreffer"><path fill-rule="evenodd" d="M5.4 0h1.2v2H11v9H8v2H4v-2H1V2h4.4zM3 5v2.4h2V5zm4 0v2.4h2V5z"/></svg>';
const PAPIER = '#f5e9d3', bogen = '<svg viewBox="-100 -100 200 200"><path d="M-40-72Q0-96 40-72Q0-84-40-72Z"/></svg>';
const uhr = s => { s = Math.max(0, Math.ceil(s)); return `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`; };
const neu = (art, klasse, text) => { const n = document.createElement(art); if (klasse) n.className = klasse; if (text !== undefined) n.textContent = text; return n; };

export class Hud {
  constructor(wurzel) {
    this.wurzel = wurzel; wurzel.hidden = true; wurzel.innerHTML = `
<div class="h-rand" data-e="rand"></div>
<div class="h-rohr" data-e="rohr"><svg viewBox="-200 -200 400 400"><path d="M-200 0H-14M14 0H200M0-200V-14M0 14V200"/><path class="fein" d="M-60-5V5M-90-5V5M-120-8V8M-30-5V5M30-5V5M60-5V5M90-5V5M120-8V8M-5 30H5M-5 60H5M-5 90H5M-8 120H8"/><circle r="1.6"/></svg></div>
<div class="h-mitte"><div class="h-kreuz" data-e="kreuz"><i></i><i></i><i></i><i></i><b></b><u data-e="ring"></u></div>
<svg class="h-treffer" data-e="treffer" viewBox="-20 -20 40 40"><path d="M-15-15L-6-6M15-15L6-6M-15 15L-6 6M15 15L6 6"/></svg></div>
<div class="h-boegen" data-e="boegen">${bogen.repeat(4)}</div>
<div class="h-radar"><canvas data-e="radar"></canvas><p class="h-netz" data-e="netz"></p></div>
<div class="h-stand" data-e="stand"><span class="mein"><b data-e="punkte">0</b><small data-e="wir">du</small></span><time data-e="uhr"></time><span class="ihr"><b data-e="fuehrung">0</b><small data-e="die">Bester</small></span></div>
<ol class="h-liste" data-e="liste"></ol>
<div class="h-unten" data-e="unten"><div class="h-leben" data-e="lebenfeld"><span class="h-panzer" data-e="panzer"><i></i><i></i><i></i><i></i><i></i></span><b data-e="leben">100</b><span class="h-balken"><i data-e="balken"></i></span></div>
<div class="h-munition" data-e="munfeld"><small data-e="waffe"></small><span><b data-e="munition">30</b><em data-e="reserve"></em></span><span class="h-balken"><i data-e="lader"></i></span></div></div>
<div class="h-hinweise" data-e="hinweise"></div>
<div class="h-tot" data-e="tot" hidden></div>
<div class="h-rang" data-e="rang" hidden></div>`;
    this.e = {}; for (const n of wurzel.querySelectorAll('[data-e]')) this.e[n.dataset.e] = n;
    this.tafel = () => { const c = wurzel.classList, rang = !this.e.rang.hidden; c.toggle('tafel', rang || !this.e.tot.hidden); c.toggle('rangan', rang); c.toggle('schluss', rang && this.e.rang.classList.contains('ende')); };
    this.alt = {}; this.d = {}; this.lage = []; this.nrBogen = 0; this.radarZeit = 0; this.stift = this.e.radar.getContext('2d'); this.grund = null;
    this.masse = () => { this.h = innerHeight; this.alt.radar = ''; const r = this.e.radar, g = Math.round(r.clientWidth * Math.min(2, devicePixelRatio || 1)); if (g && r.width !== g) r.width = r.height = g; this._platz(); };
    addEventListener('resize', this.masse);
  }
  /* Leben und Munition stehen in der Lücke zwischen Stick und Knöpfen, wo immer die Person sie hingelegt hat */
  _platz(nach) {
    const st = document.querySelector('.steuerung'), e = einstellungen(), n = this.e.unten, b = innerWidth; let l = 0, r = b; this.lage = [e.knopf, e.links, e.anordnung, st?.dataset.art];
    if (st?.dataset.art === 'touch') for (const k of st.querySelectorAll('.st-knopf, .st-stick')) { const q = k.getBoundingClientRect(); if (!q.width || q.bottom < this.h - 72) continue; if (q.left + q.right < b) l = Math.max(l, q.right); else r = Math.min(r, q.left); }
    const mun = this.e.munfeld.offsetWidth > 0, eng = r - l < (mun ? 145 : 90), frei = l || r < b;   // am Handy steht die Munition auf dem Waffenknopf n.style.left = frei && !eng ? `${l + 8}px` : ''; n.style.right = frei && !eng ? `${b - r + 8}px` : ''; n.classList.toggle('schmal', mun && r - l < 215); this.wurzel.classList.toggle('oben', eng);
    clearTimeout(this.nochmal); if (!nach) this.nochmal = setTimeout(() => this._platz(true), 300);   // der Stick gleitet erst an seinen Ort
  }
  _neu(k, v) { if (this.alt[k] === v) return false; this.alt[k] = v; return true; }
  _text(k, v) { if (this._neu(k, v)) this.e[k].textContent = v; }
  _stil(k, name, v) { if (this._neu(k + name, v)) this.e[k].style.setProperty(name, v); }
  _an(k, klasse, an) { if (this._neu(k + klasse, an)) this.e[k].classList.toggle(klasse, an); }

  zeige(an) {
    this.wurzel.hidden = !an; this.masse();
    if (an && !this.grund) fetch(new URL('../welt/karte.json', import.meta.url)).then(r => r.json()).then(k => this.karte(k)).catch(() => { /* dann ohne Container im Radar */ });
    if (!an) return; this.e.liste.replaceChildren(); this.e.hinweise.replaceChildren();
  }
  bild(teil) {
    const e = einstellungen(), g = this.lage; if (g[0] !== e.knopf || g[1] !== e.links || g[2] !== e.anordnung) this._platz();
    const d = Object.assign(this.d, teil), W = WAFFEN[d.waffe] || WAFFEN.gewehr, lebt = d.lebt ?? d.leben > 0, zoom = d.zoom || 0;
    /* Fadenkreuz: Öffnung = Streukegel in Pixeln */
    const f = this.h / 2 / Math.tan(e.sichtfeld * Math.PI / 360), auf = Math.round(f * mische(1, W.zoom, zoom) * Math.tan(d.streuung || 0) * 2) / 2, rohr = d.waffe === 'praezision' && zoom > .55 && lebt;
    if (this._neu('art', d.waffe)) { this.e.kreuz.dataset.art = d.waffe; this.e.waffe.innerHTML = `${waffenbild(d.waffe)}${W.name}`; }
    this._stil('kreuz', '--auf', `${Math.max(2, Math.min(auf, 90))}px`); this._an('kreuz', 'visier', !!d.visier); this._an('kreuz', 'weg', rohr || !lebt); this._an('rohr', 'an', rohr); this._an('rohr', 'visier', !!d.visier);
    /* Leben und Panzer */
    const leben = Math.max(0, Math.ceil(d.leben || 0)), panzer = Math.ceil((d.panzer || 0) / LEBEN.panzer * 5);
    this._text('leben', leben); this._stil('balken', '--v', (leben / LEBEN.max).toFixed(2)); this._an('lebenfeld', 'knapp', leben <= 35); this._an('lebenfeld', 'schutz', !!d.schutz);
    if (this._neu('panzer', panzer)) [...this.e.panzer.children].forEach((n, i) => n.classList.toggle('an', i < panzer));
    this._stil('rand', '--v', lebt && leben < 45 ? (1 - leben / 45).toFixed(2) : '0'); this._an('rand', 'puls', lebt && leben <= 25);
    /* Munition */
    this._text('munition', d.munition ?? ''); this._text('reserve', Number.isFinite(d.reserve) ? `/${d.reserve}` : `/${d.magazin ?? W.magazin}`);
    this._an('munfeld', 'knapp', d.munition <= (d.magazin || W.magazin) * .25); this._an('munfeld', 'leer', !d.munition); this._an('munfeld', 'laedt', d.laedt > 0); this._stil('lader', '--v', (d.laedt > 0 ? klemme(d.laedt, 0, 1) : (d.munition || 0) / (d.magazin || W.magazin)).toFixed(2));
    /* Uhr und Stand */
    const zeit = uhr(d.rest || 0); if (this._neu('uhr', zeit)) this.e.uhr.replaceChildren(...[...zeit].map(z => neu(z === ':' ? 'i' : 'span', '', z)));
    this._an('stand', 'eilig', d.rest <= 30); this._text('punkte', d.punkte ?? 0); this._text('fuehrung', d.fuehrung?.punkte ?? d.fuehrung ?? 0); this._an('stand', 'vorn', (d.punkte ?? 0) > (d.fuehrung?.punkte ?? d.fuehrung ?? 0));
    if (this._neu('modus', `${d.modus}${d.team}${d.ziel}`)) {
      const teams = d.modus === 'teams', t = d.team === 1 ? 1 : 0; this.e.wir.textContent = teams ? TEAMNAMEN[t] : 'du'; this.e.die.textContent = teams ? TEAMNAMEN[1 - t] : 'Bester';
      this.e.stand.style.setProperty('--wir', teams ? TEAMFARBEN[t] : 'transparent'); this.e.stand.style.setProperty('--die', teams ? TEAMFARBEN[1 - t] : 'transparent'); this.e.stand.dataset.ziel = d.ziel ? `bis ${d.ziel}` : '';
    }
    this._text('netz', [d.ping ? `${Math.round(d.ping)} ms` : '', d.fps ? `${d.fps} Bilder/s` : ''].filter(Boolean).join(' · '));
    if (d.radar) this._radar(d.radar);
  }

  /* ---------- Radar: Container aus karte.json, einmal gemalt und dann nur noch gedreht ---------- */
  karte(k) {
    const g = k.grenzen, m = 5, c = neu('canvas'), s = c.getContext('2d'); c.width = (g.x[1] - g.x[0] + 4) * m; c.height = (g.z[1] - g.z[0] + 4) * m; s.scale(m, m); s.translate(2 - g.x[0], 2 - g.z[0]);
    for (const b of [...k.koerper].sort((p, q) => p.y + p.h - q.y - q.h)) {
      if (['unsichtbar', 'dach', 'oberlicht', 'bordstein'].includes(b.art) || b.y > 3) continue;
      s.save(); s.translate(b.x, b.z); s.rotate(-(b.dreh || 0)); s.fillStyle = b.form === 'rampe' || b.art === 'steg' ? 'rgba(245,233,211,.26)' : b.y + b.h > 1.6 ? 'rgba(126,178,186,.62)' : 'rgba(126,178,186,.34)'; s.fillRect(-b.b / 2, -b.t / 2, b.b, b.t); s.restore();
    }
    this.grund = { c, x: g.x[0] - 2, z: g.z[0] - 2, b: c.width / m, t: c.height / m }; this.alt.radar = '';
  }
  _radar({ x, z, blick, punkte }) {
    const jetzt = performance.now(); if (jetzt - this.radarZeit < 48) return; this.radarZeit = jetzt;
    let k = `${x.toFixed(1)}${z.toFixed(1)}${blick.toFixed(2)}`; for (const p of punkte) k += p.x.toFixed(1) + p.z.toFixed(1); if (!this._neu('radar', k)) return;
    const s = this.stift, n = this.e.radar.width, r = n / 2, m = r / 24; if (!n) return;   // 24 m bis zum Rand
    s.setTransform(1, 0, 0, 1, 0, 0); s.clearRect(0, 0, n, n); s.save(); s.beginPath(); s.arc(r, r, r - 1, 0, 7); s.fillStyle = 'rgba(7,24,32,.66)'; s.fill(); s.clip(); s.translate(r, r);
    if (this.grund) { const g = this.grund; s.save(); s.rotate(blick); s.scale(m, m); s.drawImage(g.c, g.x - x, g.z - z, g.b, g.t); s.restore(); }
    s.strokeStyle = 'rgba(245,233,211,.16)'; s.lineWidth = n / 110; s.beginPath(); s.arc(0, 0, r / 2, 0, 7); s.moveTo(0, -r * .1); s.lineTo(0, -r); s.stroke();
    const cb = Math.cos(blick), sb = Math.sin(blick), g = n / 110 * 3.4;
    for (const p of punkte) {
      const dx = p.x - x, dz = p.z - z; let px = (dx * cb - dz * sb) * m, py = (dx * sb + dz * cb) * m; const l = Math.hypot(px, py), rand = r - g * 1.6; if (l > rand) { px *= rand / l; py *= rand / l; }
      s.fillStyle = p.farbe || PAPIER; s.strokeStyle = '#071820'; s.lineWidth = n / 90; s.beginPath(); if (p.feind) { const q = g * 1.35; s.moveTo(px, py - q); s.lineTo(px + q, py); s.lineTo(px, py + q); s.lineTo(px - q, py); s.closePath(); } else s.arc(px, py, g, 0, 7); s.stroke(); s.fill();
    }
    s.fillStyle = PAPIER; s.beginPath(); s.moveTo(0, -g * 1.9); s.lineTo(g * 1.25, g * 1.3); s.lineTo(0, g * .6); s.lineTo(-g * 1.25, g * 1.3); s.closePath(); s.fill();
    s.restore(); s.strokeStyle = 'rgba(245,233,211,.5)'; s.lineWidth = n / 70; s.beginPath(); s.arc(r, r, r - s.lineWidth / 2, 0, 7); s.stroke();
  }

  /* ---------- Ereignisse ---------- */
  treffer(zone, tot) {
    const n = this.e.treffer; n.dataset.art = tot ? 'tot' : zone === 'kopf' ? 'kopf' : ''; n.getAnimations().forEach(a => a.cancel());
    n.animate(tot ? [{ opacity: 1, transform: 'scale(1.15)' }, { opacity: 1, transform: 'scale(1.9)', offset: .2 }, { opacity: 1, transform: 'scale(1.6)', offset: .6 }, { opacity: 0, transform: 'scale(1.6)' }] : [{ opacity: 1, transform: 'scale(1.35)' }, { opacity: 1, transform: 'scale(1)', offset: .3 }, { opacity: 0, transform: 'scale(1)' }], { duration: tot ? 520 : 240, easing: 'ease-out' });
  }
  schaden(w) {
    const n = this.e.boegen.children[this.nrBogen++ % 4]; n.style.transform = `rotate(${(-w * 180 / Math.PI).toFixed(0)}deg)`; n.getAnimations().forEach(a => a.cancel());
    n.animate([{ opacity: .95 }, { opacity: .8, offset: .4 }, { opacity: 0 }], { duration: 1100 });
  }
  abschuss({ von, an, vonFarbe, anFarbe, waffe, kopf, ich }) {
    const n = neu('li', ich ? 'ich' : ''), name = (t, f) => { const s = neu('span', '', t); s.style.setProperty('--f', f || PAPIER); return s; };
    if (von && von !== an) n.append(name(von, vonFarbe)); n.insertAdjacentHTML('beforeend', waffenbild(waffe)); if (kopf) n.insertAdjacentHTML('beforeend', KOPF); n.append(name(an, anFarbe)); if (!von || von === an) n.append(neu('em', '', 'selbst'));
    this.e.liste.prepend(n); while (this.e.liste.children.length > 4) this.e.liste.lastChild.remove();
    setTimeout(() => n.animate([{ opacity: 1 }, { opacity: 0 }], 400).finished.then(() => n.remove(), () => n.remove()), 5000);
  }
  tot(t) {
    const n = this.e.tot; this.alt.wieder = undefined; if (!t) { n.hidden = true; this.tafel(); return; }
    const satz = neu('p', 'wer'); if (t.von) { const b = neu('b', '', t.von); b.style.setProperty('--f', t.farbe || PAPIER); satz.append(b, ' hat dich versenkt'); } else satz.textContent = 'Eigene Granate';
    const womit = neu('p', 'womit'); womit.innerHTML = waffenbild(t.waffe); womit.append(t.von ? (WAFFEN[t.waffe]?.name || 'Granate') : 'Das nächste Mal weiter werfen');
    const w = neu('p', 'zurueck', 'Zurück in '); w.append(this.zahl = neu('b', '', '')); n.replaceChildren(satz, womit, w); n.hidden = false; this.tafel();
  }
  wieder(sek) { const s = Math.max(1, Math.ceil(sek || 0)); if (this.zahl && this._neu('wieder', s)) { this.zahl.textContent = s; this.zahl.animate([{ transform: 'scale(1.5)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'ease-out' }); } }
  /* zeilen: [{name, farbe, punkte, tode, ich, team, bot}] in Reihenfolge; rest gesetzt = Runde ist vorbei; team = [a, b] bei zwei Teams */
  rang(zeilen, { titel = 'Zwischenstand', rest = null, team = null } = {}) {
    const n = this.e.rang; if (!zeilen) { n.hidden = true; this.alt.rang = undefined; this.tafel(); return; }
    const ende = rest !== null; if (this._neu('rang', JSON.stringify([titel, ende, team, zeilen.map(z => [z.name, z.farbe, z.punkte, z.tode, z.ich, z.team])]))) {
      const kopf = neu('h2', '', titel), tafel = neu('div', team ? 'tafeln zwei' : 'tafeln'); n.classList.toggle('ende', ende); n.classList.toggle('breit', !!team);
      const liste = (leute, t) => { const o = neu('table'), k = o.createTHead().insertRow(), b = o.createTBody(); k.innerHTML = '<th></th><th></th><th>Punkte</th><th>Tode</th>'; if (t !== undefined) { o.style.setProperty('--f', TEAMFARBEN[t]); o.classList.add('team'); k.cells[1].textContent = TEAMNAMEN[t]; k.cells[2].textContent = team[t]; k.cells[2].className = 'summe'; }
        leute.forEach((z, i) => { const r = b.insertRow(); if (z.ich) r.className = 'ich'; r.insertCell().textContent = i + 1; const c = r.insertCell(); c.append(neu('span', '', z.name)); c.style.setProperty('--f', z.farbe || PAPIER); r.insertCell().textContent = z.punkte; r.insertCell().textContent = z.tode; }); return o; };
      if (team) tafel.append(...[0, 1].map(t => liste(zeilen.filter(z => z.team === t), t))); else tafel.append(liste(zeilen));
      n.replaceChildren(kopf, tafel); this.naechste = null; if (ende) n.append(this.naechste = neu('p', 'naechste', '')); n.hidden = false; this.alt.rest = undefined; this.tafel();
    }
    if (ende && this._neu('rest', Math.ceil(rest))) this.naechste.textContent = `Nächste Runde in ${Math.max(0, Math.ceil(rest))}`;
  }
  hinweis(text, klein) {
    const n = neu('p', klein ? 'klein' : '', text); const f = this.e.hinweise; if (!klein) f.querySelector('p:not(.klein)')?.remove(); f.append(n); while (f.children.length > 3) f.firstChild.remove();
    n.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 160, easing: 'ease-out' }); setTimeout(() => n.animate([{ opacity: 1 }, { opacity: 0 }], 300).finished.then(() => n.remove(), () => n.remove()), klein ? 2200 : 2600);
  }
}

/* Anzeige im Spiel. Das DOM wird nur angefasst, wenn sich ein Wert ändert.
   bild({leben, panzer, schutz, munition, magazin, reserve, waffe, laedt 0…1, granaten, zoom 0…1, streuung rad, visier, lebt, rest s, modus,
         punkte (eigene oder die des eigenen Teams), fuehrung (bester anderer oder anderes Team), ziel, team 0|1, radar:{x,z,blick,punkte}, ping, fps})
   Für die Modi dazu, alles wahlfrei: namen, auftrag, traegt, draussen, marken, radar.kreise und radar.ziele (siehe ARCHITEKTUR.md, „Anzeige“). Fehlt etwas davon, wird es ausgeblendet.
   schaden(w): w in Radiant, 0 = von vorn, positiv = von links (wie blick). */
import { WAFFEN, REGELN, TEAMFARBEN, TEAMNAMEN, LEBEN, einstellungen, klemme, mische } from './konfig.js';

const BILD = {   // Schattenrisse, Mündung rechts
  gewehr: 'M1 5h10l2-2h9l1 2h9v1h12v3H32v1h-6l-1 5h-4l1-5h-4l-2 5h-4l2-5h-4l-5 3H1z', pistole: 'M13 4h21v5H24l-1 2h-3l-2 5h-6l3-7h-2z',
  schrot: 'M1 6l10-2h33v2H34v2h9v2H20l-3 1-7-1-5 4H1z', praezision: 'M1 7l9-2h3V3h-1V1h12v2h-1v2h7v1h17v2H30v2h-8l-1 4h-3l1-4h-5l-5 3H1z',
  granate: 'M20 2h6v2h4l4 5-2 1-3-3h-1a6 6 0 1 1-8 0V4z',
};
/* Schablonenzeichen der Modi und Ziele, 24 × 24, mit Stegen wie die Schrift */
const ZEICHEN = {
  jeder: 'M2.6 1.2l4 4-1.6 1.6-4-4zM21.4 1.2l-4 4 1.6 1.6 4-4zM2.6 22.8l4-4L5 17.2l-4 4zM21.4 22.8l-4-4 1.6-1.6 4 4zM11.2 4h1.6v2.4H18v9.8h-3.4V19H9.4v-2.8H6V6.4h5.2zM8.5 9.6v2.8h2.4V9.6zm4.6 0v2.8h2.4V9.6z',
  teams: 'M5.1 5h1.4v2H11v9.4H8.2V19H3.4v-2.6H.6V7h4.5zM2.7 9.8v2.6H5V9.8zm3.9 0v2.6h2.3V9.8zM17.5 5h1.4v2h4.5v9.4h-2.8V19h-4.8v-2.6H13V7h4.5zM14.8 8.8v5.8h6.8V8.8zM15.7 10.3h1.8v2.4h-1.8zm3.2 0h1.8v2.4h-1.8z',
  flagge: 'M3.4 1.5h2.5v21H3.4zM7.4 2.6h7v10.2h-7zM15.7 2.6H22l-3.2 5.1 3.2 5.1h-6.3z',
  royale: 'M10.2 1h3.6v2.2H16l-4 5-4-5h2.2zM10.2 23h3.6v-2.2H16l-4-5-4 5h2.2zM1 10.2v3.6h2.2V16l5-4-5-4v2.2zM23 10.2v3.6h-2.2V16l-5-4 5-4v2.2zM12 9.7a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6zM6.6 2.6l1.2 2a8.9 8.9 0 0 0-3.2 3.2l-2-1.2a11.2 11.2 0 0 1 4-4zM17.4 2.6l-1.2 2a8.9 8.9 0 0 1 3.2 3.2l2-1.2a11.2 11.2 0 0 0-4-4zM6.6 21.4l1.2-2a8.9 8.9 0 0 1-3.2-3.2l-2 1.2a11.2 11.2 0 0 0 4 4zM17.4 21.4l-1.2-2a8.9 8.9 0 0 0 3.2-3.2l2 1.2a11.2 11.2 0 0 1-4 4z',
  stellung: 'M10.3 1h3.4v6.2h3.7l-5.4 7-5.4-7h3.7zM5.2 11.6l1.6 1.9c-1.8.8-2.9 1.9-2.9 3 0 2.2 3.2 4 7.2 4.2V23C5.3 22.8 1 20.1 1 16.5c0-1.9 1.6-3.7 4.2-4.9zM18.8 11.6l-1.6 1.9c1.8.8 2.9 1.9 2.9 3 0 2.2-3.2 4-7.2 4.2V23c5.8-.2 10.1-2.9 10.1-6.5 0-1.9-1.6-3.7-4.2-4.9z',
  leiter: 'M.4 5.2h5.2l1-1.3h4.7l.5 1.3H17v.6h6.6v1.7h-7.4v.8h-3l-.5 3h-2.3l.5-3H8.8l-1 3H5.7l1-3H4.5l-2.3 1.9H.4zM1.5 14.4h8.6v2.2H1.5zM11.5 14.4H17v-2l5.3 3.1-5.3 3.1v-2h-5.5zM22.5 19.6h-8.6v2.2h8.6zM12.5 19.6H7v-2l-5.3 3.1L7 23.8v-2h5.5z',
  kopfgeld: 'M3 1h15.5L21 3.5V23H3zM11.3 3.6v1.5H7.6v7H10v1.8h4v-1.8h2.4v-7h-3.7V3.6zM9.2 7.4H11v2H9.2zm3.8 0h1.8v2H13zM5.8 16h12.4v1.7H5.8zM8 19.3h8V21H8z',
  basis: 'M10.3 1h3.4v7.2h4.2l-5.9 7.2-5.9-7.2h4.2zM1.5 12.5h2.6v7h7.2v2.7H1.5zM22.5 12.5h-2.6v7h-7.2v2.7h9.8z',
  sturm: 'M12 6.3a5.7 5.7 0 1 0 0 11.4 5.7 5.7 0 0 0 0-11.4zm0 3.3a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8zM4.7 12.4C4.3 5.6 9.6 1 19.4 1c-3.1 1.2-5.2 2.5-6.1 3.9-4.7-.7-8.1 2.4-8.6 7.5zM19.3 11.6c.4 6.8-4.9 11.4-14.7 11.4 3.1-1.2 5.2-2.5 6.1-3.9 4.7.7 8.1-2.4 8.6-7.5z',
};
ZEICHEN.zone = ZEICHEN.royale;   // die Marke führt in den Kreis hinein
export const zeichen = (art, klasse = '') => `<svg class="zeichen ${klasse}" viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${ZEICHEN[art] || ZEICHEN.jeder}"/></svg>`;
export const waffenbild = art => (art === 'zone' ? zeichen('sturm', 'wbild') : `<svg class="wbild" viewBox="0 0 48 16" aria-hidden="true"><path d="${BILD[art] || BILD.granate}"/></svg>`);
const KOPF = '<svg class="kopf" viewBox="0 0 12 13" role="img" aria-label="Kopftreffer"><path fill-rule="evenodd" d="M5.4 0h1.2v2H11v9H8v2H4v-2H1V2h4.4zM3 5v2.4h2V5zm4 0v2.4h2V5z"/></svg>';
const PAPIER = '#f5e9d3', STURM = '#b49bff', bogen = '<svg viewBox="-100 -100 200 200"><path d="M-40-72Q0-96 40-72Q0-84-40-72Z"/></svg>';
const uhr = s => { s = Math.max(0, Math.ceil(s)); return `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`; };
const neu = (art, klasse, text) => { const n = document.createElement(art); if (klasse) n.className = klasse; if (text !== undefined) n.textContent = text; return n; };

export class Hud {
  constructor(wurzel) {
    this.wurzel = wurzel; wurzel.hidden = true; wurzel.innerHTML = `
<div class="h-sturm" data-e="sturm"></div><div class="h-rand" data-e="rand"></div><div class="h-marken" data-e="marken"></div>
<div class="h-rohr" data-e="rohr"><svg viewBox="-200 -200 400 400"><path d="M-200 0H-14M14 0H200M0-200V-14M0 14V200"/><path class="fein" d="M-60-5V5M-90-5V5M-120-8V8M-30-5V5M30-5V5M60-5V5M90-5V5M120-8V8M-5 30H5M-5 60H5M-5 90H5M-8 120H8"/><circle r="1.6"/></svg></div>
<div class="h-mitte"><div class="h-kreuz" data-e="kreuz"><i></i><i></i><i></i><i></i><b></b><u data-e="ring"></u></div>
<svg class="h-treffer" data-e="treffer" viewBox="-20 -20 40 40"><path d="M-15-15L-6-6M15-15L6-6M-15 15L-6 6M15 15L6 6"/></svg></div>
<div class="h-boegen" data-e="boegen">${bogen.repeat(4)}</div>
<div class="h-radar"><canvas data-e="radar"></canvas><p class="h-netz" data-e="netz"></p></div>
<div class="h-stand" data-e="stand"><span class="mein"><b data-e="punkte">0</b><small data-e="wir">du</small></span><time data-e="uhr"></time><span class="ihr"><b data-e="fuehrung">0</b><small data-e="die">Bester</small></span></div>
<p class="h-auftrag" data-e="auftrag" hidden><i></i><span data-e="auftragtext"></span></p>
<ol class="h-liste" data-e="liste"></ol>
<div class="h-unten" data-e="unten"><div class="h-leben" data-e="lebenfeld"><span class="h-panzer" data-e="panzer"><i></i><i></i><i></i><i></i><i></i></span><b data-e="leben">100</b><span class="h-balken"><i data-e="balken"></i></span><span class="h-traegt" data-e="traegt" hidden></span></div>
<div class="h-munition" data-e="munfeld"><small data-e="waffe"></small><span><b data-e="munition">30</b><em data-e="reserve"></em></span><span class="h-balken"><i data-e="lader"></i></span></div></div>
<p class="h-warnung" data-e="warnung" hidden>${zeichen('sturm')}Du bist im Sturm</p>
<div class="h-hinweise" data-e="hinweise"></div>
<p class="h-schaut" data-e="schaut" hidden></p>
<div class="h-tot" data-e="tot" hidden></div>
<div class="h-rang" data-e="rang" hidden></div>`;
    this.e = {}; for (const n of wurzel.querySelectorAll('[data-e]')) this.e[n.dataset.e] = n;
    this.tafel = () => { const c = wurzel.classList, rang = !this.e.rang.hidden; c.toggle('tafel', rang || !this.e.tot.hidden); c.toggle('rangan', rang); c.toggle('schluss', rang && this.e.rang.classList.contains('ende')); };
    this.alt = {}; this.d = {}; this.lage = []; this.zonen = []; this.marken = new Map(); this.formen = {}; this.nrBogen = 0; this.radarZeit = 0; this.stift = this.e.radar.getContext('2d'); this.grund = null;
    this.masse = () => { this.h = innerHeight; this.alt.radar = ''; const r = this.e.radar, g = Math.round(r.clientWidth * Math.min(2, devicePixelRatio || 1)); if (g && r.width !== g) r.width = r.height = g; this._platz(); };
    addEventListener('resize', this.masse);
  }
  /* Leben und Munition stehen in der Lücke zwischen Stick und Knöpfen, wo immer die Person sie hingelegt hat */
  _platz(nach) {
    const st = document.querySelector('.steuerung'), e = einstellungen(), n = this.e.unten, b = innerWidth; let l = 0, r = b; this.lage = [e.knopf, e.links, e.anordnung, st?.dataset.art];
    if (st?.dataset.art === 'touch') for (const k of st.querySelectorAll('.st-knopf, .st-stick')) { const q = k.getBoundingClientRect(); if (!q.width || q.bottom < this.h - 72) continue; if (q.left + q.right < b) l = Math.max(l, q.right); else r = Math.min(r, q.left); }
    /* mun: am Handy steht die Munition auf dem Waffenknopf und ist hier ausgeblendet */
    const mun = this.e.munfeld.offsetWidth > 0, eng = r - l < (mun ? 145 : 90), frei = l || r < b; n.style.left = frei && !eng ? `${l + 8}px` : ''; n.style.right = frei && !eng ? `${b - r + 8}px` : ''; n.classList.toggle('schmal', mun && r - l < 215); this.wurzel.classList.toggle('oben', eng);
    /* Hier steht schon etwas: Marken am Bildrand rücken davor zur Mitte, andere werden blass. Knöpfe zählen je Seite als ein Feld, dort liegen ja auch die Daumen */
    const f = b / 2, rem = parseFloat(getComputedStyle(document.documentElement).fontSize), feld = (...l) => { const q = l.filter(Boolean).map(k => k.getBoundingClientRect()).filter(k => k.width); return q.length && [Math.min(...q.map(k => k.left)), Math.min(...q.map(k => k.top)), Math.max(...q.map(k => k.right)), Math.max(...q.map(k => k.bottom))]; };
    const kn = st?.dataset.art === 'touch' ? [...st.querySelectorAll('.st-knopf, .st-stick')] : [], oben = kn.filter(k => k.matches('.st-pause, .st-tabelle')), unten = kn.filter(k => k.matches('.st-wechsel, .st-nachladen')), rest = kn.filter(k => !oben.includes(k) && !unten.includes(k)), seite = k => { const q = k.getBoundingClientRect(); return q.left + q.right < b; };
    this.zonen = [[this.e.radar, ...oben], unten, rest.filter(seite), rest.filter(k => !seite(k))].flatMap(l => { const q = feld(...l); return q && q[2] - q[0] > b * .36 ? l.map(k => feld(k)) : [q]; }); this.zonen.push(feld(this.e.lebenfeld), [f - 7.1 * rem, 0, f + 7.1 * rem, 10 + 5.9 * rem], [f + 7.1 * rem, 0, b, 10]);   // die letzte ist die Abschussliste, sie wächst mit
    this.zonen = this.zonen.filter(Boolean); this.breite = b; this.zeile = 1.55 * rem + 3; this.ansage = [f - 13 * rem, this.h * .25 - rem, f + 13 * rem, this.h * .25 + 5 * rem];
    clearTimeout(this.nochmal); if (!nach) this.nochmal = setTimeout(() => this._platz(true), 300);   // der Stick gleitet erst an seinen Ort
  }
  _neu(k, v) { if (this.alt[k] === v) return false; this.alt[k] = v; return true; }
  _text(k, v) { if (this._neu(k, v)) this.e[k].textContent = v; }
  _stil(k, name, v) { if (this._neu(k + name, v)) this.e[k].style.setProperty(name, v); }
  _an(k, klasse, an) { if (this._neu(k + klasse, an)) this.e[k].classList.toggle(klasse, an); }

  zeige(an) {
    this.wurzel.hidden = !an; this.masse();
    this.zuschauen(null); this._marken([]); if (!an) return; this.e.liste.replaceChildren(); this.e.hinweise.replaceChildren();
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
    if (this._neu('modus', `${d.modus}${d.team}${d.ziel}${teil.namen}`)) {
      const teams = !!REGELN[d.modus]?.teams, t = d.team === 1 ? 1 : 0, [wir, die] = teil.namen || (teams ? [TEAMNAMEN[t], TEAMNAMEN[1 - t]] : ['du', 'Bester']); this.e.wir.textContent = wir; this.e.die.textContent = die;
      this.e.stand.style.setProperty('--wir', teams ? TEAMFARBEN[t] : 'transparent'); this.e.stand.style.setProperty('--die', teams ? TEAMFARBEN[1 - t] : 'transparent'); this.e.stand.dataset.ziel = d.ziel ? `bis ${d.ziel}` : '';
    }
    this._text('netz', [d.ping ? `${Math.round(d.ping)} ms` : '', d.fps ? `${d.fps} Bilder/s` : ''].filter(Boolean).join(' · '));
    /* Modi: was gerade zu tun ist, was man trägt, der Sturm und die Ziele im Bild */
    const a = teil.auftrag; if (this._neu('mitAuftrag', !!a?.text)) { this.e.auftrag.hidden = !a?.text; this.wurzel.classList.toggle('mitauftrag', !!a?.text); }
    if (a?.text) { this._text('auftragtext', a.text); this._stil('auftrag', '--f', a.farbe || PAPIER); this._an('auftrag', 'eilig', !!a.eilig); }
    const last = teil.traegt; if (this._neu('traegt', last ? last.art + last.farbe : '')) { this.e.traegt.hidden = !last; if (last) { this.e.traegt.innerHTML = `<i>${zeichen(last.art)}</i><small>${last.art === 'flagge' ? 'Flagge' : 'Kopfgeld'}</small>`; this.e.traegt.style.setProperty('--f', last.farbe || PAPIER); } }
    const sturm = !!teil.draussen && lebt; this._an('sturm', 'an', sturm); this._an('sturm', 'halb', leben <= 25); if (this._neu('warnung', sturm)) this.e.warnung.hidden = !sturm;
    this._marken(teil.marken || [], rohr);
    if (d.radar) this._radar(d.radar);
  }

  /* ---------- Marken: höchstens drei. Knoten bleiben je id bestehen, bewegt wird nur über transform ---------- */
  _marken(liste, rohr) {
    const mx = this.breite / 2, my = this.h / 2, fertig = [], nah = 22, innen = (z, x, y) => x > z[0] - nah && x < z[2] + nah && y > z[1] - nah && y < z[3] + nah, belegt = (x, y) => this.zonen.some(z => innen(z, x, y)), ansage = this.e.hinweise.childElementCount > 0; this.zonen.at(-1)[3] = 10 + this.e.liste.childElementCount * this.zeile;
    for (const [id, m] of this.marken) if (!liste.some((q, i) => q.id === id && i < 3)) { m.n.remove(); this.marken.delete(id); }
    for (let i = 0; i < liste.length && i < 3; i++) {
      const q = liste[i]; let m = this.marken.get(q.id);
      if (!m) { const n = neu('div', 'h-marke'); n.innerHTML = '<u></u><i></i><b></b>'; this.marken.set(q.id, m = { n, t: null }); this.e.marken.append(n); }
      /* Am Rand: auf der Linie zur Mitte so weit nach innen, bis dort nichts mehr liegt. Gleitet, statt zu springen */
      const am = this.zeile + 12, qx = q.rand ? klemme(q.x, am, this.breite - am) : q.x, qy = q.rand ? klemme(q.y, am, this.h - am) : q.y; let soll = 0; if (q.rand) while (soll < .72 && belegt(mische(qx, mx, soll), mische(qy, my, soll))) soll += .04;
      m.t = m.t === null || Math.abs(soll - m.t) < .01 ? soll : mische(m.t, soll, .25); let x = mische(qx, mx, m.t), y = mische(qy, my, m.t);
      for (const p of fertig) { const s = q.rand ? (x > mx ? -1 : 1) : x < p.x ? -1 : 1, dx = (x - p.x) * s, h = 1 - Math.abs(y - p.y) / 46; if (h > 0 && Math.abs(dx) < 46) x += s * (46 - dx) * Math.min(1, h * 2); } fertig.push({ x, y });   // nebeneinander statt übereinander
      const mitte = Math.hypot(x - mx, y - my), kraft = Math.round((q.rand ? 1 : Math.min(klemme((mitte - 26) / 70, .16, 1), belegt(x, y) || (ansage && innen(this.ansage, x, y)) ? .4 : 1)) * (rohr ? 5 : 10)) / 10;
      const ort = `translate(${Math.round(x)}px, ${Math.round(y)}px)`, w = q.rand ? Math.round(q.winkel * 57.3 / 3) * 3 : null, meter = Number.isFinite(q.meter) ? `${Math.round(q.meter)} m` : '', art = `${q.art}|${q.farbe}`;
      if (m.art !== art) { m.art = art; m.n.children[1].innerHTML = zeichen(q.art); m.n.style.setProperty('--f', q.farbe || PAPIER); }
      if (m.ort !== ort) m.n.style.transform = m.ort = ort; if (m.kraft !== kraft) m.n.style.opacity = m.kraft = kraft; if (m.meter !== meter) m.n.children[2].textContent = m.meter = meter;
      if (m.w !== w) { m.n.classList.toggle('rand', w !== null); if (w !== null) m.n.firstChild.style.transform = `rotate(${w}deg)`; m.w = w; }
    }
  }

  /* ---------- Radar: Körper der Karte (spiel.neueWelt), einmal gemalt und dann nur noch gedreht ---------- */
  karte(k) {
    const g = k.grenzen, m = 5, c = neu('canvas'), s = c.getContext('2d'); c.width = (g.x[1] - g.x[0] + 4) * m; c.height = (g.z[1] - g.z[0] + 4) * m; s.scale(m, m); s.translate(2 - g.x[0], 2 - g.z[0]);
    for (const b of [...k.koerper].sort((p, q) => p.y + p.h - q.y - q.h)) {
      if (['unsichtbar', 'dach', 'oberlicht', 'bordstein'].includes(b.art) || b.radar === 0 || b.y > 3) continue;
      s.save(); s.translate(b.x, b.z); s.rotate(-(b.dreh || 0)); s.fillStyle = b.form === 'rampe' || b.art === 'steg' ? 'rgba(245,233,211,.26)' : b.y + b.h > 1.6 ? 'rgba(126,178,186,.62)' : 'rgba(126,178,186,.34)'; s.fillRect(-b.b / 2, -b.t / 2, b.b, b.t); s.restore();
    }
    this.grund = { c, x: g.x[0] - 2, z: g.z[0] - 2, b: c.width / m, t: c.height / m }; this.alt.radar = '';
  }
  _radar({ x, z, blick, punkte, kreise = [], ziele = [] }) {
    const jetzt = performance.now(); if (jetzt - this.radarZeit < 48) return; this.radarZeit = jetzt;
    let k = `${x.toFixed(1)}${z.toFixed(1)}${blick.toFixed(2)}`; for (const p of punkte) k += p.x.toFixed(1) + p.z.toFixed(1); for (const p of kreise) k += p.art + p.farbe + p.x.toFixed(1) + p.z.toFixed(1) + p.r.toFixed(1); for (const p of ziele) k += p.art + p.farbe + p.x.toFixed(1) + p.z.toFixed(1); if (!this._neu('radar', k)) return;
    const s = this.stift, n = this.e.radar.width, r = n / 2, m = r / 24; if (!n) return;   // 24 m bis zum Rand
    s.setTransform(1, 0, 0, 1, 0, 0); s.clearRect(0, 0, n, n); s.save(); s.beginPath(); s.arc(r, r, r - 1, 0, 7); s.fillStyle = 'rgba(7,24,32,.66)'; s.fill(); s.clip(); s.translate(r, r);
    if (this.grund) { const g = this.grund; s.save(); s.rotate(blick); s.scale(m, m); s.drawImage(g.c, g.x - x, g.z - z, g.b, g.t); s.restore(); }
    const cb = Math.cos(blick), sb = Math.sin(blick), g = n / 110 * 3.4, auf = p => { const dx = p.x - x, dz = p.z - z; return [(dx * cb - dz * sb) * m, (dx * sb + dz * cb) * m]; };
    for (const p of kreise) {
      const [px, py] = auf(p), q = Math.max(0, p.r * m); s.beginPath(); s.arc(px, py, q, 0, 7); s.lineWidth = n / 110 * (p.art === 'naechste' ? 1.3 : 2);
      if (p.art === 'zone') { s.rect(r, -r, -n, n); s.globalAlpha = .42; s.fillStyle = p.farbe || STURM; s.fill('evenodd'); s.globalAlpha = 1; s.beginPath(); s.arc(px, py, q, 0, 7); }
      else if (p.art === 'stellung') { s.globalAlpha = .34; s.fillStyle = p.farbe || PAPIER; s.fill(); s.globalAlpha = 1; }
      s.strokeStyle = p.farbe || (p.art === 'zone' ? STURM : PAPIER); if (p.art === 'naechste') s.setLineDash([n / 28, n / 40]); s.stroke(); s.setLineDash([]);
    }
    s.strokeStyle = 'rgba(245,233,211,.16)'; s.lineWidth = n / 110; s.beginPath(); s.arc(0, 0, r / 2, 0, 7); s.moveTo(0, -r * .1); s.lineTo(0, -r); s.stroke();
    const amRand = (p, h) => { const o = auf(p), l = Math.hypot(...o), rand = r - h; return l > rand ? o.map(v => v * rand / l) : o; };
    for (const p of ziele) {   // Zeichen der Ziele, dunkel hinterlegt
      const [px, py] = amRand(p, g * 2.5), h = g * (p.art === 'basis' ? 4 : 4.4) / 24; s.save(); s.translate(px, py); s.scale(h, h); s.translate(-12, -12); const f = this.formen[p.art] ||= new Path2D(ZEICHEN[p.art] || ZEICHEN.flagge);
      s.lineJoin = 'round'; s.lineWidth = 7; s.strokeStyle = '#071820'; s.stroke(f); s.fillStyle = p.farbe || PAPIER; s.fill(f, 'evenodd'); s.restore();
    }
    for (const p of punkte) {
      const [px, py] = amRand(p, g * 1.6);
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
    if (von && von !== an) n.append(name(von, vonFarbe)); n.insertAdjacentHTML('beforeend', waffenbild(waffe)); if (kopf) n.insertAdjacentHTML('beforeend', KOPF); n.append(name(an, anFarbe)); if (waffe === 'zone') n.append(neu('em', '', 'im Sturm')); else if (!von || von === an) n.append(neu('em', '', 'selbst'));
    this.e.liste.prepend(n); while (this.e.liste.children.length > 4) this.e.liste.lastChild.remove();
    setTimeout(() => n.animate([{ opacity: 1 }, { opacity: 0 }], 400).finished.then(() => n.remove(), () => n.remove()), 5000);
  }
  tot(t) {
    const n = this.e.tot; this.alt.wieder = undefined; if (!t) { n.hidden = true; this.tafel(); return; }
    const sturm = t.waffe === 'zone', satz = neu('p', 'wer'); if (t.von) { const b = neu('b', '', t.von); b.style.setProperty('--f', t.farbe || PAPIER); satz.append(b, ' hat dich versenkt'); } else satz.textContent = sturm ? 'Der Sturm hat dich erwischt' : 'Eigene Granate';
    const womit = neu('p', 'womit'); womit.innerHTML = waffenbild(t.waffe); womit.append(sturm ? 'Bleib im Kreis, wenn die Zone schrumpft' : t.von ? (WAFFEN[t.waffe]?.name || 'Granate') : 'Das nächste Mal weiter werfen');
    const w = neu('p', 'zurueck', t.platz ? 'Du hast nur ein Leben und schaust jetzt zu.' : 'Zurück in '); this.zahl = null; if (!t.platz) w.append(this.zahl = neu('b', '', '')); n.classList.toggle('sturm', sturm);
    n.replaceChildren(satz, womit, w); if (t.platz) { const p = neu('p', 'platz', `Platz ${t.platz}`); if (t.leute) p.append(neu('small', '', `von ${t.leute}`)); n.prepend(p); } n.hidden = false; this.tafel();
  }
  wieder(sek) { const s = Math.max(1, Math.ceil(sek || 0)); if (this.zahl && this._neu('wieder', s)) { this.zahl.textContent = s; this.zahl.animate([{ transform: 'scale(1.5)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'ease-out' }); } }
  /* Wem man nach dem Ausscheiden zusieht. Stick und Knöpfe verschwinden so lange */
  zuschauen(p) {
    if (!this._neu('schaut', p ? `${p.name}|${p.farbe}` : '')) return; const n = this.e.schaut; n.hidden = !p; this.wurzel.classList.toggle('schaut', !!p); if (!p) return;
    const b = neu('b', '', p.name); n.style.setProperty('--f', p.farbe || PAPIER); n.replaceChildren(neu('span', '', 'Du schaust zu:'), b, neu('small', '', matchMedia('(pointer: coarse)').matches ? 'Tippen wechselt' : 'Klick wechselt'));
  }
  /* zeilen: [{name, farbe, punkte, tode, ich, team, bot, werte?, platz?}] in Reihenfolge; rest gesetzt = Runde ist vorbei; team = [a, b] bei zwei Teams;
     spalten = Überschriften, werte = [a, b] statt punkte und tode, platz statt der laufenden Nummer */
  rang(zeilen, { titel = 'Zwischenstand', rest = null, team = null, spalten = null } = {}) {
    const n = this.e.rang; if (!zeilen) { n.hidden = true; this.alt.rang = undefined; this.tafel(); return; }
    const ende = rest !== null; if (this._neu('rang', JSON.stringify([titel, ende, team, spalten, zeilen.map(z => [z.name, z.farbe, z.punkte, z.tode, z.ich, z.team, z.werte, z.platz])]))) {
      const kopf = neu('h2', '', titel), tafel = neu('div', team ? 'tafeln zwei' : 'tafeln'); n.classList.toggle('ende', ende); n.classList.toggle('breit', !!team);
      const liste = (leute, t) => { const o = neu('table', spalten ? 'eigen' : ''), k = o.createTHead().insertRow(), b = o.createTBody(); k.append(...['', '', ...(spalten || ['Punkte', 'Tode'])].map(s => neu('th', '', s)));
        if (t !== undefined) {
          o.style.setProperty('--f', TEAMFARBEN[t]); o.classList.add('team'); if (!spalten) { k.cells[1].textContent = TEAMNAMEN[t]; k.cells[2].textContent = team[t]; k.cells[2].className = 'summe'; }
          else { k.cells[0].remove(); const c = k.cells[0]; c.colSpan = 2; c.className = 'mitsumme'; c.append(neu('span', '', TEAMNAMEN[t]), neu('span', 'summe', team[t])); }
        }
        leute.forEach((z, i) => { const r = b.insertRow(); if (z.ich) r.className = 'ich'; r.insertCell().textContent = z.platz || i + 1; const c = r.insertCell(); c.append(neu('span', '', z.name)); c.style.setProperty('--f', z.farbe || PAPIER); for (const w of z.werte || [z.punkte, z.tode]) r.insertCell().textContent = w; }); return o; };
      if (team) tafel.append(...[0, 1].map(t => liste(zeilen.filter(z => z.team === t), t))); else tafel.append(liste(zeilen));
      n.replaceChildren(kopf, tafel); this.naechste = null; if (ende) n.append(this.naechste = neu('p', 'naechste', '')); n.hidden = false; this.alt.rest = undefined; this.tafel();
    }
    if (ende && this._neu('rest', Math.ceil(rest))) this.naechste.textContent = `Nächste Runde in ${Math.max(0, Math.ceil(rest))}`;
  }
  hinweis(text, klein, farbe) {
    const n = neu('p', klein ? 'klein' : text.length > 18 ? 'lang' : '', text); if (farbe) { n.classList.add('farbig'); n.style.setProperty('--f', farbe); } const f = this.e.hinweise; if (!klein) f.querySelector('p:not(.klein)')?.remove(); f.append(n); while (f.children.length > 3) f.firstChild.remove();
    n.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 160, easing: 'ease-out' }); setTimeout(() => n.animate([{ opacity: 1 }, { opacity: 0 }], 300).finished.then(() => n.remove(), () => n.remove()), klein ? 2200 : 2600);
  }
}

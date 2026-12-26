/* Verbindungen. Stern: Gäste reden nur mit dem Gastgeber. Zwei Wege, eine Schnittstelle:
   - eigener Server (server/local.mjs im WLAN): ein WebSocket je Gerät
   - statische Seite: WebRTC direkt, PeerJS dient nur zum Finden
   Je Gast zwei Kanäle: sicher (geordnet, kommt an) und schnell (darf verlieren).
   beiDa/beiWeg kommen beim Gast (id 'h') auch bei einer Unterbrechung und der Rückkehr. */

/* Millisekunden; die Tests drehen daran */
export const ZEIT = { ping: 1500, still: 6000, wieder: 10000, auf: 10000, versuch: 6000 };
export const MAX_GAESTE = 7;
const VERSUCHE = 6, ZU_GROSS = 14000, STAU = 32 * 1024, KENNUNG = 'freihafen-';

const TEXT = {
  kein: 'Unter diesem Code gibt es keinen Raum.',
  voll: 'Der Raum ist voll.',
  belegt: 'Gerade ist kein freier Raumcode zu finden. Versuch es noch einmal.',
  vermittlung: 'Die Vermittlung antwortet nicht. Prüf dein Netz und versuch es noch einmal.',
  direkt: 'Die direkte Verbindung kommt nicht zustande. Versuch es noch einmal oder nimm ein anderes Netz.',
  browser: 'Dieser Browser kann keine Direktverbindung aufbauen. Nimm einen aktuellen Browser.',
  baustein: 'Online spielen geht gerade nicht. Lade die Seite neu.',
  weg: 'Die Verbindung zum Gastgeber ist weg.',
  ende: 'Der Gastgeber hat das Spiel beendet.',
  server: 'Die Verbindung zum Spielserver ist weg.',
};
const fehler = art => Object.assign(new Error(TEXT[art]), { art });
const warte = ms => new Promise(ok => setTimeout(ok, ms));
const steuer = was => JSON.stringify({ _fh: was });
const zufall = () => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(12)), v => (v % 36).toString(36)).join('');
export const neuerCode = () => String(globalThis.crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, '0');

/* Vier Ziffern aus Getipptem oder einem eingefügten Link, sonst '' */
export function sauberCode(text) {
  const s = String(text ?? '').trim();
  if (/:\/\/|[?#]/.test(s)) return s.match(/[?#&](?:[a-z]+=)?(\d{4})(?!\d)/i)?.[1] ?? s.match(/\/(\d{4})\/?(?=$|\s)/)?.[1] ?? '';
  const z = s.replace(/\D/g, '');
  return z.length === 4 ? z : '';
}

/* Läuft hinter der Seite unser eigener Server? false oder { freihafen: 1, lan: ['http://192.168.…:8080/'] } */
let _server = null;
export function eigenerServer() {
  const o = globalThis.location;
  if (!o || !/^http/.test(o.protocol) || o.hostname.endsWith('.github.io')) return Promise.resolve(false);
  return (_server ??= fetch(new URL('/ws/da', o.origin), { cache: 'no-store', signal: AbortSignal.timeout(4000) })
    .then(r => r.ok && r.json()).then(j => (j?.freihafen === 1 ? j : false)).catch(() => false)
    .then(j => { if (!j) _server = null; return j; }));
}

/* Ein „Strang“ ist die Verbindung zu einem Gegenüber: { sende(text, sicher), zu(), nimm(obj), ende() } */
const strang = (sende, zu) => ({ sende, zu, nimm() {}, ende() {} });
const lies = text => { try { const o = JSON.parse(text); return o && typeof o === 'object' ? o : null; } catch { return null; } };

/* ---------------- eigener Server ---------------- */
function socket(pfad) {
  const o = globalThis.location;
  return new WebSocket(`${o.protocol === 'https:' ? 'wss' : 'ws'}://${o.host}/ws/${pfad}`);
}
const wsSende = (ws, an, sicher, text) => {
  if (ws.readyState === 1 && (sicher || ws.bufferedAmount < STAU)) ws.send(`[${JSON.stringify(an)},${sicher ? 1 : 0},${text}]`);
};
/* Öffnet und wartet auf die erste Antwort {id} oder {x:'belegt'|'voll'|'kein'} */
function wsAuf(pfad, nachricht) {
  return new Promise((ok, no) => {
    let ws; try { ws = socket(pfad); } catch { no(fehler('vermittlung')); return; }
    let da = false;
    const aus = f => { clearTimeout(wecker); ws.onclose = ws.onmessage = null; ws.close(); no(f); };
    const wecker = setTimeout(() => aus(fehler('vermittlung')), ZEIT.auf);
    ws.onerror = () => {};
    ws.onclose = () => { if (!da) aus(fehler('vermittlung')); };
    ws.onmessage = m => {
      const d = lies(m.data); if (!d) return;
      if (da) nachricht(d, ws);
      else if (d.x) aus(fehler(d.x));
      else { da = true; clearTimeout(wecker); ok(ws); }
    };
  });
}
async function wsGast(code, wer) {
  let s;
  const ws = await wsAuf(`${code}?g=${wer}`, d => { if (d.l === 'h') s.ende(); else if (d.d) s.nimm(d.d); });
  s = strang((text, sicher) => wsSende(ws, null, sicher, text), () => ws.close());
  ws.onclose = () => s.ende();
  return s;
}
async function wsHost(code, L) {
  const geheim = zufall(), straenge = new Map();
  let ws, zu = false;
  const nachricht = d => {
    if (d.da) {
      const id = d.da, s = strang((text, sicher) => wsSende(ws, id, sicher, text), () => wsSende(ws, id, true, steuer('neu')));
      straenge.set(id, s); L._neu(id, s);
    } else if (d.l) { straenge.get(d.l)?.ende(); straenge.delete(d.l); } else if (d.d) straenge.get(d.f)?.nimm(d.d);
  };
  const verbinde = async () => {
    ws = await wsAuf(`${code}?h=${geheim}`, nachricht);
    ws.onclose = async () => {
      if (zu) return;
      for (const s of straenge.values()) s.ende();
      straenge.clear();
      for (const ende = Date.now() + 2 * ZEIT.wieder; !zu && Date.now() < ende;) {
        await warte(700);
        if (zu) return;
        try { await verbinde(); if (zu) ws.close(); return; } catch { /* nochmal */ }
      }
      if (!zu) L._aus(TEXT.server);
    };
  };
  await verbinde();
  return { tick() {}, zu() { zu = true; ws.close(); } };
}

/* ---------------- PeerJS / WebRTC ---------------- */
let _laden = null;
function ladePeer() {
  if (typeof RTCPeerConnection === 'undefined') return Promise.reject(fehler('browser'));
  if (globalThis.Peer) return Promise.resolve();
  return (_laden ??= new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = new URL('./extern/peerjs.min.js', import.meta.url).href;
    s.onload = () => ok(); s.onerror = () => { s.remove(); _laden = null; no(fehler('baustein')); };
    document.head.append(s);
  }));
}
function peerAuf(kennung) {
  return new Promise((ok, no) => {
    const o = { debug: 0, ...globalThis.FH_PEER }, p = kennung ? new globalThis.Peer(kennung, o) : new globalThis.Peer(o);
    const aus = art => { clearTimeout(wecker); p.destroy(); no(fehler(art)); };
    const wecker = setTimeout(() => aus('vermittlung'), ZEIT.auf);
    let offen = false;
    p.on('open', () => { offen = true; clearTimeout(wecker); ok(p); });
    p.on('error', e => { if (!offen) aus(e.type === 'unavailable-id' ? 'belegt' : e.type === 'browser-incompatible' ? 'browser' : 'vermittlung'); });
  });
}
/* PeerJS handelt nur die Verbindung aus; die zwei Kanäle legen wir selbst darauf an (beide Seiten, feste Nummern) */
function rtcStrang(c, offen) {
  const pc = c.peerConnection;
  const s = pc.createDataChannel('sicher', { negotiated: true, id: 100, ordered: true });
  const f = pc.createDataChannel('schnell', { negotiated: true, id: 101, ordered: false, maxRetransmits: 0 });
  let zu = false;
  const S = strang(
    (text, sicher) => {
      const k = sicher || text.length > ZU_GROSS ? s : f;
      if (k.readyState !== 'open' || (k === f && k.bufferedAmount > STAU)) return;
      try { k.send(text); } catch { /* gerade zugegangen */ }
    },
    () => { zu = true; s.close(); f.close(); c.close(); try { pc.close(); } catch { /* war schon zu */ } },
  );
  const ende = () => { if (!zu) S.ende(); };
  let n = 0;
  for (const k of [s, f]) {
    k.onopen = () => { if (++n === 2) offen(S); };
    k.onmessage = m => { const d = lies(m.data); if (d) S.nimm(d); };
    k.onclose = ende;
  }
  c.on('close', ende); c.on('error', ende);
  return S;
}
async function peerGast(code, wer) {
  await ladePeer();
  const p = await peerAuf();
  return new Promise((ok, no) => {
    const aus = art => { clearTimeout(wecker); p.destroy(); no(fehler(art)); };
    const wecker = setTimeout(() => aus('direkt'), ZEIT.versuch);
    p.on('error', e => { if (e.type === 'peer-unavailable') aus('kein'); });
    const c = p.connect(KENNUNG + code, { reliable: true, metadata: { wer } });
    const S = rtcStrang(c, () => {
      clearTimeout(wecker);
      const zu = S.zu; S.zu = () => { zu(); p.destroy(); };
      ok(S);
    });
    // Nachrichten, die vor dem eigenen „offen“ eintreffen, heben wir auf
    const vorab = S.vorab = [];
    S.nimm = d => vorab.push(d);
  });
}
async function peerHost(code, L) {
  await ladePeer();
  const p = await peerAuf(KENNUNG + code);
  p.on('connection', c => {
    const id = String(c.metadata?.wer ?? '');
    if (!/^[a-z0-9]{6,20}$/.test(id)) { c.close(); return; }
    let da = false;
    const S = rtcStrang(c, () => { da = true; clearTimeout(wecker); L._neu(id, S); });
    const wecker = setTimeout(() => { if (!da) S.zu(); }, ZEIT.auf);
  });
  // Ohne Vermittlung laufen bestehende Leitungen weiter; neu anmelden, damit Neue den Raum wieder finden
  return { tick() { if (p.disconnected && !p.destroyed) p.reconnect(); }, zu() { p.destroy(); } };
}

/* ---------------- gemeinsame Leitung ---------------- */
class Leitung {
  constructor(code, gastgeber) {
    Object.assign(this, { code, gastgeber, zu: false, leute: new Map() /* id → { s, gehoert } */ });
    this.beiDa = this.beiPaket = this.beiWeg = this.beiAus = () => {};
    let zuletzt = Date.now();
    this.takt = setInterval(() => {
      const t = Date.now(), geschlafen = t - zuletzt > ZEIT.ping + 2000;
      zuletzt = t;
      this.weg?.tick();
      for (const [id, g] of this.leute) {
        if (geschlafen) g.gehoert = t;           // wir selbst waren weg (App im Hintergrund): erst zuhören
        if (t - g.gehoert > ZEIT.still) this._verloren(id);
        else g.s.sende(steuer('ping'), true);
      }
    }, ZEIT.ping);
    this.seite = e => { if (!e.persisted) this.schliesse(); };
    globalThis.addEventListener?.('pagehide', this.seite);
  }

  _neu(id, s) {
    if (this.zu) { s.zu(); return; }
    this._verloren(id);                          // Rückkehr, bevor die alte Leitung als tot galt
    if (this.leute.size >= MAX_GAESTE) { s.sende(steuer('voll'), true); setTimeout(() => s.zu(), 1000); return; }
    s.sende(steuer('hallo'), true);
    this._nimmAuf(id, s);
    this.beiDa(id);
  }

  _nimmAuf(id, s) {
    const g = { s, gehoert: Date.now() };
    this.leute.set(id, g);
    s.nimm = d => {
      if (this.zu || this.leute.get(id) !== g) return;
      g.gehoert = Date.now();
      if (d._fh === undefined) this.beiPaket(id, d);
      else if (d._fh === 'tschuess') { if (this.gastgeber) this._verloren(id); else this._aus(TEXT.ende); } else if (d._fh === 'neu') this._verloren(id);
    };
    s.ende = () => { if (!this.zu && this.leute.get(id) === g) this._verloren(id); };
  }

  _verloren(id) {
    const g = this.leute.get(id); if (!g) return;
    this.leute.delete(id);
    g.s.zu();
    this.beiWeg(id);
    if (!this.gastgeber && !this.zu) this._zurueck();
  }

  /* Gast: ein paar Sekunden lang neu verbinden, erst dann aufgeben */
  async _zurueck() {
    const ende = Date.now() + ZEIT.wieder;
    for (let n = 0; !this.zu && (n < 2 || Date.now() < ende); n++) {
      await warte(600);
      if (this.zu) return;
      try {
        const { s, rest } = await this.anruf();
        if (this.zu) { s.zu(); return; }
        this._nimmAuf('h', s);
        this.beiDa('h');
        rest.forEach(d => s.nimm(d));
        return;
      } catch (e) { if (e.art === 'voll') { this._aus(e.message); return; } }
    }
    if (!this.zu) this._aus(TEXT.weg);
  }

  _aus(text) { if (this.zu) return; this._ende(); this.beiAus(text); }

  _ende() {
    this.zu = true;
    clearInterval(this.takt);
    globalThis.removeEventListener?.('pagehide', this.seite);
    const leute = [...this.leute.values()], weg = this.weg;
    this.leute.clear();
    for (const g of leute) g.s.sende(steuer('tschuess'), true);
    setTimeout(() => { for (const g of leute) g.s.zu(); weg?.zu(); }, leute.length ? 200 : 0);   // der Abschied soll noch raus
  }

  sende(obj, { an = null, sicher = false } = {}) {
    if (this.zu) return;
    const text = JSON.stringify(obj);
    if (this.gastgeber && an !== null) this.leute.get(an)?.s.sende(text, sicher);
    else for (const g of this.leute.values()) g.s.sende(text, sicher);
  }

  schliesse() { if (!this.zu) this._ende(); }
}

export async function gastgeben() {
  const lokal = await eigenerServer();
  for (let n = 1; ; n++) {
    const L = new Leitung(neuerCode(), true);
    try {
      L.weg = await (lokal ? wsHost : peerHost)(L.code, L);
      return L;
    } catch (e) {
      L.schliesse();
      if (e.art !== 'belegt' || n >= VERSUCHE) throw e;
    }
  }
}

/* Verbindet und wartet auf das Willkommen des Gastgebers → { s, rest: früh eingetroffene Pakete } */
function begruesse(s) {
  return new Promise((ok, no) => {
    const rest = [];
    let fertig = false;
    const aus = art => { fertig = true; clearTimeout(wecker); s.ende = s.nimm = () => {}; s.zu(); no(fehler(art)); };
    const wecker = setTimeout(() => aus('direkt'), ZEIT.versuch);
    s.ende = () => aus('kein');
    s.nimm = d => {
      if (d._fh === 'voll') aus('voll');
      else if (d._fh === 'hallo') { fertig = true; clearTimeout(wecker); s.nimm = x => rest.push(x); ok({ s, rest }); }
      else if (!fertig && d._fh === undefined) rest.push(d);
    };
    s.vorab?.splice(0).forEach(d => s.nimm(d));
  });
}

export async function beitreten(code) {
  const c = sauberCode(code);
  if (!c) throw fehler('kein');
  const lokal = await eigenerServer(), wer = zufall();
  const anruf = async () => begruesse(await (lokal ? wsGast : peerGast)(c, wer));
  const { s, rest } = await anruf();
  const L = new Leitung(c, false);
  L.anruf = anruf;
  L._nimmAuf('h', s);
  const nimm = s.nimm;
  s.nimm = d => (d._fh === undefined ? rest.push(d) : nimm(d));
  // erst nach der Rückgabe melden, damit die Rückrufe schon gesetzt sind
  setTimeout(() => {
    if (L.zu || L.leute.get('h')?.s !== s) return;
    s.nimm = nimm;
    L.beiDa('h');
    rest.forEach(nimm);
  }, 0);
  return L;
}

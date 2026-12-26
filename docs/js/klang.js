/* Alle Klänge aus WebAudio: beim ersten Tipp vorrendern, im Spiel nur abspielen. */
const RATE = 44100, STIMMEN = 24, TAU = Math.PI * 2;
let zustand = 1;
const zuf = () => (zustand = (zustand * 16807) % 2147483647) / 2147483647;
const um = (v, anteil = .08) => v * (1 + (zuf() * 2 - 1) * anteil);

/* ---- Bausteine, alle auf einem OfflineAudioContext c ---- */
/* ein Rauschen für alle Kontexte: je Klang neu gewürfelt hielte es den Hauptfaden auf */
let rauschPuffer = null;
function rauschen(c) {
  if (!rauschPuffer) {
    rauschPuffer = c.createBuffer(1, RATE * 2, RATE);
    const d = rauschPuffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = zuf() * 2 - 1;
  }
  return rauschPuffer;
}
function huelle(c, ziel, t, pegel, dauer, an = .001) {
  const g = c.createGain();
  g.gain.setValueAtTime(0, 0);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(pegel, t + an);
  g.gain.exponentialRampToValueAtTime(pegel * .001, t + an + dauer);
  g.gain.linearRampToValueAtTime(0, t + an + dauer + .005);
  g.connect(ziel);
  return g;
}
function filter(c, ziel, typ, f, q = .7) {
  const n = c.createBiquadFilter();
  n.type = typ; n.frequency.value = f; n.Q.value = q; n.connect(ziel);
  return n;
}
/* gefiltertes Rauschen; f2 = Filterfrequenz gleitet dorthin */
function zisch(c, ziel, t, dauer, pegel, typ, f, { q = .7, f2, an = .001 } = {}) {
  const s = c.createBufferSource();
  s.buffer = rauschen(c); s.loop = true;
  const fi = filter(c, huelle(c, ziel, t, pegel, dauer, an), typ, f, q);
  if (f2) { fi.frequency.setValueAtTime(f, t); fi.frequency.exponentialRampToValueAtTime(f2, t + dauer); }
  s.connect(fi);
  s.start(t, zuf() * 1.5); s.stop(t + an + dauer + .01);
}
/* viele kurze Körnchen: Knirschen, Bröseln */
function koerner(c, ziel, t, dauer, zahl, f, pegel) {
  for (let i = 0; i < zahl; i++) zisch(c, ziel, t + (i + zuf() * .8) / zahl * dauer, .006 + zuf() * .008, pegel * (.3 + zuf() * .7), 'bandpass', um(f, .5), { q: 1.8, an: .0005 });
}
/* Ton mit gleitender Höhe */
function ton(c, ziel, t, dauer, pegel, f, { f2, art = 'sine', an = .001 } = {}) {
  const o = c.createOscillator();
  o.type = art;
  o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dauer * .8);
  o.connect(huelle(c, ziel, t, pegel, dauer, an));
  o.start(t); o.stop(t + an + dauer + .01);
}
/* Metallklang: unharmonische Teiltöne */
function blech(c, ziel, t, f, dauer, pegel, teile = [1, 1.47, 2.09, 2.56, 3.41]) {
  teile.forEach((v, i) => ton(c, ziel, t, dauer / (1 + i * .35), pegel / (1 + i * .5), um(f * v, .02)));
}
const klick = (c, ziel, t, f, pegel) => {
  zisch(c, ziel, t, .012, pegel, 'bandpass', um(f), { q: 2 });
  ton(c, ziel, t, .025, pegel * .35, um(f * .62), { art: 'triangle' });
};
/* Verzerrer: gibt tiefen Körpern Obertöne, die der Handylautsprecher wiedergibt */
function saett(c, ziel, hart = 2.5) {
  const w = c.createWaveShaper(), k = new Float32Array(513);
  for (let i = 0; i < k.length; i++) k[i] = Math.tanh((i / 256 - 1) * hart) / Math.tanh(hart);
  w.curve = k; w.connect(ziel);
  return w;
}

/* ---- Schüsse: Anriss, Körper, Mechanik, Hall-Anteil ---- */
function schussBau(c, aus, hall, p) {
  const roh = c.createGain(), send = c.createGain();
  roh.connect(aus); send.gain.value = p.hall; roh.connect(send); send.connect(hall());
  zisch(c, roh, 0, p.anriss, 1, 'highpass', um(p.anrissF), { an: .0003 });
  zisch(c, roh, 0, um(p.knallD), p.knall, 'lowpass', um(p.knallF), { f2: p.knallF * .18, q: .9 });
  zisch(c, roh, 0, p.knallD * .6, p.knall * .6, 'bandpass', um(p.mitte), { q: 1.1 });
  const s = saett(c, roh, p.hart);
  ton(c, s, 0, um(p.koerperD), p.koerper, um(p.ton), { f2: p.ton2, art: 'sine' });
  ton(c, s, 0, p.koerperD * .6, p.koerper * .5, um(p.ton * 2.1), { f2: p.ton2 * 2.4, art: 'triangle' });
  for (const [t, f, v] of p.mech) klick(c, roh, um(t, .1), f, v);
}
const SCHUESSE = {
  gewehr: { dauer: .5, spitze: .78, anriss: .012, anrissF: 2600, knall: .9, knallD: .085, knallF: 6500, mitte: 1500, koerper: .8, koerperD: .09, ton: 210, ton2: 70, hart: 3, hall: .16, mech: [[.035, 3200, .3], [.062, 2100, .22]] },
  pistole: { dauer: .6, spitze: .76, anriss: .009, anrissF: 3600, knall: .8, knallD: .07, knallF: 9000, mitte: 2600, koerper: .7, koerperD: .1, ton: 340, ton2: 110, hart: 2.5, hall: .22, mech: [[.05, 4200, .4], [.085, 2900, .3]] },
  schrot: { dauer: 1.3, spitze: .95, anriss: .025, anrissF: 1500, knall: 1.2, knallD: .28, knallF: 4200, mitte: 700, koerper: 1.3, koerperD: .32, ton: 150, ton2: 45, hart: 3.5, hall: .42, mech: [[.34, 1500, .28], [.47, 2300, .34]] },
  praezision: { dauer: 2.2, spitze: .97, anriss: .02, anrissF: 4200, knall: 1.1, knallD: .2, knallF: 11000, mitte: 2000, koerper: 1, koerperD: .24, ton: 260, ton2: 55, hart: 3, hall: .95, mech: [[.5, 2600, .2], [.66, 1900, .24]] },
};

/* ---- Alle übrigen Klänge: [Dauer, Spitzenpegel, Varianten, Bau(c, aus, hall, variante)] ---- */
const send = (c, hall, v) => { const g = c.createGain(); g.gain.value = v; g.connect(hall()); return g; };
const beide = (c, aus, hall, v) => { const g = c.createGain(); g.connect(aus); g.connect(send(c, hall, v)); return g; };
const noten = (c, z, liste, dauer, pegel, art = 'triangle') => liste.forEach(([t, f]) => {
  ton(c, z, t, dauer, pegel, f, { art, an: .006 });
  ton(c, z, t, dauer * .7, pegel * .25, f * 2.003, { an: .006 });
});
const einschlagBau = {
  metall: (c, z, h, v) => {
    const m = beide(c, z, h, .25);
    zisch(c, m, 0, .02, .8, 'highpass', 2500);
    blech(c, m, 0, [820, 1150, 640, 960][v], .28, .5);
    if (v === 3) ton(c, m, .02, .5, .35, 3400, { f2: 900, an: .03 }); // Querschläger
  },
  beton: (c, z, h, v) => {
    zisch(c, z, 0, .05, 1, 'bandpass', um(1700, .2), { q: .8 });
    zisch(c, z, .01, .2, .25, 'highpass', 3000, { an: .02 });
    ton(c, z, 0, .05, .4, um(300), { f2: 120 });
    if (v === 3) ton(c, beide(c, z, h, .4), .03, .45, .3, 4200, { f2: 1300, an: .05 });
  },
  holz: (c, z) => {
    zisch(c, z, 0, .02, .7, 'bandpass', um(2400, .2));
    ton(c, z, 0, .09, .8, um(430, .15), { f2: 260 });
    ton(c, z, 0, .05, .4, um(910, .15), { art: 'triangle' });
  },
  wasser: (c, z) => {
    zisch(c, z, 0, .16, .8, 'bandpass', um(1100, .2), { f2: 420, q: 1.5, an: .006 });
    zisch(c, z, .03, .3, .3, 'highpass', 2500, { an: .04 });
    ton(c, z, .02, .09, .35, um(380), { f2: 950, an: .008 });
  },
  glas: (c, z, h, v) => {
    const m = beide(c, z, h, .15);
    zisch(c, m, 0, .012, .7, 'highpass', 5000, { an: .0003 });
    blech(c, m, 0, um(3300, .15), .14, .45, [1, 1.51, 2.27]);
    for (let i = 0; i < 4 + v; i++) ton(c, m, .02 + zuf() * .22, um(.05, .4), .18 * zuf() + .05, 3500 + zuf() * 4500); // Splitter
  },
  schnee: (c, z) => {
    zisch(c, z, 0, .07, .8, 'lowpass', um(2600, .2), { an: .004 });
    koerner(c, z, 0, .14, 14, 1900, .55);
    ton(c, z, 0, .06, .3, um(210), { f2: 110 });
  },
  erde: (c, z) => {
    ton(c, saett(c, z), 0, .09, .9, um(190, .15), { f2: 75 });
    zisch(c, z, 0, .08, .9, 'lowpass', um(900, .2));
    koerner(c, z, .02, .16, 6, 1300, .25);
  },
  blatt: (c, z) => {
    zisch(c, z, 0, .09, .6, 'bandpass', um(3800, .2), { q: .9, an: .008 });
    for (let i = 0; i < 6; i++) zisch(c, z, .01 + zuf() * .2, um(.04, .4), .2 + zuf() * .4, 'highpass', um(3000, .4), { an: .006 });
  },
};
const schrittBau = {
  beton: (c, z) => {
    zisch(c, z, 0, .035, .9, 'bandpass', um(1300, .2), { q: 1 });
    ton(c, z, 0, .045, .5, um(260, .15), { f2: 130 });
    blech(c, z, .004, um(2100, .15), .03, .12, [1, 1.53]);
    zisch(c, z, .025, .05, .2, 'highpass', 4000, { an: .01 });
  },
  metall: (c, z, h) => {
    const m = beide(c, z, h, .12);
    zisch(c, m, 0, .02, .7, 'bandpass', um(2200, .2));
    blech(c, m, 0, um(410, .12), .16, .45, [1, 1.62, 2.71, 3.9]);
  },
  holz: (c, z) => {
    zisch(c, z, 0, .018, .6, 'bandpass', um(1800, .2));
    ton(c, z, 0, .08, .8, um(290, .15), { f2: 190 });
    ton(c, z, 0, .045, .3, um(720, .15), { art: 'triangle' });
    zisch(c, z, .02, .04, .15, 'bandpass', um(900, .2), { q: 5, an: .01 });
  },
  glas: (c, z, h) => {
    const m = beide(c, z, h, .1);
    zisch(c, m, 0, .018, .8, 'bandpass', um(3000, .2));
    ton(c, m, 0, .05, .4, um(520, .1), { f2: 380 });
    blech(c, m, .003, um(2900, .15), .09, .22, [1, 1.58, 2.4]);
  },
  schnee: (c, z) => { // Knirschen: erst die Ferse, dann der Ballen
    zisch(c, z, 0, .12, .35, 'lowpass', um(2200, .2), { an: .02 });
    koerner(c, z, 0, .08, 14, 1700, .7);
    koerner(c, z, .09, .1, 12, 2300, .5);
  },
  erde: (c, z) => {
    ton(c, saett(c, z), 0, .07, .8, um(170, .15), { f2: 85 });
    zisch(c, z, 0, .07, .7, 'lowpass', um(800, .2), { an: .004 });
    koerner(c, z, .015, .08, 4, 1500, .2);
  },
  blatt: (c, z) => {
    zisch(c, z, 0, .1, .5, 'bandpass', um(3400, .2), { q: .8, an: .02 });
    for (let i = 0; i < 5; i++) zisch(c, z, zuf() * .12, um(.03, .4), .15 + zuf() * .35, 'highpass', um(2800, .4), { an: .005 });
  },
  wasser: (c, z) => {
    zisch(c, z, 0, .12, .8, 'bandpass', um(1300, .2), { f2: 500, q: 1.3, an: .008 });
    zisch(c, z, .02, .16, .25, 'highpass', 2800, { an: .03 });
    ton(c, z, .03, .06, .2, um(520), { f2: 1100, an: .006 });
  },
};
const KLAENGE = {
  treffer: [.09, .7, 1, (c, z) => { ton(c, z, 0, .045, .8, 2350, { art: 'triangle' }); zisch(c, z, 0, .008, .5, 'highpass', 5000); }],
  kopf: [.4, .7, 1, (c, z) => { blech(c, z, 0, 2900, .32, .6, [1, 1.34, 1.79, 2.41]); zisch(c, z, 0, .012, .7, 'highpass', 5000); ton(c, z, .045, .15, .35, 4350); }],
  tot: [.6, .75, 1, (c, z, h) => { const m = beide(c, z, h, .18); noten(c, m, [[0, 660], [.11, 990]], .3, .7); zisch(c, m, 0, .03, .4, 'highpass', 3000); ton(c, saett(c, m), .11, .18, .4, 220, { f2: 110 }); }],
  getroffen: [.35, .72, 3, (c, z) => { const s = saett(c, z, 3); ton(c, s, 0, .14, .9, um(170), { f2: 75 }); zisch(c, z, 0, .07, .6, 'lowpass', um(1400)); blech(c, z, 0, um(330, .15), .22, .3, [1, 1.51, 2.33]); }],
  leer: [.12, .4, 1, (c, z) => { klick(c, z, 0, 2600, .9); klick(c, z, .05, 1500, .4); }],
  wechsel: [.4, .45, 1, (c, z) => { zisch(c, z, 0, .12, .25, 'bandpass', 900, { f2: 2500, an: .05 }); klick(c, z, .15, 1800, .7); klick(c, z, .26, 2900, .9); }],
  sprung: [.3, .35, 2, (c, z) => { zisch(c, z, 0, .14, .5, 'bandpass', 600, { f2: 1900, an: .04 }); klick(c, z, 0, 1300, .5); ton(c, z, 0, .12, .2, um(500), { f2: 900, art: 'triangle' }); }],
  landung: [.35, .6, 2, (c, z) => { ton(c, saett(c, z), 0, .12, .8, um(160), { f2: 70 }); zisch(c, z, 0, .09, .7, 'lowpass', um(2000)); blech(c, z, .01, um(520), .14, .25, [1, 1.6, 2.7]); }],
  fund: [.6, .55, 1, (c, z, h) => { const m = beide(c, z, h, .2); noten(c, m, [[0, 660], [.07, 880], [.14, 1320]], .28, .6); klick(c, m, 0, 3000, .5); }],
  granate: [.5, .5, 1, (c, z) => { klick(c, z, 0, 3800, .9); blech(c, z, .03, 2400, .12, .35, [1, 1.58]); zisch(c, z, .1, .22, .5, 'bandpass', 500, { f2: 1800, q: 1.2, an: .1 }); }],
  knopf: [.08, .28, 1, (c, z) => { ton(c, z, 0, .04, .7, 900, { f2: 1300, art: 'triangle', an: .003 }); }],
  start: [1.2, .55, 1, (c, z, h) => { const m = beide(c, z, h, .25); noten(c, m, [[0, 392], [.14, 523], [.28, 784]], .5, .6); blech(c, m, .28, 784, .6, .2); }],
  ende: [2.4, .65, 1, (c, z, h) => { const m = beide(c, z, h, .3); noten(c, m, [[0, 784], [.22, 659], [.44, 523]], .45, .55); noten(c, m, [[.72, 392], [.72, 494], [.72, 587]], 1.1, .4); }],
  serie: [.8, .6, 1, (c, z, h) => { const m = beide(c, z, h, .2); noten(c, m, [[0, 784], [.08, 988], [.16, 1175], [.24, 1568]], .3, .55, 'square'); }],
  /* Modi: Nebelhorn vor der Zone, Böe im Sturm, Glocke für Neues, Fanfare, Alarm, Münzen */
  warnung: [3, .75, 1, (c, z, h) => { const m = beide(c, z, h, .5), f = filter(c, m, 'lowpass', 620, .9); for (const [t, d] of [[0, 1], [1.25, 1.3]]) for (const [q, p] of [[92, .5], [138, .38], [184.6, .2]]) ton(c, f, t, d, p, q, { art: 'sawtooth', an: .09 }); }],
  sturm: [.8, .8, 2, (c, z) => { zisch(c, z, 0, .55, 1.1, 'bandpass', um(420), { f2: 1100, q: 1.1, an: .09 }); zisch(c, z, .03, .3, .5, 'highpass', 3600, { an: .06 }); ton(c, saett(c, z), 0, .2, .5, um(120), { f2: 60 }); }],
  gong: [1.6, .5, 1, (c, z, h) => { const m = beide(c, z, h, .3); blech(c, m, 0, 523, 1.1, .6, [1, 2.01, 2.98, 4.2]); blech(c, m, .16, 659, 1, .4, [1, 2.01, 2.98]); }],
  erobert: [2, .65, 1, (c, z, h) => { const m = beide(c, z, h, .3); noten(c, m, [[0, 523], [.12, 659], [.24, 784], [.4, 1047]], .4, .5, 'square'); noten(c, m, [[.4, 523], [.4, 659], [.4, 784]], .9, .32); }],
  alarm: [.9, .5, 1, (c, z, h) => { const m = beide(c, z, h, .18); noten(c, m, [[0, 622], [.16, 466], [.32, 622], [.48, 466]], .2, .5, 'square'); }],
  stufe: [.8, .5, 1, (c, z, h) => { const m = beide(c, z, h, .2); klick(c, m, 0, 1800, .8); klick(c, m, .1, 2900, .9); noten(c, m, [[.1, 587], [.18, 880]], .3, .5); }],
  muenzen: [1.2, .6, 1, (c, z, h) => { const m = beide(c, z, h, .25); [0, .07, .13, .22, .33].forEach((t, i) => blech(c, m, t, 2300 + i * 340, .35, .4, [1, 1.47, 2.09])); noten(c, m, [[.1, 988], [.2, 1319]], .5, .4); }],
  knall: [2.6, .98, 2, (c, z, h) => {
    const m = beide(c, z, h, .55), s = saett(c, m, 4);
    zisch(c, m, 0, .04, 1, 'highpass', 1800, { an: .0005 });
    zisch(c, s, 0, .9, 1.2, 'lowpass', um(3200), { f2: 180 });
    ton(c, s, 0, .8, 1.3, um(95), { f2: 32 });
    ton(c, s, 0, .4, .7, um(240), { f2: 80, art: 'triangle' });
    for (let i = 0; i < 14; i++) klick(c, m, .12 + zuf() * .9, 900 + zuf() * 3000, .25 * zuf()); // Trümmer
  }],
  /* Nachladen über 2 s; andere Dauer = andere Abspielrate */
  laden: [2, .5, 1, (c, z) => {
    klick(c, z, .08, 2400, .8); zisch(c, z, .12, .16, .25, 'bandpass', 1600, { f2: 700, an: .03 });
    klick(c, z, .55, 900, .5);
    zisch(c, z, .95, .12, .25, 'bandpass', 800, { f2: 1800, an: .04 });
    klick(c, z, 1.1, 1300, 1); ton(c, z, 1.1, .08, .4, 320, { f2: 150 });
    klick(c, z, 1.55, 2100, .7); zisch(c, z, 1.57, .08, .3, 'bandpass', 2600);
    klick(c, z, 1.78, 3100, 1); blech(c, z, 1.78, 1700, .1, .25, [1, 1.6]);
  }],
  moewe: [1.9, .5, 2, (c, z, h, v) => {
    const m = beide(c, z, h, .5), n = v ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const t = i * .38 + zuf() * .05, o = c.createOscillator(), g = huelle(c, filter(c, m, 'bandpass', 2000, 1.2), t, .7, .3, .05);
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(um(1100), t); o.frequency.linearRampToValueAtTime(um(1750), t + .08); o.frequency.linearRampToValueAtTime(um(1050), t + .34);
      o.connect(g); o.start(t); o.stop(t + .4);
    }
  }],
  tau: [1.6, .45, 2, (c, z) => { // Knarzen: unregelmäßige Ruckler auf schmalem Band
    let t = .02;
    while (t < 1.3) {
      const p = Math.sin(Math.PI * t / 1.35);
      zisch(c, z, t, .03, p, 'bandpass', um(520, .1), { q: 9 });
      zisch(c, z, t, .02, p * .5, 'bandpass', um(1350, .1), { q: 9 });
      t += um(.03 + .03 * (1 - p), .4);
    }
  }],
  horn: [5.5, .5, 1, (c, z, h) => {
    const g = c.createGain(), tp = filter(c, beide(c, g, h, .9), 'lowpass', 900);
    g.gain.value = .6; g.connect(z);
    const e = c.createGain(); e.connect(tp);
    e.gain.setValueAtTime(0, 0); e.gain.linearRampToValueAtTime(.5, .5); e.gain.setValueAtTime(.5, 2.8); e.gain.linearRampToValueAtTime(0, 3.8);
    for (const f of [116, 117.2, 174.5]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(e); o.start(0); o.stop(3.9); }
  }],
};
/* ---- Klänge, die nur eine Welt braucht; h ist ihr Hall ---- */
const WELTKLAENGE = {
  seil: [2.2, .45, 2, (c, z, h) => { // Stahlseil: ruckelndes Knarren mit hellem Nachsingen
    const m = beide(c, z, h, .3), f = um(690, .1);
    let t = .02;
    while (t < 1.4) {
      const p = Math.sin(Math.PI * t / 1.45);
      zisch(c, m, t, .04, p, 'bandpass', um(f, .04), { q: 14 });
      zisch(c, m, t, .025, p * .6, 'bandpass', um(f * 2.76, .04), { q: 14 });
      t += um(.045, .5);
    }
    ton(c, m, .1, 1.5, .06, f * 1.5, { f2: f * 1.38, an: .4 });
  }],
  gondel: [1.8, .45, 2, (c, z, h, v) => { // Klappern über die Rollen
    const m = beide(c, z, h, .35);
    for (let i = 0, t = 0; i < 5 + v * 2; i++, t += um(i % 2 ? .24 : .11, .2)) {
      blech(c, m, t, um(560, .15), .12, .5 * (.5 + zuf() * .5), [1, 1.44, 2.3, 3.1]);
      zisch(c, m, t, .02, .4, 'bandpass', um(1500, .3));
    }
  }],
  tropfen_markt: [.3, .4, 4, (c, z, h) => {
    const m = beide(c, z, h, .15);
    ton(c, m, 0, .045, .8, um(900, .35), { f2: um(2100, .3), an: .002 });
    zisch(c, m, 0, .006, .5, 'highpass', 4000);
  }],
  donner: [6, .55, 2, (c, z, h) => {
    const s = saett(c, filter(c, beide(c, z, h, .5), 'lowpass', 750), 3);
    for (const [t, d, p] of [[0, 1.6, .5], [um(.5, .4), 2.4, 1], [um(1.7, .3), 3, .6], [um(2.6, .2), 2.4, .3]]) {
      zisch(c, s, t, d, p * 1.4, 'lowpass', um(520, .25), { f2: 170, an: .12 });
      ton(c, s, t, d * .7, p * .4, um(75, .3), { f2: 45, an: .15 });
    }
  }],
  tropfen_palmen: [1.2, .4, 4, (c, z, h) => {
    const m = beide(c, z, h, .9), f = um(1000, .35);
    ton(c, m, 0, .07, .8, f, { f2: f * 2, an: .003 });
    if (zuf() > .5) ton(c, m, um(.13, .3), .05, .3, f * 1.3, { f2: f * 2.2, an: .003 });
  }],
  vogel: [2.4, .45, 4, (c, z, h, v) => {
    const m = beide(c, z, h, .7);
    let t = .02;
    for (let i = 0; i < [3, 5, 2, 7][v]; i++) {
      const d = [.12, .06, .3, .045][v], f = um([2600, 3900, 1500, 3200][v], .1);
      const o = c.createOscillator();
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * [1.35, .75, 1.5, 1.2][v], t + d * .5);
      o.frequency.exponentialRampToValueAtTime(f * [.95, .9, 1.05, .8][v], t + d);
      o.connect(huelle(c, m, t, .6, d, d * .2)); o.start(t); o.stop(t + d * 1.3);
      t += d + um([.09, .05, .25, .035][v], .3);
    }
  }],
  knack: [1.1, .4, 3, (c, z, h) => { // Glasdach arbeitet in der Sonne
    const m = beide(c, z, h, .8);
    klick(c, m, 0, um(2700, .3), 1);
    blech(c, m, 0, um(1900, .3), .09, .3, [1, 1.83, 2.9]);
    if (zuf() > .4) klick(c, m, um(.12, .5), um(3500, .3), .4);
  }],
};
Object.assign(KLAENGE, WELTKLAENGE);
for (const [art, p] of Object.entries(SCHUESSE)) KLAENGE['schuss_' + art] = [p.dauer, p.spitze, 4, (c, z, h) => schussBau(c, z, h, p)];
const EINSCHLAG_DAUER = { metall: .65, beton: .65, glas: .55, holz: .45, wasser: .45, schnee: .25, erde: .3, blatt: .35 };
const SCHRITT_DAUER = { metall: .25, beton: .14, holz: .15, glas: .2, schnee: .24, erde: .14, blatt: .2, wasser: .22 };
for (const [s, bau] of Object.entries(einschlagBau)) KLAENGE['einschlag_' + s] = [EINSCHLAG_DAUER[s], .6, 4, bau];
for (const [s, bau] of Object.entries(schrittBau)) KLAENGE['schritt_' + s] = [SCHRITT_DAUER[s], .4, 5, bau];

/* Hall zwischen Blechwänden am Wasser: dichte frühe Echos, dunkler werdender Nachklang */
function impuls(c) {
  const dauer = 1.6, b = c.createBuffer(2, RATE * dauer, RATE);
  for (let k = 0; k < 2; k++) {
    const d = b.getChannelData(k);
    let tief = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / RATE, a = .12 + .75 * Math.exp(-t * 3);
      tief += a * (zuf() * 2 - 1 - tief);
      d[i] = t < .012 ? 0 : tief * Math.exp(-t * 4.2) * .5;
    }
    for (const [t, v] of [[.023, .8], [.041, -.6], [.067, .55], [.093, -.4], [.135, .45], [.21, -.3], [.31, .22]]) {
      const i = Math.round(um(t, .06) * RATE);
      for (let j = 0; j < 90; j++) d[i + j] += v * (zuf() * 2 - 1) * Math.exp(-j / 30);
    }
  }
  return b;
}

/* Hall der anderen Welten: dauer, abkling, hell (0…1, Anteil Höhen), duenn (Tiefen weg),
   echos [s, Pegel, Länge in Samples]; mehr = längere Schussklänge, anteil = Faktor auf den Hallweg */
const HALL = {
  gipfel: { dauer: 2.8, abkling: 1.7, hell: .3, duenn: .12, grund: .16, mehr: 2.2, anteil: 1.6,
    echos: [[.39, .9, 500], [.74, -.6, 900], [1.18, .42, 1400], [1.85, .22, 2200]] },
  markt: { dauer: .45, abkling: 11, hell: .5, duenn: .04, grund: .6, mehr: 0, anteil: .9,
    echos: [[.009, .9, 60], [.017, -.8, 60], [.026, .7, 80], [.038, -.5, 80], [.055, .35, 100]] },
  palmen: { dauer: 2.2, abkling: 2.6, hell: .92, duenn: .1, grund: .45, mehr: .9, anteil: 1.25,
    echos: [[.031, .6, 40], [.052, .55, 40], [.079, -.5, 50], [.114, .4, 50], [.163, -.3, 60]] },
};
function impulsWelt(c, p) {
  const b = c.createBuffer(1, Math.round(RATE * p.dauer), RATE); // einkanalig: gerechnet wird ohnehin in Mono
  {
    const d = b.getChannelData(0);
    let tief = 0, grund = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / RATE;
      tief += p.hell * (zuf() * 2 - 1 - tief); grund += p.duenn * (tief - grund);
      d[i] = t < .008 ? 0 : (tief - grund) * Math.exp(-t * p.abkling) * p.grund * Math.min(1, t / .06);
    }
    for (const [t, v, len] of p.echos) {
      const i = Math.round(um(t, .05) * RATE);
      let x = 0;
      for (let j = 0; j < len * 3 && i + j < d.length; j++) { x += p.hell * (zuf() * 2 - 1 - x); d[i + j] += v * x * Math.exp(-j / len); }
    }
  }
  return b;
}

const atem = () => new Promise(r => setTimeout(r, 0));

/* anders: { mehr: Sekunden länger, anteil: Faktor vor dem Hall } für die Säle der Welten */
async function rendere(name, ir, anders) {
  const [laenge, spitze, anzahl, bau] = KLAENGE[name], dauer = laenge + (anders?.mehr || 0);
  const liste = [];
  for (let v = 0; v < anzahl; v++) {
    if (anders) await atem();
    const c = new OfflineAudioContext(1, Math.ceil(dauer * RATE), RATE);
    let saal = null;
    const hall = () => {
      if (!saal) {
        const falt = c.createConvolver();
        falt.buffer = ir; falt.connect(c.destination);
        saal = c.createGain(); saal.gain.value = anders?.anteil ?? 1; saal.connect(falt);
      }
      return saal;
    };
    bau(c, c.destination, hall, v);
    const b = await c.startRendering(), d = b.getChannelData(0);
    let max = 0;
    for (let i = 0; i < d.length; i++) max = Math.max(max, Math.abs(d[i]));
    const f = max > 0 ? spitze / max : 0, ab = Math.min(d.length, Math.round(RATE * Math.min(.08, dauer * .2)));
    for (let i = 0; i < d.length; i++) d[i] *= f * Math.min(1, (d.length - i) / ab);
    liste.push(b);
  }
  return liste;
}

/* ---- Umgebungen. Die Schleifen rechnen in Häppchen (yield), damit kein Bild ausfällt ---- */
const HAPPEN = 4095;
/* Endlosschleife mit weicher Nahtstelle; naht false für Töne, die von selbst aufgehen */
function* schleife(ctx, sek, forme, naht = true) {
  const n = Math.round(sek * ctx.sampleRate), ueber = naht ? Math.round(.5 * ctx.sampleRate) : 0, d = new Float32Array(n + ueber);
  yield* forme(d, ctx.sampleRate);
  for (let i = 0; i < ueber; i++) { const t = i / ueber; d[i] = d[i] * Math.sqrt(t) + d[n + i] * Math.sqrt(1 - t); }
  const b = ctx.createBuffer(1, n, ctx.sampleRate);
  b.copyToChannel(d.subarray(0, n), 0);
  return b;
}
async function haeppchen(gen) {
  for (;;) {
    const bis = performance.now() + 4;
    do { const r = gen.next(); if (r.done) return r.value; } while (performance.now() < bis);
    await atem();
  }
}
const zz = () => Math.random() * 2 - 1;
/* streut kurze Ereignisse in d: je Sekunde `dichte`, ereignis(i ab Beginn, Anteil 0…1) */
function* streue(d, r, dichte, sek, pegel, ereignis) {
  for (let k = 0, zahl = Math.round(d.length / r * dichte); k < zahl; k++) {
    const s = Math.floor(Math.random() * d.length), len = Math.round(sek() * r), v = pegel(), e = ereignis(r);
    for (let i = 0; i < len && s + i < d.length; i++) d[s + i] += e(i, i / len) * v;
    if (!(k & 31)) yield;
  }
}

/* Freihafen: Schwappen an der Kaimauer und Wind */
function* wellen(d, r) {
  let a = 0, b = 0;
  for (let i = 0; i < d.length; i++) { a += .09 * (zz() - a); b += .02 * (a - b); d[i] = (a - b) * .25; if (!(i & HAPPEN)) yield; }
  for (let t = .3; t < d.length / r - 1; t += .7 + Math.random() * 1.5) {
    const v = .3 + Math.random() * .7, len = Math.round((.5 + Math.random() * .7) * r), k = .06 + Math.random() * .2;
    let x = 0, y = 0;
    for (let i = 0, s = Math.round(t * r); i < len && s + i < d.length; i++) {
      x += k * (zz() - x); y += .03 * (x - y);
      d[s + i] += (x - y) * v * Math.sin(Math.PI * Math.sqrt(i / len)) ** 2;
      if (!(i & HAPPEN)) yield;
    }
  }
}
function* wind(d, r) {
  let a = 0, b = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / r, k = .045 + .02 * Math.sin(TAU * t / 5.7) + .012 * Math.sin(TAU * t / 2.3);
    a += k * (zz() - a); b += k * (a - b);
    d[i] = b * (.7 + .3 * Math.sin(TAU * t / 8.5));
    if (!(i & HAPPEN)) yield;
  }
}
/* Gipfel: Böen, die anschwellen und heller werden, mit dünnem Pfeifen am Grat */
function* boeen(d, r) {
  const sek = d.length / r - .5;
  let a = 0, b = 0, tief = 0, p1 = 0, p2 = 0;
  for (let i = 0; i < d.length; i++) {
    const u = TAU * i / r / sek, boe = Math.max(0, .5 + .34 * Math.sin(u * 2) + .26 * Math.sin(u * 5 + 2) + .14 * Math.sin(u * 11 + 4));
    const k = .03 + .09 * boe * boe;
    a += k * (zz() - a); b += k * (a - b); tief += .02 * (b - tief);
    const f = 2 * Math.sin(Math.PI * (620 + 520 * boe + 60 * Math.sin(u * 23)) / r), x = zz() * .03;
    p1 += f * p2; p2 += f * (x - p1 - .06 * p2); // schmales Band
    d[i] = (b - tief) * (.25 + 1.3 * boe) + p2 * .09 * boe ** 3;
    if (!(i & HAPPEN)) yield;
  }
}
/* dumpfe Weite: leises Rauschen zwischen 180 und 450 Hz */
function* weite(d) {
  let a = 0, b = 0, c = 0;
  for (let i = 0; i < d.length; i++) { a += .06 * (zz() - a); b += .06 * (a - b); c += .025 * (b - c); d[i] = (b - c) * 1.6; if (!(i & HAPPEN)) yield; }
}
/* Markt: Regenschleier, Spritzer auf dem Pflaster, dumpfes Trommeln auf den Markisen */
function* regen(d, r) {
  let a = 0, b = 0;
  for (let i = 0; i < d.length; i++) { const x = zz(); a += .55 * (x - a); b += .12 * (a - b); d[i] = (a - b) * .2; if (!(i & HAPPEN)) yield; }
  yield* streue(d, r, 260, () => .002 + Math.random() * .004, () => Math.random() ** 3 * .7, () => { let x = 0; return (i, t) => { const y = zz(), h = y - x; x = y; return h * .5 * (1 - t) ** 2; }; });
}
function* markise(d, r) {
  yield* streue(d, r, 42, () => .012 + Math.random() * .025, () => .15 + Math.random() ** 2 * .8, () => {
    const f = TAU * (240 + Math.random() * 420) / r; let x = 0;
    return (i, t) => { x += .18 * (zz() - x); return (x + Math.sin(f * i) * .25) * (1 - t) ** 3; };
  });
}
/* Neonbrummen: ganze Hertz und ganze Sekunden, deshalb ohne Naht */
function* neon(d, r) {
  for (let i = 0; i < d.length; i++) {
    const t = i / r, w = TAU * t;
    let v = .3 * Math.sin(w * 100) + .5 * Math.sin(w * 300) + .35 * Math.sin(w * 400) + .18 * Math.sin(w * 700) + .1 * Math.sin(w * 1100);
    const flackert = (t % 4 > 2.6 && t % 4 < 2.85) ? (Math.sin(w * 17) > 0 ? .25 : 1.3) : 1;
    v *= .22 * flackert;
    if (flackert !== 1 && Math.random() < .004) v += zz() * .5;
    d[i] = v;
    if (!(i & HAPPEN)) yield;
  }
}
/* Palmenhaus: Becken (viele kleine Bläschen und ein dünner Strahl) und die Luft der Halle */
function* becken(d, r) {
  let a = 0, b = 0;
  for (let i = 0; i < d.length; i++) { a += .3 * (zz() - a); b += .08 * (a - b); d[i] = (a - b) * .09 * (1 + .4 * Math.sin(TAU * i / r * 1.7) * Math.sin(TAU * i / r * .41)); if (!(i & HAPPEN)) yield; }
  yield* streue(d, r, 55, () => .012 + Math.random() * .03, () => .04 + Math.random() ** 2 * .3, () => {
    const f = 500 + Math.random() * 1500; let ph = 0;
    return (i, t) => { ph += TAU * f * (1 + t * .8) / r; return Math.sin(ph) * Math.sin(Math.PI * Math.sqrt(t)); };
  });
}
function* hallenluft(d, r) {
  let a = 0, b = 0, c = 0;
  for (let i = 0; i < d.length; i++) { a += .09 * (zz() - a); b += .09 * (a - b); c += .03 * (b - c); d[i] = (b - c) * (.8 + .2 * Math.sin(TAU * i / r / 6)); if (!(i & HAPPEN)) yield; }
}

/* schleifen: [Name, Sekunden, Form, Pegel, naht]  ab und zu: [Klang, erstmals nach s, Abstand min, max, Pegel] */
const UMGEBUNG = {
  hafen: {
    schleifen: [['wellen', 13, wellen, .28], ['wind', 17, wind, .2]],
    ab: [['moewe', 7, 12, 35, .22], ['tau', 11, 9, 28, .2], ['horn', 70, 110, 260, .22]],
  },
  gipfel: {
    schleifen: [['boeen', 19, boeen, .42], ['weite', 11, weite, .16]],
    ab: [['seil', 5, 9, 24, .2], ['gondel', 9, 14, 34, .17]],
  },
  markt: {
    schleifen: [['regen', 11, regen, .3], ['markise', 9, markise, .14], ['neon', 8, neon, .04, false]],
    ab: [['tropfen_markt', 2, .7, 3.5, .16], ['donner', 12, 25, 70, .32]],
  },
  palmen: {
    schleifen: [['becken', 13, becken, .3], ['hallenluft', 12, hallenluft, .12]],
    ab: [['vogel', 2, 3, 11, .17], ['tropfen_palmen', 1.5, 1.5, 6, .17], ['knack', 8, 10, 30, .15]],
  },
};

export class Klang {
  constructor() {
    this.ctx = null; this.fertig = false; this.bereit = null;
    this.puffer = {}; this.letzte = {}; this.stimmen = []; this.bett = null;
    this.art = 'hafen'; this.saele = {}; this.impulse = {}; this.schleifen = {}; this.werkstatt = {}; this.schlange = Promise.resolve();
    this.pegel = .8; this.umg = false; this.ohr = [0, 0, 0];
  }

  /* Beim ersten Tipp aufrufen (und gefahrlos bei jedem weiteren). Gibt ein Versprechen aufs Vorrendern zurück. */
  entsperre() {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return Promise.resolve();
    if (!this.ctx) {
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.#kette();
      const wecke = () => { if (this.ctx.state !== 'running' && this.ctx.state !== 'closed' && !globalThis.document?.hidden) this.ctx.resume().catch(() => {}); };
      for (const e of ['visibilitychange', 'pointerdown', 'pointerup', 'touchend', 'keydown']) globalThis.document?.addEventListener(e, wecke, true);
      globalThis.addEventListener?.('pageshow', wecke);
      globalThis.addEventListener?.('focus', wecke);
      this.ctx.addEventListener('statechange', () => { if (this.ctx.state === 'interrupted') wecke(); });
      this.wecke = wecke;
    }
    this.wecke();
    /* iOS gibt den Ton erst frei, wenn in der Geste etwas gespielt wird */
    const s = this.ctx.createBufferSource();
    s.buffer = this.ctx.createBuffer(1, 1, this.ctx.sampleRate); s.connect(this.ctx.destination); s.start();
    return (this.bereit ||= this.#vorrendern().catch(e => console.warn('Klang:', e)));
  }

  async #vorrendern() {
    zustand = 4711;
    const vor = new OfflineAudioContext(2, 1, RATE), ir = impuls(vor);
    await Promise.all(Object.keys(KLAENGE).filter(n => !WELTKLAENGE[n]).map(async n => { this.puffer[n] = await rendere(n, ir); }));
    this.fertig = true;
    if (this.umg) this.#bettAn();
    if (this.art !== 'hafen') this.vorbereite(this.art);
  }

  /* Welt wählen: Umgebung und Hall. Gerechnet wird erst, wenn der Ton entsperrt ist. */
  welt(id) {
    const art = Object.hasOwn(UMGEBUNG, id) ? id : 'hafen';
    if (art === this.art) return;
    this.art = art;
    if (!this.fertig) return;
    if (this.umg) this.#bettAn(); // die alte Umgebung läuft, bis die neue fertig ist
    this.vorbereite(art);
  }

  /* Alles, was eine Welt zusätzlich braucht: erst die Umgebung, danach der Hall */
  vorbereite(art) {
    return Promise.all([this.#stoffUmgebung(art), this.#stoffHall(art)]);
  }

  /* je Aufgabe nur einmal und nie zwei zugleich */
  #einmal(name, tu) {
    if (!this.fertig) return Promise.resolve();
    return (this.werkstatt[name] ||= (this.schlange = this.schlange.then(tu).catch(e => { console.warn('Klang:', e); delete this.werkstatt[name]; })));
  }

  #stoffUmgebung(art) {
    return this.#einmal('umgebung ' + art, async () => {
      const u = UMGEBUNG[art];
      for (const [n, sek, forme, , naht] of u.schleifen) this.schleifen[n] ||= await haeppchen(schleife(this.ctx, sek, forme, naht));
      for (const [n] of u.ab) if (WELTKLAENGE[n]) this.puffer[n] ||= await rendere(n, this.#impuls(art), {});
    });
  }

  #stoffHall(art) {
    const p = HALL[art];
    return p ? this.#einmal('hall ' + art, async () => {
      const saal = {};
      for (const n of [...Object.keys(SCHUESSE).map(a => 'schuss_' + a), 'knall']) saal[n] = await rendere(n, this.#impuls(art), p);
      this.saele[art] = saal;
    }) : Promise.resolve();
  }

  #impuls(art) {
    return HALL[art] ? (this.impulse[art] ||= impulsWelt(this.ctx, HALL[art])) : null;
  }

  #kette() {
    const c = this.ctx;
    this.haupt = c.createGain(); this.haupt.gain.value = this.pegel;
    const k = c.createDynamicsCompressor();
    k.threshold.value = -14; k.knee.value = 8; k.ratio.value = 12; k.attack.value = .002; k.release.value = .18;
    const hp = filter(c, k, 'highpass', 70);
    /* Sicherung hinter dem Begrenzer: die ersten Millisekunden rutschen ihm sonst durch */
    const w = c.createWaveShaper(), kurve = new Float32Array(1025);
    for (let i = 0; i < kurve.length; i++) {
      const x = i / 512 - 1, a = Math.abs(x);
      kurve[i] = a < .8 ? x : Math.sign(x) * (.8 + .18 * Math.tanh((a - .8) / .18));
    }
    w.curve = kurve;
    k.connect(w); w.connect(this.haupt); this.haupt.connect(c.destination);
    this.ein = hp;
  }

  laut(v) {
    const vorher = this.pegel;
    this.pegel = Math.min(1, Math.max(0, +v || 0));
    if (!this.ctx) return;
    this.haupt.gain.setTargetAtTime(this.pegel, this.ctx.currentTime, .03);
    if (!this.pegel) { this.#bettAus(); for (const s of this.stimmen.splice(0)) s.stopp(); }
    else if (!vorher && this.umg) this.#bettAn();
  }

  hoerer(pos, blick) {
    this.ohr = [pos.x ?? pos[0], pos.y ?? pos[1], pos.z ?? pos[2]];
    const l = this.ctx?.listener;
    if (!l) return;
    const [x, y, z] = this.ohr, fx = -Math.sin(blick), fz = -Math.cos(blick);
    if (l.positionX) {
      const t = this.ctx.currentTime;
      for (const [p, w] of [[l.positionX, x], [l.positionY, y], [l.positionZ, z], [l.forwardX, fx], [l.forwardY, 0], [l.forwardZ, fz], [l.upX, 0], [l.upY, 1], [l.upZ, 0]]) p.setTargetAtTime(w, t, .015);
    } else { l.setPosition(x, y, z); l.setOrientation(fx, 0, fz, 0, 1, 0); }
  }

  /* Ein Klang aus dem Vorrat. wichtig: höher gewinnt, wenn die Stimmen knapp werden */
  #spiele(name, pos, { pegel = 1, wichtig = 1, rate = 1, streu = .03, weit = 1 } = {}) {
    const c = this.ctx, liste = this.saele[this.art]?.[name] || this.puffer[name];
    if (!liste || !this.pegel || c.state !== 'running') return;
    let weg = 0, x, y, z;
    if (pos) {
      x = pos.x ?? pos[0]; y = pos.y ?? pos[1]; z = pos.z ?? pos[2];
      weg = Math.hypot(x - this.ohr[0], y - this.ohr[1], z - this.ohr[2]);
    }
    const abstand = 1 / (1 + Math.max(0, weg - 4 * weit) / (11 * weit)), rang = wichtig * pegel * abstand;
    if (abstand * pegel < .025) return;
    if (this.stimmen.length >= STIMMEN) {
      let i = 0;
      for (let j = 1; j < this.stimmen.length; j++) if (this.stimmen[j].rang < this.stimmen[i].rang) i = j;
      if (this.stimmen[i].rang > rang) return;
      this.stimmen.splice(i, 1)[0].stopp();
    }
    let i = Math.floor(Math.random() * liste.length);
    if (i === this.letzte[name]) i = (i + 1) % liste.length;
    this.letzte[name] = i;
    const q = c.createBufferSource(), g = c.createGain(), knoten = [q, g];
    q.buffer = liste[i];
    q.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * streu);
    g.gain.value = pegel * (pos ? abstand * .85 : 1);
    q.connect(g);
    let ende = g;
    if (pos) {
      const tp = c.createBiquadFilter(), p = c.createPanner();
      tp.type = 'lowpass'; tp.Q.value = .5; tp.frequency.value = Math.max(900, 16000 / (1 + weg / 16));
      p.panningModel = 'equalpower'; p.rolloffFactor = 0; // Entfernung rechnen wir selbst
      if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z);
      g.connect(tp); tp.connect(p); ende = p; knoten.push(tp, p);
    }
    ende.connect(this.ein);
    const stimme = {
      rang,
      stopp: () => { g.gain.setTargetAtTime(0, c.currentTime, .008); q.stop(c.currentTime + .04); },
    };
    this.stimmen.push(stimme);
    q.onended = () => {
      for (const k of knoten) k.disconnect();
      const j = this.stimmen.indexOf(stimme);
      if (j >= 0) this.stimmen.splice(j, 1);
    };
    q.start();
  }

  schuss(art, pos) {
    this.#spiele('schuss_' + (SCHUESSE[art] ? art : 'gewehr'), pos, { pegel: pos ? 1 : .9, wichtig: pos ? 4 : 8, weit: 2.5 });
  }
  einschlag(stoff, pos) {
    this.#spiele('einschlag_' + (Object.hasOwn(einschlagBau, stoff) ? stoff : 'beton'), pos, { pegel: .7, wichtig: 1, streu: .1 });
  }
  /* dauer nur für 'laden' */
  ich(name, dauer) {
    this.#spiele(name === 'laden' || KLAENGE[name] ? name : 'knopf', null, { wichtig: 20, streu: 0, rate: name === 'laden' && dauer > 0 ? 2 / dauer : 1 });
  }
  knall(pos) { this.#spiele('knall', pos, { wichtig: 10, weit: 4 }); }
  schritt(pos, stoff, sprint) {
    this.#spiele('schritt_' + (Object.hasOwn(schrittBau, stoff) ? stoff : 'beton'), pos, { pegel: (pos ? .75 : .4) * (sprint ? 1.35 : 1), wichtig: pos ? 1.5 : .8, streu: .09, rate: sprint ? 1.06 : 1 });
  }

  umgebung(an) {
    this.umg = !!an;
    if (this.umg) this.#bettAn(); else this.#bettAus();
  }

  async #bettAn() {
    const art = this.art;
    if (!this.fertig || !this.pegel || this.bett?.art === art) return;
    await this.#stoffUmgebung(art);
    const u = UMGEBUNG[art];
    /* inzwischen kann sich alles geändert haben */
    if (this.art !== art || !this.umg || !this.pegel || this.bett?.art === art || u.schleifen.some(([n]) => !this.schleifen[n])) return;
    this.#bettAus(.5);
    const c = this.ctx, aus = c.createGain(), quellen = [];
    aus.gain.value = 0; aus.gain.setTargetAtTime(1, c.currentTime, .8); aus.connect(this.ein);
    for (const [n, , , v] of u.schleifen) {
      const q = c.createBufferSource(), g = c.createGain();
      q.buffer = this.schleifen[n]; q.loop = true; g.gain.value = v;
      q.connect(g); g.connect(aus); q.start();
      quellen.push(q);
    }
    const bett = this.bett = { art, aus, quellen, uhren: {} };
    const ab = (name, erst, min, max, pegel) => {
      const lauf = ms => { bett.uhren[name] = setTimeout(() => {
        if (c.state === 'running' && !globalThis.document?.hidden && this.puffer[name]) {
          const liste = this.puffer[name], q = c.createBufferSource(), g = c.createGain();
          q.buffer = liste[Math.floor(Math.random() * liste.length)];
          q.playbackRate.value = .92 + Math.random() * .16; g.gain.value = pegel * (.6 + Math.random() * .4);
          q.connect(g);
          if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.random() * 1.4 - .7; g.connect(p); p.connect(aus); } else g.connect(aus);
          q.start();
        }
        lauf((min + Math.random() * (max - min)) * 1000);
      }, ms); };
      lauf(erst * 1000 * (.6 + Math.random() * .8));
    };
    for (const a of u.ab) ab(...a);
  }

  #bettAus(weich = .08) {
    const b = this.bett;
    if (!b) return;
    this.bett = null;
    for (const u of Object.values(b.uhren)) clearTimeout(u);
    const t = this.ctx.currentTime;
    b.aus.gain.setTargetAtTime(0, t, weich);
    for (const q of b.quellen) q.stop(t + weich * 6);
    b.quellen[0].onended = () => b.aus.disconnect();
  }
}

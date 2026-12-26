/* Alle Stellschrauben an einem Ort. Meter, Sekunden, Radiant. */
export const PROTO = 1, MAX_SPIELER = 8, NETZ_TAKT = 1 / 20, SCHRITT = 1 / 60;

export const FIGUR = { radius: .38, hoehe: 1.85, auge: 1.66, stufe: .45, kopf: { y: 1.68, r: .19 }, rumpf: { von: .75, bis: 1.5, r: .33 }, beine: { von: .1, bis: .75, r: .26 } };
export const BEWEGUNG = { gehen: 4.7, sprint: 6.9, zoom: 2.7, zurueck: .85, anzug: 60, bremse: 50, luft: 14, sprung: 5.7, schwerkraft: 17 };

/* schaden: rumpf, mit faktor für Kopf und Beine. abfall: ab [0] m linear bis [1] m auf faktor [2].
   streuung in Radiant: [Hüfte, Zoom], je Schuss kommt stoss dazu und klingt ab. rueck: Kick nach oben je Schuss (rad). */
export const WAFFEN = {
  gewehr: { name: 'Lotse', platz: 0, takt: .105, auto: true, schaden: 19, kopf: 1.7, beine: .85, abfall: [22, 45, .65], magazin: 30, reserve: Infinity, laden: 1.9, kugeln: 1, streuung: [.022, .004], stoss: .0045, rueck: .0085, zoom: 1.35, reichweite: 120, hilfe: 1 },
  pistole: { name: 'Klabauter', platz: 1, takt: .2, auto: false, schaden: 27, kopf: 1.8, beine: .85, abfall: [14, 32, .55], magazin: 12, reserve: Infinity, laden: 1.3, kugeln: 1, streuung: [.014, .004], stoss: .008, rueck: .016, zoom: 1.2, reichweite: 80, hilfe: 1.1 },
  schrot: { name: 'Breitseite', platz: 1, takt: .78, auto: false, schaden: 12, kopf: 1.35, beine: .9, abfall: [6, 18, .25], magazin: 6, reserve: 12, laden: 2.3, kugeln: 9, streuung: [.062, .046], stoss: 0, rueck: .045, zoom: 1.15, reichweite: 40, hilfe: 1.15 },
  praezision: { name: 'Leuchtturm', platz: 1, takt: 1.05, auto: false, schaden: 82, kopf: 2.2, beine: .8, abfall: [90, 120, .9], magazin: 5, reserve: 10, laden: 2.6, kugeln: 1, streuung: [.05, .0006], stoss: 0, rueck: .05, zoom: 3.2, reichweite: 140, hilfe: .7 },
};
export const GRANATE = { zuender: 2.2, radius: 6, schaden: 120, wurf: 15, hoch: 3.6, max: 2, start: 1 };
export const LEBEN = { max: 100, panzer: 50, heilAb: 5, heilTempo: 18, wiederkehr: 3, schutz: 2 };
export const REGELN = { jeder: { name: 'Jeder gegen jeden', ziel: 25 }, teams: { name: 'Zwei Teams', ziel: 50 }, minuten: 6, pause: 12 };
export const STUFEN = { leicht: { name: 'Landratte', reaktion: .75, fehler: .085, tempo: 3.2, schaden: .6 }, normal: { name: 'Matrose', reaktion: .45, fehler: .05, tempo: 5, schaden: .8 }, schwer: { name: 'Kapitän', reaktion: .28, fehler: .031, tempo: 7.5, schaden: .95 } };
/* Lackierung je Platz, Teams nehmen TEAMFARBEN */
export const FARBEN = ['#ff7a1a', '#19b5c9', '#f2c230', '#e23b4e', '#7ed14b', '#b07cff', '#f4f1ea', '#ff86c0'];
export const TEAMFARBEN = ['#2b9dff', '#ff4b33'], TEAMNAMEN = ['Backbord', 'Steuerbord'];
export const BOTNAMEN = ['Kuddel', 'Jette', 'Fiete', 'Momme', 'Tjark', 'Wiebke', 'Hein', 'Antje', 'Knut', 'Swantje', 'Piet', 'Beeke'];

/* Einstellungen der Person, bleiben im Browser */
export const STANDARD = {
  name: '', feuern: 'auto', hilfe: 2, tempo: 1, tempoZoom: .75, beschleunigung: true, umkehren: false, kreisel: false, kreiselTempo: 1,
  stick: 'schwebend', links: false, knopf: 1, deckung: .8, anordnung: null, zoomHalten: false, vibration: true,
  laut: .8, grafik: 'auto', sichtfeld: 72, fps: false,
};
let _e = null;
export function einstellungen() { if (_e) return _e; let g = {}; try { g = JSON.parse(localStorage.getItem('freihafen') || '{}'); } catch { /* privat */ } return (_e = { ...STANDARD, ...g }); }
export function merke(aenderung = {}) { Object.assign(einstellungen(), aenderung); try { localStorage.setItem('freihafen', JSON.stringify(_e)); } catch { /* privat */ } return _e; }

export const klemme = (v, a, b) => (v < a ? a : v > b ? b : v);
export const mische = (a, b, t) => a + (b - a) * t;
export const winkel = a => { a = (a + Math.PI) % (Math.PI * 2); return a < 0 ? a + Math.PI : a - Math.PI; };   // auf -π … π
export const vorwaerts = (blick, neig = 0) => [-Math.sin(blick) * Math.cos(neig), Math.sin(neig), -Math.cos(blick) * Math.cos(neig)];

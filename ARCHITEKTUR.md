# Aufbau

Statische Seite unter `docs/`, kein Bauschritt: ES-Module, three.js r188 (`docs/js/extern/three.min.js`, per importmap als `three`). Alles Sichtbare ist deutsch. Code knapp, Namen deutsch wie hier, Kommentare nur, wo sie etwas erklären. Umlaute in Texten ausschreiben, in Bezeichnern nicht.

**Achsen:** y oben, -z Norden (Wasser). `blick` = Drehung um y, 0 schaut nach -z, positiv nach links. `neig` = Neigung, positiv nach oben. Vorwärts = `vorwaerts(blick, neig)` aus `konfig.js`. Figuren stehen auf (x, y, z) = Fußpunkt.

**Wer rechnet:** Der Gastgeber führt `Partie` und `Bots`, alle anderen schicken Lage und Schüsse. Die eigene Figur läuft sofort (lokal mit `bewege`), Treffer stellt der Schießende fest, der Gastgeber prüft grob und zieht Leben ab. Allein spielen = Gastgeber ohne Leitung. Alle, auch der Gastgeber, zeichnen fremde Figuren aus dem `Puffer`.

Module ohne DOM und three (in Node testbar): `konfig physik zielhilfe partie abgleich ki`.

## Module

### `physik.js`
```js
class Welt { constructor(karte)
  strahl(ox,oy,oz, dx,dy,dz, max) // Richtung normiert → null | {t,x,y,z,nx,ny,nz,koerper}; 'unsichtbar' wird durchschossen
  sicht(ax,ay,az, bx,by,bz)       // true = freie Sicht
  boden(x,z,vonY)                 // höchste Standfläche ≤ vonY + stufe → y (0 = Hafenboden)
  frei(x,y,z)                     // passt eine Figur hier hin?
}
bewege(welt, f, w, dt) // f {x,y,z,vx,vy,vz,amBoden}, w {vor,seit (−1…1),blick,sprint,zoom,springen,langsam?}; ändert f. seit > 0 = rechts
trefferFigur(ox,oy,oz, dx,dy,dz, max, {x,y,z}) // → null | {t, zone:'kopf'|'rumpf'|'beine'}
wurfBahn(welt, g, dt)  // g {x,y,z,vx,vy,vz}: Granate mit Abprallen; ändert g
```
### `steuerung.js` + `css/steuerung.css`, `zielhilfe.js`
```js
class Steuerung { constructor(wurzel, einst) // baut Stick und Knöpfe selbst
  an() aus()  lese(dt) → {vor,seit,sprint,dBlick,dNeig,feuer,zoom,springen,nachladen,granate,wechsel,tabelle,pause, art:'touch'|'maus'|'pad'}
  // feuer/zoom/tabelle/sprint = Zustand, springen/nachladen/granate/wechsel/pause = einmalig je Druck
  zeige({waffen:[a,b], platz, granaten, laedt, munition, magazin}) // Knopfbilder nachführen
  bearbeite(fertig) // Knöpfe verschieben und vergrößern, speichert einst.anordnung
  neueEinstellungen() }
class Zielhilfe { wende({blick,neig,dBlick,dNeig,auge:[x,y,z],ziele:[{id,x,y,z,vx,vy,vz}],bewegt,zoom,waffe,staerke:0..3,dt,sicht:(ax,ay,az,bx,by,bz)=>bool})
  → {blick,neig,ziel:id|null,imVisier:bool} } // imVisier = Schuss träfe jetzt, Grundlage fürs automatische Feuern
```
### `waffen.js`, `effekte.js`
```js
class WaffenAnsicht { constructor(kamera) async lade(hol)  setze(art, sofort) feuer() laden(dauer) wurf() zoom(0..1)
  bild(dt,{tempo,amBoden,sprint,dBlick,dNeig}) muendung(ziel:Vector3) sichtbar(bool) }  // Waffe in der Hand; modell(art) → Object3D (Kopie, Lauf nach -z, Griff im Ursprung) für figuren.js
class Effekte { constructor(szene,kamera) spur(von,nach,farbe) muendung(pos,dir) einschlag(pos,normale,stoff:'metall'|'beton'|'holz'|'glas'|'schnee'|'erde'|'blatt'|'wasser') treffer(pos,farbe) zerfall(pos,farbe) knall(pos) landung(pos) granate(nr,pos|null) fund(…) bild(dt) leere() stimmung({hell}) }
```
### `figuren.js`
```js
class Figuren { constructor(szene) async lade(hol, waffenModell:(art)=>Object3D)
  neu(id,{name,farbe,feind}) setze(id,{x,y,z,blick,neig,vx,vz,amBoden,sprint,lebt,waffe,schutz}) feuer(id) treffer(id) stirb(id,[dx,dz]) weg(id) leere()
  muendung(id,ziel:Vector3) bild(dt,kamera) }
```
### `klang.js`
```js
class Klang { entsperre() laut(0..1) hoerer(pos,blick) schuss(art,pos|null) einschlag(stoff,pos) ich(name) /* treffer kopf tot getroffen laden leer wechsel sprung landung fund granate knopf start ende serie, Modi: warnung sturm gong erobert alarm stufe muenzen */
  knall(pos) schritt(pos|null,stoff,sprint) umgebung(bool) welt('hafen'|'gipfel'|'markt'|'palmen') }  // pos null = eigene Figur
```
### `netz.js`, `server/local.mjs`
Raumcode = immer vier Ziffern, '0000' bis '9999', als Text.
```js
gastgeben() → Promise<Leitung>  beitreten(code) → Promise<Leitung>  sauberCode(text) // 4 Ziffern oder ''
Leitung { code, gastgeber, sende(obj,{an:id|null, sicher:false}), schliesse(), beiDa(id) beiPaket(id,obj) beiWeg(id) beiAus(text) } // beim Gast ist id immer 'h'
```
`sicher:false` geht über einen Kanal, der Pakete verlieren darf (Lage, Stand), `sicher:true` kommt an und bleibt in Reihenfolge (Ereignisse).
### `partie.js`, `abgleich.js`
```js
class Partie { constructor({karte,welt,modus:'jeder'|'teams',minuten,anzahl,stufe,zufall=Math.random}) // anzahl = Figuren gesamt, Bots füllen auf
  spieler: Map(id 0…7 → {id,name,bot,team,farbe,x,y,z,vx,vy,vz,amBoden,sprint,zoom,blick,neig,leben,panzer,lebt,schutz,waffe,sonder,granaten,punkte,tode,serie,startNr,wiederIn})
  phase:'laeuft'|'ende', rest, funde:[bool je Fundort], teamPunkte:[a,b]
  beitritt(name) → id | -1 (ersetzt einen Bot)  austritt(id)  lage(id,{x,y,z,vx,vy,vz,blick,neig,amBoden,sprint,zoom,waffe})
  schuss(id,{w,a:[x,y,z],n:[[x,y,z]…Endpunkte],t:[[zielId,zone,anzahl]…]})  granate(id,{a:[…],v:[…]})
  tick(dt)  ereignisse() // liefert und leert   stand() // siehe abgleich.js
  neueRunde() }
packe(stand) → knappes JSON-Feld, entpacke(feld) → stand;  class Puffer { nimm(stand,jetzt) lies(jetzt) → Map(id → geglättete Lage) } // rund 100 ms hinterher, passt sich an Schwankungen an
```
Stand: `{t, rest, phase, team:[a,b], funde, s:[{id,x,y,z,vx,vz,blick,neig,amBoden,sprint,zoom,lebt,schutz,leben,panzer,waffe,sonder,granaten,punkte,tode,startNr,wiederIn}], g:[{nr,x,y,z}]}`

Ereignisse: `{e:'schuss',id,w,a,n}` `{e:'treffer',von,an,s,z,tot}` `{e:'tot',an,von,w,z,r:[dx,dz]}` `{e:'start',id,x,y,z,blick,nr}` `{e:'fund',id,f,art}` `{e:'fundda',f}` `{e:'wurf',id,nr}` `{e:'knall',nr,x,y,z,von}` `{e:'serie',id,n}` `{e:'da',id,name,bot}` `{e:'weg',id,name}` `{e:'ende',sieger,rang:[id…]}` `{e:'neu'}`. `von` = -1 bei Unfall. Munition zählt jede Person selbst.
### `ki.js`
```js
class Bots { constructor({karte,welt,partie,zufall}) tick(dt) } // bewegt alle Spieler mit bot:true über bewege(), schießt über partie.schuss()
```
### `hud.js`, `menue.js`, `index.html`, `css/stil.css`
```js
class Hud { constructor(wurzel) zeige(bool) bild({leben,panzer,schutz,munition,magazin,reserve,waffe,granaten,zoom,streuung,visier,rest,modus,punkte,ziel,fuehrung,team,radar:{x,z,blick,punkte:[{x,z,farbe,feind}]},ping,fps})
  treffer(zone,tot) schaden(winkelRelativ) abschuss({von,an,vonFarbe,anFarbe,waffe,kopf,ich}) tot({von,farbe,waffe}|null) wieder(sek) rang(zeilen|null,{titel,rest}) hinweis(text,klein) }
class Menue { constructor(wurzel, rueckruf:{allein(o) eroeffnen(o) beitreten(code) starten() weiter() verlassen() einstellung() anordnen()}) // o = {modus,stufe,anzahl,minuten,welt}
  zeige('start'|'raum'|'pause'|'aus') raum({code,link,spieler:[{name,farbe,bot,ich}],gastgeber,welt}) laden(0..1|null, text) meldung(text) }
```
### `buehne.js`
```js
class Buehne { constructor(leinwand, einst) async lade(karte, welt /* Eintrag aus welten.js */, fortschritt:(0..1)=>void)  kamera szene hol   // lade() darf mehrfach laufen und ersetzt die alte Welt
  bild(dt) groesse() sichtfeld(faktor) guete('hoch'|'mittel'|'niedrig') sonne:Vector3 }
```
`hol` ist der gemeinsame GLTFLoader (mit Meshopt). Fertige Welt: `docs/welt/hafen.glb`, Lichtkarten daneben (Format siehe `werkzeug/hafen.py`).
### Licht und Weltdatei
- `hafen.glb`: feste Welt aus `karte.json` plus Kulisse, nach Material zusammengefasst. `TEXCOORD_0` Kacheltextur, `TEXCOORD_1` Lichtkarte. Materialnamen mit Endung `_fern` (Kulisse, keine Lichtkarte), `_glas`, `_leuchtet`. Wasser und Himmel baut `buehne.js` selbst.
- `licht.webp`: eine Lichtkarte für alles (2048², sRGB), gebackene Bestrahlung (Sonne + Himmel + Abprall, ohne Farbe der Fläche) geteilt durch `skala` aus `licht.json` (`{skala, sonne:{farbe:[r,g,b],staerke}, himmel:{…}}`).
- Feste Welt: Streulicht nur aus der Lichtkarte, die Sonne liefert dort nur Glanz (maskiert mit der Helligkeit der Lichtkarte) und die Schatten der bewegten Figuren.
- Bewegtes: `imLicht(material)` aus `licht.js` → Uniform; `spiel.js` setzt den Wert über `figuren.licht(id, 0…1)` und `waffen.licht(0…1)`.
- Die Waffe hat eine eigene Szene: `waffenAnsicht.szene` und `.kamera` (Ursprung, Drehung wie die Hauptkamera, eigenes Sichtfeld 55°). `buehne.bild(dt, waffenAnsicht)` zeichnet sie nach `clearDepth()` obendrauf, setzt `environment` und richtet ihre Sonne aus (`waffenAnsicht.sonne: DirectionalLight`).

### `spiel.js`, `main.js`
Fügt alles zusammen: Eingabe → Zielhilfe → `bewege` → Schuss → Partie oder Leitung → Puffer → Bild.

## Modi

`REGELN` und `MODI` in `konfig.js` zählen alle auf. Die Regeln jedes Modus stehen als eigene Klasse in `modi.js`, `partie.js` ruft sie nur auf. `partie.teamspiel` = zwei Teams. Der Zustand reist im Stand als `ziel` mit (`null` bei `jeder` und `teams`):

| Modus | `stand.ziel` |
|---|---|
| `flagge` | `{art:'flagge', f:[{ort:'heim'\|'weg'\|'liegt', von:id\|-1, x,y,z, rest}, …je Team]}` Heimatorte: `karte.basen[team]` |
| `stellung` | `{art:'stellung', nr, halter:-1\|0\|1\|2, rest, naechste}` Orte: `karte.stellungen[nr]`, 2 = umkämpft |
| `royale` | `{art:'royale', x,z,r, nx,nz,nr, rest, schrumpft, uebrig}` jetziger Kreis, nächster Kreis, Sekunden bis zum Wechsel |
| `leiter` | `{art:'leiter'}` Stufe = Punkte, Waffe = `LEITER[punkte]` |
| `kopfgeld` | `{art:'kopfgeld', von:id\|-1}` |

Ereignisse dazu: `{e:'flagge', was:'genommen'\|'verloren'\|'zurueck'\|'erobert', team, id}` (team = wessen Flagge) `{e:'stellung', nr}` `{e:'halter', team}` `{e:'zone', schrumpft}` `{e:'sturm', id, s}` `{e:'stufe', id, w, n}` `{e:'kopfgeld', id, von}`. Tod durch die Zone: `tot` mit `von:-1, w:"zone"`. Bei einem Leben trägt `tot` den `platz`.

`karte.json` hat dafür zwei Felder: `basen: [{x,y,z},{x,y,z}]` (Flagge von Backbord, Steuerbord) und `stellungen: [{x,y,z}…]` (mindestens 4, freie Fläche um den Punkt).

### `ziele.js`
```js
class Ziele { constructor(szene)   // alles Räumliche der Modi; ohne Aufruf unsichtbar und kostenlos
  basis(team, {x,y,z}|null)                    // Sockel und Bodenring in Teamfarbe
  flagge(team, {x,y,z,blick,art:'heim'|'getragen'|'liegt'}|null)   // getragen: x,y,z = Füße, Mast am Rücken der Figur
  stellung({x,y,z,r,farbe,streit}|null)        // Kreis am Boden mit niedrigem Lichtrand
  zone({x,z,r}|null, {x,z,r}|null)             // Sturmwand, dazu der nächste sichere Kreis am Boden
  kopfgeld({x,y,z}|null)                       // schwebendes Zeichen über der Figur
  bild(dt, kamera) leere() }
```
### `auftrag.js`
Liest `stand.ziel` und macht daraus alles, was die Person sieht und hört: ruft `ziele.js`, liefert `felder()` für `hud.bild()` und behandelt die Ereignisse der Modi. Wer einen Modus ergänzt: Eintrag in `REGELN`/`MODI`, Klasse in `modi.js`, Zustand in `abgleich.js`, Verhalten in `ki.js: auftrag()`, Darstellung hier.

### Anzeige (`hud.js`), zusätzlich
```js
bild({ …, namen:[links,rechts]|undefined,      // ersetzt du/Bester, etwa ['Abschüsse','übrig']
  auftrag:{text,farbe,eilig}|null,             // eine Zeile unter der Uhr
  traegt:{art:'flagge'|'kopfgeld',farbe}|null, // Abzeichen bei der Lebensanzeige
  draussen:bool,                               // im Sturm: Rand und Warnung
  marken:[{id,art:'flagge'|'basis'|'stellung'|'kopfgeld'|'zone',farbe,x,y,rand,winkel,meter}],  // CSS-Pixel; rand = am Bildrand festgehalten, winkel = Pfeilrichtung (rad, 0 = rechts, im Uhrzeigersinn)
  radar:{…, kreise:[{x,z,r,farbe,art:'zone'|'naechste'|'stellung'}], ziele:[{x,z,farbe,art:'flagge'|'basis'|'kopfgeld'}]} })
hinweis(text, klein, farbe)
tot({von,farbe,waffe, platz, leute})          // platz gesetzt = ein Leben: Platz statt „Zurück in“; waffe 'zone' = vom Sturm erwischt
zuschauen({name,farbe}|null)                   // Leiste unten: wem man zuschaut, Tippen wechselt
rang(zeilen, {titel,rest,team,spalten:['Punkte','Tode']})   // zeile.werte:[a,b] ersetzt punkte und tode, zeile.platz ersetzt die laufende Nummer
```
### Menü, zusätzlich
`o.modus` ist einer aus `MODI`. `raum({…, modus})` zeigt allen Modus und Satz; der Gastgeber ändert ihn dort über `ruf.raumWahl({modus})`. In der Pause bringt `ruf.zumRaum()` den Gastgeber mit allen zurück ins Wartezimmer, der Code bleibt.

## Welten

`docs/js/welten.js` zählt alle Welten auf (`{id, name, unter, pfad, glb, laden}`). Der Freihafen liegt in `docs/welt/`, die anderen in `docs/welten/<id>/`. Je Ordner: `karte.json`, Weltdatei (`welt.glb`), `licht.json`, `licht.webp`, `himmel.webp`. Vorschaubild fürs Menü: `docs/bilder/welt-<id>.webp` (640×360).

`main.js: nimmWelt(id)` lädt Karte und Bühne, dann `spiel.neueWelt(karte, welt)`. Der Gastgeber wählt die Welt (`o.welt` aus dem Menü), Gäste bekommen sie im Wartezimmer (`warte.welt`) und laden sie dort schon. Wer mit einer anderen Welt ankommt, erhält `{m:'welt', welt}`, lädt und meldet sich neu an.

### `karte.json`
| Feld | Bedeutung |
|---|---|
| `id`, `name` | wie in `welten.js` |
| `grenzen` | `{x:[a,b], z:[a,b], y:[a,b]}` begehbares Rechteck |
| `koerper` | `[{id, art, form:'quader'\|'rampe', x,y,z, b,h,t, dreh, …}]`: Mitte der Grundfläche, Maße b (x) h (y) t (z), dreh um y. Rampe steigt entlang der eigenen +x-Achse. `art:'unsichtbar'` hält Figuren auf, Schüsse nicht. `radar:0` blendet aus der Minikarte aus. Zusätzliche Felder nach Bedarf der Welt |
| `spawns` | `[{x,y,z,blick,team:0\|1\|-1}]`, je Team mindestens 5, neutral mindestens 4 |
| `fundorte` | `[{id, art:'leben'\|'panzer'\|'granaten'\|'schrot'\|'praezision', x,y,z, zeit}]` |
| `sonne` | Richtung ZUM Hauptlicht (Sonne oder Mond), Länge 1 |
| `wasser` | `null` oder `{vorn, hoehe}`: nördlich von z = vorn liegt Wasser |
| `boden` | Stoff der Ebene y = 0. Der Boden ist überall 0, tiefer geht es nicht |
| `stoffe` | `{art: stoff}` für Einschlag, Schritt, Ton, sonst `metall`. Stoffe: `metall beton holz glas schnee erde blatt` |
| `flug` | mindestens 3 Punkte `[x,y,z,blick,neig]`, Rundfahrt hinter dem Menü, wird als Schleife weich verbunden (11 s je Stück). `blick` darf zwischen Nachbarn nicht über ±π springen |
| `stimmung` | siehe unten |

### `stimmung` (Bühne und Klang)
Alles außer `klang` ist wahlfrei, ohne Angabe gelten die Werte des Hafens (`LICHT` in `himmel.js`).
```js
{ klang: 'hafen'|'gipfel'|'markt'|'palmen',
  sonne: [r,g,b],        // Bestrahlung einer dem Hauptlicht zugewandten Fläche, für Figuren, Waffe, Schatten und Glanz
  himmel: .48,           // Faktor auf das Himmelsfoto        himmelRoh: true = Foto so zeigen, ohne die Abendfärbung des Hafens
  scheibe: 1,            // Sonnen- oder Mondscheibe im Himmel, 0 = keine
  dunst: { kuehl:[r,g,b], warm:[r,g,b], hof:[r,g,b], dichte: .0014 },   // Farbe von der Sonne weg, zu ihr hin, Hof um sie
  belichtung: 1.3, ton: { satt: 1.16, schatten:[.95,1,1.09], licht:[1.05,1,.92] },
  lichtfaktor: 1,        // Faktor auf die gebackene Lichtkarte
  teilen: true,          // Lichtkarte in Sonne und Rest zerlegen (Schatten der Figuren im Sonnenlicht). false bei Nacht mit vielen Lampen
  nass: 0..1,            // Pfützen und nasser Glanz auf Stoffen, deren Name mit "boden" beginnt; 0 = trocken
  wetter: null | { art:'schnee'|'regen'|'blueten'|'pollen', menge: 0..1, wind:[x,z] },   // fällt nicht in "innen"
  innen: [[x0,y0,z0,x1,y1,z1], …],       // höchstens 8 Räume: kein Wetter, trockener Boden, gedämpfte Spiegelung
  bahnen: [{ von:[x0,z0,x1,z1], y, tiefe }],   // Lichtbahnen: Öffnung auf Höhe y, von dort in Richtung des Hauptlichts bis zum Boden (höchstens 6)
  spiegel: { ort:[x,y,z], kasten:[x0,x1,z0,z1] },   // Aufnahmeort der Umgebungsspiegelung und Wände, auf die sie bezogen wird
  lampen: [{ ort:[x,y,z], farbe:[r,g,b], staerke, weite }],   // bis 40; die stärksten in der Nähe beleuchten Figuren und Waffe (die feste Welt hat ihr Licht aus der Lichtkarte)
  rauch: { hell:[r,g,b] },   // Helligkeit und Farbe von Rauch und Staub, siehe effekte.stimmung()
  voegel: 0|1 }
```

### Bauen
1. `werkzeug/karte-<id>.mjs` schreibt die Karte (mit `schreibe()` aus `pruefe-karte.mjs`), `node werkzeug/pruefe-karte.mjs <id>` prüft sie: Startpunkte, Wege, Kämpfe der Bots, dazu die Draufsicht `werkzeug/karte-<id>.svg`.
2. `werkzeug/<id>.py` baut Netz, Texturen und Licht mit dem Baukasten `werkzeug/weltbau.py`.
3. `node werkzeug/lizenzen.mjs && node werkzeug/version.mjs`, `node --test tests/*.test.mjs`.

Obergrenzen je Welt: `welt.glb` 6 MB, `licht.webp` 1 MB, `himmel.webp` 350 kB, 120 000 Dreiecke, 45 Zeichenaufrufe.

## Dateien
`werkzeug/karte.mjs` erzeugt `docs/welt/karte.json` (einzige Quelle für Maße). Modelle: `docs/modelle/*.glb`, Meshopt + WebP. Fremde Modelle mit Quelle und Lizenz in `docs/lizenzen.json` (`[{datei,titel,urheber,url,lizenz,geaendert}]`).
`werkzeug/knipse.mjs` startet einen Dateiserver, öffnet eine Seite in Chromium und speichert Bilder.

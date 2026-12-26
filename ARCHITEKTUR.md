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
class Effekte { constructor(szene,kamera) spur(von,nach,farbe) muendung(pos,dir) einschlag(pos,normale,stoff:'metall'|'beton'|'holz'|'wasser') treffer(pos,farbe) zerfall(pos,farbe) knall(pos) landung(pos) granate(nr,pos|null) fund(…) bild(dt) }
```
### `figuren.js`
```js
class Figuren { constructor(szene) async lade(hol, waffenModell:(art)=>Object3D)
  neu(id,{name,farbe,feind}) setze(id,{x,y,z,blick,neig,vx,vz,amBoden,sprint,lebt,waffe,schutz}) feuer(id) treffer(id) stirb(id,[dx,dz]) weg(id) leere()
  muendung(id,ziel:Vector3) bild(dt,kamera) }
```
### `klang.js`
```js
class Klang { entsperre() laut(0..1) hoerer(pos,blick) schuss(art,pos|null) einschlag(stoff,pos) ich(name) /* treffer kopf tot getroffen laden leer wechsel sprung landung fund granate knopf start ende serie */
  knall(pos) schritt(pos|null,stoff,sprint) umgebung(bool) }  // pos null = eigene Figur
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
class Menue { constructor(wurzel, rueckruf:{allein(o) eroeffnen(o) beitreten(code) starten() weiter() verlassen() einstellung() anordnen()}) // o = {modus,stufe,anzahl,minuten}
  zeige('start'|'raum'|'pause'|'aus') raum({code,link,spieler:[{name,farbe,bot,ich}],gastgeber}) laden(0..1|null, text) meldung(text) }
```
### `buehne.js`
```js
class Buehne { constructor(leinwand, einst) async lade(karte, fortschritt:(0..1)=>void)  kamera szene hol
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

## Dateien
`werkzeug/karte.mjs` erzeugt `docs/welt/karte.json` (einzige Quelle für Maße). Modelle: `docs/modelle/*.glb`, Meshopt + WebP. Fremde Modelle mit Quelle und Lizenz in `docs/lizenzen.json` (`[{datei,titel,urheber,url,lizenz,geaendert}]`).
`werkzeug/knipse.mjs` startet einen Dateiserver, öffnet eine Seite in Chromium und speichert Bilder.

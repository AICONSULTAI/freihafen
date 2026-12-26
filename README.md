# Freihafen

Ego-Shooter im Browser: verlassene Orte, Kampfroboter statt Menschen, fürs Handy gebaut.

**Spielen:** https://aiconsultai.github.io/freihafen/

- vier Welten: **Freihafen** (Container im Abendlicht), **Gipfelstation** (Seilbahn im Schneetreiben), **Nachtmarkt** (Neon, Regen, enge Gassen), **Palmenhaus** (Dschungel unter Glas)
- allein gegen Bots in drei Stärken (Landratte, Matrose, Kapitän) oder mit bis zu acht Leuten auf Handys und Laptops, bunt gemischt
- beitreten über Link, QR-Code oder Raumcode, der Code ist immer vier Ziffern
- sieben Modi, Bots spielen sie alle mit und füllen freie Plätze, Nachrücken geht jederzeit; den Modus wechselt der Gastgeber im Raum, der Code bleibt
- vier Waffen: Lotse (Gewehr), Klabauter (Pistole), Breitseite (Schrot), Leuchtturm (Präzision), die letzten beiden liegen in der Welt aus, dazu Granaten, Heilung und Panzer

## Modi

| Modus | Worum es geht |
|---|---|
| Jeder gegen jeden | zuerst 25 Abschüsse |
| Zwei Teams | zusammen zuerst 50 Abschüsse |
| Flaggenraub | Flagge der anderen holen und zur eigenen bringen, dreimal. Zählt nur, wenn die eigene zu Hause ist. Wer sie trägt, kann nicht rennen |
| Battle Royale | ein Leben, die Zone schrumpft, draußen kostet jede Sekunde Leben. Wer ausfällt, schaut den Übrigen zu |
| Stellung halten | einen Kreis ohne Gegner halten, jede Sekunde ein Punkt, nach 45 Sekunden wandert er, zuerst 100 |
| Waffenwechsel | jeder zweite Abschuss bringt die nächste Waffe, zuerst zehn Abschüsse |
| Kopfgeld | wer es trägt, bekommt jede Sekunde einen Punkt und ist für alle sichtbar. Ihn abschießen heißt übernehmen, zuerst 60 |

Regeln in `docs/js/modi.js`, Zahlen in `docs/js/konfig.js`.

## Steuerung

| | Handy | Laptop | Gamepad |
|---|---|---|---|
| Laufen | links: Stick erscheint unter dem Daumen | WASD | linker Stick |
| Sprinten | Stick ganz nach oben, auf dem Schloss loslassen rastet ein | Umschalt | L3 |
| Umsehen | rechts überall wischen, auch auf dem Feuerknopf | Maus | rechter Stick |
| Schießen | automatisch, sobald das Fadenkreuz auf einem Gegner liegt, oder Knopf | linke Maustaste | RT |
| Zoom | Knopf | rechte Maustaste | LT |
| Springen, Laden, Wechseln, Granate | Knöpfe rechts | Leertaste, R, Q, G | A, X, Y, RB |

Die **Zielhilfe** bremst das Fadenkreuz nahe am Gegner, geht mit seiner Bewegung mit und zieht sanft zu ihm hin, nie durch Wände. Sie gilt für Touch und Gamepad, nicht für die Maus. In den Einstellungen: Stärke, Schießen automatisch oder per Knopf, Tempo, Kreisel-Zielen, fester oder schwebender Stick, Linkshänder, Größe und Lage jedes Knopfs.

## Veröffentlichen

Es gibt nichts zu bauen, `docs/` ist die fertige Seite (Settings → Pages → Branch `main`, Ordner `/docs`). Vor jedem Commit an Skripten oder Stilen einmal `node werkzeug/version.mjs`, sonst mischt der Zwischenspeicher alte und neue Teile.

Die Geräte verbinden sich direkt miteinander (WebRTC über [PeerJS](https://peerjs.com)). Zum Finden dient der öffentliche Vermittlungsserver von PeerJS; er und die beteiligten Hilfsserver sehen dabei die IP-Adressen der Mitspieler, und niemand garantiert, dass sie immer laufen. Klappt es in einem Firmen- oder Mobilfunknetz nicht, geht es im eigenen WLAN ohne fremde Server:

```bash
node server/local.mjs
```

Wer den Raum aufmacht, rechnet die Partie für alle. Schließt diese Person die Seite, ist für alle Schluss.

## Entwickeln

Aufbau und Schnittstellen stehen in [ARCHITEKTUR.md](ARCHITEKTUR.md).

```bash
npm test                                      # Physik, Regeln, Bots, Zielhilfe, Netz
node tests/spiel-browser.mjs                  # ganze Runden im Browser, allein und zu zweit (Playwright)
node tests/netz-browser.mjs                   # Verbindungen mit drei Seiten
node tests/handy-browser.mjs                  # der Weg am Handy mit Fingertipps
node tests/schirm-browser.mjs                 # Stick und Knöpfe bleiben am Platz: Zoom, Daumen, Drehen, Tastatur
node tests/modi-browser.mjs allein            # jeden neuen Modus spielen, „raum“: zu zweit mit Moduswechsel
node tests/welten-browser.mjs                 # alle Welten laden, wechseln, als Gast nachladen
node werkzeug/pruefe-karte.mjs gipfel         # Karte einer Welt prüfen, malt die Draufsicht
```

Jede Welt beginnt mit einer Karte (`werkzeug/karte*.mjs` → `karte.json`), daraus baut Blender Netz und Licht (`werkzeug/<welt>.py`, Baukasten `weltbau.py`). Wie eine neue Welt entsteht, steht in ARCHITEKTUR.md unter „Welten“. Fremde Modelle und Texturen samt Urhebern und Lizenzen stehen in `docs/lizenzen.json` und im Spiel unter Einstellungen → Mitwirkende.

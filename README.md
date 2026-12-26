# Freihafen

Ego-Shooter im Browser: ein verlassener Containerhafen kurz vor Sonnenuntergang, Kampfroboter statt Menschen, fürs Handy gebaut.

**Spielen:** https://aiconsultai.github.io/freihafen/

- allein gegen Bots in drei Stärken (Landratte, Matrose, Kapitän) oder mit bis zu acht Leuten auf Handys und Laptops, bunt gemischt
- beitreten über Link, QR-Code oder Raumcode, der Code ist immer vier Ziffern
- jeder gegen jeden oder zwei Teams, Bots füllen freie Plätze, Nachrücken geht jederzeit
- vier Waffen: Lotse (Gewehr), Klabauter (Pistole), Breitseite (Schrot, liegt in der Halle und auf dem Ostdach), Leuchtturm (Präzision, liegt am Kai und auf dem Westdach), dazu Granaten, Heilung und Panzer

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
node werkzeug/karte.mjs                       # Karte neu erzeugen, danach werkzeug/hafen.py in Blender
```

Die Welt entsteht in Blender aus `docs/welt/karte.json`, das Licht ist mit Cycles vorgerechnet. Fremde Modelle und Texturen samt Urhebern und Lizenzen stehen in `docs/lizenzen.json` und im Spiel unter Einstellungen → Mitwirkende.

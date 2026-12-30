# Ghost for Eating

*Something is wrong here.* – ein 3D-Horror-Spiel aus der Ich-Perspektive, gebaut für das iPad (Touch) und spielbar am PC.

**▶ Spielen: https://ghostfpreating.github.io/ghost-for-eating/**

## Lokal starten

Das Spiel braucht keinen Build-Schritt, aber einen Webserver (ES-Module laufen nicht über `file://`):

```
python3 -m http.server 8000
```

Dann `http://localhost:8000` öffnen. Auf dem iPad in Safari: *Teilen → Zum Home-Bildschirm* für Vollbild.

## Steuerung

| | iPad | PC |
|---|---|---|
| Gehen | Joystick unten links | W A S D |
| Umsehen | Rechts über den Bildschirm wischen | Maus |
| Benutzen | INTERACT oder Gegenstand antippen | E |
| Taschenlampe / Rennen | FLASHLIGHT / RUN | F / Shift |

## Aufbau

- `js/story.js` – Prolog, sechs Phasen, Verfolgung, drei Enden, Epilog
- `js/screens.js` – PC, E-Mails, Archiv, Vertrag, Filme · `js/puzzles.js` – Rätsel
- `js/rooms.js` – Grundriss und Möblierung · `js/house.js`, `furniture.js`, `mesher.js` – Bau der 3D-Welt
- `js/monster.js`, `horror.js` – Kreaturen, Ereignisse, Jagd · `js/lights.js` – Licht · `js/audio.js` – alle Klänge
- `js/ui.js`, `css/style.css` – Menüs, HUD, Handy, Inventar, Karte · `js/save.js` – Spielstände (im Browser)
- `js/pics.js` – gemalte Bilder: Restaurant, Gerichte, Videos, Werbespot
- `tests/bot.js` – spielt das Spiel automatisch durch (`runBot({ from: 0, to: 6, end: 2 })` in der Konsole)

Modelle, Texturen und Klänge entstehen prozedural im Spiel. Verwendet werden three.js (MIT) und vier Schriften (SIL OFL).

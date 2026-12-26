# Jassprogramm

Ein Schieber für eine Person: Du spielst mit Vreni gegen Köbi und Ruedi, im Browser am PC, mit Deutschschweizer Karten.

- Alle Trumpffarben, Obenabe, Uneufe und Slalom, mit Schieben, Weisen, Stöck und Match
- Die Computerspieler ziehen an, verstehen dein Anziehen und sehen nie fremde Karten
- Geräusche beim Mischen und Ablegen, dazu gesprochene Ansagen mit einer eigenen Stimme je Spieler; beides abschaltbar
- Zählweise und Tempo einstellbar; der Spielstand bleibt im Browser gespeichert

## Spielen

Braucht Node.js ab Version 22.

```
npm install
npm run build
```

Danach `dist/index.html` per Doppelklick öffnen. Zum Entwickeln: `npm run dev`.

## Veröffentlichen

Das Spiel läuft als statische Seite auf Cloudflare Workers, eingerichtet in `wrangler.jsonc`. Mit angemeldetem Cloudflare-Konto:

```
npm run build
npx wrangler deploy
```

## Mehr

- [Regeln](docs/regeln.md)
- [Offene Aufgaben](docs/backlog.md)
- Die Agenten für Claude Code liegen in `.claude/agents`: `jass-regeln`, `jass-ki`, `ui-ux`, `testing`, `security`, `devops` und `scrum-master`.

## Kartenbilder

Zugeschnitten aus einem Foto von Beat Ruest, CC BY-SA 4.0. Details in [src/ui/karten/LIZENZ.md](src/ui/karten/LIZENZ.md).

## Geräusche

Aufnahmen echter Karten aus [«Casino Audio» von Kenney](https://kenney.nl/assets/casino-audio), CC0. Details in [src/ui/geraeusche/LIZENZ.md](src/ui/geraeusche/LIZENZ.md).

## Stimmen

Computererzeugt mit Supertonic 3 von Supertone. Details in [src/ui/stimmen/LIZENZ.md](src/ui/stimmen/LIZENZ.md).

# Jassprogramm

Schieber für eine Person im Browser am PC: Timo mit Computer-Partner gegen zwei Computergegner. Deutschschweizer Karten, Trumpf, Obenabe, Undenufe und Slalom.

## Befehle

- `npm run dev`: Entwicklungsserver
- `npm test`: Regel- und Bot-Tests
- `npm run build`: Typprüfung und `dist/index.html` (eine einzige Datei)
- `npm run e2e`: Browser-Tests gegen `dist`, vorher bauen
- `npm run check`: alles zusammen, wie in der CI
- `npm run arena -- 1000 16`: misst, was die Zeichen den Computerspielern bringen; weitere Angaben: erstes Blatt, feste Ansage 0 bis 7

## Aufbau

- `src/engine`: Regeln ohne Oberfläche. `game.ts` ist der Zustandsautomat, jede Funktion gibt einen neuen Zustand zurück.
- `src/ai`: Computerspieler. Sie bekommen nur `viewFor(...)`, nie fremde Karten.
- `src/ui`, `src/main.ts`: Darstellung und Ablauf.
- `docs/regeln.md`: massgebendes Regelwerk. `docs/backlog.md`: offene Aufgaben.

## Regeln für Änderungen

- Hausregeln (Faktoren, Ziel, Vierlinge) stehen nur in `RULE_PRESETS` in `src/engine/rules.ts`.
- Karten sind Zahlen 0 bis 35: Farbe × 9 + Rang. Im Slalom gilt für Stiche `modeAt`, für Kartenwerte und Weise `valueMode`.
- Keine Laufzeit-Abhängigkeiten, keine Netzwerkzugriffe.
- Texte und Kommentare in Schweizer Hochdeutsch mit ss.
- Fachagenten liegen in `.claude/agents`.

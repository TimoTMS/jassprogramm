/** Vergleicht zwei Bot-Einstellungen: `npm run arena -- [Spiele] [Welten] [erstes Blatt] [feste Ansage 0-7]`. Jede Kartenverteilung wird mit vertauschten Seiten gespielt. */
import { performance } from 'node:perf_hooks';
import { chooseCard, chooseContract } from '../src/ai/bot.ts';
import type { BotOptions } from '../src/ai/bot.ts';
import { viewFor } from '../src/ai/table.ts';
import { seededRng } from '../src/engine/cards.ts';
import * as game from '../src/engine/game.ts';
import { DEFAULT_RULES } from '../src/engine/rules.ts';
import type { Contract } from '../src/engine/rules.ts';

const games = Number(process.argv[2] ?? 200);
const first = Number(process.argv[4] ?? 0);
const fixed = process.argv[5] === undefined ? null : Number(process.argv[5]) as Contract;
const worlds = Number(process.argv[3] ?? 20);
const withSignals: BotOptions = { worlds, signals: true };
const without: BotOptions = { worlds, signals: false };

const neutral: BotOptions = { worlds, signals: false };

/** Spielt ein Spiel; die Ansage kommt immer vom selben Bot, damit nur das Kartenspiel verglichen wird. */
function playHand(seed: number, bots: [BotOptions, BotOptions]) {
  const rng = seededRng(seed);
  let s = game.newGame(rng, { ...DEFAULT_RULES, target: Infinity });
  while (s.phase !== 'handEnd') {
    if (s.phase === 'trickEnd') { s = game.collectTrick(s); continue; }
    const view = viewFor(s, s.turn);
    if (s.phase === 'contract') {
      const k = fixed ?? chooseContract(view, rng, neutral);
      s = k === 'schieben' ? game.push(s) : game.chooseContract(s, k);
    } else s = game.playCard(s, chooseCard(view, rng, bots[s.turn % 2]));
  }
  return s;
}

/** Stich- und Matschpunkte ohne Faktor, aus Sicht von Team 0. */
const raw = (s: game.GameState) =>
  (s.hand[0].stich + s.hand[0].match - s.hand[1].stich - s.hand[1].match) / s.rules.multipliers[s.contract!];

const start = performance.now();
const diffs: number[] = [];
const contracts = new Array(8).fill(0);
let pushed = 0;
for (let i = first; i < first + games; i++) {
  const a = playHand(i, [withSignals, without]);
  const b = playHand(i, [without, withSignals]);
  diffs.push((raw(a) - raw(b)) / 2);
  contracts[a.contract!]++;
  pushed += Number(a.pushed);
}
const mean = diffs.reduce((x, y) => x + y, 0) / games;
const se = Math.sqrt(diffs.reduce((x, y) => x + (y - mean) ** 2, 0) / (games - 1) / games);
console.log(`Vorteil mit Zeichen: ${mean.toFixed(1)} ± ${(1.96 * se).toFixed(1)} Punkte pro Spiel ohne Faktor (${games} Verteilungen, 95 %)`);
console.log(`Ansagen (Eichel, Rosen, Schellen, Schilten, Obenabe, Undenufe, Slalom oben, Slalom unten): ${contracts.join(', ')}`);
console.log(`Geschoben: ${pushed}, Zeit pro Spiel: ${((performance.now() - start) / games / 2).toFixed(0)} ms`);

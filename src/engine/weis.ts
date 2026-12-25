import { ASS, NEUN, UNDER, card, rankOf, suitOf } from './cards.ts';
import type { Card } from './cards.ts';
import { UNDENUFE } from './rules.ts';
import type { Mode, RuleConfig } from './rules.ts';

export interface Weis {
  kind: 'folge' | 'vierling';
  cards: Card[];
  points: number;
}

const SEQUENCE_POINTS = [0, 0, 0, 20, 50, 100, 150, 200, 250, 300];
const total = (list: readonly Weis[]) => list.reduce((s, w) => s + w.points, 0);

function quartets(hand: readonly Card[], rules: RuleConfig): Weis[] {
  const found: Weis[] = [];
  for (let r = rules.lowestQuartet; r <= ASS; r++) {
    const cards = [0, 1, 2, 3].map((s) => card(s, r));
    if (!cards.every((c) => hand.includes(c))) continue;
    found.push({ kind: 'vierling', cards, points: r === UNDER ? 200 : r === NEUN ? 150 : 100 });
  }
  return found;
}

function sequences(hand: readonly Card[]): Weis[] {
  const found: Weis[] = [];
  let run: Card[] = [];
  const flush = () => {
    if (run.length >= 3) found.push({ kind: 'folge', cards: run, points: SEQUENCE_POINTS[run.length] });
    run = [];
  };
  for (const c of [...hand].sort((a, b) => a - b)) {
    const last = run.at(-1);
    if (last !== undefined && (c !== last + 1 || suitOf(c) !== suitOf(last))) flush();
    run.push(c);
  }
  flush();
  return found;
}

/** Beste Aufteilung der Hand in Weise; jede Karte zählt nur in einem Weis. */
export function findWeis(hand: readonly Card[], rules: RuleConfig): Weis[] {
  const quads = quartets(hand, rules);
  let best: Weis[] = [];
  for (let mask = 0; mask < 1 << quads.length; mask++) {
    const chosen = quads.filter((_, i) => mask & (1 << i));
    const used = new Set(chosen.flatMap((w) => w.cards));
    const option = [...chosen, ...sequences(hand.filter((c) => !used.has(c)))];
    if (total(option) > total(best)) best = option;
  }
  return best;
}

/** > 0, wenn a höher ist: Punkte, dann Kartenzahl, dann höchste Karte, dann Trumpf. */
export function compareWeis(a: Weis, b: Weis, k: Mode): number {
  const top = (w: Weis) => {
    const ranks = w.cards.map(rankOf);
    return k === UNDENUFE ? ASS - Math.min(...ranks) : Math.max(...ranks);
  };
  const trump = (w: Weis) => Number(w.kind === 'folge' && suitOf(w.cards[0]) === k);
  return a.points - b.points || a.cards.length - b.cards.length || top(a) - top(b) || trump(a) - trump(b);
}

/** Team mit dem höchsten Weis; bei völligem Gleichstand gewinnt, wer zuerst an der Reihe war. */
export function weisWinner(all: readonly Weis[][], forehand: number, k: Mode): 0 | 1 | null {
  let best: Weis | null = null;
  let team: 0 | 1 | null = null;
  for (let i = 0; i < 4; i++) {
    const player = (forehand + i) % 4;
    for (const w of all[player]) {
      if (best === null || compareWeis(w, best, k) > 0) {
        best = w;
        team = (player % 2) as 0 | 1;
      }
    }
  }
  return team;
}

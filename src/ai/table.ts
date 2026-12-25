import { BANNER, SUITS, UNDER, card, suitOf } from '../engine/cards.ts';
import type { Card } from '../engine/cards.ts';
import type { GameState, Trick, Play, Player } from '../engine/game.ts';
import { modeAt, strength, winningIndex } from '../engine/rules.ts';
import type { Contract, Mode, RuleConfig } from '../engine/rules.ts';
import type { Weis } from '../engine/weis.ts';

/** Alles, was ein Spieler am Tisch wissen darf. Fremde Handkarten kommen hier nie vor. */
export interface View {
  me: Player;
  hand: Card[];
  rules: RuleConfig;
  contract: Contract | null;
  declarer: Player | null;
  forehand: Player;
  pushed: boolean;
  trick: Play[];
  tricks: Trick[];
  shownWeis: { player: Player; weis: Weis }[];
}

export const viewFor = (s: GameState, me: Player): View => ({
  me, hand: [...s.hands[me]], rules: s.rules, contract: s.contract, declarer: s.declarer, forehand: s.forehand,
  pushed: s.pushed, trick: s.trick, tricks: s.tricks, shownWeis: s.shownWeis,
});

/** Öffentliches Gedächtnis: gespielte Karten, fehlende Farben und Signale. */
export interface Table {
  contract: Contract;
  declarer: number;
  trickNo: number;
  leader: number;
  trick: Card[];
  seen: Uint8Array;
  /** Bitmaske je Spieler: Farben, die er sicher nicht mehr hat (beim Trumpf bleibt der Puur möglich). */
  voids: Uint8Array;
  /** Zuletzt angezogene Farbe je Spieler, sonst -1. */
  strong: Int8Array;
  /** Bitmaske je Spieler: verworfene, also schwache Farben. */
  weak: Uint8Array;
  tricksWon: [number, number];
}

export const newTable = (contract: Contract, declarer: number, leader: number): Table => ({
  contract, declarer, trickNo: 0, leader, trick: [], seen: new Uint8Array(36), voids: new Uint8Array(4),
  strong: new Int8Array(4).fill(-1), weak: new Uint8Array(4), tricksWon: [0, 0],
});

export const cloneTable = (t: Table): Table => ({
  ...t, trick: [...t.trick], seen: t.seen.slice(), voids: t.voids.slice(),
  strong: t.strong.slice(), weak: t.weak.slice(), tricksWon: [...t.tricksWon],
});

export const modeOf = (t: Table): Mode => modeAt(t.contract, t.trickNo);
export const playerToAct = (t: Table): number => (t.leader + t.trick.length) % 4;

/** Wie viele noch nicht gesehene Karten der Farbe stärker sind als c (eigene Hand ausgenommen). */
export function strongerOut(c: Card, seen: Uint8Array, mode: Mode, hand: readonly Card[]): number {
  const suit = suitOf(c);
  const power = strength(c, mode);
  let count = 0;
  for (let x = suit * 9; x < suit * 9 + 9; x++) {
    if (!seen[x] && strength(x, mode) > power && !hand.includes(x)) count++;
  }
  return count;
}

/**
 * Hat hier jemand angezogen? Ausgespielt wurde eine Nebenfarbe, aber nicht deren höchste Karte:
 * entweder eine tiefe Karte oder die zweithöchste (König vor Ober).
 */
export function isAnziehen(c: Card, seen: Uint8Array, mode: Mode): boolean {
  if (suitOf(c) === mode) return false;
  const out = strongerOut(c, seen, mode, []);
  return out > 0 && (out === 1 || strength(c, mode) <= BANNER);
}

/** Verarbeitet eine offen gespielte Karte. Gibt den Stichgewinner zurück, wenn der Stich voll ist. */
export function observe(t: Table, c: Card): number {
  const player = playerToAct(t);
  const mode = modeOf(t);
  const suit = suitOf(c);

  if (t.trick.length === 0) {
    if (isAnziehen(c, t.seen, mode)) t.strong[player] = suit;
  } else {
    const led = suitOf(t.trick[0]);
    if (suit !== led && suit !== mode) {
      if (!(t.voids[player] & (1 << led)) && t.weak[player] === 0 && t.strong[player] !== suit) {
        t.weak[player] |= 1 << suit;
      }
      t.voids[player] |= 1 << led;
    }
  }
  t.seen[c] = 1;
  t.trick.push(c);
  if (t.trick.length < 4) return -1;

  const winner = (t.leader + winningIndex(t.trick, mode)) % 4;
  t.tricksWon[winner % 2]++;
  t.leader = winner;
  t.trickNo++;
  t.trick = [];
  return winner;
}

/** Baut das Gedächtnis aus dem bisherigen, offen sichtbaren Spielverlauf auf. */
export function tableFrom(v: View): Table {
  const t = newTable(v.contract!, v.declarer!, v.forehand);
  for (const trick of v.tricks) for (const p of trick.plays) observe(t, p.card);
  for (const p of v.trick) observe(t, p.card);
  return t;
}

/** Kann der Spieler die Karte nach allem, was man gesehen hat, noch halten? */
export function mayHold(t: Table, player: number, c: Card): boolean {
  if (!(t.voids[player] & (1 << suitOf(c)))) return true;
  return t.contract < 4 && c === card(t.contract, UNDER);
}

/** Offene Signale für die Anzeige. */
export const signalsOf = (t: Table) => ({
  strong: [...t.strong],
  weak: [...t.weak].map((mask) => SUITS.filter((s) => mask & (1 << s))),
});

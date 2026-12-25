import { ASS, BANNER, KOENIG, NEUN, SECHS, SIEBEN, SUITS, UNDER, card, rankOf, suitOf } from '../engine/cards.ts';
import type { Card } from '../engine/cards.ts';
import type { GameState, Trick, Play, Player } from '../engine/game.ts';
import { OBENABE, UNDENUFE, isSlalom, modeAt, strength, winningIndex } from '../engine/rules.ts';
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
  /** Wer mit dem Nell eröffnet hat und damit den Puur zeigt, sonst -1. */
  puur: number;
  /** Karte, die der Spieler beim Nachschmeissen nicht gegeben hat und darum kaum hält, sonst -1. */
  denied: Int8Array;
  /** Erster zugegebener Trumpf je Spieler, sonst -1. */
  firstTrump: Int8Array;
  /** Bitmaske der Spieler, die mit Hoch-tief gezeigt haben, dass sie keinen Trumpf mehr haben. */
  trumpless: number;
  /** Slalom: Richtung, in der der Spieler den Stich übernehmen will (Obenabe oder Undenufe), sonst -1. */
  direction: Int8Array;
  tricksWon: [number, number];
}

export const newTable = (contract: Contract, declarer: number, leader: number): Table => ({
  contract, declarer, trickNo: 0, leader, trick: [], seen: new Uint8Array(36), voids: new Uint8Array(4),
  strong: new Int8Array(4).fill(-1), weak: new Uint8Array(4), puur: -1,
  denied: new Int8Array(4).fill(-1), firstTrump: new Int8Array(4).fill(-1), trumpless: 0,
  direction: new Int8Array(4).fill(-1), tricksWon: [0, 0],
});

export const cloneTable = (t: Table): Table => ({
  ...t, trick: [...t.trick], seen: t.seen.slice(), voids: t.voids.slice(),
  strong: t.strong.slice(), weak: t.weak.slice(), denied: t.denied.slice(),
  firstTrump: t.firstTrump.slice(), direction: t.direction.slice(), tricksWon: [...t.tricksWon],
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

/**
 * Nachschmeissen: Sagt die Vorhand selbst Obenabe an und spielt ein Ass, soll der Partner den König
 * derselben Farbe geben; bei Undenufe die Sieben auf die Sechs. Gibt die verlangte Karte zurück.
 */
export function wantedByLead(t: Table): Card {
  if (t.trickNo !== 0 || t.trick.length !== 2 || t.leader !== t.declarer) return -1;
  const led = t.trick[0];
  if (t.contract === OBENABE && rankOf(led) === ASS) return card(suitOf(led), KOENIG);
  if (t.contract === UNDENUFE && rankOf(led) === SECHS) return card(suitOf(led), SIEBEN);
  return -1;
}

const isPuurOrNell = (c: Card): boolean => rankOf(c) === UNDER || rankOf(c) === NEUN;

/** Liest die Zeichen, die nicht mit Anziehen oder Verwerfen zu tun haben. */
function observeSigns(t: Table, player: number, c: Card, mode: Mode): void {
  if (mode < 4 && suitOf(c) === mode) {
    if (t.trick.length === 0 && rankOf(c) === NEUN && !t.seen[card(mode, UNDER)]) t.puur = player;
    if (rankOf(c) === UNDER) t.puur = -1;
    if (t.trick.length > 0 && suitOf(t.trick[0]) === mode && player === (t.declarer + 2) % 4) {
      const first = t.firstTrump[player];
      if (first === -1) t.firstTrump[player] = c;
      else if (!isPuurOrNell(first) && !isPuurOrNell(c) && strength(c, mode) < strength(first, mode)) t.trumpless |= 1 << player;
    }
  }
  const wanted = wantedByLead(t);
  if (wanted >= 0 && c !== wanted && !t.seen[wanted]) t.denied[player] = wanted;
  const firstDiscard = t.trick.length > 0 && suitOf(c) !== suitOf(t.trick[0]) && t.voids[player] === 0;
  if (isSlalom(t.contract) && firstDiscard && rankOf(c) !== BANNER) {
    t.direction[player] = rankOf(c) > BANNER ? OBENABE : UNDENUFE;
  }
}

/** Verarbeitet eine offen gespielte Karte. Gibt den Stichgewinner zurück, wenn der Stich voll ist. */
export function observe(t: Table, c: Card): number {
  const player = playerToAct(t);
  const mode = modeOf(t);
  const suit = suitOf(c);

  observeSigns(t, player, c, mode);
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
  puur: t.puur,
  denied: [...t.denied].map((c) => (c >= 0 && !t.seen[c] ? c : -1)),
  trumpless: [0, 1, 2, 3].map((p) => (t.trumpless & (1 << p)) !== 0),
  direction: [...t.direction],
});

import { ACHT, ASS, KOENIG, OBER, SECHS, UNDER, rankOf, suitOf } from './cards.ts';
import type { Card } from './cards.ts';

/** Wie ein einzelner Stich gewertet wird: 0..3 = Trumpffarbe, 4 = Obenabe, 5 = Uneufe. */
export type Mode = 0 | 1 | 2 | 3 | 4 | 5;
/** Was angesagt wird: alle Modi, dazu Slalom mit Beginn oben oder unten. */
export type Contract = Mode | 6 | 7;
export const OBENABE = 4, UNDENUFE = 5, SLALOM_OBEN = 6, SLALOM_UNTEN = 7;
export const CONTRACTS: readonly Contract[] = [0, 1, 2, 3, 4, 5, 6, 7];

export const isSlalom = (k: Contract): boolean => k >= SLALOM_OBEN;

/** Erlaubte Ansagen; ältere gespeicherte Partien kennen die Angabe slalom noch nicht. */
export const contractsFor = (rules: RuleConfig): readonly Contract[] =>
  rules.slalom === false ? CONTRACTS.filter((k) => !isSlalom(k)) : CONTRACTS;

/** Stichrichtung im Stich Nummer trickNo (ab 0); nur Slalom wechselt ab. */
export function modeAt(k: Contract, trickNo: number): Mode {
  if (!isSlalom(k)) return k as Mode;
  return (k === SLALOM_OBEN) === (trickNo % 2 === 0) ? OBENABE : UNDENUFE;
}

/** Kartenwerte und Weisvergleich folgen im Slalom immer dem ersten Stich. */
export const valueMode = (k: Contract): Mode => modeAt(k, 0);

/** Hausregeln: alles, worüber am Jasstisch diskutiert wird, steht hier. */
export interface RuleConfig {
  /** Faktor je Ansage: Eichel, Rosen, Schellen, Schilten, Obenabe, Uneufe, Slalom oben, Slalom unten. */
  multipliers: readonly number[];
  target: number;
  matchBonus: number;
  lastTrickBonus: number;
  /** Tiefster Rang, von dem vier gleiche Karten als Weis zählen. */
  lowestQuartet: number;
  /** Deine Partei muss sich selbst bedanken; sonst endet die Partie beim Ziel von allein. */
  manualThanks: boolean;
  /** false: nur Schieber mit Trumpf, Obenabe und Uneufe. */
  slalom: boolean;
}

const BASE = { matchBonus: 100, lastTrickBonus: 5, lowestQuartet: SECHS, manualThanks: false, slalom: true };
export const RULE_PRESETS = {
  standard: { ...BASE, multipliers: [1, 1, 2, 2, 3, 4, 4, 4], target: 3000 },
  swisslos: { ...BASE, multipliers: [1, 1, 2, 2, 3, 3, 3, 3], target: 2500 },
  einfach: { ...BASE, multipliers: [1, 1, 1, 1, 1, 1, 1, 1], target: 1000 },
} satisfies Record<string, RuleConfig>;
export type PresetName = keyof typeof RULE_PRESETS;
export const DEFAULT_RULES: RuleConfig = RULE_PRESETS.standard;

//                    6  7  8  9  B  U  O  K  A
const TRUMP_ORDER = [0, 1, 2, 7, 3, 8, 4, 5, 6];
const PLAIN_POINTS = [0, 0, 0, 0, 10, 2, 3, 4, 11];
const TRUMP_POINTS = [0, 0, 0, 14, 10, 20, 3, 4, 11];

export const isTrump = (c: Card, k: Mode): boolean => suitOf(c) === k;

/** Stichkraft innerhalb der Farbe; Trümpfe liegen immer über allen anderen. */
export function strength(c: Card, k: Mode): number {
  const r = rankOf(c);
  if (isTrump(c, k)) return 100 + TRUMP_ORDER[r];
  return k === UNDENUFE ? ASS - r : r;
}

export function cardPoints(c: Card, k: Mode): number {
  const r = rankOf(c);
  if (k < 4) return isTrump(c, k) ? TRUMP_POINTS[r] : PLAIN_POINTS[r];
  if (r === ACHT) return 8;
  if (k === UNDENUFE) return r === SECHS ? 11 : r === ASS ? 0 : PLAIN_POINTS[r];
  return PLAIN_POINTS[r];
}

/** Index der Karte, die den Stich hält. */
export function winningIndex(cards: readonly Card[], k: Mode): number {
  let best = 0;
  for (let i = 1; i < cards.length; i++) {
    const c = cards[i];
    const comparable = suitOf(c) === suitOf(cards[best]) || isTrump(c, k);
    if (comparable && strength(c, k) > strength(cards[best], k)) best = i;
  }
  return best;
}

/** Farbzwang, freies Stechen, Verbot des Untertrumpfens, Freiheit des blutten Buurs. */
export function legalCards(hand: readonly Card[], trick: readonly Card[], k: Mode): Card[] {
  if (trick.length === 0) return [...hand];
  const led = suitOf(trick[0]);
  const following = hand.filter((c) => suitOf(c) === led);

  if (led === k) {
    const onlyBuur = following.length === 1 && rankOf(following[0]) === UNDER;
    return following.length === 0 || onlyBuur ? [...hand] : following;
  }

  const highestTrump = Math.max(-1, ...trick.filter((c) => isTrump(c, k)).map((c) => strength(c, k)));
  const onlyTrumps = hand.every((c) => isTrump(c, k));
  return hand.filter((c) => {
    if (isTrump(c, k)) return onlyTrumps || strength(c, k) > highestTrump;
    return following.length === 0 || suitOf(c) === led;
  });
}

export const isStoeckCard = (c: Card, k: Mode): boolean =>
  isTrump(c, k) && (rankOf(c) === OBER || rankOf(c) === KOENIG);


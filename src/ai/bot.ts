import { NEUN, SUITS, UNDER, rankOf, suitOf } from '../engine/cards.ts';
import type { Card, Rng } from '../engine/cards.ts';
import { OBENABE, UNDENUFE, cardPoints, contractsFor, isStoeckCard, legalCards, valueMode } from '../engine/rules.ts';
import type { Contract } from '../engine/rules.ts';
import { findWeis } from '../engine/weis.ts';
import { findSign, findSlalomSign, policy } from './policy.ts';
import { SURE_TO_CALL, drawTrumps, sparePartner, sureCards, sureTricks } from './sure.ts';
import { cloneTable, mayHold, modeOf, newTable, observe, playerToAct, strongerOut, tableFrom } from './table.ts';
import type { Table, View } from './table.ts';

export interface BotOptions {
  /** Durchgespielte mögliche Kartenverteilungen pro Entscheid. */
  worlds: number;
  /** Anziehen und Verwerfen geben und verstehen. */
  signals: boolean;
}
export const DEFAULT_BOT: BotOptions = { worlds: 40, signals: true };

/** Unter diesem erwarteten Vorsprung, mal höchster Faktor, schiebt die Vorhand auch mit genug sicheren Stichen. */
const PUSH_BELOW = 22;

/** So viele Punkte darf ein Zeichen in der Simulation höchstens kosten. */
const SIGN_BONUS = 8;

/** Wie gut passt die Karte zu dem, was der Spieler gezeigt hat? */
function likelihood(t: Table, player: number, c: Card, signals: boolean): number {
  const suit = suitOf(c);
  let w = 1;
  if (suit === t.contract && player === t.declarer) w *= rankOf(c) === UNDER || rankOf(c) === NEUN ? 2.5 : 1.5;
  if (signals) {
    // Zeichen sind Abmachungen, keine Gewissheit: Menschen halten sich nicht immer daran.
    if (suit === t.contract && rankOf(c) === UNDER && player === t.puur) w *= 25;
    if (suit === t.contract && t.trumpless & (1 << player)) w *= 0.1;
    if (t.denied[player] === c) w *= 0.05;
    const dir = t.direction[player];
    if (dir >= 0 && strongerOut(c, t.seen, dir === OBENABE ? OBENABE : UNDENUFE, []) <= 1) w *= 2;
  }
  if (signals && suit !== t.contract) {
    const out = strongerOut(c, t.seen, modeOf(t), []);
    if (t.strong[player] === suit && (out === 1 || out === 2)) w *= 4;
    if (t.weak[player] & (1 << suit) && out <= 2) w *= 0.4;
  }
  return w;
}

/** Verteilt die unbekannten Karten zufällig, aber passend zu allem offen Sichtbaren. */
export function sampleHands(v: View, t: Table, rng: Rng, signals: boolean): Card[][] {
  const counts = [0, 1, 2, 3].map((p) => 9 - t.trickNo - (((p - t.leader + 4) % 4) < t.trick.length ? 1 : 0));
  const hands: Card[][] = [[], [], [], []];
  hands[v.me] = [...v.hand];
  for (const { player, weis } of v.shownWeis) {
    if (player === v.me) continue;
    for (const c of weis.cards) if (!t.seen[c]) hands[player].push(c);
  }
  const placed = new Set(hands.flat());
  const others = [1, 2, 3].map((d) => (v.me + d) % 4);
  const unknown: Card[] = [];
  for (let c = 0; c < 36; c++) if (!t.seen[c] && !placed.has(c)) unknown.push(c);
  const order = unknown
    .map((c) => ({ c, key: others.filter((p) => mayHold(t, p, c)).length + rng() }))
    .sort((a, b) => a.key - b.key)
    .map((x) => x.c);

  for (let attempt = 0; ; attempt++) {
    const strict = attempt < 30;
    const world = hands.map((h) => [...h]);
    let ok = true;
    for (const c of order) {
      const weights = others.map((p) => {
        const room = counts[p] - world[p].length;
        return room > 0 && (!strict || mayHold(t, p, c)) ? room * likelihood(t, p, c, signals) : 0;
      });
      let r = rng() * weights.reduce((a, b) => a + b, 0);
      const i = weights.findIndex((w) => w > 0 && (r -= w) <= 0);
      if (i < 0) { ok = false; break; }
      world[others[i]].push(c);
    }
    if (ok) return world;
  }
}

/** Spielt die Welt mit Faustregeln fertig: Punktedifferenz aus Sicht des Teams und Stiche, die der Spieler selbst macht. */
function rollout(world: Card[][], table: Table, me: number, matchBonus: number, signals: boolean, first?: Card): { diff: number; own: number } {
  const team = me % 2;
  let own = 0;
  const t = cloneTable(table);
  const hands = world.map((h) => [...h]);
  const values = valueMode(t.contract);
  let diff = 0;
  let next = first;
  while (t.trickNo < 9) {
    const p = playerToAct(t);
    const c = next ?? policy(hands[p], t, signals);
    next = undefined;
    hands[p].splice(hands[p].indexOf(c), 1);
    let points = cardPoints(c, values);
    for (const x of t.trick) points += cardPoints(x, values);
    const winner = observe(t, c);
    if (winner < 0) continue;
    if (winner === me) own++;
    if (t.trickNo === 9) points += 5;
    diff += winner % 2 === team ? points : -points;
  }
  if (t.tricksWon[team] === 9) diff += matchBonus;
  if (t.tricksWon[1 - team] === 9) diff -= matchBonus;
  return { diff, own };
}

/** Wählt eine Karte: jede erlaubte Karte wird in vielen möglichen Verteilungen ausprobiert. */
export function chooseCard(v: View, rng: Rng, options: BotOptions = DEFAULT_BOT): Card {
  const t = tableFrom(v);
  const allowed = legalCards(v.hand, t.trick, modeOf(t));
  const legal = t.trick.length === 0 ? sparePartner(v.hand, t) : allowed;
  // Was man bestimmt machen kann, macht man: Dann stehen nur noch die sicheren Karten zur Wahl.
  // Vorher zieht das ansagende Team den Gegnern die Trümpfe.
  const draw = drawTrumps(v.hand, t);
  const sure = draw.length > 0 ? draw : sureCards(v.hand, legal, t);
  const candidates = sure.length > 0 ? sure : legal;
  if (candidates.length === 1) return candidates[0];

  const scores = new Map(candidates.map((c) => [c, 0]));
  for (let i = 0; i < options.worlds; i++) {
    const world = sampleHands(v, t, rng, options.signals);
    for (const c of candidates) {
      scores.set(c, scores.get(c)! + rollout(world, t, v.me, v.rules.matchBonus, options.signals, c).diff);
    }
  }
  // Bei fast gleichwertigen Karten gewinnt der übliche Zug, damit der Partner ihn lesen kann.
  // Ein Zeichen zählt mehr, denn es nützt nur, wenn der Partner sich darauf verlassen kann.
  const usual = policy(v.hand, t, options.signals);
  const isSign = options.signals && findSign(v.hand, legal, t) === usual;
  if (scores.has(usual)) scores.set(usual, scores.get(usual)! + (isSign ? SIGN_BONUS : 3) * options.worlds);
  const slalom = options.signals ? findSlalomSign(v.hand, legal, t) : null;
  if (slalom !== null && scores.has(slalom)) scores.set(slalom, scores.get(slalom)! + 4 * options.worlds);
  return candidates.reduce((a, b) => (scores.get(b)! > scores.get(a)! ? b : a));
}

/**
 * Erwarteter Vorsprung je Ansage, Faktor eingerechnet, und die Stiche, mit denen man selbst rechnen darf.
 * Beim Trumpf lassen sie sich nicht einfach abzählen: Buur, Nell, beide, viele Trümpfe und Asse daneben
 * wiegen je nach Verteilung verschieden. Darum zählt dort der gerundete Schnitt der durchgespielten Verteilungen.
 */
export function rateContracts(v: View, rng: Rng, options: BotOptions = DEFAULT_BOT): { contract: Contract; value: number; tricks: number }[] {
  const weis = findWeis(v.hand, v.rules).reduce((s, w) => s + w.points, 0);
  return contractsFor(v.rules).map((contract) => {
    const t = newTable(contract, v.me, v.forehand);
    let sum = 0, own = 0;
    for (let i = 0; i < options.worlds; i++) {
      // Vor der Ansage ist über die fremden Karten noch nichts bekannt.
      const world = sampleHands(v, { ...t, declarer: -1 }, rng, false);
      const result = rollout(world, t, v.me, v.rules.matchBonus, options.signals);
      sum += result.diff;
      own += result.own;
    }
    const stoeck = SUITS.some((s) => s === contract && v.hand.filter((c) => isStoeckCard(c, s)).length === 2) ? 20 : 0;
    return { contract, tricks: contract < 4 ? Math.round(own / options.worlds) : sureTricks(v.hand, contract), value: (sum / options.worlds + stoeck + 0.6 * weis) * v.rules.multipliers[contract] };
  });
}

/** In erster Hand sagt nur an, wer genug sichere Stiche hat; sonst entscheidet der Partner. */
export function chooseContract(v: View, rng: Rng, options: BotOptions = DEFAULT_BOT): Contract | 'schieben' {
  const mayPush = !v.pushed && v.me === v.forehand;
  const rated = rateContracts(v, rng, options).filter((x) => !mayPush || x.tricks >= SURE_TO_CALL);
  if (rated.length === 0) return 'schieben';
  const best = rated.reduce((a, b) => (b.value > a.value ? b : a));
  return mayPush && best.value < PUSH_BELOW * Math.max(...v.rules.multipliers) ? 'schieben' : best.contract;
}

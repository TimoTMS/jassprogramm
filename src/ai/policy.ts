import { BANNER, NEUN, UNDER, card, rankOf, suitOf } from '../engine/cards.ts';
import type { Card } from '../engine/cards.ts';
import { OBENABE, UNDENUFE, cardPoints, isSlalom, isTrump, legalCards, modeAt, strength, valueMode, winningIndex } from '../engine/rules.ts';
import type { Mode } from '../engine/rules.ts';
import { modeOf, playerToAct, strongerOut, wantedByLead } from './table.ts';
import type { Table } from './table.ts';

function pick(cards: readonly Card[], score: (c: Card) => number): Card {
  let best = cards[0], top = -Infinity;
  for (const c of cards) {
    const v = score(c);
    if (v > top) { top = v; best = c; }
  }
  return best;
}

/**
 * Anziehen: aus einer starken Farbe ohne deren höchste Karte ausspielen, damit diese fällt
 * und der Partner die Farbe zurückbringt. Gibt null zurück, wenn keine Farbe passt.
 */
export function findAnziehen(hand: readonly Card[], t: Table): Card | null {
  const mode = modeOf(t);
  let best: Card | null = null;
  let bestScore = -Infinity;
  for (let suit = 0; suit < 4; suit++) {
    if (suit === mode) continue;
    const cards = hand.filter((c) => suitOf(c) === suit).sort((a, b) => strength(b, mode) - strength(a, mode));
    if (cards.length < 2) continue;
    const missing = strongerOut(cards[0], t.seen, mode, hand);
    // Für jede fehlende höhere Karte braucht es eine kleine: König plus eine, Ober plus zwei.
    if (missing === 0 || missing > 2 || cards.length - 1 < missing) continue;
    // Bei Undenufe die Sieben nicht zu zweit anziehen.
    if (mode === UNDENUFE && cards.length === 2) continue;
    // Im Slalom kommt die Farbe in Gegenrichtung zurück und muss auch dort tragen.
    if (isSlalom(t.contract)) {
      const next = modeAt(t.contract, t.trickNo + 1);
      if (Math.min(...cards.map((c) => strongerOut(c, t.seen, next, hand))) > 1) continue;
    }
    // Mit König und Ober den König, sonst die tiefste Karte.
    const sequence = missing === 1 && strongerOut(cards[1], t.seen, mode, hand) === 1;
    const score = cards.length - 3 * missing + (sequence ? 1 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = sequence ? cards[0] : cards[cards.length - 1];
    }
  }
  return best;
}

/** Gehört der Stich trotz noch möglicher höherer Karten sicher dem, der die Karte gelegt hat? */
const isSafe = (c: Card, t: Table, mode: Mode, hand: readonly Card[], player: number): boolean =>
  strongerOut(c, t.seen, mode, hand) === 0 || (t.puur === player && c === card(mode, NEUN));

/** Zeichen beim Zugeben: Nachschmeissen und Hoch-tief. Null, wenn keines passt. */
export function findSign(hand: readonly Card[], legal: readonly Card[], t: Table): Card | null {
  if (t.trick.length === 0) return null;
  const me = playerToAct(t);
  const mode = modeOf(t);
  const led = suitOf(t.trick[0]);

  const wanted = wantedByLead(t);
  if (wanted >= 0 && legal.includes(wanted)) return wanted;

  if (mode < 4 && led === mode && me === (t.declarer + 2) % 4 && t.firstTrump[me] === -1) {
    const trumps = hand.filter((c) => isTrump(c, mode)).sort((a, b) => strength(a, mode) - strength(b, mode));
    const holder = winningIndex(t.trick, mode);
    const owner = (t.leader + holder) % 4;
    const special = trumps.some((c) => rankOf(c) === UNDER || rankOf(c) === NEUN);
    // Hoch-tief lohnt sich nur, wenn der Stich sicher beim Partner bleibt.
    if (!special && trumps.length >= 2 && owner === t.declarer && isSafe(t.trick[holder], t, mode, hand, owner)) {
      return trumps.length === 2 ? trumps[1] : trumps[0];
    }
  }
  return null;
}

/**
 * Slalom: Die erste verworfene Karte zeigt, in welcher Richtung man übernehmen will, über dem Banner
 * oben, darunter unten. Steht nicht in den Faustregeln, weil es fest gespielt messbar Punkte kostet.
 */
export function findSlalomSign(hand: readonly Card[], legal: readonly Card[], t: Table): Card | null {
  if (t.trick.length === 0) return null;
  const me = playerToAct(t);
  const led = suitOf(t.trick[0]);
  if (isSlalom(t.contract) && t.voids[me] === 0 && !hand.some((c) => suitOf(c) === led)) {
    const boecke = (m: Mode) => hand.filter((c) => strongerOut(c, t.seen, m, hand) === 0);
    const up = boecke(OBENABE), down = boecke(UNDENUFE);
    if (up.length === down.length) return null;
    const wantsUp = up.length > down.length;
    const options = legal.filter((c) => (wantsUp ? rankOf(c) > BANNER : rankOf(c) < BANNER) && !up.includes(c) && !down.includes(c));
    if (options.length > 0) return throwAway(options, hand, t, me, true);
  }
  return null;
}

function lead(hand: readonly Card[], t: Table, me: number, signals: boolean): Card {
  const mode = modeOf(t);
  const values = valueMode(t.contract);
  const plain = hand.filter((c) => !isTrump(c, mode));
  const isBock = (c: Card) => strongerOut(c, t.seen, mode, hand) === 0;

  const trumps = hand.filter((c) => isTrump(c, mode));
  if (trumps.length > 0 && t.declarer % 2 === me % 2) {
    let outstanding = 0;
    for (let c = mode * 9; c < mode * 9 + 9; c++) if (!t.seen[c] && !hand.includes(c)) outstanding++;
    const opponentsOut = [1, 3].every((d) => t.voids[(me + d) % 4] & (1 << mode));
    if (outstanding > 0 && !opponentsOut) {
      const top = pick(trumps, (c) => strength(c, mode));
      // Nell vor Puur: Wer beide hat, zeigt mit dem Nell auch den Puur.
      const nell = card(mode, NEUN);
      if (signals && top === card(mode, UNDER) && trumps.includes(nell)) return nell;
      if (isBock(top)) return top;
      if (t.declarer === me && trumps.length >= 3) return pick(trumps, (c) => -strength(c, mode));
    }
  }

  const boecke = plain.filter(isBock);
  if (boecke.length > 0) return pick(boecke, (c) => cardPoints(c, values));

  if (signals) {
    const wanted = t.strong[(me + 2) % 4];
    const back = plain.filter((c) => suitOf(c) === wanted);
    if (back.length > 0) return pick(back, (c) => strength(c, mode));
    const anziehen = hand.length > 1 ? findAnziehen(hand, t) : null;
    if (anziehen !== null) return anziehen;
  }
  const partnerWeak = signals ? t.weak[(me + 2) % 4] : 0;
  return pick(plain.length > 0 ? plain : hand, (c) =>
    -3 * cardPoints(c, values) - strength(c, mode) - (partnerWeak & (1 << suitOf(c)) ? 6 : 0));
}

/** Karte weggeben: wenig Punkte, schwache Farbe, keine Böcke, keine Trümpfe. */
function throwAway(options: readonly Card[], hand: readonly Card[], t: Table, me: number, signals: boolean): Card {
  const mode = modeOf(t);
  const next = modeAt(t.contract, t.trickNo + 1);
  const values = valueMode(t.contract);
  const partnerSuit = signals ? t.strong[(me + 2) % 4] : -1;
  return pick(options, (c) => {
    const suit = suitOf(c);
    const sameSuit = hand.filter((x) => suitOf(x) === suit);
    let cost = 3 * cardPoints(c, values) + strength(c, next) + (isTrump(c, mode) ? 40 : 0);
    if (strongerOut(c, t.seen, next, hand) === 0) cost += 18;
    if (suit === partnerSuit && sameSuit.length === 1) cost += 8;
    cost += Math.max(...sameSuit.map((x) => strength(x, next))) / 2;
    return -cost;
  });
}

/** Schnelle Faustregeln eines soliden Jassers; dient auch als Mitspieler in den Simulationen. */
export function policy(hand: readonly Card[], t: Table, signals = true): Card {
  if (hand.length === 1) return hand[0];
  const me = playerToAct(t);
  if (t.trick.length === 0) return lead(hand, t, me, signals);

  const mode: Mode = modeOf(t);
  const values = valueMode(t.contract);
  const legal = legalCards(hand, t.trick, mode);
  if (legal.length === 1) return legal[0];

  const sign = signals ? findSign(hand, legal, t) : null;
  if (sign !== null) return sign;

  const holder = winningIndex(t.trick, mode);
  const current = t.trick[holder];
  const partnerHolds = (t.leader + holder) % 2 === me % 2;
  const last = t.trick.length === 3;
  const beats = legal.filter((c) =>
    (suitOf(c) === suitOf(current) || isTrump(c, mode)) && strength(c, mode) > strength(current, mode));
  const isBock = (c: Card) => strongerOut(c, t.seen, mode, hand) === 0;
  const plainWinners = beats.filter((c) => !isTrump(c, mode));
  const points = t.trick.reduce((sum, c) => sum + cardPoints(c, values), 0);

  if (partnerHolds && (last || isBock(current) || (signals && isSafe(current, t, mode, hand, (t.leader + holder) % 4)))) {
    // Schmieren, aber keine Böcke und Trümpfe verschenken.
    return pick(legal, (c) => cardPoints(c, values) - (isTrump(c, mode) ? 30 : 0) - (isBock(c) ? 9 : 0)
      - strength(c, mode) / 10);
  }
  const sure = last ? plainWinners : plainWinners.filter(isBock);
  if (sure.length > 0) return pick(sure, (c) => cardPoints(c, values) - (last && isBock(c) ? 6 : 0));

  if (!partnerHolds) {
    const ruffs = beats.filter((c) => isTrump(c, mode));
    if (suitOf(t.trick[0]) === mode) {
      const top = ruffs.filter(isBock);
      if (top.length > 0 && points >= 10) return top[0];
      if (last && ruffs.length > 0) return pick(ruffs, (c) => -strength(c, mode));
    } else if (ruffs.length > 0 && points >= (last ? 6 : 10)) {
      return pick(ruffs, (c) => -strength(c, mode));
    }
  }
  return throwAway(legal, hand, t, me, signals);
}

/** Sichere Stiche: was ein Spieler bestimmt machen kann, beim Ausspielen und vor der Ansage. */
import { SUITS, UNDER, suitOf } from '../engine/cards.ts';
import type { Card, Suit } from '../engine/cards.ts';
import { OBENABE, SLALOM_OBEN, UNDENUFE, isSlalom, isTrump, strength, winningIndex } from '../engine/rules.ts';
import type { Contract, Mode } from '../engine/rules.ts';
import { modeOf, playerToAct, strongerOut } from './table.ts';
import type { Table } from './table.ts';

/** So viele sichere Stiche braucht die Vorhand, um selbst anzusagen. */
export const SURE_TO_CALL = 4;

/** Kann keiner der Gegner mehr stechen? */
function safeFromTrump(t: Table, me: number, hand: readonly Card[], mode: Mode): boolean {
  if (mode >= 4) return true;
  const out = (c: Card) => !t.seen[c] && !hand.includes(c);
  if (![0, 1, 2, 3, 4, 5, 6, 7, 8].some((r) => out(mode * 9 + r))) return true;
  // Wer beim Trumpf nicht bedient hat, könnte noch den Puur halten.
  return !out(mode * 9 + UNDER) && [1, 3].every((d) => t.voids[(me + d) % 4] & (1 << mode));
}

/**
 * Austrumpfen: Hat das eigene Team Trumpf angesagt, zieht es den Gegnern beim Ausspielen zuerst die Trümpfe,
 * damit sie mit kleinen Trümpfen keine guten Stiche mehr machen. Gezählt werden die gefallenen und die eigenen
 * Trümpfe und wer noch angibt: Hat höchstens der Partner noch welche, ist Schluss. Leer, wenn nichts zu ziehen ist.
 */
export function drawTrumps(hand: readonly Card[], t: Table): Card[] {
  const me = playerToAct(t);
  const mode = modeOf(t);
  if (mode >= 4 || t.trick.length > 0 || t.declarer % 2 !== me % 2 || safeFromTrump(t, me, hand, mode)) return [];
  const trumps = hand.filter((c) => isTrump(c, mode));
  if (trumps.length === 0) return [];
  // Von oben nach unten: Buur, Nell, Ass und so weiter, solange nichts Höheres mehr draussen ist.
  const top = trumps.filter((c) => strongerOut(c, t.seen, mode, hand) === 0);
  if (top.length > 0) return top;
  // Danach mit einem kleineren weiter; der letzte Trumpf bleibt in der Hand.
  if (me === t.declarer) return trumps.length > 1 ? trumps : [];
  // Der Partner bringt dem Ansager mit der ersten Karte Trumpf.
  return t.trickNo === 0 ? trumps : [];
}

/** Hat nur noch der Partner Trumpf, zieht man ihm keinen mehr heraus, solange es andere Karten gibt. */
export function sparePartner(hand: readonly Card[], t: Table): Card[] {
  const me = playerToAct(t);
  const mode = modeOf(t);
  const plain = hand.filter((c) => !isTrump(c, mode));
  const out = [0, 1, 2, 3, 4, 5, 6, 7, 8].some((r) => !t.seen[mode * 9 + r] && !hand.includes(mode * 9 + r));
  return mode < 4 && t.trick.length === 0 && out && plain.length > 0 && safeFromTrump(t, me, hand, mode) ? plain : [...hand];
}

/**
 * Karten, die den Stich bestimmt machen. Beim Ausspielen alle Böcke, die niemand stechen kann; beim
 * Zugeben ohne Trumpf jede Karte, die dem Gegner den Stich sicher nimmt. Leer, wenn es keine gibt.
 */
export function sureCards(hand: readonly Card[], legal: readonly Card[], t: Table): Card[] {
  const me = playerToAct(t);
  const mode = modeOf(t);
  const isBock = (c: Card) => strongerOut(c, t.seen, mode, hand) === 0;
  if (t.trick.length === 0) {
    if (!safeFromTrump(t, me, hand, mode) || !legal.some((c) => !isTrump(c, mode) && isBock(c))) return [];
    return legal.filter(isBock);
  }
  if (mode < 4) return [];
  const holder = winningIndex(t.trick, mode);
  if ((t.leader + holder) % 2 === me % 2) return [];
  const current = t.trick[holder];
  return legal.filter((c) => suitOf(c) === suitOf(current) && strength(c, mode) > strength(current, mode)
    && (t.trick.length === 3 || isBock(c)));
}

const choose = (n: number, k: number): number => {
  let r = k < 0 || k > n ? 0 : 1;
  for (let i = 0; i < k && r > 0; i++) r = (r * (n - i)) / (i + 1);
  return r;
};

/** Wahrscheinlichkeit, dass einer der drei anderen mehr als `max` der `out` fehlenden Karten hält. */
export function longerThan(out: number, max: number): number {
  let p = 0;
  for (let n = max + 1; n <= out; n++) p += (3 * choose(out, n) * choose(27 - out, 9 - n)) / choose(27, 9);
  return Math.min(1, p);
}

/** Wie viele Stiche eine Farbe von oben herunter macht; die kleinen zählen, wenn die Gegner die Farbe dann kaum mehr haben. */
function run(hand: readonly Card[], suit: Suit, mode: Mode): number {
  const mine = hand.filter((c) => suitOf(c) === suit);
  const top = mine.filter((c) => strongerOut(c, new Uint8Array(36), mode, hand) === 0).length;
  return top > 0 && longerThan(9 - mine.length, top) < 0.1 ? mine.length : top;
}

/** Sichere Stiche der Vorhand vor dem ersten Ausspielen, wenn sie diese Ansage ohne Trumpf macht. */
export function sureTricks(hand: readonly Card[], contract: Contract): number {
  const count = (mode: Mode) => SUITS.reduce<number>((n, s) => n + run(hand, s, mode), 0);
  if (!isSlalom(contract)) return count(contract as Mode);
  // Die Richtung wechselt nach jedem Stich: Es braucht abwechselnd oben und unten einen Bock.
  const up = count(OBENABE), down = count(UNDENUFE);
  const [first, second] = contract === SLALOM_OBEN ? [up, down] : [down, up];
  return Math.min(hand.length, first > second ? 2 * second + 1 : 2 * first);
}

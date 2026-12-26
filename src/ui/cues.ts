import type { GameState } from '../engine/game.ts';
import { OBENABE, SLALOM_OBEN, UNDENUFE, isSlalom } from '../engine/rules.ts';
import type { Contract } from '../engine/rules.ts';
import { SUIT_NAMES } from './cardArt.ts';
import { weisLabel } from './view.ts';

/** Was beim Wechsel von einem Zustand zum nächsten zu hören ist. */
export type Cue =
  | { kind: 'mischen' }
  | { kind: 'karte'; player: number }
  | { kind: 'sagen'; player: number; text: string };

export function spokenContract(k: Contract): string {
  if (isSlalom(k)) return `Slalom, ${k === SLALOM_OBEN ? 'oben' : 'unten'} beginnen`;
  if (k === OBENABE) return 'Obenabe';
  // Mit Trennung sprechen deutsche Stimmen beide Teile aus, statt «neu» zu lesen.
  if (k === UNDENUFE) return 'Une-ufe';
  return `Trumpf ${SUIT_NAMES[k]}`;
}

export function cuesFor(prev: GameState, next: GameState): Cue[] {
  if (prev === next) return [];
  const cues: Cue[] = [];
  if (next.phase === 'contract' && !next.pushed) return [{ kind: 'mischen' }];
  if (next.pushed && !prev.pushed) cues.push({ kind: 'sagen', player: next.forehand, text: 'Ich schiebe' });
  if (next.contract !== null && prev.contract === null) {
    cues.push({ kind: 'sagen', player: next.declarer!, text: spokenContract(next.contract) });
  }
  if (next.trick.length > prev.trick.length) cues.push({ kind: 'karte', player: next.trick.at(-1)!.player });
  if (next.stoeckBy !== null && prev.stoeckBy === null) cues.push({ kind: 'sagen', player: next.stoeckBy, text: 'Stöck' });
  for (const { player, weis } of next.shownWeis.slice(prev.shownWeis.length)) {
    cues.push({ kind: 'sagen', player, text: weisLabel(weis) });
  }
  return cues;
}

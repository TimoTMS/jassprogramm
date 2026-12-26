import type { GameState } from '../engine/game.ts';
import { OBENABE, SLALOM_OBEN, UNDENUFE, isSlalom } from '../engine/rules.ts';
import type { Contract } from '../engine/rules.ts';
import { rankOf, suitOf } from '../engine/cards.ts';
import type { Weis } from '../engine/weis.ts';

/** Was beim Wechsel von einem Zustand zum nächsten zu hören ist. */
export type Cue =
  | { kind: 'mischen' }
  | { kind: 'match' }
  | { kind: 'karte'; player: number }
  /** Namen der Aufnahmen in `stimmen/<Platz>/`, der Reihe nach. */
  | { kind: 'sagen'; player: number; clips: string[] };

export function contractClip(k: Contract): string {
  if (isSlalom(k)) return k === SLALOM_OBEN ? 'slalom-oben' : 'slalom-unten';
  if (k === OBENABE) return 'obenabe';
  if (k === UNDENUFE) return 'uneufe';
  return `trumpf-${k}`;
}

export function weisClips(w: Weis): string[] {
  if (w.kind === 'vierling') return [`vier-${rankOf(w.cards[0])}`];
  return [`blatt-${w.cards.length}`, `folge-${suitOf(w.cards[0])}-${rankOf(w.cards.at(-1)!)}`];
}

export function cuesFor(prev: GameState, next: GameState): Cue[] {
  if (prev === next) return [];
  const cues: Cue[] = [];
  if (next.phase === 'contract' && !next.pushed) return [{ kind: 'mischen' }];
  if (next.pushed && !prev.pushed) cues.push({ kind: 'sagen', player: next.forehand, clips: ['schiebe'] });
  if (next.contract !== null && prev.contract === null) {
    cues.push({ kind: 'sagen', player: next.declarer!, clips: [contractClip(next.contract)] });
  }
  if (next.trick.length > prev.trick.length) cues.push({ kind: 'karte', player: next.trick.at(-1)!.player });
  if (next.stoeckBy !== null && prev.stoeckBy === null) cues.push({ kind: 'sagen', player: next.stoeckBy, clips: ['stoeck'] });
  for (const { player, weis } of next.shownWeis.slice(prev.shownWeis.length)) {
    cues.push({ kind: 'sagen', player, clips: weisClips(weis) });
  }
  const team = next.hand.findIndex((h, t) => h.match > 0 && prev.hand[t].match === 0);
  if (team >= 0) {
    // Wer den letzten Stich gemacht hat, jubelt; der Partner antwortet.
    const caller = next.tricks.at(-1)!.winner;
    cues.push({ kind: 'match' }, { kind: 'sagen', player: caller, clips: ['match'] },
      { kind: 'sagen', player: (caller + 2) % 4, clips: ['stark'] });
  }
  return cues;
}

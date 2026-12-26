import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { seededRng } from '../src/engine/cards.ts';
import * as game from '../src/engine/game.ts';
import { DEFAULT_RULES, OBENABE, SLALOM_OBEN, SLALOM_UNTEN, UNDENUFE } from '../src/engine/rules.ts';
import { contractClip, cuesFor, weisClips } from '../src/ui/cues.ts';

const all = Array.from({ length: 36 }, (_, c) => c);
const start = { ...game.newGame(seededRng(1), { ...DEFAULT_RULES, target: Infinity }), forehand: 0 as const, turn: 0 as const,
  hands: [0, 1, 2, 3].map((p) => all.slice(p * 9, p * 9 + 9)) };

describe('Töne und Ansagen', () => {
  it('neue Verteilung mischt, Neuzeichnen bleibt still', () => {
    expect(cuesFor(start, game.newGame(seededRng(2)))).toEqual([{ kind: 'mischen' }]);
    expect(cuesFor(start, start)).toEqual([]);
  });
  it('Schieben spricht die Vorhand, die Ansage der Partner', () => {
    const pushed = game.push(start);
    expect(cuesFor(start, pushed)).toEqual([{ kind: 'sagen', player: 0, clips: ['schiebe'] }]);
    expect(cuesFor(pushed, game.chooseContract(pushed, 3))).toEqual([{ kind: 'sagen', player: 2, clips: ['trumpf-3'] }]);
  });
  it('alle Spielarten haben eine gesprochene Ansage', () => {
    expect([0, OBENABE, UNDENUFE, SLALOM_UNTEN].map((k) => contractClip(k as 0)))
      .toEqual(['trumpf-0', 'obenabe', 'uneufe', 'slalom-unten']);
  });
  it('Karte, Weis und Stöck', () => {
    let s = game.chooseContract(start, 0);
    const heard: string[] = [];
    while (s.tricks.length < 2) {
      const next = s.phase === 'trickEnd' ? game.collectTrick(s) : game.playCard(s, s.turn === 0 ? s.hands[0].at(-2)! : game.legalFor(s)[0]);
      for (const c of cuesFor(s, next)) heard.push(c.kind === 'sagen' ? `${c.player}: ${c.clips.join(' ')}` : c.kind);
      s = next;
    }
    expect(heard).toEqual(['karte', 'karte', 'karte', 'karte', '0: blatt-9 folge-0-8',
      '2: blatt-9 folge-2-8', 'karte', '0: stoeck', 'karte', 'karte', 'karte']);
  });
  it('beim Match jubelt der letzte Stichmacher, der Partner antwortet', () => {
    let s = game.chooseContract(start, 0);
    let last: ReturnType<typeof cuesFor> = [];
    while (s.phase !== 'handEnd') {
      const next = s.phase === 'trickEnd' ? game.collectTrick(s) : game.playCard(s, game.legalFor(s)[0]);
      last = cuesFor(s, next);
      if (next.phase !== 'handEnd') expect(last).not.toContainEqual({ kind: 'match' });
      s = next;
    }
    expect(last).toEqual([{ kind: 'match' }, { kind: 'sagen', player: 0, clips: ['match'] }, { kind: 'sagen', player: 2, clips: ['stark'] }]);
  });
  it('jede mögliche Ansage ist in allen vier Stimmen aufgenommen', () => {
    const names = new Set(['schiebe', 'stoeck', 'match', 'stark', ...([0, 1, 2, 3, OBENABE, UNDENUFE, SLALOM_OBEN, SLALOM_UNTEN] as const).map(contractClip)]);
    for (let suit = 0; suit < 4; suit++) {
      for (let from = 0; from < 7; from++) for (let to = from + 2; to < 9; to++) {
        const cards = all.slice(suit * 9 + from, suit * 9 + to + 1);
        for (const name of weisClips({ kind: 'folge', cards, points: 0 })) names.add(name);
      }
    }
    for (let rank = 0; rank < 9; rank++) {
      for (const name of weisClips({ kind: 'vierling', cards: [0, 1, 2, 3].map((s) => s * 9 + rank), points: 0 })) names.add(name);
    }
    expect(names.size).toBe(56);
    for (const name of names) for (const p of [0, 1, 2, 3]) {
      expect(existsSync(new URL(`../src/ui/stimmen/${p}/${name}.mp3`, import.meta.url)), `${p}/${name}`).toBe(true);
    }
  });
});

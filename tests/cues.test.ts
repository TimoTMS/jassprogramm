import { describe, expect, it } from 'vitest';
import { seededRng } from '../src/engine/cards.ts';
import * as game from '../src/engine/game.ts';
import { DEFAULT_RULES, OBENABE, SLALOM_UNTEN, UNDENUFE } from '../src/engine/rules.ts';
import { localGermanVoices } from '../src/ui/audio.ts';
import { cuesFor, spokenContract } from '../src/ui/cues.ts';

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
    expect(cuesFor(start, pushed)).toEqual([{ kind: 'sagen', player: 0, text: 'Ich schiebe' }]);
    expect(cuesFor(pushed, game.chooseContract(pushed, 3))).toEqual([{ kind: 'sagen', player: 2, text: 'Trumpf Schilten' }]);
  });
  it('alle Spielarten haben eine gesprochene Ansage', () => {
    expect([0, OBENABE, UNDENUFE, SLALOM_UNTEN].map((k) => spokenContract(k as 0)))
      .toEqual(['Trumpf Eichel', 'Obenabe', 'Une-ufe', 'Slalom, unten beginnen']);
  });
  it('Karte, Weis und Stöck', () => {
    let s = game.chooseContract(start, 0);
    const heard: string[] = [];
    while (s.tricks.length < 2) {
      const next = s.phase === 'trickEnd' ? game.collectTrick(s) : game.playCard(s, s.turn === 0 ? s.hands[0].at(-2)! : game.legalFor(s)[0]);
      for (const c of cuesFor(s, next)) heard.push(c.kind === 'sagen' ? `${c.player}: ${c.text}` : c.kind);
      s = next;
    }
    expect(heard).toEqual(['karte', 'karte', 'karte', 'karte', '0: Neunblatt Eichel bis Ass',
      '2: Neunblatt Schellen bis Ass', 'karte', '0: Stöck', 'karte', 'karte', 'karte']);
  });
  it('spricht nur mit deutschen Stimmen vom Gerät, Schweizer zuerst', () => {
    const voice = (lang: string, localService: boolean) => ({ lang, localService }) as SpeechSynthesisVoice;
    const found = localGermanVoices([voice('en-US', true), voice('de-DE', true), voice('de-DE', false), voice('de_CH', true)]);
    expect(found.map((v) => v.lang)).toEqual(['de_CH', 'de-DE']);
  });
});

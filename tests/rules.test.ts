import { describe, expect, it } from 'vitest';
import { ACHT, ASS, BANNER, EICHEL, KOENIG, NEUN, OBER, ROSEN, SCHELLEN, SCHILTEN, SECHS, SIEBEN, UNDER, card } from '../src/engine/cards.ts';
import {
  CONTRACTS, OBENABE, SLALOM_OBEN, SLALOM_UNTEN, UNDENUFE, cardPoints, legalCards, modeAt, valueMode, winningIndex,
} from '../src/engine/rules.ts';

const E = (r: number) => card(EICHEL, r), R = (r: number) => card(ROSEN, r);
const S = (r: number) => card(SCHELLEN, r), T = (r: number) => card(SCHILTEN, r);

describe('Kartenwerte', () => {
  it('ergeben bei jeder Ansage 152 Punkte', () => {
    for (const k of CONTRACTS) {
      const sum = Array.from({ length: 36 }, (_, c) => cardPoints(c, valueMode(k))).reduce((a, b) => a + b);
      expect(sum).toBe(152);
    }
  });
  it('Undenufe: Sechs 11, Ass 0, Acht 8', () => {
    expect([SECHS, ASS, ACHT].map((r) => cardPoints(E(r), UNDENUFE))).toEqual([11, 0, 8]);
  });
  it('Slalom: Richtung wechselt, Werte folgen dem ersten Stich', () => {
    expect([0, 1, 2].map((n) => modeAt(SLALOM_OBEN, n))).toEqual([OBENABE, UNDENUFE, OBENABE]);
    expect([0, 1].map((n) => modeAt(SLALOM_UNTEN, n))).toEqual([UNDENUFE, OBENABE]);
    expect(valueMode(SLALOM_OBEN)).toBe(OBENABE);
    expect(valueMode(SLALOM_UNTEN)).toBe(UNDENUFE);
  });
});

describe('Stich', () => {
  it('Puur schlägt Nell schlägt Trumpf-Ass', () => {
    expect(winningIndex([E(ASS), E(NEUN), E(UNDER), E(KOENIG)], EICHEL)).toBe(2);
    expect(winningIndex([E(ASS), E(NEUN), E(KOENIG), E(OBER)], EICHEL)).toBe(1);
  });
  it('kleinster Trumpf schlägt Ass, fremde Farbe nie', () => {
    expect(winningIndex([R(SECHS), S(ASS), E(SECHS), R(ASS)], EICHEL)).toBe(2);
    expect(winningIndex([R(SECHS), S(ASS), T(ASS), S(KOENIG)], EICHEL)).toBe(0);
  });
  it('Undenufe: Sechs schlägt alles', () => {
    expect(winningIndex([R(ASS), R(SIEBEN), R(SECHS), S(SECHS)], UNDENUFE)).toBe(2);
  });
});

describe('Erlaubte Karten', () => {
  it('Farbe angeben oder stechen', () => {
    expect(legalCards([R(SECHS), S(ASS), E(SECHS)], [R(ASS)], EICHEL)).toEqual([R(SECHS), E(SECHS)]);
  });
  it('ohne die Farbe ist alles erlaubt', () => {
    expect(legalCards([S(ASS), E(SECHS)], [R(ASS)], EICHEL)).toEqual([S(ASS), E(SECHS)]);
  });
  it('Untertrumpfen ist verboten, ausser man hat nur Trümpfe', () => {
    const trick = [R(ASS), E(NEUN)];
    expect(legalCards([S(ASS), E(SECHS), E(UNDER)], trick, EICHEL)).toEqual([S(ASS), E(UNDER)]);
    expect(legalCards([E(SECHS), E(ASS)], trick, EICHEL)).toEqual([E(SECHS), E(ASS)]);
  });
  it('Puur muss nicht gegeben werden, wenn er der einzige Trumpf ist', () => {
    expect(legalCards([E(UNDER), R(SECHS)], [E(ASS)], EICHEL)).toEqual([E(UNDER), R(SECHS)]);
    expect(legalCards([E(UNDER), E(SECHS), R(SECHS)], [E(ASS)], EICHEL)).toEqual([E(UNDER), E(SECHS)]);
  });
  it('Obenabe: Farbzwang ohne Trumpf', () => {
    expect(legalCards([E(BANNER), R(SECHS)], [E(ASS)], OBENABE)).toEqual([E(BANNER)]);
  });
});

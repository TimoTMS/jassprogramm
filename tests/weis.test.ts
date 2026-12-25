import { describe, expect, it } from 'vitest';
import { ACHT, ASS, BANNER, EICHEL, KOENIG, NEUN, OBER, ROSEN, SECHS, SIEBEN, UNDER, card } from '../src/engine/cards.ts';
import { DEFAULT_RULES as D, OBENABE, UNDENUFE } from '../src/engine/rules.ts';
import { compareWeis, findWeis, weisWinner } from '../src/engine/weis.ts';

const run = (suit: number, ...ranks: number[]) => ranks.map((r) => card(suit, r));
const four = (r: number) => [0, 1, 2, 3].map((s) => card(s, r));
const points = (hand: number[]) => findWeis(hand, D).reduce((s, w) => s + w.points, 0);

describe('Weisen', () => {
  it('Folgen von drei bis neun Karten', () => {
    const all = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    expect([3, 4, 5, 6, 7, 8, 9].map((n) => points(run(EICHEL, ...all.slice(0, n))))).toEqual([20, 50, 100, 150, 200, 250, 300]);
  });
  it('Folge läuft nicht über die Farbgrenze', () => {
    expect(points([card(EICHEL, KOENIG), card(EICHEL, ASS), card(ROSEN, SECHS)])).toBe(0);
  });
  it('vier Gleiche', () => {
    expect([ASS, NEUN, UNDER, SECHS].map((r) => points(four(r)))).toEqual([100, 150, 200, 100]);
  });
  it('jede Karte zählt nur einmal, die bessere Aufteilung gewinnt', () => {
    expect(points([...four(UNDER), card(EICHEL, BANNER), card(EICHEL, OBER)])).toBe(200);
  });
  it('Gleichstand: mehr Karten, dann höhere Karte, dann Trumpf', () => {
    const w = (h: number[]) => findWeis(h, D)[0];
    expect(compareWeis(w(run(0, 0, 1, 2, 3, 4)), w(four(ASS)), OBENABE)).toBeGreaterThan(0);
    const low = w(run(EICHEL, SECHS, SIEBEN, ACHT)), high = w(run(ROSEN, OBER, KOENIG, ASS));
    expect(compareWeis(high, low, OBENABE)).toBeGreaterThan(0);
    expect(compareWeis(low, high, UNDENUFE)).toBeGreaterThan(0);
    expect(compareWeis(w(run(ROSEN, 0, 1, 2)), low, ROSEN)).toBeGreaterThan(0);
  });
  it('bei völligem Gleichstand gewinnt, wer zuerst an der Reihe war', () => {
    const a = findWeis(run(0, 0, 1, 2), D), b = findWeis(run(1, 0, 1, 2), D);
    expect(weisWinner([a, b, [], []], 1, OBENABE)).toBe(1);
    expect(weisWinner([a, b, [], []], 2, OBENABE)).toBe(0);
    expect(weisWinner([[], [], [], []], 0, OBENABE)).toBeNull();
  });
});

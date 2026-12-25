import { describe, expect, it } from 'vitest';
import { ASS, KOENIG, OBER, ROSEN, SIEBEN, card, seededRng } from '../src/engine/cards.ts';
import * as game from '../src/engine/game.ts';
import type { GameState } from '../src/engine/game.ts';
import { CONTRACTS, DEFAULT_RULES, OBENABE, SLALOM_OBEN } from '../src/engine/rules.ts';
import type { Contract } from '../src/engine/rules.ts';

const endless = { ...DEFAULT_RULES, target: Infinity };
const all = Array.from({ length: 36 }, (_, c) => c);

/** Jeder hat eine ganze Farbe: Spieler 0 Eichel, 1 Rosen, 2 Schellen, 3 Schilten. */
function suitsDealt(contract: Contract, rules = endless): GameState {
  const s = game.newGame(seededRng(1), rules);
  return game.chooseContract({ ...s, forehand: 0, turn: 0, hands: [0, 1, 2, 3].map((p) => all.slice(p * 9, p * 9 + 9)) }, contract);
}
function finish(s: GameState, choose = (legal: number[]) => legal[0]): GameState {
  while (s.phase === 'play' || s.phase === 'trickEnd') {
    s = s.phase === 'trickEnd' ? game.collectTrick(s) : game.playCard(s, choose(game.legalFor(s)));
  }
  return s;
}

describe('Ablauf', () => {
  it('Rosen-Sieben beginnt, danach wandert die Vorhand nach rechts', () => {
    const rng = seededRng(5);
    let s = game.newGame(rng, endless);
    expect(s.hands[s.forehand]).toContain(card(ROSEN, SIEBEN));
    const first = s.forehand;
    s = game.nextHand(finish(game.chooseContract(s, OBENABE)), rng);
    expect(s.forehand).toBe((first + 1) % 4);
  });
  it('nach dem Schieben sagt der Partner an, die Vorhand spielt aus', () => {
    let s = game.push(game.newGame(seededRng(2)));
    expect(s.turn).toBe((s.forehand + 2) % 4);
    expect(() => game.push(s)).toThrow();
    s = game.chooseContract(s, OBENABE);
    expect(s.declarer).toBe((s.forehand + 2) % 4);
    expect(s.turn).toBe(s.forehand);
  });
  it('lehnt verbotene Karten ab', () => {
    const s = suitsDealt(OBENABE);
    expect(() => game.playCard(s, card(ROSEN, ASS))).toThrow();
  });
});

describe('Zählen', () => {
  it('Matsch mit Trumpf: 257 plus Weis und Stöck, mal Faktor', () => {
    const s = finish(suitsDealt(0));
    expect(s.hand[0]).toEqual({ stich: 157, weis: 600, stoeck: 20, match: 100 });
    const doubled = finish(suitsDealt(2));
    expect(doubled.hand[0].stoeck).toBe(40);
  });
  it('Slalom zählt vierfach und kennt keine Stöck', () => {
    const s = finish(suitsDealt(SLALOM_OBEN));
    expect(s.hand[0]).toEqual({ stich: 628, weis: 2400, stoeck: 0, match: 400 });
  });
  it('Stöck zählen für jeden Spieler, mal Faktor, in seiner Partei', () => {
    for (const p of [0, 1, 2, 3] as const) {
      const s = finish(suitsDealt(p as Contract));
      expect(s.stoeckBy).toBe(p);
      expect(s.hand[p % 2].stoeck).toBe(20 * endless.multipliers[p]);
      expect(s.hand[1 - (p % 2)].stoeck).toBe(0);
    }
  });
  it('nur Schieber: Slalom ist nicht erlaubt', () => {
    const s = game.newGame(seededRng(1), { ...endless, slalom: false });
    expect(() => game.chooseContract(s, SLALOM_OBEN)).toThrow();
    expect(game.chooseContract(s, OBENABE).contract).toBe(OBENABE);
  });
  it('Stöck zählen erst mit der zweiten Karte', () => {
    let s = suitsDealt(0);
    s = game.playCard(s, card(0, KOENIG));
    expect(s.stoeckBy).toBeNull();
    for (let i = 0; i < 3; i++) s = game.playCard(s, game.legalFor(s)[0]);
    s = game.playCard(game.collectTrick(s), card(0, OBER));
    expect(s.stoeckBy).toBe(0);
  });
  it('Spiel endet sofort beim Ziel, Stöck und Wys zählen vor dem Stich', () => {
    let s = suitsDealt(0, { ...DEFAULT_RULES, target: 300 });
    s = { ...s, totals: [0, 299] };
    s = finish(s);
    expect(s.phase).toBe('gameEnd');
    expect(s.winner).toBe(0);
    expect(s.hand[0].stich).toBe(0);
  });
  it('ein verschwiegener Weis zählt nicht und bleibt für andere unsichtbar', () => {
    let s = suitsDealt(0);
    s = game.playCard(s, game.legalFor(s)[0], false);
    expect(s.silent).toEqual([0]);
    s = finish(s);
    // Ohne Eichel-Neunblatt gewinnt das Neunblatt von Spieler 1, der zuerst an der Reihe war.
    expect(s.hand[0].weis).toBe(0);
    expect(s.hand[1].weis).toBe(600);
    expect(s.shownWeis.some((w) => w.player === 0)).toBe(false);
  });
  it('Bedanken von Hand: erst mit genug Punkten gewonnen, zu früh verloren', () => {
    const rules = { ...DEFAULT_RULES, target: 1000, manualThanks: true };
    const s = game.playCard(suitsDealt(0, rules), 0);
    expect(game.thank(s).winner).toBe(1);
    const reached = game.thank({ ...s, totals: [1000, 0] });
    expect(reached.phase).toBe('gameEnd');
    expect(reached.winner).toBe(0);
    expect(() => game.thank(suitsDealt(0))).toThrow();
  });
  it('Bedanken vergessen: weiter bis zur Abrechnung, die Gegner können vorher gewinnen', () => {
    const rules = { ...DEFAULT_RULES, target: 300, manualThanks: true };
    const s = finish(suitsDealt(0, rules));
    expect(s.tricks).toHaveLength(9);
    expect(s.winner).toBe(0);
    // Spieler 1 macht mit Rosen als Trumpf jeden Stich; Team 0 war schon am Ziel, hat sich aber nicht bedankt.
    const late = finish({ ...suitsDealt(1, rules), totals: [300, 0] });
    expect(late.winner).toBe(1);
  });
  it('200 zufällige Spiele: jedes Spiel verteilt genau 157 oder 257 Punkte', () => {
    for (let seed = 0; seed < 200; seed++) {
      const rng = seededRng(seed);
      const k = CONTRACTS[seed % 8];
      const s = finish(game.chooseContract(game.newGame(rng, endless), k), (l) => l[Math.floor(rng() * l.length)]);
      const sum = s.hand[0].stich + s.hand[1].stich + s.hand[0].match + s.hand[1].match;
      expect([157, 257]).toContain(sum / endless.multipliers[k]);
      expect(s.hands.flat()).toHaveLength(0);
    }
  });
});

import { describe, expect, it } from 'vitest';
import { chooseCard, chooseContract, sampleHands } from '../src/ai/bot.ts';
import { findAnziehen, findSlalomSign, policy } from '../src/ai/policy.ts';
import { drawTrumps, longerThan, sparePartner, sureCards, sureTricks } from '../src/ai/sure.ts';
import { newTable, observe, signalsOf, tableFrom, viewFor } from '../src/ai/table.ts';
import { ACHT, ASS, BANNER, EICHEL, KOENIG, NEUN, OBER, ROSEN, SCHELLEN, SCHILTEN, SECHS, SIEBEN, UNDER, card, seededRng } from '../src/engine/cards.ts';
import * as game from '../src/engine/game.ts';
import { DEFAULT_RULES, OBENABE, SLALOM_OBEN, UNDENUFE } from '../src/engine/rules.ts';

const E = (r: number) => card(EICHEL, r), R = (r: number) => card(ROSEN, r);
const S = (r: number) => card(SCHELLEN, r), T = (r: number) => card(SCHILTEN, r);

describe('Anziehen', () => {
  it('Obenabe: mit König, Under, Sechs die Sechs', () => {
    expect(findAnziehen([S(SECHS), S(UNDER), S(KOENIG), E(SIEBEN)], newTable(OBENABE, 0, 0))).toBe(S(SECHS));
  });
  it('mit König und Ober den König', () => {
    expect(findAnziehen([S(SECHS), S(OBER), S(KOENIG)], newTable(OBENABE, 0, 0))).toBe(S(KOENIG));
  });
  it('Ober braucht zwei kleine Karten', () => {
    expect(findAnziehen([S(SECHS), S(OBER)], newTable(OBENABE, 0, 0))).toBeNull();
    expect(findAnziehen([S(SECHS), S(SIEBEN), S(OBER)], newTable(OBENABE, 0, 0))).toBe(S(SECHS));
  });
  it('Uneufe gespiegelt: die höchste Karte, aber die Sieben nicht zu zweit', () => {
    expect(findAnziehen([S(SIEBEN), S(BANNER), S(ASS)], newTable(UNDENUFE, 0, 0))).toBe(S(ASS));
    expect(findAnziehen([S(SIEBEN), S(ASS)], newTable(UNDENUFE, 0, 0))).toBeNull();
  });
  it('Slalom: nur wenn die Farbe auch in Gegenrichtung trägt', () => {
    expect(findAnziehen([S(BANNER), S(UNDER), S(KOENIG)], newTable(SLALOM_OBEN, 0, 0))).toBeNull();
    expect(findAnziehen([S(SECHS), S(UNDER), S(KOENIG)], newTable(SLALOM_OBEN, 0, 0))).toBe(S(SECHS));
  });
  it('nie mit Trumpf', () => {
    expect(findAnziehen([S(SECHS), S(SIEBEN), S(ASS)], newTable(SCHELLEN, 0, 0))).toBeNull();
  });
  it('der Partner sticht mit dem Ass und bringt die Farbe zurück', () => {
    const t = newTable(OBENABE, 0, 0);
    observe(t, S(SECHS));
    observe(t, S(ACHT));
    expect(signalsOf(t).strong[0]).toBe(SCHELLEN);
    const partner = [S(ASS), S(SIEBEN), E(SECHS), R(ACHT)];
    expect(policy(partner, t)).toBe(S(ASS));
    observe(t, S(ASS));
    observe(t, S(NEUN));
    expect(policy(partner.slice(1), t)).toBe(S(SIEBEN));
  });
  it('ein Ass ist kein Anziehen, sondern ein Bock', () => {
    const t = newTable(OBENABE, 0, 0);
    observe(t, S(ASS));
    expect(signalsOf(t).strong[0]).toBe(-1);
  });
  it('Verwerfen zeigt die schwache Farbe, nur beim ersten Mal', () => {
    const t = newTable(OBENABE, 0, 0);
    for (const c of [S(ASS), S(SECHS), T(SECHS), S(SIEBEN), S(KOENIG), S(ACHT), R(SECHS), S(NEUN)]) observe(t, c);
    expect(signalsOf(t).weak[2]).toEqual([SCHILTEN]);
  });
});

it('Abwerfen aus der angezogenen Farbe macht sie nicht zur schwachen Farbe', () => {
  const t = newTable(OBENABE, 0, 0);
  for (const c of [S(SECHS), S(ASS), S(SIEBEN), S(ACHT), T(ASS), T(SECHS), T(SIEBEN), S(NEUN)]) observe(t, c);
  expect(signalsOf(t).strong[0]).toBe(SCHELLEN);
  expect(signalsOf(t).weak[0]).toEqual([]);
});

describe('Weitere Zeichen', () => {
  it('Nell vor Puur: mit beiden das Nell, der Partner schmiert darauf', () => {
    const t = newTable(EICHEL, 0, 0);
    expect(policy([E(UNDER), E(NEUN), E(SECHS), R(SECHS)], t)).toBe(E(NEUN));
    observe(t, E(NEUN));
    expect(signalsOf(t).puur).toBe(0);
    observe(t, E(SIEBEN));
    expect(policy([R(BANNER), R(SECHS), S(SECHS)], t)).toBe(R(BANNER));
    for (const c of [R(BANNER), E(ACHT), E(UNDER)]) observe(t, c);
    expect(signalsOf(t).puur).toBe(-1);
  });
  it('Nachschmeissen: König aufs Ass, wenn die Vorhand selbst Obenabe angesagt hat', () => {
    const hand = [S(KOENIG), S(SIEBEN), E(SECHS)];
    const t = newTable(OBENABE, 0, 0);
    observe(t, S(ASS)); observe(t, S(SECHS));
    expect(policy(hand, t)).toBe(S(KOENIG));
    const pushed = newTable(OBENABE, 2, 0);
    observe(pushed, S(ASS)); observe(pushed, S(SECHS));
    expect(policy(hand, pushed)).toBe(S(SIEBEN));
    observe(t, S(SIEBEN));
    expect(signalsOf(t).denied[2]).toBe(S(KOENIG));
  });
  it('Nachschmeissen bei Uneufe: Sieben auf die Sechs', () => {
    const t = newTable(UNDENUFE, 0, 0);
    observe(t, S(SECHS)); observe(t, S(ASS));
    expect(policy([S(KOENIG), S(SIEBEN), E(SECHS)], t)).toBe(S(SIEBEN));
  });
  it('Hoch-tief: mit zwei Trümpfen zuerst den höheren, mit drei den tiefsten', () => {
    const t = newTable(EICHEL, 0, 0);
    observe(t, E(UNDER)); observe(t, R(SIEBEN));
    expect(policy([E(OBER), E(ACHT), E(SECHS), R(SECHS)], t)).toBe(E(SECHS));
    expect(policy([E(OBER), E(SECHS), R(SECHS)], t)).toBe(E(OBER));
    for (const c of [E(OBER), R(ACHT), E(ASS), R(NEUN), E(SECHS)]) observe(t, c);
    expect(signalsOf(t).trumpless).toEqual([false, false, true, false]);
  });
  it('Slalom: die erste verworfene Karte zeigt die Richtung', () => {
    const t = newTable(SLALOM_OBEN, 0, 0);
    observe(t, S(ASS)); observe(t, S(SECHS));
    const hand = [E(ASS), R(ASS), T(OBER), T(SIEBEN)];
    expect(findSlalomSign(hand, hand, t)).toBe(T(OBER));
    observe(t, T(OBER));
    expect(signalsOf(t).direction[2]).toBe(OBENABE);
  });
});

describe('Sichere Stiche', () => {
  const start = (hand: number[], extra = {}) => ({ me: 0 as const, hand, rules: DEFAULT_RULES, contract: null, declarer: null,
    forehand: 0 as const, pushed: false, trick: [], tricks: [], shownWeis: [], ...extra });
  const calls = (hand: number[]) => [1, 2, 3, 4, 5].map((i) => chooseContract(start(hand), seededRng(i)));

  it('Uneufe: beginnt mit einer Sechs, auch wenn Anziehen lockt', () => {
    const hand = [S(SECHS), T(SIEBEN), T(ACHT), T(BANNER), T(ASS), E(SIEBEN), E(NEUN), E(KOENIG), R(OBER)];
    for (let i = 0; i < 5; i++) {
      expect(chooseCard(start(hand, { contract: UNDENUFE, declarer: 0 }), seededRng(i))).toBe(S(SECHS));
    }
  });
  it('nimmt dem Gegner den Stich, wenn es sicher geht', () => {
    const t = newTable(OBENABE, 0, 1);
    observe(t, S(KOENIG));
    observe(t, S(SECHS));
    observe(t, S(SIEBEN));
    const hand = [S(ASS), S(ACHT), E(ASS)];
    expect(sureCards(hand, hand.slice(0, 2), t)).toEqual([S(ASS)]);
  });
  it('mit Trumpf ist ein Ass erst sicher, wenn die Gegner nicht mehr stechen können', () => {
    const t = newTable(SCHELLEN, 0, 0);
    const hand = [E(ASS), E(SECHS)];
    expect(sureCards(hand, hand, t)).toEqual([]);
    for (let r = SECHS; r <= ASS; r++) t.seen[S(r)] = 1;
    expect(sureCards(hand, hand, t)).toEqual([E(ASS)]);
  });
  it('Austrumpfen: sichere Trümpfe von oben, dann ein kleinerer, der letzte bleibt', () => {
    const t = newTable(SCHELLEN, 0, 0);
    expect(drawTrumps([S(UNDER), S(NEUN), S(SIEBEN), E(ASS)], t)).toEqual([S(UNDER), S(NEUN)]);
    expect(drawTrumps([S(NEUN), S(SIEBEN), E(ASS)], t)).toEqual([S(NEUN), S(SIEBEN)]);
    expect(drawTrumps([S(SIEBEN), E(ASS)], t)).toEqual([]);
    t.seen[S(UNDER)] = 1;
    expect(drawTrumps([S(NEUN), S(SIEBEN), E(ASS)], t)).toEqual([S(NEUN)]);
  });
  it('Austrumpfen hört auf, wenn höchstens noch der Partner Trumpf hat', () => {
    const t = newTable(SCHELLEN, 0, 0);
    const hand = [S(NEUN), S(SIEBEN), E(ASS), E(SECHS)];
    t.voids[1] = 1 << SCHELLEN;
    t.seen[S(UNDER)] = 1;
    expect(drawTrumps(hand, t)).toEqual([S(NEUN)]);
    t.voids[3] = 1 << SCHELLEN;
    expect(drawTrumps(hand, t)).toEqual([]);
    expect(sparePartner(hand, t)).toEqual([E(ASS), E(SECHS)]);
    // Der Buur muss nicht angegeben werden: Solange er fehlt, kann ihn ein Gegner noch haben.
    t.seen[S(UNDER)] = 0;
    expect(drawTrumps(hand, t)).toEqual([S(NEUN), S(SIEBEN)]);
  });
  it('nach dem Schieben bringt die Vorhand dem Ansager Trumpf, die Gegner tun es nicht', () => {
    expect(drawTrumps([S(SIEBEN), E(ASS)], newTable(SCHELLEN, 2, 0))).toEqual([S(SIEBEN)]);
    expect(drawTrumps([S(SIEBEN), S(ACHT), E(ASS)], newTable(SCHELLEN, 1, 0))).toEqual([]);
  });
  it('zählt Böcke, lange Farben und im Slalom die Richtungswechsel', () => {
    expect(longerThan(3, 3)).toBe(0);
    expect(sureTricks([S(ASS), S(KOENIG), S(OBER), S(SECHS), E(ASS)], OBENABE)).toBe(5);
    expect(sureTricks([S(ASS), S(OBER), E(ASS), R(KOENIG)], OBENABE)).toBe(2);
    expect(sureTricks([S(ASS), E(ASS), R(SECHS), T(BANNER)], SLALOM_OBEN)).toBe(3);
    expect(sureTricks([S(ASS), E(ASS), R(BANNER)], SLALOM_OBEN)).toBe(1);
  });
  it('schiebt mit wenig sicheren Stichen: Buur allein, Nell allein', () => {
    const rest = [E(SIEBEN), E(BANNER), R(ACHT), R(OBER), T(SIEBEN), T(KOENIG)];
    expect(calls([S(UNDER), S(ACHT), S(SECHS), ...rest])).toEqual(Array(5).fill('schieben'));
    expect(calls([S(NEUN), S(ACHT), S(SECHS), ...rest])).toEqual(Array(5).fill('schieben'));
  });
  it('sagt Trumpf an mit Buur und Nell zu viert oder mit Nell, fünf Trümpfen und einem Ass', () => {
    expect(calls([S(UNDER), S(NEUN), S(SIEBEN), S(SECHS), E(SIEBEN), E(BANNER), R(ACHT), R(OBER), T(SIEBEN)])).toEqual(Array(5).fill(SCHELLEN));
    expect(calls([S(NEUN), S(KOENIG), S(BANNER), S(ACHT), S(SECHS), E(SIEBEN), E(ASS), R(ACHT), R(OBER)])).toEqual(Array(5).fill(SCHELLEN));
  });
});

describe('Fairness', () => {
  it('Computerspieler sehen keine fremden Karten', () => {
    const s = game.chooseContract(game.newGame(seededRng(3)), OBENABE);
    const seen = JSON.stringify(viewFor(s, s.turn));
    const swapped = { ...s, hands: s.hands.map((h, p) => (p === s.turn ? h : [])) };
    expect(JSON.stringify(viewFor(swapped, s.turn))).toBe(seen);
  });
});

it('sagt ohne Slalom nie Slalom an', () => {
  for (let seed = 0; seed < 12; seed++) {
    const rng = seededRng(seed);
    const s = game.newGame(rng, { ...DEFAULT_RULES, slalom: false });
    const k = chooseContract(viewFor(s, s.turn), rng, { worlds: 4, signals: true });
    expect(['schieben', 0, 1, 2, 3, 4, 5]).toContain(k);
  }
});

it('spielt 25 Spiele regelkonform und schätzt nur mögliche Verteilungen', () => {
  for (let seed = 0; seed < 25; seed++) {
    const rng = seededRng(seed);
    const bot = { worlds: 4, signals: true };
    let s = game.newGame(rng, { ...game.newGame(rng).rules, target: Infinity });
    while (s.phase !== 'handEnd') {
      if (s.phase === 'trickEnd') { s = game.collectTrick(s); continue; }
      const v = viewFor(s, s.turn);
      if (s.phase === 'contract') {
        const k = chooseContract(v, rng, bot);
        s = k === 'schieben' ? game.push(s) : game.chooseContract(s, k);
        continue;
      }
      const world = sampleHands(v, tableFrom(v), rng, true);
      expect(world.map((h) => h.length)).toEqual(s.hands.map((h) => h.length));
      expect(world.flat().sort()).toEqual(s.hands.flat().sort());
      s = game.playCard(s, chooseCard(v, rng, bot));
    }
  }
});

import { describe, expect, it } from 'vitest';
import { chooseCard, chooseContract, sampleHands } from '../src/ai/bot.ts';
import { findAnziehen, policy } from '../src/ai/policy.ts';
import { newTable, observe, signalsOf, tableFrom, viewFor } from '../src/ai/table.ts';
import { ACHT, ASS, BANNER, EICHEL, KOENIG, NEUN, OBER, ROSEN, SCHELLEN, SCHILTEN, SECHS, SIEBEN, UNDER, card, seededRng } from '../src/engine/cards.ts';
import * as game from '../src/engine/game.ts';
import { OBENABE, SLALOM_OBEN, UNDENUFE } from '../src/engine/rules.ts';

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
  it('Undenufe gespiegelt: die höchste Karte, aber die Sieben nicht zu zweit', () => {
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

describe('Fairness', () => {
  it('Computerspieler sehen keine fremden Karten', () => {
    const s = game.chooseContract(game.newGame(seededRng(3)), OBENABE);
    const seen = JSON.stringify(viewFor(s, s.turn));
    const swapped = { ...s, hands: s.hands.map((h, p) => (p === s.turn ? h : [])) };
    expect(JSON.stringify(viewFor(swapped, s.turn))).toBe(seen);
  });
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

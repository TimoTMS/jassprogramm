/** Eine Karte ist eine Zahl 0..35: Farbe * 9 + Rang. */
export type Card = number;
export type Suit = 0 | 1 | 2 | 3;

export const SUITS: readonly Suit[] = [0, 1, 2, 3];
export const EICHEL = 0, ROSEN = 1, SCHELLEN = 2, SCHILTEN = 3;
export const SECHS = 0, SIEBEN = 1, ACHT = 2, NEUN = 3, BANNER = 4, UNDER = 5, OBER = 6, KOENIG = 7, ASS = 8;

export const suitOf = (c: Card): Suit => ((c / 9) | 0) as Suit;
export const rankOf = (c: Card): number => c % 9;
export const card = (suit: number, rank: number): Card => suit * 9 + rank;

/** Zufallsquelle, liefert Werte in [0, 1). */
export type Rng = () => number;

/** Reproduzierbarer Zufall für Tests und Vergleiche (mulberry32). */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Unvorhersehbarer Zufall für echte Partien. */
export const cryptoRng: Rng = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;

export function shuffle<T>(items: T[], rng: Rng): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function deal(rng: Rng): Card[][] {
  const deck = shuffle(Array.from({ length: 36 }, (_, i) => i), rng);
  return [0, 1, 2, 3].map((p) => deck.slice(p * 9, p * 9 + 9).sort((a, b) => a - b));
}

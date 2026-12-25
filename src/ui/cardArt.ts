import { ASS, BANNER, KOENIG, OBER, UNDER, rankOf, suitOf } from '../engine/cards.ts';
import type { Card } from '../engine/cards.ts';

export const SUIT_NAMES = ['Eichel', 'Rosen', 'Schellen', 'Schilten'];
export const RANK_NAMES = ['Sechs', 'Sieben', 'Acht', 'Neun', 'Banner', 'Under', 'Ober', 'König', 'Ass'];
const INDEX = ['6', '7', '8', '9', 'B', 'U', 'O', 'K', 'A'];
export const cardName = (c: Card): string => `${SUIT_NAMES[suitOf(c)]} ${RANK_NAMES[rankOf(c)]}`;

const INK = '#2a211b', RED = '#c23a22', YELLOW = '#efb21e', GREEN = '#3f7a45', BLUE = '#2f5f86', SKIN = '#f0c9a0';

const petals = [0, 72, 144, 216, 288]
  .map((a) => `<circle cx="20" cy="10.5" r="7.6" fill="${RED}" stroke="${INK}" stroke-width="1.2" transform="rotate(${a} 20 20)"/>`).join('');
const sepals = [36, 108, 180, 252, 324]
  .map((a) => `<path d="M20 1.5 L23.4 9 L16.6 9Z" fill="${GREEN}" stroke="${INK}" stroke-width="1" transform="rotate(${a} 20 20)"/>`).join('');

/** Farbzeichen, einmal pro Seite eingebettet und überall per <use> verwendet. */
export const SYMBOLS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<symbol id="s0" viewBox="0 0 40 40"><path d="M20 9 C20 5 22 3 25 2" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
<path d="M9 19 C9 30 15 36 20 39 C25 36 31 30 31 19Z" fill="${YELLOW}" stroke="${INK}" stroke-width="1.4"/>
<path d="M14 21 C14 28 16 32 19 35" fill="none" stroke="#fff3c4" stroke-width="2" stroke-linecap="round"/>
<path d="M6 19 C6 11 12 7.5 20 7.5 C28 7.5 34 11 34 19 C30 21.5 10 21.5 6 19Z" fill="${GREEN}" stroke="${INK}" stroke-width="1.4"/>
<path d="M12 10.5 L18 20 M20 7.8 L27 19.8 M28 10 L22 20.4 M20 7.8 L13 20" stroke="${INK}" stroke-width=".9" opacity=".6"/></symbol>
<symbol id="s1" viewBox="0 0 40 40">${sepals}${petals}<circle cx="20" cy="20" r="6.2" fill="${YELLOW}" stroke="${INK}" stroke-width="1.2"/></symbol>
<symbol id="s2" viewBox="0 0 40 40"><path d="M17 6 a3 3 0 1 1 6 0" fill="none" stroke="${INK}" stroke-width="2"/>
<circle cx="20" cy="22" r="15.5" fill="${YELLOW}" stroke="${INK}" stroke-width="1.4"/>
<path d="M4.8 19 H35.2 V24 H4.8Z" fill="${RED}" stroke="${INK}" stroke-width="1.2"/>
<path d="M20 28 V37" stroke="${INK}" stroke-width="2.2"/><circle cx="20" cy="28.5" r="2.4" fill="${INK}"/>
<path d="M10 15 C12 11 15 9.6 18 9.2" fill="none" stroke="#fff3c4" stroke-width="2" stroke-linecap="round"/></symbol>
<symbol id="s3" viewBox="0 0 40 40"><path d="M5 5 C10 8 15 7 20 3.5 C25 7 30 8 35 5 C36 20 34 31 20 38 C6 31 4 20 5 5Z" fill="${BLUE}" stroke="${INK}" stroke-width="1.4"/>
<path d="M20 3.5 C25 7 30 8 35 5 C36 20 34 31 20 38Z" fill="${YELLOW}" stroke="${INK}" stroke-width="1"/>
<path d="M12 12 V24 M28 12 V24" stroke="#fff" stroke-width="0"/><circle cx="12.6" cy="17" r="3" fill="${YELLOW}"/><circle cx="27.4" cy="17" r="3" fill="${BLUE}"/></symbol>
</defs></svg>`;

const use = (suit: number, cx: number, cy: number, size: number) =>
  `<use href="#s${suit}" x="${cx - size / 2}" y="${cy - size / 2}" width="${size}" height="${size}"/>`;

export const suitIcon = (suit: number, size = 22): string =>
  `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 40 40" role="img" aria-label="${SUIT_NAMES[suit]}"><use href="#s${suit}"/></svg>`;

const PIPS: [number, number][][] = [
  [[34, 42], [66, 42], [34, 80], [66, 80], [34, 118], [66, 118]],
  [[34, 42], [66, 42], [34, 80], [66, 80], [34, 118], [66, 118], [50, 61]],
  [[34, 42], [66, 42], [34, 80], [66, 80], [34, 118], [66, 118], [50, 61], [50, 99]],
  [[32, 36], [68, 36], [32, 65], [68, 65], [32, 94], [68, 94], [32, 123], [68, 123], [50, 79]],
];

const COAT = [GREEN, RED, '#8a5a1c', BLUE];

function figure(suit: number, rank: number): string {
  const coat = COAT[suit];
  const line = `stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"`;
  const body = `<path d="M22 148 C22 110 32 92 50 92 C68 92 78 110 78 148Z" fill="${coat}" ${line}/>
    <path d="M44 93 L50 148 L56 93Z" fill="${YELLOW}" ${line}/><path d="M24 126 H76" stroke="${INK}" stroke-width="4"/>
    <path d="M38 94 L50 104 L62 94 L56 88 H44Z" fill="#fffaf0" ${line}/>`;
  const head = `<path d="M36 66 C36 84 42 92 50 92 C58 92 64 84 64 66Z" fill="${SKIN}" ${line}/>
    <circle cx="44" cy="73" r="1.6" fill="${INK}"/><circle cx="56" cy="73" r="1.6" fill="${INK}"/>
    <path d="M50 74 L48.5 80 H51.5" fill="none" stroke="${INK}" stroke-width="1.1"/>`;
  if (rank === UNDER) {
    return `${body}${head}<path d="M45 85 Q50 88 55 85" fill="none" ${line}/>
      <path d="M33 67 C32 52 42 46 52 47 C64 48 68 57 67 67Z" fill="${coat}" ${line}/><path d="M32 63 H68 V69 H32Z" fill="${YELLOW}" ${line}/>
      ${use(suit, 66, 122, 38)}`;
  }
  if (rank === OBER) {
    return `${body}${head}<path d="M42 82 Q50 78 58 82 Q50 86 42 82Z" fill="${INK}"/>
      <path d="M38 62 C38 48 62 48 62 62Z" fill="${coat}" ${line}/><path d="M26 65 Q50 55 74 65 Q50 71 26 65Z" fill="${coat}" ${line}/>
      <path d="M60 52 C70 38 82 42 84 52 C76 49 68 52 62 58Z" fill="${RED}" ${line}/>${use(suit, 40, 27, 34)}`;
  }
  return `${body}<path d="M35 70 C33 96 43 104 50 104 C57 104 67 96 65 70Z" fill="#d9d2c5" ${line}/>
    <path d="M37 66 C37 82 43 86 50 86 C57 86 63 82 63 66Z" fill="${SKIN}" ${line}/>
    <circle cx="44" cy="73" r="1.6" fill="${INK}"/><circle cx="56" cy="73" r="1.6" fill="${INK}"/><path d="M44 82 H56" ${line}/>
    <path d="M33 67 L30 46 L40 55 L50 42 L60 55 L70 46 L67 67Z" fill="${YELLOW}" ${line}/>
    <circle cx="50" cy="60" r="3" fill="${RED}"/>${use(suit, 50, 24, 32)}`;
}

function face(suit: number, rank: number): string {
  if (rank < BANNER) return PIPS[rank].map(([x, y]) => use(suit, x, y, rank === 3 ? 22 : 25)).join('');
  if (rank === BANNER) {
    return `<path d="M27 24 V146" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="M27 24 V146" stroke="#a8763a" stroke-width="2.6"/>
      <path d="M29 32 C48 24 62 42 86 32 V92 C62 102 48 84 29 92Z" fill="#fff" stroke="${INK}" stroke-width="1.5"/>
      <path d="M29 32 C48 24 62 42 86 32 V41 C62 51 48 33 29 41Z M29 83 C48 75 62 93 86 83 V92 C62 102 48 84 29 92Z" fill="${COAT[suit]}"/>${use(suit, 58, 62, 34)}`;
  }
  if (rank === ASS) {
    return `${use(suit, 50, 50, 50)}${use(suit, 50, 106, 50)}
      <path d="M14 78 Q32 70 50 78 T86 78" fill="none" stroke="${RED}" stroke-width="3"/>`;
  }
  return figure(suit, rank === KOENIG ? KOENIG : rank);
}

export function cardSvg(c: Card): string {
  const s = suitOf(c), r = rankOf(c);
  return `<svg class="face" viewBox="0 0 100 156" aria-hidden="true"><rect x="1" y="1" width="98" height="154" rx="8" fill="#fbf6ea" stroke="#5b5146" stroke-width="1.4"/>
    <g>${face(s, r)}</g><rect x="4" y="4" width="17" height="35" rx="4" fill="#fbf6ea"/>
    <text x="12.5" y="20" text-anchor="middle" class="index">${INDEX[r]}</text>${use(s, 12.5, 30, 14)}</svg>`;
}

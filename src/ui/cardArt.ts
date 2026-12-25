import { rankOf, suitOf } from '../engine/cards.ts';
import type { Card } from '../engine/cards.ts';

export const SUIT_NAMES = ['Eichel', 'Rosen', 'Schellen', 'Schilten'];
export const RANK_NAMES = ['Sechs', 'Sieben', 'Acht', 'Neun', 'Banner', 'Under', 'Ober', 'König', 'Ass'];
export const cardName = (c: Card): string => `${SUIT_NAMES[suitOf(c)]} ${RANK_NAMES[rankOf(c)]}`;

const INK = '#1d1a18', RED = '#d8321f', YELLOW = '#f7d51d', GREEN = '#0f6a3c', BLUE = '#1f8fd0';

const petals = [0, 60, 120, 180, 240, 300]
  .map((a) => `<ellipse cx="20" cy="9.5" rx="6.6" ry="8" fill="${YELLOW}" stroke="${INK}" stroke-width="1.4" transform="rotate(${a} 20 20)"/>`).join('');

/** Kleine Farbzeichen für Ansage und Hinweise, einmal pro Seite eingebettet und per <use> verwendet. */
export const SYMBOLS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<symbol id="s0" viewBox="0 0 40 40"><path d="M10 21 V9 C10 6 16 5 20 1.5 C24 5 30 6 30 9 V21Z" fill="${YELLOW}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
<path d="M25 7 V20" stroke="${INK}" stroke-width="1.2" opacity=".5"/>
<path d="M6.5 21 C6 17.5 34 17.5 33.5 21 C34 33 27 38.5 20 38.5 C13 38.5 6 33 6.5 21Z" fill="${GREEN}" stroke="${INK}" stroke-width="1.6"/></symbol>
<symbol id="s1" viewBox="0 0 40 40">${petals}<circle cx="20" cy="20" r="6.5" fill="${RED}" stroke="${INK}" stroke-width="1.3"/></symbol>
<symbol id="s2" viewBox="0 0 40 40"><circle cx="33" cy="7" r="4" fill="none" stroke="${RED}" stroke-width="2.4"/>
<circle cx="19" cy="21" r="17" fill="${YELLOW}" stroke="${INK}" stroke-width="1.6"/>
<path d="M4 29 C15 27 26 19 30.5 8.5 L34.5 14 C29 24 19 32 8 34Z" fill="${INK}"/><path d="M5.5 31 C16 29 27 21 32 11" fill="none" stroke="${RED}" stroke-width="3"/>
<circle cx="12" cy="15" r="2.6" fill="${INK}"/></symbol>
<symbol id="s3" viewBox="0 0 40 40"><path d="M6 3 H34 V26 L20 38 L6 26Z" fill="${YELLOW}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
<path d="M6.9 6 V13 L28 31 L33.1 26.500Z" fill="${RED}"/><path d="M6.9 9.5 L30.5 29" stroke="${BLUE}" stroke-width="3"/>
<path d="M26 7 V15 M22 11 H30 M12 21 V27 M9 24 H15" stroke="${INK}" stroke-width="2.2"/></symbol>
</defs></svg>`;

export const suitIcon = (suit: number, size = 22): string =>
  `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 40 40" role="img" aria-label="${SUIT_NAMES[suit]}"><use href="#s${suit}"/></svg>`;

const FILES = import.meta.glob<string>('./karten/*.webp', { eager: true, query: '?inline', import: 'default' });

/**
 * Kartenbilder als CSS-Klassen k0 bis k35. So stehen die Bilddaten nur einmal in der Seite und
 * flackern nicht, wenn der Tisch neu gezeichnet wird.
 */
export const CARD_STYLES = Object.entries(FILES)
  .map(([path, url]) => `.k${Number(path.match(/(\d+)\.webp$/)![1])}{background-image:url("${url}")}`).join('');

export const cardFace = (c: Card): string => `<span class="face k${c}" aria-hidden="true"></span>`;

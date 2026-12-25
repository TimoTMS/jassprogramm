import { ROSEN, SIEBEN, card, deal } from './cards.ts';
import type { Card, Rng } from './cards.ts';
import { DEFAULT_RULES, cardPoints, contractsFor, isStoeckCard, legalCards, modeAt, valueMode, winningIndex } from './rules.ts';
import type { Contract, Mode, RuleConfig } from './rules.ts';
import { findWeis, weisWinner } from './weis.ts';
import type { Weis } from './weis.ts';

/** Gespielt wird im Gegenuhrzeigersinn: 0 = du, 1 = rechts, 2 = Partner, 3 = links. */
export type Player = 0 | 1 | 2 | 3;
export type Team = 0 | 1;
export const teamOf = (p: number): Team => (p % 2) as Team;
export const nextPlayer = (p: number): Player => ((p + 1) % 4) as Player;

export interface Play { player: Player; card: Card }
export interface Trick { plays: Play[]; winner: Player; points: number }
export interface HandScore { stich: number; weis: number; stoeck: number; match: number }

export interface GameState {
  rules: RuleConfig;
  /** contract → play ⇄ trickEnd → handEnd → contract … → gameEnd */
  phase: 'contract' | 'play' | 'trickEnd' | 'handEnd' | 'gameEnd';
  hands: Card[][];
  forehand: Player;
  pushed: boolean;
  contract: Contract | null;
  declarer: Player | null;
  turn: Player;
  trick: Play[];
  tricks: Trick[];
  /** Weise der Siegerpartei, sichtbar für alle ab Ende des ersten Stichs. */
  shownWeis: { player: Player; weis: Weis }[];
  /** Wer einen Weis hatte und ihn verschwiegen hat. */
  silent: Player[];
  stoeckBy: Player | null;
  /** Punkte dieses Spiels inklusive Faktor. */
  hand: [HandScore, HandScore];
  totals: [number, number];
  winner: Team | null;
}

const emptyScore = (): HandScore => ({ stich: 0, weis: 0, stoeck: 0, match: 0 });

function dealHand(rng: Rng, rules: RuleConfig, totals: [number, number], forehand?: Player): GameState {
  const hands = deal(rng);
  const starter = forehand ?? (hands.findIndex((h) => h.includes(card(ROSEN, SIEBEN))) as Player);
  return {
    rules, phase: 'contract', hands, forehand: starter, pushed: false, contract: null, declarer: null,
    turn: starter, trick: [], tricks: [], shownWeis: [], silent: [], stoeckBy: null,
    hand: [emptyScore(), emptyScore()], totals, winner: null,
  };
}

/** Neue Partie; wer die Rosen Sieben hat, macht zuerst Trumpf. */
export const newGame = (rng: Rng, rules: RuleConfig = DEFAULT_RULES): GameState => dealHand(rng, rules, [0, 0]);

export function nextHand(s: GameState, rng: Rng): GameState {
  expectPhase(s, 'handEnd');
  return dealHand(rng, s.rules, [...s.totals], nextPlayer(s.forehand));
}

function expectPhase(s: GameState, phase: GameState['phase']): void {
  if (s.phase !== phase) throw new Error(`Aktion in Phase ${s.phase} nicht erlaubt`);
}

export function push(state: GameState): GameState {
  expectPhase(state, 'contract');
  if (state.pushed) throw new Error('Es wurde bereits geschoben');
  return { ...state, pushed: true, turn: ((state.forehand + 2) % 4) as Player };
}

/** Nach dem Schieben sagt der Partner an, ausgespielt wird trotzdem von der Vorhand. */
export function chooseContract(state: GameState, contract: Contract): GameState {
  expectPhase(state, 'contract');
  if (!contractsFor(state.rules).includes(contract)) throw new Error('Diese Ansage ist in dieser Partie nicht erlaubt');
  return { ...state, contract, declarer: state.turn, phase: 'play', turn: state.forehand };
}

function endGame(s: GameState, winner: Team): void {
  s.winner = winner;
  s.phase = 'gameEnd';
}

/**
 * Schreibt Punkte gut; wer das Ziel zuerst erreicht, gewinnt sofort. Mit manualThanks gilt das nur
 * für die Computergegner: Sie bedanken sich immer gleich, Team 0 muss selbst daran denken.
 */
function credit(s: GameState, team: Team, kind: keyof HandScore, base: number): void {
  if (s.winner !== null || base === 0) return;
  const points = base * s.rules.multipliers[s.contract!];
  s.hand[team][kind] += points;
  s.totals[team] += points;
  if (s.totals[team] >= s.rules.target && !(s.rules.manualThanks && team === 0)) endGame(s, team);
}

/** Richtung des laufenden Stichs. */
export const currentMode = (s: GameState): Mode => modeAt(s.contract!, s.tricks.length);

/** Bedanken geht jederzeit während des Spiels. Wer sich zu früh bedankt, verliert die Partie. */
export const mayThank = (s: GameState): boolean =>
  s.rules.manualThanks && (s.phase === 'play' || s.phase === 'trickEnd');

export function thank(state: GameState): GameState {
  if (!mayThank(state)) throw new Error('Bedanken ist jetzt nicht möglich');
  const s = structuredClone(state);
  endGame(s, s.totals[0] >= s.rules.target ? 0 : 1);
  return s;
}

export const legalFor = (s: GameState): Card[] =>
  s.phase === 'play' ? legalCards(s.hands[s.turn], s.trick.map((p) => p.card), currentMode(s)) : [];

/** Karten eines Spielers zu Beginn des Spiels (Hand plus bereits Gespieltes). */
export const originalHand = (s: GameState, player: number): Card[] => [
  ...s.hands[player],
  ...[...s.tricks.flatMap((t) => t.plays), ...s.trick].filter((p) => p.player === player).map((p) => p.card),
];

/** Mit der ersten Karte wird gewiesen; weisen = false verschweigt den Weis. */
export function playCard(state: GameState, c: Card, weisen = true): GameState {
  expectPhase(state, 'play');
  if (!legalFor(state).includes(c)) throw new Error('Diese Karte darf nicht gespielt werden');
  const s = structuredClone(state);
  const player = s.turn;
  const k = currentMode(s);

  if (!weisen && s.tricks.length === 0 && findWeis(s.hands[player], s.rules).length > 0) s.silent.push(player);
  s.hands[player] = s.hands[player].filter((x) => x !== c);
  s.trick.push({ player, card: c });
  s.phase = s.trick.length === 4 ? 'trickEnd' : 'play';
  s.turn = nextPlayer(player);

  // Reihenfolge Stöck – Wys – Stich: Der Stich zählt erst in collectTrick.
  const stoeckPlayed = isStoeckCard(c, k) && originalHand(s, player).filter((x) => isStoeckCard(x, k)).length === 2
    && !s.hands[player].some((x) => isStoeckCard(x, k));
  if (stoeckPlayed) {
    s.stoeckBy = player;
    credit(s, teamOf(player), 'stoeck', 20);
  }
  if (s.trick.length === 4 && s.tricks.length === 0) scoreWeis(s);
  return s;
}

function scoreWeis(s: GameState): void {
  const all = [0, 1, 2, 3].map((p) =>
    s.silent.includes(p as Player) ? [] : findWeis(originalHand(s, p), s.rules));
  const team = weisWinner(all, s.forehand, valueMode(s.contract!));
  if (team === null) return;
  for (const p of [team, team + 2] as Player[]) {
    for (const weis of all[p]) {
      s.shownWeis.push({ player: p, weis });
      credit(s, team, 'weis', weis.points);
    }
  }
}

/** Wurden die Stöck im Stich gemacht, der gerade auf dem Tisch liegt? */
export const stoeckOnTable = (s: GameState): boolean =>
  s.stoeckBy !== null && s.trick.some((p) => p.player === s.stoeckBy && isStoeckCard(p.card, currentMode(s)));

export const trickHolder = (s: GameState): Player | null =>
  s.trick.length ? s.trick[winningIndex(s.trick.map((p) => p.card), currentMode(s))].player : null;

export function collectTrick(state: GameState): GameState {
  expectPhase(state, 'trickEnd');
  const s = structuredClone(state);
  const winner = trickHolder(s)!;
  const last = s.tricks.length === 8;
  const points = s.trick.reduce((sum, p) => sum + cardPoints(p.card, valueMode(s.contract!)), last ? s.rules.lastTrickBonus : 0);
  s.tricks.push({ plays: s.trick, winner, points });
  s.trick = [];
  s.turn = winner;
  s.phase = last ? 'handEnd' : 'play';
  credit(s, teamOf(winner), 'stich', points);
  if (last && s.tricks.every((t) => teamOf(t.winner) === teamOf(winner))) {
    credit(s, teamOf(winner), 'match', s.rules.matchBonus);
  }
  // Nach dem letzten Stich wird offen abgerechnet, da zählt auch ein vergessenes Bedanken.
  if (last && s.winner === null && s.totals[0] >= s.rules.target) endGame(s, 0);
  return s;
}

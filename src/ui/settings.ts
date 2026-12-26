import type { GameState } from '../engine/game.ts';
import { RULE_PRESETS } from '../engine/rules.ts';
import type { PresetName } from '../engine/rules.ts';

export interface Settings { preset: PresetName; speed: 'langsam' | 'normal' | 'schnell'; hints: boolean; manualThanks: boolean; slalom: boolean;
  /** Geräusche der Karten, gesprochene Ansagen und der Stummschalter für beides. */
  sound: boolean; voice: boolean; mute: boolean }
export const DEFAULTS: Settings = { preset: 'standard', speed: 'normal', hints: true, manualThanks: false, slalom: true,
  sound: true, voice: true, mute: false };
export const PACE = { langsam: 1.7, normal: 1, schnell: 0.35 };

const SETTINGS_KEY = 'jass.einstellungen.v1', GAME_KEY = 'jass.partie.v1';

function read(key: string): unknown {
  // Gesperrter Speicher oder defekte Daten dürfen das Spiel nicht verhindern.
  try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; }
}
function write(key: string, value: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ohne Speicher läuft das Spiel trotzdem */ }
}

export function loadSettings(): Settings {
  const raw = (read(SETTINGS_KEY) ?? {}) as Partial<Settings>;
  return {
    preset: raw.preset && Object.hasOwn(RULE_PRESETS, raw.preset) ? raw.preset : DEFAULTS.preset,
    speed: raw.speed && Object.hasOwn(PACE, raw.speed) ? raw.speed : DEFAULTS.speed,
    hints: typeof raw.hints === 'boolean' ? raw.hints : DEFAULTS.hints,
    manualThanks: typeof raw.manualThanks === 'boolean' ? raw.manualThanks : DEFAULTS.manualThanks,
    slalom: typeof raw.slalom === 'boolean' ? raw.slalom : DEFAULTS.slalom,
    sound: typeof raw.sound === 'boolean' ? raw.sound : DEFAULTS.sound,
    voice: typeof raw.voice === 'boolean' ? raw.voice : DEFAULTS.voice,
    mute: typeof raw.mute === 'boolean' ? raw.mute : DEFAULTS.mute,
  };
}
export const saveSettings = (s: Settings): void => write(SETTINGS_KEY, s);
export const saveGame = (s: GameState): void => write(GAME_KEY, s);

/** Nur eine vollständige Partie mit genau 36 verschiedenen Karten wird fortgesetzt. */
export function loadGame(): GameState | null {
  const s = read(GAME_KEY) as GameState | null;
  try {
    if (!s || s.phase === 'gameEnd') return null;
    const cards = [...s.hands.flat(), ...s.trick.map((p) => p.card), ...s.tricks.flatMap((t) => t.plays.map((p) => p.card))];
    const complete = cards.length === 36 && new Set(cards).size === 36 && cards.every((c) => Number.isInteger(c) && c >= 0 && c < 36);
    const numbers = [...s.totals, s.rules.target, ...s.rules.multipliers, s.turn, s.forehand,
      ...s.hand.flatMap((h) => [h.stich, h.weis, h.stoeck, h.match])];
    // Partien aus der ersten Version kennen das Verschweigen noch nicht.
    s.silent ??= [];
    return complete && Array.isArray(s.silent) && s.rules.multipliers.length === 8 && numbers.every(Number.isFinite) ? s : null;
  } catch { return null; }
}

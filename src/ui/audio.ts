import type { Rng } from '../engine/cards.ts';
import type { Cue } from './cues.ts';
import type { Settings } from './settings.ts';

/** Links-rechts-Lage je Platz: du, rechts, Partner, links. */
const PAN = [0, 0.55, 0, -0.55];
const PITCH = [1, 0.8, 1.2, 0.92];

/** Ein kurzer Rauschstoss, wie wenn Papier auf Papier trifft. */
function rustle(ctx: BaseAudioContext, out: AudioNode, at: number, length: number, freq: number, gain: number, rng: Rng): void {
  const buffer = ctx.createBuffer(1, Math.ceil(length * ctx.sampleRate), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (rng() * 2 - 1) * (1 - i / data.length) ** 3;
  const source = new AudioBufferSourceNode(ctx, { buffer });
  const filter = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: freq, Q: 0.8 });
  source.connect(filter).connect(new GainNode(ctx, { gain })).connect(out);
  source.start(at);
}

/** Dumpfer Aufschlag auf dem Jassteppich. */
function thump(ctx: BaseAudioContext, out: AudioNode, at: number, gain: number): void {
  const tone = new OscillatorNode(ctx, { frequency: 150 });
  tone.frequency.exponentialRampToValueAtTime(60, at + 0.09);
  const level = new GainNode(ctx, { gain: 0 });
  level.gain.setValueAtTime(gain, at);
  level.gain.exponentialRampToValueAtTime(0.001, at + 0.11);
  tone.connect(level).connect(out);
  tone.start(at);
  tone.stop(at + 0.12);
}

export function playCardSound(ctx: BaseAudioContext, player: number, rng: Rng = Math.random): void {
  const out = new StereoPannerNode(ctx, { pan: PAN[player] });
  out.connect(ctx.destination);
  const at = ctx.currentTime + 0.01;
  rustle(ctx, out, at, 0.05, 3200 + rng() * 800, 0.35, rng);
  rustle(ctx, out, at + 0.035, 0.07, 1500 + rng() * 400, 0.9, rng);
  thump(ctx, out, at + 0.035, 0.35);
}

/** Zweimal ineinander blättern, dann das Päckchen aufklopfen. Dauert rund 1,4 Sekunden. */
export function playShuffleSound(ctx: BaseAudioContext, rng: Rng = Math.random): void {
  const out = ctx.destination;
  const start = ctx.currentTime + 0.02;
  for (const offset of [0, 0.62]) {
    for (let i = 0; i < 18; i++) {
      // Die Karten fallen erst langsam, dann immer schneller.
      const at = start + offset + 0.48 * (i / 18) ** 0.8 + rng() * 0.008;
      rustle(ctx, out, at, 0.03, 2400 + rng() * 1600, 0.3 + rng() * 0.2, rng);
    }
  }
  for (const at of [1.22, 1.34]) {
    rustle(ctx, out, start + at, 0.05, 1300, 0.6, rng);
    thump(ctx, out, start + at, 0.25);
  }
}

/**
 * Deutsche Stimmen, die auf dem Gerät selbst laufen. Online-Stimmen des Browsers bleiben weg,
 * weil sie den Text an einen fremden Dienst schicken würden. Schweizer Stimmen kommen zuerst.
 */
export function localGermanVoices(all: readonly SpeechSynthesisVoice[]): SpeechSynthesisVoice[] {
  const lang = (v: SpeechSynthesisVoice) => v.lang.replace('_', '-').toLowerCase();
  return all.filter((v) => v.localService && lang(v).startsWith('de'))
    .sort((a, b) => Number(lang(b) === 'de-ch') - Number(lang(a) === 'de-ch'));
}

const speech = (): SpeechSynthesis | null => ('speechSynthesis' in window ? window.speechSynthesis : null);
export const canSpeak = (): boolean => localGermanVoices(speech()?.getVoices() ?? []).length > 0;

function speak(player: number, text: string): void {
  const voices = localGermanVoices(speech()?.getVoices() ?? []);
  if (voices.length === 0) return;
  const words = new SpeechSynthesisUtterance(text);
  words.voice = voices[player % voices.length];
  words.lang = words.voice.lang;
  words.pitch = PITCH[player];
  words.rate = 1.1;
  speech()!.speak(words);
}

let context: AudioContext | null = null;

/** Browser erlauben Ton erst nach einem Klick oder Tastendruck. */
export function unlockAudio(): void {
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume();
  } catch { /* ohne Tonausgabe läuft das Spiel still weiter */ }
}

export const silence = (): void => speech()?.cancel();

export function play(cues: readonly Cue[], settings: Settings): void {
  if (settings.mute) return;
  for (const cue of cues) {
    if (cue.kind === 'sagen') {
      if (settings.voice) speak(cue.player, cue.text);
    } else if (cue.kind === 'mischen') {
      silence();
      if (settings.sound && context?.state === 'running') playShuffleSound(context);
    } else if (settings.sound && context?.state === 'running') playCardSound(context, cue.player);
  }
}

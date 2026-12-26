import type { Rng } from '../engine/cards.ts';
import type { Cue } from './cues.ts';
import type { Settings } from './settings.ts';

/** Links-rechts-Lage je Platz: du, rechts, Partner, links. */
const PAN = [0, 0.55, 0, -0.55];

/** Vorab erzeugte Ansagen, eine Stimme je Platz. */
const CLIPS = import.meta.glob<string>('./stimmen/*/*.mp3', { eager: true, query: '?inline', import: 'default' });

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

const SHUFFLE_SECONDS = 2.6;

/** Zweimal ineinander blättern, dann das Päckchen aufklopfen. Dauert rund 2,6 Sekunden. */
export function playShuffleSound(ctx: BaseAudioContext, rng: Rng = Math.random): void {
  const out = ctx.destination;
  const start = ctx.currentTime + 0.02;
  for (const offset of [0, 1.15]) {
    for (let i = 0; i < 18; i++) {
      // Die Karten fallen erst langsam, dann immer schneller.
      const at = start + offset + 0.95 * (i / 18) ** 0.8 + rng() * 0.015;
      rustle(ctx, out, at, 0.03, 2400 + rng() * 1600, 0.3 + rng() * 0.2, rng);
    }
  }
  for (const at of [2.26, 2.48]) {
    rustle(ctx, out, start + at, 0.05, 1300, 0.6, rng);
    thump(ctx, out, start + at, 0.25);
  }
}

const FANFARE_SECONDS = 0.45;

/** Kurze, aufsteigende Tonfolge für einen Match. */
export function playFanfare(ctx: BaseAudioContext): void {
  const start = ctx.currentTime + 0.02;
  [523, 659, 784, 1047].forEach((frequency, i) => {
    const at = start + i * 0.12;
    const tone = new OscillatorNode(ctx, { type: 'triangle', frequency });
    const level = new GainNode(ctx, { gain: 0 });
    level.gain.setValueAtTime(0, at);
    level.gain.linearRampToValueAtTime(0.16, at + 0.015);
    level.gain.exponentialRampToValueAtTime(0.001, at + (i === 3 ? 0.7 : 0.25));
    tone.connect(level).connect(ctx.destination);
    tone.start(at);
    tone.stop(at + 0.75);
  });
}

let context: AudioContext | null = null;

/** Browser erlauben Ton erst nach einem Klick oder Tastendruck. */
export function unlockAudio(): void {
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume();
  } catch { /* ohne Tonausgabe läuft das Spiel still weiter */ }
}

const decoded = new Map<string, Promise<AudioBuffer>>();

function clip(ctx: AudioContext, player: number, name: string): Promise<AudioBuffer> {
  const url = CLIPS[`./stimmen/${player}/${name}.mp3`];
  let buffer = decoded.get(url);
  if (!buffer) {
    const bytes = Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0));
    decoded.set(url, buffer = ctx.decodeAudioData(bytes.buffer));
  }
  return buffer;
}

let speaking: AudioBufferSourceNode[] = [];
let queue: Promise<void> = Promise.resolve();
let round = 0;
/** Bis dann ist die letzte Ansage fertig; die nächste wartet so lange. */
let busyUntil = 0;

function speak(ctx: AudioContext, player: number, names: readonly string[]): void {
  const mine = round;
  const buffers = Promise.all(names.map((name) => clip(ctx, player, name)));
  queue = queue.then(async () => {
    const ready = await buffers;
    if (mine !== round) return;
    const out = new StereoPannerNode(ctx, { pan: PAN[player] * 0.6 });
    out.connect(ctx.destination);
    let at = Math.max(ctx.currentTime + 0.02, busyUntil + 0.15);
    for (const buffer of ready) {
      const source = new AudioBufferSourceNode(ctx, { buffer });
      source.connect(out);
      source.start(at);
      source.onended = () => { speaking = speaking.filter((x) => x !== source); };
      speaking.push(source);
      at += buffer.duration;
    }
    busyUntil = at;
  }).catch(() => { /* eine fehlende Ansage hält das Spiel nicht auf */ });
}

/** Bricht laufende und wartende Ansagen ab. */
export function silence(): void {
  round++;
  busyUntil = 0;
  for (const source of speaking) source.stop();
  speaking = [];
}

export function play(cues: readonly Cue[], settings: Settings): void {
  if (settings.mute || context?.state !== 'running') return;
  for (const cue of cues) {
    if (cue.kind === 'sagen') {
      if (settings.voice) speak(context, cue.player, cue.clips);
    } else if (cue.kind === 'mischen') {
      silence();
      if (settings.sound) {
        playShuffleSound(context);
        busyUntil = context.currentTime + SHUFFLE_SECONDS;
      }
    } else if (cue.kind === 'match') {
      if (settings.sound) {
        playFanfare(context);
        busyUntil = Math.max(busyUntil, context.currentTime + FANFARE_SECONDS);
      }
    } else if (settings.sound) playCardSound(context, cue.player);
  }
}

import type { Cue } from './cues.ts';
import type { Settings } from './settings.ts';

/** Links-rechts-Lage je Platz: du, rechts, Partner, links. */
const PAN = [0, 0.55, 0, -0.55];

/** Vorab erzeugte Ansagen, eine Stimme je Platz. */
const CLIPS = import.meta.glob<string>('./stimmen/*/*.mp3', { eager: true, query: '?inline', import: 'default' });

/** Aufnahmen echter Karten. */
const SOUNDS = import.meta.glob<string>('./geraeusche/*.mp3', { eager: true, query: '?inline', import: 'default' });
const CARD_SOUNDS = 4;
/** So lange dauert das Mischen; Ansagen warten darauf. */
const SHUFFLE_SECONDS = 3.1;

const decoded = new Map<string, Promise<AudioBuffer>>();

function decode(ctx: AudioContext, url: string): Promise<AudioBuffer> {
  let buffer = decoded.get(url);
  if (!buffer) {
    const bytes = Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0));
    decoded.set(url, buffer = ctx.decodeAudioData(bytes.buffer));
  }
  return buffer;
}

function playSound(ctx: AudioContext, name: string, pan = 0, gain = 1): void {
  decode(ctx, SOUNDS[`./geraeusche/${name}.mp3`]).then((buffer) => {
    const source = new AudioBufferSourceNode(ctx, { buffer });
    source.connect(new GainNode(ctx, { gain })).connect(new StereoPannerNode(ctx, { pan })).connect(ctx.destination);
    source.start();
  }).catch(() => { /* ein fehlendes Geräusch hält das Spiel nicht auf */ });
}

let lastCard = 0;

/** Vier Aufnahmen im Wechsel, nie zweimal dieselbe nacheinander, jedes Mal etwas anders laut. */
function playCardSound(ctx: AudioContext, player: number): void {
  lastCard = (lastCard + 1 + Math.floor(Math.random() * (CARD_SOUNDS - 1))) % CARD_SOUNDS;
  playSound(ctx, `karte-${lastCard + 1}`, PAN[player], 0.85 + Math.random() * 0.15);
}

const FANFARE_SECONDS = 0.45;

/** Kurze, aufsteigende Tonfolge für einen Match. */
function playFanfare(ctx: BaseAudioContext): void {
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
    if (!context) {
      context = new AudioContext();
      // Geräusche schon bereitlegen, damit das erste ohne Verzögerung kommt.
      for (const url of Object.values(SOUNDS)) decode(context, url).catch(() => {});
    }
    if (context.state === 'suspended') void context.resume();
  } catch { /* ohne Tonausgabe läuft das Spiel still weiter */ }
}

let speaking: AudioBufferSourceNode[] = [];
let queue: Promise<void> = Promise.resolve();
let round = 0;
/** Bis dann ist die letzte Ansage fertig; die nächste wartet so lange. */
let busyUntil = 0;

function speak(ctx: AudioContext, player: number, names: readonly string[]): void {
  const mine = round;
  const buffers = Promise.all(names.map((name) => decode(ctx, CLIPS[`./stimmen/${player}/${name}.mp3`])));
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
        playSound(context, 'mischen');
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

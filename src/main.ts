import { chooseCard, chooseContract } from './ai/bot.ts';
import { viewFor } from './ai/table.ts';
import { cryptoRng } from './engine/cards.ts';
import * as game from './engine/game.ts';
import type { GameState } from './engine/game.ts';
import { RULE_PRESETS } from './engine/rules.ts';
import type { Contract } from './engine/rules.ts';
import { play, silence, unlockAudio } from './ui/audio.ts';
import { CARD_STYLES, SYMBOLS } from './ui/cardArt.ts';
import { cuesFor } from './ui/cues.ts';
import { PACE, loadGame, loadSettings, saveGame, saveSettings } from './ui/settings.ts';
import type { Settings } from './ui/settings.ts';
import { lift } from './ui/sweep.ts';
import { helpDialog, newGameDialog, render, settingsDialog } from './ui/view.ts';
import './ui/style.css';

const rng = cryptoRng;
const app = document.querySelector<HTMLDivElement>('#app')!;
const dialog = document.querySelector<HTMLDialogElement>('#dialog')!;
document.body.insertAdjacentHTML('afterbegin', SYMBOLS);
document.head.append(Object.assign(document.createElement('style'), { textContent: CARD_STYLES }));

let settings: Settings = loadSettings();
const deal = () => game.newGame(rng, { ...RULE_PRESETS[settings.preset], manualThanks: settings.manualThanks, slalom: settings.slalom });
let state: GameState = loadGame() ?? deal();
/** Willst du deinen Weis mit der ersten Karte ansagen? */
let weisen = true;
let timer: ReturnType<typeof setTimeout> | undefined;

function show(next: GameState): void {
  const fresh = next.trick.length > 0 && next.trick.length !== state.trick.length;
  const focused = document.activeElement?.closest('.hand') != null;
  if (next.phase === 'contract') weisen = true;
  play(cuesFor(state, next), settings);
  const sweep = next.tricks.length > state.tricks.length ? lift(app, next.tricks.at(-1)!.winner, 700 * PACE[settings.speed]) : null;
  state = next;
  saveGame(state);
  app.innerHTML = render(state, settings, fresh, weisen);
  sweep?.();
  // Wer mit der Tastatur spielt, landet wieder bei den eigenen Karten.
  if (focused) (app.querySelector<HTMLElement>('.card.legal') ?? app.querySelector<HTMLElement>('.card'))?.focus();
  schedule();
}

/** Plant den nächsten automatischen Schritt; wartet, solange du am Zug bist oder ein Fenster offen ist. */
function schedule(): void {
  clearTimeout(timer);
  if (dialog.open) return;
  const after = (ms: number, step: () => GameState) => {
    timer = setTimeout(() => show(step()), ms * PACE[settings.speed]);
  };
  if (state.phase === 'trickEnd') after(1500, () => game.collectTrick(state));
  else if (state.turn !== 0 && state.phase === 'contract') {
    // Nach dem Verteilen erst fertig mischen lassen.
    after(state.pushed ? 1100 : 2800, () => {
      const k = chooseContract(viewFor(state, state.turn), rng);
      return k === 'schieben' ? game.push(state) : game.chooseContract(state, k);
    });
  } else if (state.turn !== 0 && state.phase === 'play') {
    after(750, () => game.playCard(state, chooseCard(viewFor(state, state.turn), rng)));
  }
}

function open(html: string): void {
  clearTimeout(timer);
  dialog.innerHTML = html;
  dialog.showModal();
  // Der Fokus liegt auf dem Knopf am Ende; lange Texte sollen trotzdem oben beginnen.
  dialog.scrollTop = 0;
}

const actions: Record<string, () => void> = {
  push: () => show(game.push(state)),
  thank: () => show(game.thank(state)),
  next: () => show(game.nextHand(state, rng)),
  help: () => open(helpDialog),
  settings: () => open(settingsDialog(settings)),
  mute: () => {
    settings = { ...settings, mute: !settings.mute };
    saveSettings(settings);
    if (settings.mute) silence();
    show(state);
    app.querySelector<HTMLElement>('[data-action="mute"]')?.focus();
  },
  new: () => {
    const running = state.phase !== 'gameEnd' && (state.totals[0] + state.totals[1] > 0 || state.contract !== null);
    open(newGameDialog(settings, running));
  },
};
const restart = () => show(deal());

for (const type of ['pointerdown', 'keydown']) addEventListener(type, unlockAudio, { capture: true });

app.addEventListener('click', (e) => {
  const button = (e.target as Element).closest<HTMLButtonElement>('button');
  if (!button) {
    // Klick auf den Tisch nimmt den fertigen Stich sofort weg.
    if (state.phase === 'trickEnd' && (e.target as Element).closest('.table')) show(game.collectTrick(state));
    return;
  }
  const { card, contract, action } = button.dataset;
  if (card !== undefined) {
    if (state.turn === 0 && game.legalFor(state).includes(Number(card))) show(game.playCard(state, Number(card), weisen));
  } else if (contract !== undefined) show(game.chooseContract(state, Number(contract) as Contract));
  else if (action) actions[action]();
});

app.addEventListener('change', (e) => {
  if ((e.target as HTMLInputElement).name === 'weisen') weisen = (e.target as HTMLInputElement).checked;
});

// Selbst schliessen statt absenden: So geht es auch dort, wo Formulare gesperrt sind.
dialog.addEventListener('click', (e) => {
  const button = (e.target as Element).closest<HTMLButtonElement>('button');
  if (!button) return;
  e.preventDefault();
  dialog.close(button.value);
});

dialog.addEventListener('close', () => {
  const form = dialog.querySelector('form')!;
  const data = new FormData(form);
  if (dialog.returnValue === 'ok' && data.has('preset')) {
    settings = {
      ...settings,
      preset: data.get('preset') as Settings['preset'],
      speed: data.get('speed') as Settings['speed'],
      hints: data.has('hints'),
      manualThanks: data.get('thanks') === 'hand',
      sound: data.has('sound'),
      voice: data.has('voice'),
    };
    saveSettings(settings);
  }
  const wantsRestart = dialog.returnValue === 'restart';
  dialog.returnValue = '';
  if (wantsRestart) {
    settings = { ...settings, slalom: data.get('art') === 'slalom' };
    saveSettings(settings);
    restart();
  } else show(state);
});

show(state);

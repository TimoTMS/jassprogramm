import { signalsOf, tableFrom, viewFor } from '../ai/table.ts';
import { rankOf, suitOf } from '../engine/cards.ts';
import type { Card } from '../engine/cards.ts';
import { currentMode, legalFor, mayThank, originalHand, stoeckOnTable, trickHolder } from '../engine/game.ts';
import type { GameState, HandScore } from '../engine/game.ts';
import { OBENABE, RULE_PRESETS, SLALOM_OBEN, UNDENUFE, contractsFor, isSlalom, isStoeckCard } from '../engine/rules.ts';
import type { Contract } from '../engine/rules.ts';
import { findWeis } from '../engine/weis.ts';
import type { Weis } from '../engine/weis.ts';
import { RANK_NAMES, SUIT_NAMES, cardName, cardFace, suitIcon } from './cardArt.ts';
import type { Settings } from './settings.ts';

export const NAMES = ['Du', 'Köbi', 'Vreni', 'Ruedi'];
const ROLES = ['', 'Gegenseite', 'dein Partner', 'Gegenseite'];
const SEATS = ['unten', 'rechts', 'oben', 'links'];
const CONTRACT_NAMES = [...SUIT_NAMES, 'Obenabe', 'Uneufe', 'Slalom', 'Slalom'];

const RANK_PLURALS = ['Sechser', 'Siebner', 'Achter', 'Neuner', 'Banner', 'Under', 'Ober', 'Könige', 'Asse'];

const arrow = (up: boolean) =>
  `<svg class="icon" width="22" height="22" viewBox="0 0 40 40" aria-hidden="true"><path d="${up ? 'M20 5 L33 21 H25 V35 H15 V21 H7Z' : 'M20 35 L33 19 H25 V5 H15 V19 H7Z'}" fill="currentColor"/></svg>`;
/** Obenabe zeigt von oben nach unten, Uneufe von unten nach oben. */
function contractIcon(k: Contract): string {
  if (k < 4) return suitIcon(k);
  if (isSlalom(k)) return k === SLALOM_OBEN ? arrow(false) + arrow(true) : arrow(true) + arrow(false);
  return arrow(k !== OBENABE);
}
const contractLabel = (k: Contract): string =>
  isSlalom(k) ? `Slalom, ${k === SLALOM_OBEN ? 'oben' : 'unten'} beginnen` : CONTRACT_NAMES[k];

function weisLabel(w: Weis): string {
  if (w.kind === 'vierling') return `vier ${RANK_PLURALS[rankOf(w.cards[0])]}`;
  const size = ['', '', '', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben', 'Acht', 'Neun'][w.cards.length];
  return `${size}blatt ${SUIT_NAMES[suitOf(w.cards[0])]} bis ${RANK_NAMES[rankOf(w.cards.at(-1)!)]}`;
}

/** Gewonnene Stiche, verdeckt und leicht unordentlich gestapelt. */
function pile(s: GameState, p: number): string {
  const tricks = s.tricks.flatMap((t, i) => (t.winner === p ? [i] : []));
  const card = (i: number) => `<i style="rotate:${(i * 37) % 17 - 8}deg;translate:${(i * 5) % 7 - 3}px ${(i * 3) % 5 - 2}px"></i>`;
  const label = `${NAMES[p]}: ${tricks.length} ${tricks.length === 1 ? 'Stich' : 'Stiche'}`;
  return `<div class="pile ${SEATS[p]}" data-pile="${p}" ${tricks.length ? `role="img" aria-label="${label}" title="${label}"` : ''}>${tricks.map(card).join('')}</div>`;
}

function seat(s: GameState, p: number, settings: Settings): string {
  const active = (s.phase === 'play' || s.phase === 'contract') && s.turn === p;
  const chips: string[] = [];
  if (s.forehand === p) chips.push('<span class="chip">Vorhand</span>');
  if (s.stoeckBy === p && s.phase !== 'handEnd') chips.push(`<span class="chip strong">Stöck +${stoeckPoints(s)}</span>`);
  if (s.declarer === p) chips.push('<span class="chip">hat angesagt</span>');
  if (settings.hints && s.contract !== null && s.phase !== 'handEnd') {
    const { strong, weak, puur, denied, trumpless, direction } = signalsOf(tableFrom(viewFor(s, 0)));
    if (strong[p] >= 0) chips.push(`<span class="chip strong">angezogen ${suitIcon(strong[p], 18)}</span>`);
    if (puur === p) chips.push('<span class="chip strong">zeigt den Puur</span>');
    if (direction[p] >= 0) chips.push(`<span class="chip strong">will ${direction[p] === UNDENUFE ? 'unten' : 'oben'}</span>`);
    if (denied[p] >= 0) chips.push(`<span class="chip">ohne ${suitIcon(suitOf(denied[p]), 18)} ${RANK_NAMES[rankOf(denied[p])]}</span>`);
    if (trumpless[p]) chips.push('<span class="chip">kein Trumpf mehr</span>');
    if (weak[p].length) chips.push(`<span class="chip">verworfen ${weak[p].map((x) => suitIcon(x, 18)).join('')}</span>`);
  }
  const backs = p === 0 ? '' : `<div class="backs" aria-label="${s.hands[p].length} Karten">${'<i></i>'.repeat(s.hands[p].length)}</div>`;
  return `<div class="seat ${SEATS[p]} ${active ? 'active' : ''}">${backs}<div class="plate"><b>${NAMES[p]}</b>${ROLES[p] ? `<span class="role">${ROLES[p]}</span>` : ''}${chips.join('')}</div>${pile(s, p)}</div>`;
}

const stoeckPoints = (s: GameState): number => 20 * s.rules.multipliers[s.contract!];

function trick(s: GameState, fresh: boolean): string {
  const holder = s.phase === 'trickEnd' ? trickHolder(s) : null;
  return `<div class="trick">${s.trick.map((p, i) =>
    `<div class="played ${SEATS[p.player]} ${fresh && i === s.trick.length - 1 ? 'fresh' : ''} ${holder === p.player ? 'wins' : ''}" role="img" aria-label="${NAMES[p.player]}: ${cardName(p.card)}">${cardFace(p.card)}</div>`).join('')}${stoeckOnTable(s) ? `<div class="call" role="status">${s.stoeckBy === 0 ? 'Du hast' : `${NAMES[s.stoeckBy!]} hat`} Stöck! +${stoeckPoints(s)}</div>` : ''}</div>`;
}

function hand(s: GameState): string {
  const mine = s.phase === 'play' && s.turn === 0;
  const legal = mine ? legalFor(s) : [];
  const button = (c: Card) => {
    const ok = legal.includes(c);
    return `<button class="card ${mine ? (ok ? 'legal' : 'illegal') : ''}" data-card="${c}" ${ok ? '' : 'aria-disabled="true"'} aria-label="${cardName(c)}" title="${cardName(c)}">${cardFace(c)}</button>`;
  };
  return `<div class="hand" role="group" aria-label="Deine Karten">${s.hands[0].map(button).join('')}</div>`;
}

/** Ansage des eigenen Weises, solange du deine erste Karte noch nicht gespielt hast. */
function ownWeis(s: GameState, weisen: boolean): string {
  const own = findWeis(s.hands[0], s.rules);
  const open = s.hands[0].length === 9 && s.contract !== null && own.length > 0;
  return open
    ? `<label class="weisen"><input type="checkbox" name="weisen" ${weisen ? 'checked' : ''}> Weis ansagen (${own.reduce((n, w) => n + w.points, 0)})</label>` : '';
}

function chooser(s: GameState): string {
  const button = (k: Contract) => `<button data-contract="${k}"><span class="sym">${contractIcon(k)}</span><span>${isSlalom(k) ? `Slalom ${k === SLALOM_OBEN ? 'oben' : 'unten'}` : CONTRACT_NAMES[k]}</span><em>×${s.rules.multipliers[k]}</em></button>`;
  return `<div class="panel chooser" role="group" aria-label="Ansage"><h2>${s.pushed ? 'Vreni hat geschoben. Was sagst du an?' : 'Was sagst du an?'}</h2>
    <div class="grid">${contractsFor(s.rules).map(button).join('')}</div>${s.pushed ? '' : '<button class="wide" data-action="push">Schieben</button>'}</div>`;
}

const sum = (h: HandScore) => h.stich + h.weis + h.stoeck + h.match;

function summary(s: GameState): string {
  const rows: [string, keyof HandScore][] = [['Stiche', 'stich'], ['Weis', 'weis'], ['Stöck', 'stoeck'], ['Match', 'match']];
  const end = s.phase === 'gameEnd';
  const title = end ? (s.winner === 0 ? 'Gewonnen!' : 'Verloren.') : 'Abrechnung';
  const tooEarly = end && s.winner === 1 && s.totals[1] < s.rules.target;
  const why = tooEarly ? `<p>Zu früh bedankt: Euch fehlen noch ${s.rules.target - s.totals[0]} Punkte.</p>`
    : end && s.winner === 1 && s.totals[0] >= s.rules.target ? '<p>Ihr wart schon am Ziel, aber die Gegner haben sich zuerst bedankt.</p>' : '';
  return `<div class="panel summary"><h2>${title}</h2>${why}<p>${CONTRACT_NAMES[s.contract!]} zählt ×${s.rules.multipliers[s.contract!]}. ${NAMES[s.declarer!]} ${s.declarer === 0 ? 'hast' : 'hat'} angesagt.</p>
    <table><thead><tr><th></th><th>Ihr</th><th>Gegner</th></tr></thead><tbody>${rows.map(([n, k]) => `<tr><th>${n}</th><td>${s.hand[0][k]}</td><td>${s.hand[1][k]}</td></tr>`).join('')}
    <tr class="sum"><th>Spiel</th><td>${sum(s.hand[0])}</td><td>${sum(s.hand[1])}</td></tr><tr class="sum"><th>Total</th><td>${s.totals[0]}</td><td>${s.totals[1]}</td></tr></tbody></table>
    <button class="wide primary" data-action="${end ? 'new' : 'next'}">${end ? 'Neue Partie' : 'Nächstes Spiel'}</button></div>`;
}

function status(s: GameState): string {
  if (s.phase === 'contract' && s.turn !== 0) return `${NAMES[s.turn]} überlegt sich die Ansage …`;
  if (s.phase === 'play') return s.turn === 0 ? (s.trick.length ? 'Du bist dran.' : 'Du spielst aus.') : `${NAMES[s.turn]} ist dran …`;
  if (s.phase === 'trickEnd') { const w = trickHolder(s)!; return w === 0 ? 'Dein Stich.' : `Stich für ${NAMES[w]}.`; }
  return '';
}

function slate(s: GameState, settings: Settings): string {
  // Wer sich selbst bedanken will, zählt im Kopf mit: Während des Spiels steht nur der alte Stand da.
  const hidden = mayThank(s);
  const shown = (i: 0 | 1) => (hidden ? s.totals[i] - sum(s.hand[i]) : s.totals[i]);
  const done = (i: 0 | 1) => Math.min(100, (shown(i) / s.rules.target) * 100);
  const team = (i: 0 | 1, name: string) => `<div class="team"><span>${name}</span><strong data-total="${i}">${shown(i)}</strong><small>${s.contract === null || hidden ? '' : `+${sum(s.hand[i])}`}</small><div class="bar"><i style="width:${done(i)}%"></i></div></div>`;
  const direction = s.contract !== null && isSlalom(s.contract) && s.phase !== 'handEnd'
    ? `<p class="now">Dieser Stich: <b>${currentMode(s) === UNDENUFE ? 'unten' : 'oben'}</b></p>` : '';
  const contract = s.contract === null ? '<p class="dim">Noch keine Ansage</p>'
    : `<p class="contract">${contractIcon(s.contract)} ${contractLabel(s.contract)} ×${s.rules.multipliers[s.contract]}</p>${direction}<p class="dim">${NAMES[s.declarer!]}${s.pushed ? ', geschoben' : ''}</p>`;
  const own = findWeis(originalHand(s, 0), s.rules);
  const weis = s.shownWeis.length
    ? s.shownWeis.map((w) => `<li>${NAMES[w.player]}: ${weisLabel(w.weis)} (${w.weis.points})</li>`).join('')
    : (s.tricks.length === 0 || s.silent.includes(0)) && own.length ? own.map((w) => `<li>Du${s.silent.includes(0) ? ', verschwiegen' : ''}: ${weisLabel(w)} (${w.points})</li>`).join('') : '<li class="dim">keiner</li>';
  const mine = s.contract !== null && s.contract < 4 ? originalHand(s, 0).filter((c) => isStoeckCard(c, s.contract as 0)).length : 0;
  const stoeck = s.stoeckBy !== null ? `<p><b>${NAMES[s.stoeckBy]}: +${stoeckPoints(s)}</b></p>`
    : mine === 2 ? `<p>Du hast König und Ober. Sie zählen +${stoeckPoints(s)}, sobald du beide gespielt hast.</p>`
      : `<p class="dim">${s.contract !== null && s.contract >= 4 ? 'nur mit Trumpf' : 'noch keine'}</p>`;
  const last = s.tricks.at(-1);
  return `<aside class="slate" aria-label="Jasstafel"><div class="score">${team(0, 'Ihr')}${team(1, 'Gegner')}<p class="dim">Ziel ${s.rules.target}</p>${hidden ? '<button class="thank" data-action="thank">Bedanken</button>' : ''}</div>
    <section><h3>Ansage</h3>${contract}</section>
    <section><h3>Weis</h3><ul>${weis}</ul></section>
    <section class="stoeck"><h3>Stöck</h3>${stoeck}</section>
    <section class="last"><h3>Letzter Stich</h3>${last ? `<div class="mini">${last.plays.map((p) => `<figure class="${p.player === last.winner ? 'wins' : ''}">${cardFace(p.card)}<figcaption>${NAMES[p.player]}</figcaption></figure>`).join('')}</div>` : '<p class="dim">noch keiner</p>'}</section>
    <nav><button data-action="help">Regeln</button><button data-action="settings">Einstellungen</button><button data-action="mute">${settings.mute ? 'Ton ein' : 'Ton aus'}</button><button data-action="new">Neue Partie</button></nav></aside>`;
}

export function render(s: GameState, settings: Settings, fresh: boolean, weisen: boolean): string {
  const over = s.phase === 'handEnd' || s.phase === 'gameEnd';
  const centre = s.phase === 'contract' && s.turn === 0 ? chooser(s) : over ? summary(s) : trick(s, fresh);
  return `<main class="table" data-phase="${s.phase}" data-turn="${s.turn}">${[2, 3, 1, 0].map((p) => seat(s, p, settings)).join('')}
    <div class="centre">${centre}</div>${ownWeis(s, weisen)}<p class="status" role="status">${status(s)}</p>${hand(s)}</main>${slate(s, settings)}`;
}

export function newGameDialog(settings: Settings, running: boolean): string {
  const option = (value: string, label: string, text: string, checked: boolean) =>
    `<label><input type="radio" name="art" value="${value}" ${checked ? 'checked' : ''}> <span><b>${label}</b><br>${text}</span></label>`;
  return `<form method="dialog"><h2>Neue Partie</h2>${running ? '<p>Der jetzige Spielstand geht verloren.</p>' : ''}
    <fieldset><legend>Was möchtest du spielen?</legend>
      ${option('schieber', 'Nur Schieber', 'Trumpf, Obenabe und Uneufe', !settings.slalom)}
      ${option('slalom', 'Schieber mit Slalom', 'Zusätzlich darf Slalom angesagt werden', settings.slalom)}</fieldset>
    <button class="wide primary" value="restart">Neue Partie</button><button class="wide" value="cancel">Abbrechen</button></form>`;
}

export function settingsDialog(settings: Settings): string {
  const radio = (name: string, value: string, label: string, checked: boolean) =>
    `<label><input type="radio" name="${name}" value="${value}" ${checked ? 'checked' : ''}> ${label}</label>`;
  return `<form method="dialog"><h2>Einstellungen</h2>
    <fieldset><legend>Zählweise (gilt ab der nächsten Partie)</legend>
      ${radio('preset', 'standard', `Uneufe und Slalom vierfach, bis ${RULE_PRESETS.standard.target}`, settings.preset === 'standard')}
      ${radio('preset', 'swisslos', `Obenabe, Uneufe und Slalom dreifach, bis ${RULE_PRESETS.swisslos.target}`, settings.preset === 'swisslos')}
      ${radio('preset', 'einfach', `Alles einfach, bis ${RULE_PRESETS.einfach.target}`, settings.preset === 'einfach')}</fieldset>
    <fieldset><legend>Bedanken (gilt ab der nächsten Partie)</legend>
      ${radio('thanks', 'auto', 'Automatisch, sobald das Ziel erreicht ist', !settings.manualThanks)}
      ${radio('thanks', 'hand', 'Von Hand: selbst mitzählen, zu früh bedankt heisst verloren', settings.manualThanks)}</fieldset>
    <fieldset><legend>Tempo</legend>${(['langsam', 'normal', 'schnell'] as const).map((v) => radio('speed', v, v[0].toUpperCase() + v.slice(1), settings.speed === v)).join('')}</fieldset>
    <fieldset><legend>Ton</legend>
      <label><input type="checkbox" name="sound" ${settings.sound ? 'checked' : ''}> Geräusche beim Mischen, Ablegen und bei einem Match</label>
      <label><input type="checkbox" name="voice" ${settings.voice ? 'checked' : ''}> Ansagen sprechen: Schieben, Trumpf, Weis, Stöck und Match</label></fieldset>
    <fieldset><legend>Hilfe</legend><label><input type="checkbox" name="hints" ${settings.hints ? 'checked' : ''}> Zeichen wie Anziehen und Verwerfen am Tisch anzeigen</label></fieldset>
    <button class="wide primary" value="ok">Übernehmen</button></form>`;
}

export const helpDialog = `<form method="dialog"><h2>Regeln in Kürze</h2>
  <p>Du spielst mit Vreni gegen Köbi und Ruedi. Die Vorhand sagt an oder schiebt zum Partner, spielt aber immer die erste Karte aus.</p>
  <h3>Rangfolge</h3><p>Trumpf: Under (Puur), Neun (Nell), Ass, König, Ober, Banner, Acht, Sieben, Sechs. Sonst sticht das Ass, bei Uneufe die Sechs. Im Slalom wechselt die Richtung nach jedem Stich.</p>
  <h3>Farbe angeben</h3><p>Du gibst die ausgespielte Farbe an oder stichst mit Trumpf. Untertrumpfen ist verboten, solange du noch andere Karten hast. Den Puur musst du nicht geben, wenn er dein einziger Trumpf ist.</p>
  <h3>Anziehen</h3><p>Du hast in einer Farbe den König und kleine Karten, aber das Ass fehlt? Spiel die tiefste davon aus. So fällt das Ass, und Vreni weiss, dass du dort stark bist, und bringt die Farbe zurück. Mit König und Ober spielst du den König. Bei Uneufe ist alles gespiegelt.</p>
  <p>Vreni macht es genauso. Achte auf den Hinweis «angezogen» neben dem Namen.</p>
  <h3>Verwerfen</h3><p>Wer nicht angeben kann, wirft zuerst seine schwächste Farbe ab.</p>
  <h3>Weitere Zeichen</h3><ul>
  <li><b>Nell vor Puur:</b> Wer mit dem Nell eröffnet, hat auch den Puur. Du kannst also schmieren.</li>
  <li><b>Nachschmeissen:</b> Sagt die Vorhand selbst Obenabe an und spielt ein Ass, gibt der Partner im ersten Stich den König derselben Farbe. Bei Uneufe gibt er die Sieben auf die Sechs.</li>
  <li><b>Hoch-tief:</b> Mit genau zwei Trümpfen gibt der Partner des Ansagers zuerst den höheren, mit mehr den tiefsten. Nell und Puur sind ausgenommen.</li>
  <li><b>Slalom:</b> Die erste verworfene Karte zeigt die Richtung: über dem Banner oben, darunter unten.</li></ul>
  <h3>Weisen</h3><p>Hast du einen Weis, steht er auf der Tafel. Links über deinen Karten sagst du ihn an. Nimm das Häkchen weg, bevor du die erste Karte spielst, wenn du ihn verschweigen willst.</p>
  <p class="credit">Kartenbilder: zugeschnitten und farblich angepasst aus <a href="https://commons.wikimedia.org/wiki/File:Spielkarten_(1).jpg" target="_blank" rel="noopener noreferrer">«Spielkarten (1)»</a> von Beat Ruest, <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.de" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>.</p>
  <p class="credit">Kartengeräusche: <a href="https://kenney.nl/assets/casino-audio" target="_blank" rel="noopener noreferrer">«Casino Audio»</a> von Kenney, CC0.</p>
  <p class="credit">Die Stimmen sind computererzeugt, mit Supertonic 3 von Supertone.</p>
  <button class="wide primary" value="ok" autofocus>Weiterspielen</button></form>`;

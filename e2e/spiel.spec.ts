import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const fast = (page: Page, extra = {}) => page.addInitScript((s) => {
  if (!localStorage.getItem('jass.einstellungen.v1')) localStorage.setItem('jass.einstellungen.v1', JSON.stringify(s));
}, { preset: 'einfach', speed: 'schnell', hints: true, ...extra });

/** Spielt bis zur Abrechnung und nimmt immer die erste erlaubte Karte. */
async function playHand(page: Page) {
  const ready = page.locator('.chooser button[data-contract], .card.legal, .summary');
  for (;;) {
    await ready.first().waitFor();
    if (await page.locator('.summary').count()) return;
    // Zwischen Abfrage und Klick zeichnet das Spiel neu; ein verpasster Klick wird wiederholt.
    await page.locator('.chooser button[data-contract="6"], .card.legal').first().click({ timeout: 1000 }).catch(() => {});
  }
}

/** Verteilt neu, bis du selbst die Vorhand hast und ansagen darfst. */
async function untilMyCall(page: Page) {
  for (let i = 0; i < 60; i++) {
    if (await page.locator('.chooser').count()) return;
    await page.evaluate(() => localStorage.removeItem('jass.partie.v1'));
    await page.reload();
  }
  throw new Error('nie Vorhand');
}

test('ein ganzes Spiel lässt sich ohne Fehler durchspielen', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await fast(page);
  await page.goto('/');
  await expect(page.locator('.card')).toHaveCount(9);
  await playHand(page);
  await expect(page.locator('.card')).toHaveCount(0);
  await page.getByRole('button', { name: 'Nächstes Spiel' }).click();
  await expect(page.locator('.card')).toHaveCount(9);
  expect(errors).toEqual([]);
});

test('der Spielstand übersteht das Neuladen', async ({ page }) => {
  await fast(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Regeln' }).click();
  const cards = () => page.locator('.card').evaluateAll((list) => list.map((c) => c.getAttribute('data-card')));
  const before = await cards();
  await page.reload();
  expect(await cards()).toEqual(before);
});

test('ein defekter Spielstand startet eine neue Partie', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('jass.partie.v1', '{"phase":"play","hands":[[1,1]]}'));
  await page.goto('/');
  await expect(page.locator('.card')).toHaveCount(9);
});

test('Einstellungen gelten ab der nächsten Partie', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Ziel 3000')).toBeVisible();
  await page.getByRole('button', { name: 'Einstellungen' }).click();
  await page.getByLabel(/Alles einfach/).check();
  await page.getByRole('button', { name: 'Übernehmen' }).click();
  await page.getByRole('button', { name: 'Neue Partie' }).click();
  await page.locator('dialog button[value="restart"]').click();
  await expect(page.getByText('Ziel 1000')).toBeVisible();
});

test('Schieben gibt die Ansage dem Partner, du spielst trotzdem aus', async ({ page }) => {
  await fast(page);
  await page.goto('/');
  await untilMyCall(page);
  await page.getByRole('button', { name: 'Schieben' }).click();
  await expect(page.locator('.card.legal')).toHaveCount(9);
  await expect(page.locator('.seat.oben')).toContainText('hat angesagt');
});

/** Partie mit festem Blatt: Du hast alle Eicheln, spielst aus, Eichel ist Trumpf. */
const fixedGame = (rules = {}) => ({
  rules: { matchBonus: 100, lastTrickBonus: 5, lowestQuartet: 0, multipliers: [1, 1, 2, 2, 3, 4, 4, 4], target: 3000, ...rules },
  phase: 'play', hands: [0, 1, 2, 3].map((p) => Array.from({ length: 9 }, (_, i) => p * 9 + i)),
  forehand: 0, pushed: false, contract: 0, declarer: 0, turn: 0, trick: [], tricks: [], shownWeis: [], stoeckBy: null,
  hand: [0, 1].map(() => ({ stich: 0, weis: 0, stoeck: 0, match: 0 })), totals: [0, 0], winner: null,
});
const withGame = (page: Page, state: object) => page.addInitScript((s) => {
  if (!localStorage.getItem('jass.partie.v1')) localStorage.setItem('jass.partie.v1', JSON.stringify(s));
}, state);

test('Weis verschweigen, auch in einer Partie aus der ersten Version', async ({ page }) => {
  await fast(page);
  await withGame(page, fixedGame());
  await page.goto('/');
  await page.getByLabel('Weis ansagen (300)').uncheck();
  await page.locator('.card.legal').first().click();
  await expect(page.locator('.slate')).toContainText('Köbi: Neunblatt Rosen');
  await expect(page.locator('.slate')).not.toContainText('Du: Neunblatt');
});

test('Bedanken von Hand: Punkte verdeckt, zu früh bedankt verliert', async ({ page }) => {
  await fast(page);
  await withGame(page, fixedGame({ manualThanks: true }));
  await page.goto('/');
  await page.locator('.card.legal').first().click();
  await expect(page.locator('.slate')).toContainText('Du: Neunblatt');
  await expect(page.locator('[data-total="0"]')).toHaveText('0');
  await page.getByRole('button', { name: 'Bedanken' }).click();
  await expect(page.locator('.summary')).toContainText('Zu früh bedankt');
});

test('Stöck werden gross angezeigt und zählen', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('jass.einstellungen.v1', '{"speed":"langsam"}'));
  const state = fixedGame({ multipliers: [2, 1, 2, 2, 3, 4, 4, 4] });
  // Der König ist schon gespielt, der Ober noch auf der Hand.
  state.hands[0] = [0, 1, 2, 3, 4, 5, 6, 8];
  state.hands[1] = [10, 11, 12, 13, 14, 15, 16, 17];
  state.hands[2] = state.hands[2].slice(1);
  state.hands[3] = state.hands[3].slice(1);
  const plays = [7, 9, 18, 27].map((card, player) => ({ player, card }));
  await withGame(page, { ...state, tricks: [{ plays, winner: 0, points: 4 }] });
  await page.goto('/');
  await expect(page.locator('.stoeck')).toContainText('Du hast König und Ober');
  await page.getByRole('button', { name: 'Eichel Ober' }).click();
  await expect(page.locator('.call')).toHaveText('Du hast Stöck! +40');
  await expect(page.locator('.stoeck')).toContainText('Du: +40');
  await expect(page.locator('[data-total="0"]')).toHaveText('40');
});

test('nur Schieber: keine Slalom-Ansage', async ({ page }) => {
  await fast(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Neue Partie' }).click();
  await page.getByLabel(/Nur Schieber/).check();
  await page.locator('dialog button[value="restart"]').click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('jass.einstellungen.v1'))).toContain('"slalom":false');
  await untilMyCall(page);
  await expect(page.locator('[data-contract]')).toHaveCount(6);
  await expect(page.locator('.chooser')).not.toContainText('Slalom');
  await expect(page.locator('.chooser')).toContainText('Uneufe');
});

test('Nell vor Puur wird am Tisch angezeigt', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('jass.einstellungen.v1', '{"speed":"langsam"}'));
  await withGame(page, fixedGame());
  await page.goto('/');
  await page.getByRole('button', { name: 'Eichel Neun' }).click();
  await expect(page.locator('.seat.unten')).toContainText('zeigt den Puur');
});

test('jede der 36 Karten hat ein eigenes, ladbares Bild', async ({ page }) => {
  await page.goto('/');
  const images = await page.evaluate(async () => Promise.all(Array.from({ length: 36 }, async (_, c) => {
    const probe = document.body.appendChild(Object.assign(document.createElement('span'), { className: `face k${c}` }));
    const url = getComputedStyle(probe).backgroundImage.slice(5, -2);
    const image = Object.assign(new Image(), { src: url });
    await image.decode();
    return { url, width: image.naturalWidth };
  })));
  expect(new Set(images.map((i) => i.url)).size).toBe(36);
  expect(images.every((i) => i.width === 400)).toBe(true);
});

test('Töne und Ansagen: gespielt, gesprochen und stumm schaltbar', async ({ page }) => {
  await fast(page);
  await withGame(page, fixedGame());
  // Kartengeräusche dauern rund 0,3 Sekunden, Ansagen mindestens 0,4.
  await page.addInitScript(() => {
    const log: string[] = [];
    Object.assign(window, { log });
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) { log.push(this.buffer!.duration > 0.4 ? 'ansage' : 'ton'); return start.apply(this, args); };
  });
  const log = () => page.evaluate(() => (window as unknown as { log: string[] }).log);
  await page.goto('/');
  await page.locator('.card.legal').last().click();
  await expect.poll(log).toContain('ansage');
  expect(await log()).toContain('ton');
  await page.getByRole('button', { name: 'Ton aus' }).click();
  const before = (await log()).length;
  await page.locator('.card.legal').last().click();
  await expect(page.locator('.card')).toHaveCount(7);
  expect((await log()).length).toBe(before);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Ton ein' })).toBeVisible();
});

test('der Stich fliegt auf den Stapel des Gewinners', async ({ page }) => {
  await fast(page, { speed: 'normal' });
  await withGame(page, fixedGame());
  await page.goto('/');
  await page.locator('.card.legal').last().click();
  await expect(page.locator('.played.wins')).toHaveCount(1);
  await page.locator('.table').click({ position: { x: 5, y: 5 } });
  await expect(page.locator('.flying')).toHaveCount(4);
  await expect(page.locator('.flying')).toHaveCount(0);
  await expect(page.locator('.pile i')).toHaveCount(1);
  await expect(page.getByRole('img', { name: 'Du: 1 Stich' })).toBeVisible();
});

test('mit der Tastatur spielbar', async ({ page }) => {
  await fast(page);
  await page.goto('/');
  await untilMyCall(page);
  await page.locator('[data-contract="4"]').press('Enter');
  await page.locator('.card.legal').first().press('Enter');
  await expect(page.locator('.card')).toHaveCount(8);
  await expect(page.locator('.hand .card:focus')).toHaveCount(1);
});

for (const size of [{ width: 1920, height: 1080 }, { width: 1280, height: 720 }, { width: 1024, height: 640 }]) {
  test(`alles passt auf ${size.width}×${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await fast(page);
    await page.goto('/');
    await untilMyCall(page);
    for (const box of await page.locator('.card, .chooser button').evaluateAll((all) => all.map((e) => e.getBoundingClientRect().toJSON()))) {
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(size.width);
      expect(box.bottom).toBeLessThanOrEqual(size.height);
    }
  });
}

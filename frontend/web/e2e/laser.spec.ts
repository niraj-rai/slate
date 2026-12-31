import { test, expect, reloadApp } from './fixtures';
import type { Browser, Page } from '@playwright/test';

/**
 * The laser pointer's colour and how long its strokes stay: chosen beside the tool or in the
 * presentation bar, remembered, and shown to the others in a live session.
 */

test.beforeEach(() => {
  test.skip(test.info().project.name !== 'desktop', 'the laser options are tested at desktop size');
});

const trail = (page: Page, owner = 'self') => page.locator(`svg.overlay [data-testid="laser-trail"][data-owner="${owner}"]`);
const panel = (page: Page) => page.getByTestId('laser-panel');

async function stroke(page: Page, x = 600, y = 400) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y + 20, { steps: 4 });
  await page.mouse.move(x + 140, y + 60, { steps: 4 });
  await page.mouse.up();
}

test('keeps the quick red trail by default', async ({ app }) => {
  await app.keyboard.press('k');
  await expect(panel(app)).toBeVisible();
  await expect(panel(app).getByRole('button', { name: 'Red', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(panel(app).getByRole('button', { name: 'Brief', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await stroke(app);
  // it may already be fading, but it was drawn red and is gone within a second
  await expect(trail(app)).toHaveAttribute('data-color', '#ff3b30');
  await expect(trail(app)).toHaveCount(0, { timeout: 1500 });
});

test('a colour and "until cleared" are remembered, and Escape clears the strokes', async ({ app }) => {
  await app.keyboard.press('k');
  await panel(app).getByRole('button', { name: 'Blue', exact: true }).click();
  await panel(app).getByRole('button', { name: 'Until cleared', exact: true }).click();
  await stroke(app);
  await stroke(app, 500, 550);
  await expect(trail(app)).toHaveAttribute('data-color', '#3b82f6');
  await expect(trail(app).locator('polyline')).toHaveCount(2);
  await app.waitForTimeout(1500);
  await expect(trail(app).locator('polyline')).toHaveCount(2);

  // Escape clears them and keeps the laser in hand
  await app.keyboard.press('Escape');
  await expect(trail(app)).toHaveCount(0);
  await expect(panel(app)).toBeVisible();

  // remembered after a reload (prefs save shortly after the change)
  await app.waitForTimeout(500);
  await reloadApp(app);
  await app.keyboard.press('k');
  await expect(panel(app).getByRole('button', { name: 'Blue', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(panel(app).getByRole('button', { name: 'Until cleared', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('a timed hold keeps the stroke, then fades it', async ({ app }) => {
  await app.keyboard.press('k');
  await panel(app).getByRole('button', { name: '2 s', exact: true }).click();
  await stroke(app);
  await app.waitForTimeout(1200);
  await expect(trail(app).locator('polyline')).toHaveCount(1);
  await expect(trail(app)).toHaveCount(0, { timeout: 2500 });
});

test('the options are in the presentation bar too, and Escape clears before it exits', async ({ app }) => {
  // something to present
  await app.keyboard.press('r');
  await app.mouse.move(500, 300);
  await app.mouse.down();
  await app.mouse.move(800, 500, { steps: 4 });
  await app.mouse.up();
  await app.keyboard.press('Alt+Shift+P');
  const bar = app.locator('.present-bar');
  await expect(bar).toBeVisible();

  await bar.getByTestId('present-laser').click();
  await panel(app).getByRole('button', { name: 'Green', exact: true }).click();
  await panel(app).getByRole('button', { name: '10 s', exact: true }).click();
  await bar.getByTestId('present-laser').click();
  await expect(panel(app)).toHaveCount(0);

  await stroke(app, 500, 350);
  await expect(trail(app)).toHaveAttribute('data-color', '#16a34a');
  await app.waitForTimeout(1200);
  await expect(trail(app).locator('polyline')).toHaveCount(1);

  await app.keyboard.press('Escape');
  await expect(trail(app)).toHaveCount(0);
  await expect(bar).toBeVisible();
  await app.keyboard.press('Escape');
  await expect(bar).toHaveCount(0);
});

/* ---------- live sessions ---------- */

async function person(browser: Browser, name: string, color: string, url = '/') {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await page.addInitScript(
    ({ name, color }) => {
      if (sessionStorage.getItem('e2e-seeded')) return;
      localStorage.clear();
      localStorage.setItem('slate:profile', JSON.stringify({ name, role: 'engineer', useCases: [], avatarColor: color, defaultCanvasThemeId: 'classic', createdAt: 0, updatedAt: 0 }));
      localStorage.setItem('slate:tour-done', '1');
      sessionStorage.setItem('e2e-seeded', '1');
    },
    { name, color },
  );
  await page.goto(url);
  await expect(page.locator('.board-title input')).toBeVisible();
  return { context, page };
}

test('in a live session the others see the presenter’s colour and duration', async ({ browser }) => {
  test.setTimeout(90_000);
  const ana = await person(browser, 'Ana', '#c2255c');
  await ana.page.getByRole('button', { name: 'Share', exact: true }).click();
  await ana.page.getByRole('button', { name: 'Start live session', exact: true }).click();
  const input = ana.page.getByRole('textbox', { name: 'Edit link' });
  await expect(input).toHaveValue(/#room=/, { timeout: 20_000 });
  const link = await input.inputValue();
  await ana.page.keyboard.press('Escape');

  const ben = await person(browser, 'Ben', '#2d7fbf', link);
  await expect(ana.page.locator('.live-people .avatar')).toHaveCount(1, { timeout: 20_000 });
  await expect(ben.page.locator('.live-people .avatar')).toHaveCount(1);

  await ana.page.keyboard.press('k');
  await panel(ana.page).getByRole('button', { name: 'Magenta', exact: true }).click();
  await panel(ana.page).getByRole('button', { name: 'Until cleared', exact: true }).click();
  await stroke(ana.page);

  // Ben sees Ana's stroke in her colour, and it stays
  const theirs = ben.page.locator('svg.overlay [data-testid="laser-trail"]:not([data-owner="self"])');
  await expect(theirs).toHaveAttribute('data-color', '#d946ef');
  await expect(theirs.locator('polyline')).toHaveCount(1);
  await ben.page.waitForTimeout(1500);
  await expect(theirs.locator('polyline')).toHaveCount(1);

  // Ana clears hers: it goes for Ben too
  await ana.page.keyboard.press('Escape');
  await expect(theirs.locator('polyline')).toHaveCount(0);

  // the same while both are presenting
  await ana.page.keyboard.press('r');
  await ana.page.mouse.move(400, 300);
  await ana.page.mouse.down();
  await ana.page.mouse.move(800, 550, { steps: 4 });
  await ana.page.mouse.up();
  await expect(ben.page.locator('svg.scene [data-id]')).toHaveCount(1);
  await ana.page.keyboard.press('Alt+Shift+P');
  await ben.page.keyboard.press('Alt+Shift+P');
  await expect(ben.page.locator('.present-bar')).toBeVisible();
  await stroke(ana.page, 500, 400);
  await expect(theirs).toHaveAttribute('data-color', '#d946ef');
  await expect(theirs.locator('polyline')).toHaveCount(1);

  await ana.context.close();
  await ben.context.close();
});

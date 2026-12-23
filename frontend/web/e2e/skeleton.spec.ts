import type { Locator, Page } from '@playwright/test';
import { test, expect, drawRectangle, menuRow, openMenu } from './fixtures';

/**
 * Loading states: each loader is slowed down on the network so its skeleton shows, then the test
 * checks the skeleton is replaced by the real thing in the same box (no layout shift).
 */

const SHOTS = process.env.SHOTS; // folder for screenshots while developing
const shot = async (page: Page, name: string) => SHOTS && (await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${name}.png` }));

/** Holds back every request matching `url` by `ms` (the dev server serves each module separately). */
async function slow(page: Page, url: RegExp, ms: number) {
  await page.route(url, async (route) => {
    await new Promise((r) => setTimeout(r, ms));
    await route.continue().catch(() => {}); // the page may have moved on
  });
}

/** Icon data: lucide + simple-icons, the cloud sets and the Iconify collections. */
const ICON_DATA = /\/deps\/(lucide\.js|simple-icons\.js|@likec4_icons_)|@iconify-json\//;

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  expect(b).not.toBeNull();
  return b!;
};
/** Same position and size, give or take a pixel of rounding. */
function expectSameBox(a: { x: number; y: number; width: number; height: number }, b: typeof a) {
  for (const k of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(a[k] - b[k]), `${k}: ${a[k]} → ${b[k]}`).toBeLessThanOrEqual(1);
}
async function openLibrary(page: Page) {
  const button = page.locator('[data-tour="library"]');
  if (await button.isVisible()) return button.click();
  // phones keep it in the toolbar's overflow menu
  await page.locator('.toolbar-more > button').click();
  await page.locator('.toolbar-more-menu .menu-item', { hasText: 'Icons & library' }).click();
}
const announcer = (page: Page) => page.locator('#a11y-announcer');

test.describe('skeleton loading states', () => {
  test('skeletons wait 150ms before they show, and the shimmer stops for reduced motion', async ({ app }) => {
    await slow(app, /\/src\/i18n\/locales\/fr\.ts/, 1500);
    await openMenu(app);
    await app.getByTestId('language-select').selectOption('fr');
    const sk = app.locator('.menu-language-field > .skeleton');
    await expect(sk).toBeAttached();
    const style = await sk.evaluate((el) => {
      const s = getComputedStyle(el);
      return { delay: s.animationDelay, hidden: el.getAttribute('aria-hidden') };
    });
    expect(style.delay).toBe('0.15s');
    expect(style.hidden).toBe('true');

    await app.emulateMedia({ reducedMotion: 'reduce' });
    expect(await sk.evaluate((el) => getComputedStyle(el, '::after').animationName)).toBe('none');
  });

  test('the code editor shows a skeleton in its own box while it downloads', async ({ app }) => {
    // held back long enough for the checks below on a slow runner: the skeleton goes once it's in
    await slow(app, /\/src\/ui\/code\/CodeEditor\.tsx/, 5000);
    await app.keyboard.press('ControlOrMeta+k');
    const skeleton = app.locator('.code-panel .code-editor.code-skeleton');
    await expect(skeleton).toBeVisible();
    // measured first, while it's surely there
    const before = await box(skeleton);
    await expect(skeleton).toHaveAttribute('aria-busy', 'true');
    await expect(skeleton.locator('.skeleton').first()).toHaveCSS('opacity', '1');
    await expect(announcer(app)).toHaveText(/Loading the code editor/);
    await shot(app, 'code-editor');

    const editor = app.locator('.code-panel .code-editor');
    await expect(app.locator('.code-panel .cm-content')).toBeVisible({ timeout: 15_000 });
    await expect(skeleton).toHaveCount(0);
    expectSameBox(before, await box(editor));
  });

  test('the icon library holds each icon’s place while the sets load', async ({ app }) => {
    await slow(app, ICON_DATA, 2000);
    await openLibrary(app);
    const panel = app.locator('.library-panel');
    const region = panel.locator('.panel-scroll');
    await expect(region).toHaveAttribute('aria-busy', 'true');
    const cells = region.locator('.icon-grid').first().locator('.icon-cell');
    await expect(cells.first()).toHaveClass(/skeleton/);
    await expect(cells.first()).toHaveCSS('opacity', '1');
    await expect(announcer(app)).toHaveText(/Loading icons/);
    await shot(app, 'icons');
    const firstCell = await box(cells.first());
    const hint = region.locator('p.hint').last();
    const hintBefore = await box(hint);

    // all sets in: real buttons in the same cells, nothing below has moved
    await expect(region).not.toHaveAttribute('aria-busy', 'true', { timeout: 20_000 });
    await expect(region.locator('.skeleton')).toHaveCount(0);
    await expect(cells.first()).toHaveJSProperty('tagName', 'BUTTON');
    expectSameBox(firstCell, await box(cells.first()));
    expectSameBox(hintBefore, await box(hint));
  });

  test('template previews show skeletons until they are drawn', async ({ app }) => {
    // code templates wait for the icon sets before they can be laid out
    await slow(app, ICON_DATA, 2000);
    await openMenu(app);
    await menuRow(app, 'Templates').click();
    const grid = app.locator('.templates .tpl-grid');
    const preview = grid.locator('.tpl-card').first().locator('.tpl-preview');
    await expect(grid).toHaveAttribute('aria-busy', 'true');
    await expect(preview.locator('.skeleton').first()).toHaveCSS('opacity', '1');
    await expect(announcer(app)).toHaveText(/Loading template previews/);
    await shot(app, 'templates');
    const before = await box(grid.locator('.tpl-card').first());

    await expect(preview.locator(':scope > svg')).toBeVisible({ timeout: 20_000 });
    await expect(preview.locator('.skeleton')).toHaveCount(0);
    expectSameBox(before, await box(grid.locator('.tpl-card').first()));
  });

  test('the export preview shows a skeleton until the picture is ready', async ({ app }) => {
    await drawRectangle(app);
    // the export embeds the hand-drawn font, fetched the first time
    await slow(app, /kalam-latin-400-normal.*\.woff2/, 1500);
    await openMenu(app);
    await menuRow(app, 'Export image').click();
    const preview = app.locator('.export-preview');
    await expect(preview).toHaveAttribute('aria-busy', 'true');
    await expect(preview.locator('.skeleton')).toHaveCSS('opacity', '1');
    await expect(announcer(app)).toHaveText(/Loading the export preview/);
    await shot(app, 'export');
    const before = await box(preview);
    const buttons = await box(app.locator('.modal .row').last());

    await expect(preview.locator('img')).toBeVisible({ timeout: 15_000 });
    await expect(preview).not.toHaveAttribute('aria-busy', 'true');
    await expect(preview.locator('.skeleton')).toHaveCount(0);
    expectSameBox(before, await box(preview));
    expectSameBox(buttons, await box(app.locator('.modal .row').last()));
  });

  test('a language switch shimmers over the picker until the language arrives', async ({ app }) => {
    await slow(app, /\/src\/i18n\/locales\/de\.ts/, 1500);
    await openMenu(app);
    const field = app.locator('.menu-language-field');
    const before = await box(field);
    await app.getByTestId('language-select').selectOption('de');
    await expect(field).toHaveAttribute('aria-busy', 'true');
    await expect(field.locator('.skeleton')).toHaveCSS('opacity', '1');
    await expect(announcer(app)).toHaveText(/Loading the language/);
    await shot(app, 'language');

    await expect(app.locator('html')).toHaveAttribute('lang', 'de', { timeout: 15_000 });
    await expect(field).not.toHaveAttribute('aria-busy', 'true');
    await expect(field.locator('.skeleton')).toHaveCount(0);
    expectSameBox(before, await box(field));
  });

  test('fast loads never show a skeleton or say anything', async ({ app }) => {
    await openMenu(app);
    const select = app.getByTestId('language-select');
    // the first switch downloads Spanish; switching back to it later is instant
    await select.selectOption('es');
    await expect(app.locator('html')).toHaveAttribute('lang', 'es');
    await select.selectOption('en');
    await expect(app.locator('html')).toHaveAttribute('lang', 'en');
    await announcer(app).evaluate((el) => (el.textContent = ''));
    await select.selectOption('es');
    await expect(app.locator('html')).toHaveAttribute('lang', 'es');
    await app.waitForTimeout(400);
    await expect(announcer(app)).toHaveText('');
    await expect(app.locator('.menu-language-field .skeleton')).toHaveCount(0);
  });

  test('joining a live session holds an avatar’s place until the catch-up arrives', async ({ app, browser }) => {
    test.skip(test.info().project.name !== 'desktop', 'live sessions are tested once, at desktop size');
    test.setTimeout(90_000);
    // Ana starts a session (the share dialog's button), Ben opens the link in his own browser
    await app.getByRole('button', { name: 'Share', exact: true }).click();
    await app.getByRole('button', { name: 'Start live session' }).click();
    const input = app.getByRole('textbox', { name: 'Edit link' });
    await expect(input).toHaveValue(/#room=/, { timeout: 20_000 });
    const link = await input.inputValue();
    await app.keyboard.press('Escape');

    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const ben = await context.newPage();
    await ben.addInitScript(() => {
      localStorage.setItem('slate:profile', JSON.stringify({ name: 'Ben', role: 'engineer', useCases: [], avatarColor: '#2d7fbf', defaultCanvasThemeId: 'classic', createdAt: 0, updatedAt: 0 }));
      localStorage.setItem('slate:tour-done', '1');
    });
    // he pastes the link into his open tab (a link opened fresh joins behind the start-up screen);
    // the session code loads as he joins: hold it back so the joining state shows
    await ben.goto('/');
    await expect(ben.locator('.toolbar')).toBeVisible();
    await slow(ben, /\/src\/collab\/session\.ts/, 2500);
    await ben.evaluate((hash) => (location.hash = hash), new URL(link).hash);
    const loading = ben.locator('.live-people .live-people-loading');
    await expect(loading).toBeVisible({ timeout: 20_000 });
    await expect(loading).toHaveAttribute('aria-busy', 'true');
    await expect(loading.locator('.skeleton')).toHaveCSS('opacity', '1');
    await expect(ben.locator('#a11y-announcer')).toHaveText(/Joining the live session/);
    await shot(ben, 'live-join');
    const before = await box(loading.locator('.skeleton'));

    // Ana's avatar takes its place
    const avatar = ben.locator('.live-people .avatar');
    await expect(avatar).toHaveCount(1, { timeout: 30_000 });
    await expect(loading).toHaveCount(0);
    const after = await box(avatar);
    expect(Math.abs(after.x + after.width / 2 - (before.x + before.width / 2))).toBeLessThanOrEqual(2);
    expect(Math.abs(after.width - before.width)).toBeLessThanOrEqual(4);
    await context.close();
  });
});

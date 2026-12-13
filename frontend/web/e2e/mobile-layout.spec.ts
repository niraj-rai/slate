import { test, expect, drawRectangle } from './fixtures';
import type { Locator, Page } from '@playwright/test';

/**
 * Phones and tablets: the bars keep clear of the device's safe areas (notch, rounded corners, home
 * indicator) with a margin, every menu and popover stays inside the screen, and what a finger
 * presses is big enough. Runs in the touch projects only.
 */

const STORE = '/src/store/store.ts';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Store = { useStore: { getState(): any } };
const setState = (app: Page, patch: Record<string, unknown>) =>
  app.evaluate(async ([path, patch]) => ((await import(/* @vite-ignore */ path)) as Store).useStore.getState().set(patch), [STORE, patch] as const);
const setTool = (app: Page, tool: string) =>
  app.evaluate(async ([path, tool]) => ((await import(/* @vite-ignore */ path)) as Store).useStore.getState().setTool(tool), [STORE, tool] as const);

interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}
const NONE: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
/** An iPhone with a notch and a home indicator, upright and on its side. */
const IPHONE_PORTRAIT: Insets = { top: 47, right: 0, bottom: 34, left: 0 };
const IPHONE_LANDSCAPE: Insets = { top: 0, right: 47, bottom: 21, left: 47 };

/** The least gap between a bar and the edge of the safe area. */
const MARGIN = 8;

test.skip(({ isMobile }) => !isMobile, 'phones and tablets only');

/**
 * Stands in for the device's safe-area insets. Chromium has none to emulate, so this sets the
 * --safe-* properties that index.css reads env(safe-area-inset-*) into; everything placed against
 * an edge goes through them.
 */
async function useScreen(app: Page, width: number, height: number, insets: Insets = NONE) {
  await app.evaluate((i) => {
    const root = document.documentElement.style;
    root.setProperty('--safe-top', `${i.top}px`);
    root.setProperty('--safe-right', `${i.right}px`);
    root.setProperty('--safe-bottom', `${i.bottom}px`);
    root.setProperty('--safe-left', `${i.left}px`);
  }, insets);
  await app.setViewportSize({ width, height });
  // the tool bar lays itself out after the resize
  await app.waitForTimeout(150);
}

async function useArabic(app: Page) {
  await app.evaluate(() => localStorage.setItem('slate:language', 'ar'));
  await app.reload();
  await expect(app.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(app.locator('.toolbar')).toBeVisible();
}

/** The element lies inside the screen, clear of the safe areas by at least `margin`. */
async function expectInside(app: Page, el: Locator, what: string, insets: Insets = NONE, margin = 0) {
  await expect(el, `${what} is shown`).toBeVisible();
  // a popover may still be settling into place (it is nudged on the next frame)
  await app.waitForTimeout(50);
  const box = (await el.boundingBox())!;
  const vp = app.viewportSize()!;
  const at = `${what} at x ${Math.round(box.x)}–${Math.round(box.x + box.width)}, y ${Math.round(box.y)}–${Math.round(box.y + box.height)} on ${vp.width}×${vp.height}`;
  expect(box.x, `${at}: start`).toBeGreaterThanOrEqual(insets.left + margin - 0.5);
  expect(box.y, `${at}: top`).toBeGreaterThanOrEqual(insets.top + margin - 0.5);
  expect(box.x + box.width, `${at}: end`).toBeLessThanOrEqual(vp.width - insets.right - margin + 0.5);
  expect(box.y + box.height, `${at}: bottom`).toBeLessThanOrEqual(vp.height - insets.bottom - margin + 0.5);
}

/** Two elements don't overlap. */
async function expectApart(a: Locator, b: Locator, what: string) {
  const [p, q] = [(await a.boundingBox())!, (await b.boundingBox())!];
  const overlap = p.x < q.x + q.width && q.x < p.x + p.width && p.y < q.y + q.height && q.y < p.y + p.height;
  expect(overlap, what).toBe(false);
}

const BARS = ['.top-left', '.top-right', '.toolbar', '.bottom-left'];

test.describe('bars and safe areas', () => {
  test('keep a margin from every screen edge on a phone without insets', async ({ app }) => {
    await useScreen(app, 375, 812);
    for (const bar of BARS) await expectInside(app, app.locator(bar), bar, NONE, 12);
  });

  test('stay above the home indicator and below the notch, upright', async ({ app }) => {
    await useScreen(app, 375, 812, IPHONE_PORTRAIT);
    for (const bar of BARS) await expectInside(app, app.locator(bar), bar, IPHONE_PORTRAIT, MARGIN);
    // the zoom bar sits a clear margin above the home indicator, not flush with the edge
    const zoom = (await app.locator('.bottom-left').boundingBox())!;
    expect(812 - (zoom.y + zoom.height)).toBeGreaterThanOrEqual(34 + MARGIN);
    await expectApart(app.locator('.toolbar'), app.locator('.bottom-left'), 'the tool bar and the zoom bar');
  });

  test('stay clear of the notch and the rounded corners on its side', async ({ app }) => {
    await useScreen(app, 812, 375, IPHONE_LANDSCAPE);
    for (const bar of BARS) await expectInside(app, app.locator(bar), bar, IPHONE_LANDSCAPE, MARGIN);
    // too short for bars at top and bottom: the tool bar joins the top bar, the board keeps its height
    const tools = (await app.locator('.toolbar').boundingBox())!;
    expect(tools.y).toBeLessThan(375 / 3);
    await expectApart(app.locator('.toolbar'), app.locator('.top-left'), 'the tool bar and the menu button');
    await expectApart(app.locator('.toolbar'), app.locator('.top-right'), 'the tool bar and the top-right buttons');
  });

  test('fit a 320 px phone in a right-to-left language', async ({ app }) => {
    await useArabic(app);
    await useScreen(app, 320, 568, IPHONE_PORTRAIT);
    for (const bar of BARS) await expectInside(app, app.locator(bar), bar, IPHONE_PORTRAIT, MARGIN);
    await expectApart(app.locator('.toolbar'), app.locator('.bottom-left'), 'the tool bar and the zoom bar');
    // mirrored: the menu button is at the right, the zoom bar starts at the right
    const menu = (await app.locator('.top-left').boundingBox())!;
    expect(menu.x).toBeGreaterThan(320 / 2);
    const zoom = (await app.locator('.bottom-left').boundingBox())!;
    expect(320 - (zoom.x + zoom.width)).toBeLessThan(40);
  });

  test('a wrapped zoom bar pushes the tool bar up rather than under it', async ({ app }) => {
    await useScreen(app, 320, 568);
    // animated connectors bring two more buttons to the zoom bar
    await app.evaluate(() => document.querySelector<HTMLElement>('.bottom-left')!.insertAdjacentHTML('beforeend', '<div class="island group test-extra" style="width:160px;height:52px"></div>'));
    await app.waitForTimeout(100);
    await expectApart(app.locator('.toolbar'), app.locator('.bottom-left'), 'the tool bar and a two-row zoom bar');
    await expectInside(app, app.locator('.bottom-left'), 'the zoom bar', NONE, 12);
  });
});

/** Opens each menu and popover in turn and checks it is inside the screen. */
async function checkEveryMenu(app: Page, insets: Insets) {
  const vp = app.viewportSize()!;
  const inside = (sel: string, what: string) => expectInside(app, app.locator(sel).first(), what, insets, MARGIN);
  const tapAway = () => app.mouse.click(vp.width / 2, vp.height / 2);

  // main menu, and a group drilled into (View holds the shape recognition switch)
  await app.locator('.main-menu > button').click();
  await inside('.main-dropdown', 'the main menu');
  await app.locator('.main-dropdown .menu-item.has-sub').nth(3).click();
  await inside('.main-dropdown', 'a main-menu group');
  const recognition = app.locator('.main-dropdown .menu-item').filter({ hasText: /shape recognition|التعرّف|التعرف/i }).first();
  if (await recognition.count()) {
    await recognition.scrollIntoViewIfNeeded();
    await inside('.main-dropdown', 'the View group, scrolled to shape recognition');
    const box = (await recognition.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(vp.height - insets.bottom);
  }
  await app.locator('.main-menu > button').click();
  await expect(app.locator('.main-dropdown')).toHaveCount(0);

  // help menu (on the smallest phones help is in the main menu instead)
  if (await app.locator('.help-btn').isVisible()) {
    await app.locator('.help-btn').click();
    await inside('.help-menu .dropdown', 'the help menu');
    await app.locator('.help-btn').click();
  }

  // profile menu
  await app.locator('.profile-btn').click();
  await inside('.profile-dropdown', 'the profile menu');
  await app.locator('.profile-btn').click();

  // more tools
  const more = app.locator('.toolbar [aria-expanded]').first();
  if (await more.isVisible()) {
    await more.click();
    await inside('.toolbar-more-menu', 'the more-tools menu');
    await more.click();
  }

  // the board's context menu, opened in each corner
  for (const [x, y] of [
    [vp.width - 4, vp.height - 4],
    [4, vp.height - 4],
    [vp.width - 4, vp.height / 2],
  ]) {
    await app.mouse.click(x, y, { button: 'right' });
    await inside('.context-menu', `the context menu opened at ${x},${y}`);
    await app.keyboard.press('Escape');
  }

  // laser options
  await setTool(app, 'laser');
  await inside('.laser-panel', 'the laser options');
  await setTool(app, 'selection');

  // a shape's quick toolbar, its style sheet (colours) and context menu
  await drawRectangle(app);
  await inside('.quick-toolbar', 'the quick toolbar');
  await app.locator('.quick-toolbar button[title="Style"], .quick-toolbar button[aria-label="Style"]').first().click({ timeout: 2000 }).catch(() => setState(app, { styleSheet: true }));
  await inside('.style-panel', 'the style sheet');
  await setState(app, { styleSheet: false });
  const shape = (await app.locator('.quick-toolbar').boundingBox())!;
  await app.mouse.click(vp.width / 2, Math.min(vp.height - 60, shape.y + shape.height + 60), { button: 'right' });
  await inside('.context-menu', 'the shape context menu');
  await app.keyboard.press('Escape');

  // dialogs: help centre (knowledge centre), themes
  await setState(app, { helpOpen: true, helpTab: 'diagrams' });
  await inside('.modal-backdrop .modal', 'the help centre');
  // the diagram code and tips tabs fit the width: nothing scrolls sideways but a code sample
  for (const tab of ['syntax', 'tips'] as const) {
    await setState(app, { helpTab: tab });
    await inside('.modal-backdrop .modal', `the help centre's ${tab} tab`);
    const wide = await app.locator('.help-content').evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(wide, `the ${tab} tab scrolls sideways`).toBeLessThanOrEqual(1);
  }
  await app.keyboard.press('Escape');
  await setState(app, { helpOpen: false, themesOpen: true });
  await inside('.modal-backdrop .modal', 'the themes dialog');
  await setState(app, { themesOpen: false });
  await tapAway();
}

test.describe('every menu stays on screen', () => {
  const screens = [
    { name: 'a 375 × 812 phone', width: 375, height: 812, insets: IPHONE_PORTRAIT },
    { name: 'a 320 px phone', width: 320, height: 568, insets: NONE },
    { name: 'a phone on its side', width: 812, height: 375, insets: IPHONE_LANDSCAPE },
  ];
  for (const s of screens) {
    for (const rtl of [false, true]) {
      test(`on ${s.name}${rtl ? ', right to left' : ''}`, async ({ app }) => {
        test.setTimeout(60_000);
        if (rtl) await useArabic(app);
        await useScreen(app, s.width, s.height, s.insets);
        await checkEveryMenu(app, s.insets);
      });
    }
  }

  test('on the device itself', async ({ app }) => {
    test.setTimeout(60_000);
    await checkEveryMenu(app, NONE);
  });
});

test.describe('touch', () => {
  test('every control in the bars and menus is at least 44 × 44 px', async ({ app }) => {
    await useScreen(app, 375, 812);
    const small = async (scope: string) =>
      app.evaluate((scope) => {
        const out: string[] = [];
        for (const el of document.querySelectorAll<HTMLElement>(`${scope} button, ${scope} select, ${scope} [role="menuitem"]`)) {
          const r = el.getBoundingClientRect();
          if (!r.width || getComputedStyle(el).visibility === 'hidden') continue;
          if (r.width < 43.5 || r.height < 43.5) out.push(`${el.getAttribute('aria-label') || el.title || el.textContent?.trim() || el.className} ${Math.round(r.width)}×${Math.round(r.height)}`);
        }
        return out;
      }, scope);
    expect(await small('.top-left, .top-right, .toolbar, .bottom-left')).toEqual([]);
    await app.locator('.main-menu > button').click();
    expect(await small('.main-dropdown')).toEqual([]);
    await app.locator('.main-menu > button').click();
    await drawRectangle(app);
    expect(await small('.quick-toolbar')).toEqual([]);
  });

  test('a dialog stays above the on-screen keyboard', async ({ app }) => {
    await useScreen(app, 375, 812);
    await setState(app, { boardsOpen: true });
    await expect(app.locator('.modal-backdrop .modal')).toBeVisible();
    // the keyboard takes the lower half: only the visual viewport shrinks (as on iOS)
    await app.evaluate(() => {
      document.documentElement.style.setProperty('--vv-height', '420px');
      document.documentElement.style.setProperty('--vv-top', '0px');
    });
    const box = (await app.locator('.modal-backdrop .modal').boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(420);
  });
});

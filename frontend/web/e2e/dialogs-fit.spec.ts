import { test, expect, openMenu, menuRow } from './fixtures';
import type { Page } from '@playwright/test';

/**
 * Every dialog fits the screen it opens on: nothing in it runs past the viewport's sides, and the
 * dialog itself never scrolls sideways. Runs in the phone, tablet and desktop projects, and on the
 * phone also at the smallest width (320) and on its side.
 */

const STORE = '/src/store/store.ts';
const I18N = '/src/i18n/index.ts';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Store = { useStore: { getState(): any } };
const setState = (app: Page, patch: Record<string, unknown>) =>
  app.evaluate(async ([path, patch]) => ((await import(/* @vite-ignore */ path)) as Store).useStore.getState().set(patch), [STORE, patch] as const);
const setLanguage = (app: Page, code: string) =>
  app.evaluate(async ([path, code]) => ((await import(/* @vite-ignore */ path)) as { setLanguage(c: string, remember: boolean): Promise<void> }).setLanguage(code, false), [I18N, code] as const);

/** The dialogs, each as the store state that opens it. */
const DIALOGS: [string, Record<string, unknown>][] = [
  ['templates', { templatesOpen: true }],
  ['my boards', { boardsOpen: true }],
  ['help: get started', { helpOpen: true, helpTab: 'start' }],
  ['help: shortcuts', { helpOpen: true, helpTab: 'shortcuts' }],
  ['help: diagram code', { helpOpen: true, helpTab: 'syntax' }],
  ['help: diagram guide', { helpOpen: true, helpTab: 'diagrams' }],
  ['help: tips', { helpOpen: true, helpTab: 'tips' }],
  ['themes', { themesOpen: true }],
  ['share', { shareOpen: true }],
  ['export', { exportOpen: true }],
  ['diagram as code', { mermaidOpen: true }],
  ['import', { importOpen: 'eraser' }],
  ['save to cloud', { cloudOpen: 'save' }],
  ['command palette', { paletteOpen: true }],
  ['profile', { onboarding: 'edit' }],
];
const CLOSED = { templatesOpen: false, boardsOpen: false, helpOpen: false, themesOpen: false, shareOpen: false, exportOpen: false, mermaidOpen: false, importOpen: null, cloudOpen: null, paletteOpen: false, onboarding: null };

/** What in the open dialog runs past the screen's or the dialog's sides, or scrolls it sideways. */
const overflow = (app: Page) =>
  app.evaluate(() => {
    const dialog = document.querySelector<HTMLElement>('.modal-backdrop > .modal, .palette');
    if (!dialog) return ['no dialog open'];
    const box = dialog.getBoundingClientRect();
    const found: string[] = [];
    if (box.left < -0.5 || box.right > innerWidth + 0.5) found.push(`the dialog spans ${Math.round(box.left)}..${Math.round(box.right)} of ${innerWidth}`);
    if (dialog.scrollLeft !== 0 || dialog.scrollWidth > dialog.clientWidth + 1) found.push(`the dialog scrolls sideways (${dialog.scrollWidth} > ${dialog.clientWidth})`);
    if (document.documentElement.scrollWidth > innerWidth + 1) found.push('the page scrolls sideways');
    const name = (el: Element) => `${el.tagName.toLowerCase()}.${String((el as HTMLElement).className?.toString() ?? '').trim().replace(/\s+/g, '.')}`;
    for (const el of dialog.querySelectorAll<HTMLElement>('*')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !el.checkVisibility()) continue;
      if (r.left >= box.left - 1 && r.right <= box.right + 1) continue;
      // inside a part that scrolls or clips on its own (a code sample, a long label cut with …) is fine
      let clipped = false;
      for (let p = el.parentElement; p && p !== dialog; p = p.parentElement) {
        if (getComputedStyle(p).overflowX !== 'visible') {
          clipped = true;
          break;
        }
      }
      if (!clipped) found.push(`${name(el)} spans ${Math.round(r.left)}..${Math.round(r.right)}, the dialog ${Math.round(box.left)}..${Math.round(box.right)}`);
      if (found.length > 5) break;
    }
    // a scrolling part inside the dialog that scrolls sideways (code may)
    for (const el of dialog.querySelectorAll<HTMLElement>('*')) {
      const o = getComputedStyle(el).overflowX;
      if ((o === 'auto' || o === 'scroll') && el.scrollWidth > el.clientWidth + 1 && !el.closest('pre, .cm-editor, textarea, .code-sample')) found.push(`${name(el)} scrolls sideways`);
    }
    return found;
  });

async function checkAll(app: Page, label: string) {
  for (const [name, state] of DIALOGS) {
    await setState(app, CLOSED);
    await setState(app, state);
    await expect(app.locator('.modal-backdrop > .modal, .palette')).toBeVisible();
    // let the dialog's own focus and layout settle
    await app.waitForTimeout(150);
    expect(await overflow(app), `${name} at ${label}`).toEqual([]);
  }
  await setState(app, CLOSED);
}

test.describe('dialogs fit the screen', () => {
  test('the templates gallery, opened from the menu, shows its title and whole cards', async ({ app }) => {
    await openMenu(app);
    await menuRow(app, 'Templates').click();
    const dialog = app.locator('.modal.templates');
    await expect(dialog).toBeVisible();
    await expect(app.locator('.tpl-card').first()).toBeVisible();
    expect(await overflow(app)).toEqual([]);
    // the title isn't cut off and the search box doesn't sit on it
    const title = (await dialog.locator('h3').boundingBox())!;
    const search = (await dialog.locator('.tpl-search').boundingBox())!;
    const box = (await dialog.boundingBox())!;
    expect(title.x).toBeGreaterThanOrEqual(box.x);
    const overlaps = title.x < search.x + search.width && search.x < title.x + title.width && title.y < search.y + search.height && search.y < title.y + title.height;
    expect(overlaps, 'the search box overlaps the title').toBe(false);
    // a card's buttons are inside the dialog
    const insert = (await app.locator('.tpl-card').first().locator('.tpl-actions .primary').boundingBox())!;
    expect(insert.x).toBeGreaterThanOrEqual(box.x);
    expect(insert.x + insert.width).toBeLessThanOrEqual(box.x + box.width);
  });

  test('every dialog fits', async ({ app }) => {
    test.setTimeout(90_000);
    const vp = app.viewportSize()!;
    await checkAll(app, `${vp.width}×${vp.height}`);
  });

  test('every dialog fits the smallest phone, upright and on its side, in long and right-to-left languages', async ({ app }) => {
    test.skip(app.viewportSize()!.width > 600, 'phones only');
    test.setTimeout(150_000);
    for (const [w, h] of [
      [320, 640],
      [844, 390],
    ]) {
      await app.setViewportSize({ width: w, height: h });
      await checkAll(app, `${w}×${h}`);
    }
    await app.setViewportSize({ width: 320, height: 640 });
    for (const lang of ['de', 'ar']) {
      await setLanguage(app, lang);
      await checkAll(app, `320×640 in ${lang}`);
    }
    await setLanguage(app, 'en');
  });

  test('on a phone the bigger dialogs are full-screen sheets', async ({ app }) => {
    test.skip(app.viewportSize()!.width > 600, 'phones only');
    await setState(app, { templatesOpen: true });
    const box = (await app.locator('.modal.templates').boundingBox())!;
    const vp = app.viewportSize()!;
    expect(box.width).toBeGreaterThan(vp.width - 40);
    expect(box.height).toBeGreaterThan(vp.height - 40);
  });

  test('on a big screen dialogs grow with it', async ({ app }) => {
    test.skip(app.viewportSize()!.width < 1024, 'desktop only');
    await app.setViewportSize({ width: 1280, height: 800 });
    await setState(app, { templatesOpen: true });
    const laptop = (await app.locator('.modal.templates').boundingBox())!;
    await setState(app, CLOSED);
    await app.setViewportSize({ width: 2560, height: 1440 });
    await setState(app, { templatesOpen: true });
    const monitor = (await app.locator('.modal.templates').boundingBox())!;
    expect(monitor.width).toBeGreaterThan(laptop.width * 1.2);
    expect(await overflow(app)).toEqual([]);
    await setState(app, CLOSED);
    await checkAll(app, '2560×1440');
  });
});

import { test, expect, isTouch, openMenu, menuRow, reloadApp } from './fixtures';
import type { Page } from '@playwright/test';

// the first diagram waits for the icon sets to load, which is slow on a busy machine
test.describe.configure({ timeout: 120_000 });

const SHOTS = process.env.SHOTS; // folder for screenshots while developing
const shot = async (page: Page, name: string) => SHOTS && (await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${name}.png` }));

/** Replaces the board's diagram with `code` through the code panel, then closes the panel. */
async function draw(page: Page, code: string) {
  await page.keyboard.press('ControlOrMeta+k');
  const content = page.locator('.code-panel .cm-content');
  await expect(content).toBeVisible();
  await content.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText(code);
  await page.keyboard.press('ControlOrMeta+Enter');
  // the panel also applies by itself a moment after typing stops; wait for the shapes either way
  await expect(page.locator('.scene [data-id]').first()).toBeAttached({ timeout: 45_000 });
  await page.waitForTimeout(700);
  await page.locator('.code-panel button[aria-label="Close"]').click();
  await expect(page.locator('.code-panel')).toHaveCount(0);
}

/** The running CSS animation of the first element matching `selector`: its name and play state. */
const cssAnimation = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el) => {
    const cs = getComputedStyle(el);
    return { name: cs.animationName, state: cs.animationPlayState };
  });

const ANIMATED = `API [animate: pulse]
Queue [animate: spin, speed: fast]
DB
API > DB: reads [animate: flow]
API > Queue: [animate: dots]`;

test.describe('element animations', () => {
  test('play from diagram code and can be paused (WCAG 2.2.2)', async ({ app }) => {
    await draw(app, ANIMATED);
    await expect(app.locator('.scene .xd-pulse')).toHaveCount(1);
    await expect(app.locator('.scene .xd-spin')).toHaveCount(1);
    expect(await cssAnimation(app, '.scene .xd-pulse')).toEqual({ name: 'xd-pulse', state: 'running' });
    expect((await cssAnimation(app, '.scene .xd-flow .xd-line')).name).toBe('xd-march');
    await expect(app.locator('.scene .xd-dot-run animateMotion').first()).toBeAttached();
    await shot(app, 'animated');

    const toggle = app.getByTestId('anim-toggle');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(app.locator('svg.scene')).toHaveClass(/xd-paused/);
    // only the motion stops: the dotted connection itself stays drawn
    await expect(app.locator('.scene .xd-dot-run').first()).toBeHidden();
    await expect(app.locator('.scene .xd-dots path').first()).toBeVisible();
    expect((await cssAnimation(app, '.scene .xd-pulse')).state).toBe('paused');
    expect(await app.locator('svg.scene').evaluate((s: SVGSVGElement) => s.animationsPaused())).toBe(true);
    await expect(app.locator('#a11y-announcer')).toHaveText(/Animations paused/);

    // the choice is remembered
    await reloadApp(app);
    await expect(app.locator('svg.scene')).toHaveClass(/xd-paused/);
    await app.keyboard.press('Alt+Shift+A');
    await expect(app.locator('svg.scene')).not.toHaveClass(/xd-paused/);
  });

  test('one button animates the whole board and turns it off again', async ({ app }) => {
    await draw(app, 'API > Orders DB [shape: cylinder]\nAPI > Worker\nAPI [animate: pulse]');
    await expect(app.locator('.scene .xd-flow')).toHaveCount(0);
    const auto = app.getByTestId('auto-animate');
    await expect(auto).toHaveAttribute('aria-pressed', 'false');
    await auto.click();
    await expect(auto).toHaveAttribute('aria-pressed', 'true');
    // a plain arrow flows; the one into the database carries dots; the hand-set pulse stays
    await expect(app.locator('.scene .xd-flow')).toHaveCount(1);
    await expect(app.locator('.scene .xd-dots')).toHaveCount(1);
    await expect(app.locator('.scene .xd-pulse')).toHaveCount(1);
    await expect(app.locator('#a11y-announcer')).toHaveText(/2 connections set moving/);
    await shot(app, 'auto-animated');

    // one undo step brings the still board back, and redo sets it moving again
    await app.keyboard.press('ControlOrMeta+z');
    await expect(app.locator('.scene .xd-flow, .scene .xd-dots')).toHaveCount(0);
    await app.keyboard.press('ControlOrMeta+Shift+z');
    await expect(app.locator('.scene .xd-flow, .scene .xd-dots')).toHaveCount(2);

    // the shortcut turns it off, removing only what it added
    await app.keyboard.press('Escape');
    await app.keyboard.press('Alt+Shift+M');
    await expect(auto).toHaveAttribute('aria-pressed', 'false');
    await expect(app.locator('.scene .xd-flow, .scene .xd-dots')).toHaveCount(0);
    await expect(app.locator('.scene .xd-pulse')).toHaveCount(1);
  });

  test('keeps its effects when an entrance is set, and adds arrows drawn later', async ({ app }) => {
    test.skip(await isTouch(app), 'the style panel opens as a sheet on touch screens');
    await draw(app, 'API > Worker');
    await app.keyboard.press('Escape');
    const auto = app.getByTestId('auto-animate');
    await auto.click();
    await expect(auto).toHaveAttribute('aria-pressed', 'true');
    await expect(app.locator('.scene .xd-flow')).toHaveCount(1);

    // an entrance for presenting doesn't make the effect a hand-set one
    await app.keyboard.press('ControlOrMeta+a');
    // the style panel's Animation group starts closed
    await app.getByRole('button', { name: 'Animation', exact: true }).click();
    await app.getByTestId('anim-entrance').selectOption('fade');
    await app.keyboard.press('Escape');
    await expect(auto).toHaveAttribute('aria-pressed', 'true');

    // an arrow drawn afterwards: the switch shows "mixed", a press adds it, the next turns all off
    await app.getByRole('button', { name: /^Arrow \(/ }).click();
    await app.mouse.move(560, 700);
    await app.mouse.down();
    await app.mouse.move(700, 700, { steps: 5 });
    await app.mouse.move(860, 700, { steps: 5 });
    await app.mouse.up();
    await expect(app.locator('.scene [data-id]')).toHaveCount(4);
    // while it's selected the switch speaks for the new arrow alone
    await expect(auto).toHaveAttribute('aria-pressed', 'false');
    await app.keyboard.press('Escape');
    await expect(auto).toHaveAttribute('aria-pressed', 'mixed');
    await auto.click();
    await expect(app.locator('.scene .xd-flow')).toHaveCount(2);
    await expect(auto).toHaveAttribute('aria-pressed', 'true');
    await auto.click();
    await expect(auto).toHaveAttribute('aria-pressed', 'false');
    await expect(app.locator('.scene .xd-flow')).toHaveCount(0);
  });

  test('says so when every connection already has its own animation', async ({ app }) => {
    await draw(app, 'API > Worker: [animate: dots]');
    await app.getByTestId('auto-animate').click();
    await expect(app.getByText(/already has its own animation/)).toBeVisible();
    await expect(app.locator('.scene .xd-dots')).toHaveCount(1);
  });

  test('stand still for people who ask for reduced motion', async ({ app }) => {
    await app.emulateMedia({ reducedMotion: 'reduce' });
    await draw(app, ANIMATED);
    await expect(app.locator('.scene .xd-pulse')).toHaveCount(1);
    expect((await cssAnimation(app, '.scene .xd-pulse')).name).toBe('none');
    expect((await cssAnimation(app, '.scene .xd-flow .xd-line')).name).toBe('none');
    await expect(app.locator('.scene .xd-dot-run').first()).toBeHidden();
    await expect(app.locator('.scene .xd-dots path').first()).toBeVisible();
  });

  test('can be set from the style panel', async ({ app }) => {
    test.skip(await isTouch(app), 'the style panel opens as a sheet on touch screens');
    await draw(app, 'Box');
    const box = app.locator('.scene [data-id]').first();
    const b = (await box.boundingBox())!;
    await app.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    // the Animation group starts closed
    await app.getByRole('button', { name: 'Animation', exact: true }).click();
    const effect = app.getByTestId('anim-effect');
    await expect(effect).toBeVisible();
    await expect(effect.locator('option')).toHaveText(['None', 'Pulse', 'Glow', 'Blink', 'Spin']);
    await effect.selectOption('glow');
    await expect(app.locator('.scene .xd-glow')).toHaveCount(1);
    await app.locator('.anim-fields .seg button', { hasText: 'Fast' }).click();
    await expect(app.locator('.scene .xd-glow')).toHaveAttribute('style', /--xd-dur: 1s/);
    await app.getByTestId('anim-entrance').selectOption('draw');
    await shot(app, 'style-panel');
    await effect.selectOption('none');
    await expect(app.locator('.scene .xd-anim')).toHaveCount(0);
  });

  test('export as a still PNG, or as animated SVG when asked', async ({ app }) => {
    await draw(app, ANIMATED);
    await openMenu(app);
    await menuRow(app, 'Export image').click();
    const animated = app.locator('.modal label.check', { hasText: 'Animated SVG' });
    await expect(animated).toBeVisible();
    const svgText = async () => {
      const [download] = await Promise.all([app.waitForEvent('download'), app.locator('.modal button', { hasText: /^SVG$/ }).click()]);
      const stream = await download.createReadStream();
      let s = '';
      for await (const chunk of stream) s += chunk;
      return s;
    };
    expect(await svgText()).not.toContain('@keyframes');
    await animated.locator('input').check();
    const moving = await svgText();
    expect(moving).toContain('@keyframes xd-pulse');
    expect(moving).toContain('animateMotion');
  });
});

// groups become frames, in the order they are written
const SLIDES = `group First {
  Intro
  Point [enter: fade]
}
group Second {
  Detail [enter: slide]
  More [enter: draw, order: 1]
}
Intro > Detail`;

async function openFrames(page: Page) {
  await openMenu(page);
  await menuRow(page, 'Present').click();
  await page.locator('.menu-item', { hasText: 'Frames & slide order' }).first().click();
  await expect(page.locator('.frames-panel')).toBeVisible();
}

test.describe('presentation', () => {
  test('reveals builds one click at a time, across slides', async ({ app }) => {
    await draw(app, SLIDES);
    await app.keyboard.press('Alt+Shift+P');
    const bar = app.locator('.present-bar');
    await expect(bar).toBeVisible();
    await expect(bar.locator('.present-count')).toHaveText('1 / 2');
    await expect(app.getByTestId('present-builds')).toHaveText('Build 0/1');
    await expect(app.locator('.scene .xd-build-hidden')).toHaveCount(3);

    await app.keyboard.press('ArrowRight');
    await expect(app.getByTestId('present-builds')).toHaveText('Build 1/1');
    await expect(app.locator('.scene .xd-build-hidden')).toHaveCount(2);

    await app.keyboard.press('ArrowRight');
    await expect(bar.locator('.present-count')).toHaveText('2 / 2');
    await expect(app.getByTestId('present-builds')).toHaveText('Build 0/2');
    await app.keyboard.press('ArrowRight');
    await app.keyboard.press('ArrowRight');
    await expect(app.locator('.scene .xd-build-hidden')).toHaveCount(0);
    await expect(bar.locator('button').nth(1)).toBeDisabled(); // nothing after the last build
    // the camera lands on the second slide, with the builds clicked in during the move still showing
    await expect.poll(async () => (await app.locator('.scene text', { hasText: 'Detail' }).first().boundingBox())?.x ?? -1, { timeout: 3000 }).toBeGreaterThan(0);
    await app.waitForTimeout(800);
    await expect(app.locator('.scene .xd-build-hidden')).toHaveCount(0);
    await shot(app, 'built');

    // back: hides the last build, then returns to the previous slide fully built
    await app.keyboard.press('ArrowLeft');
    await expect(app.locator('.scene .xd-build-hidden')).toHaveCount(1);
    await app.keyboard.press('ArrowLeft');
    await app.keyboard.press('ArrowLeft');
    await expect(bar.locator('.present-count')).toHaveText('1 / 2');
    await expect(app.getByTestId('present-builds')).toHaveText('Build 1/1');
    await app.keyboard.press('Escape');
    await expect(bar).toHaveCount(0);
    await expect(app.locator('.scene .xd-build-hidden')).toHaveCount(0);
  });

  test('uses the transition set in the frames panel', async ({ app }) => {
    await draw(app, SLIDES.replace(/\[enter: [^\]]*\]/g, ''));
    await openFrames(app);
    const panel = app.locator('.frames-panel');
    await expect(panel.getByTestId('board-transition')).toHaveValue('morph');
    await panel.getByTestId('board-transition').selectOption('fade');
    // the second frame flies in with a zoom instead
    await panel.getByTestId('frame-transition').nth(1).selectOption('zoom');
    await expect(panel.getByTestId('frame-transition').first().locator('option').first()).toHaveText('Default (Fade)');
    await shot(app, 'frames-panel');

    await panel.locator('button', { hasText: 'Present' }).first().click();
    await expect(app.locator('.present-count')).toHaveText('1 / 2');
    const camera = () => app.locator('.scene [data-camera]').getAttribute('transform');
    const before = await camera();
    await app.keyboard.press('ArrowRight');
    // zoom: the camera moves through the DOM while the store still holds the old viewport
    await expect.poll(camera, { timeout: 2000 }).not.toBe(before);
    await expect(app.locator('.present-count')).toHaveText('2 / 2');
    // back into slide one undoes the zoom; fade belongs to slide one, so a forward move from the start would fade
    await app.keyboard.press('Home');
    await expect(app.locator('.present-count')).toHaveText('1 / 2');
    await app.keyboard.press('ArrowRight');
    await app.keyboard.press('ArrowLeft');
    await app.keyboard.press('Escape');

    // saved with the board
    await reloadApp(app);
    await openFrames(app);
    await expect(app.getByTestId('board-transition')).toHaveValue('fade');
    await expect(app.getByTestId('frame-transition').nth(1)).toHaveValue('zoom');
  });

  test('fades through the curtain between slides', async ({ app }) => {
    await draw(app, SLIDES.replace(/\[enter: [^\]]*\]/g, ''));
    await openFrames(app);
    await app.getByTestId('board-transition').selectOption('fade');
    await app.locator('.frames-panel button', { hasText: 'Present' }).first().click();
    await expect(app.locator('.present-count')).toHaveText('1 / 2');
    await app.keyboard.press('ArrowRight');
    await expect.poll(() => app.locator('.present-curtain').evaluate((c) => c.getAnimations().length), { timeout: 1000 }).toBeGreaterThan(0);
    await expect(app.locator('.present-count')).toHaveText('2 / 2');
  });
});

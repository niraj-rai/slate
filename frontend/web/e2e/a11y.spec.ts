import AxeBuilder from '@axe-core/playwright';
import { appendFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { test, expect, openMenu, menuRow, drawRectangle } from './fixtures';

/**
 * Accessibility checks (WCAG 2.2 A and AA). axe runs on every major screen in the light and dark
 * themes; serious and critical problems fail the test. The keyboard-only flows below cover what axe
 * can't see: using the canvas without a mouse, and focus moving into and back out of dialogs.
 * See docs/accessibility.md for the full checklist.
 */

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

async function scan(page: Page, label: string) {
  // let entrance transitions finish so colours are measured at rest
  await page.waitForTimeout(250);
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  // A11Y_DUMP=file.jsonl writes every finding, of any impact, for the audit in docs/accessibility.md
  if (process.env.A11Y_DUMP) appendFileSync(process.env.A11Y_DUMP, JSON.stringify({ label, project: test.info().project.name, violations: violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.map((n) => ({ target: n.target.join(' '), html: n.html.slice(0, 160), summary: n.failureSummary })) })) }) + '\n');
  const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  const report = bad.map((v) => `${v.impact} ${v.id}: ${v.help}\n${v.nodes.slice(0, 6).map((n) => `   ${n.target.join(' ')} ${n.failureSummary?.split('\n')[1]?.trim() ?? ''}`).join('\n')}`);
  expect(report, `${label}: axe found serious or critical issues`).toEqual([]);
}

async function setTheme(page: Page, theme: 'light' | 'dark') {
  const current = await page.evaluate(() => document.documentElement.dataset.theme);
  if (current !== theme) await page.keyboard.press('Alt+Shift+KeyD');
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
}

const dialog = (page: Page) => page.locator('.modal-backdrop .modal');
const closeDialog = async (page: Page) => {
  await page.keyboard.press('Escape');
  await expect(page.locator('.modal-backdrop')).toHaveCount(0);
};

/** Screens to check, each opened from a fresh board with the UI a user would use. */
const SCREENS: [string, (p: Page) => Promise<void>][] = [
  ['empty canvas and toolbars', async () => {}],
  ['canvas with a selected shape', async (p) => {
    await drawRectangle(p);
    await expect(p.locator('.quick-toolbar')).toBeVisible();
  }],
  ['main menu', (p) => openMenu(p)],
  ['share dialog', async (p) => {
    await openMenu(p);
    await menuRow(p, 'Share').click();
    await expect(dialog(p)).toBeVisible();
  }],
  ['export dialog', async (p) => {
    await drawRectangle(p);
    await p.keyboard.press('Escape');
    await openMenu(p);
    await menuRow(p, 'Export image').click();
    await expect(dialog(p)).toBeVisible();
  }],
  ['help center', async (p) => {
    await p.keyboard.press('Shift+?');
    await expect(dialog(p)).toBeVisible();
  }],
  ...(['syntax', 'tips', 'diagrams'] as const).map((tab): [string, (p: Page) => Promise<void>] => [
    `help center: ${tab}`,
    async (p) => {
      await p.keyboard.press('Shift+?');
      await expect(dialog(p)).toBeVisible();
      await p.locator(`[data-help-tab="${tab}"]`).click();
      await expect(p.locator(tab === 'syntax' ? '.syntax-section' : tab === 'tips' ? '.tip-card' : '.guide-entry').first()).toBeVisible();
    },
  ]),
  ['code panel', async (p) => {
    await p.keyboard.press('ControlOrMeta+k');
    await expect(p.locator('.side-panel, .code-panel').first()).toBeVisible();
  }],
  ['code panel: convert to code', async (p) => {
    // two shapes and an arrow drawn by hand, and a text box the code leaves out
    await p.evaluate(async (paths) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const [{ useStore }, { createElement }] = (await Promise.all(paths.map((path) => import(/* @vite-ignore */ path)))) as any[];
      const a = createElement('rectangle', { x: 100, y: 100, width: 120, height: 60, text: 'Web' });
      const b = createElement('rectangle', { x: 400, y: 100, width: 120, height: 60, text: 'API' });
      const arrow = createElement('arrow', { x: 220, y: 130, points: [[0, 0], [180, 0]], startBinding: { elementId: a.id }, endBinding: { elementId: b.id } });
      const note = createElement('text', { x: 100, y: 300, width: 80, height: 20, text: 'draft' });
      useStore.getState().set({ elements: [a, b, arrow, note] });
    }, ['/src/store/store.ts', '/src/lib/element.ts']);
    await p.keyboard.press('ControlOrMeta+k');
    await p.getByTestId('convert-to-code').click();
    await expect(p.getByTestId('convert-banner')).toBeVisible();
  }],
  ['Copilot', async (p) => {
    // ⌘J opened the AI assistant, which Copilot replaced (phase 3 slice 7)
    await p.keyboard.press('ControlOrMeta+j');
    // the first open loads Copilot's own page in its frame and opens once that says it's ready:
    // under a busy run that took up to 6.3s of 32 tries, past the 5s default
    await expect(p.getByTestId('copilot-frame')).toBeVisible({ timeout: 15_000 });
  }],
  ['library panel', async (p) => {
    const button = p.locator('[data-tour="library"]');
    if (await button.isVisible()) await button.click();
    else {
      await p.locator('.toolbar-more > button').click();
      await p.locator('.toolbar-more-menu .menu-item', { hasText: 'Icons & library' }).click();
    }
    await expect(p.locator('.side-panel').first()).toBeVisible();
  }],
  ['frames panel', async (p) => {
    await openMenu(p);
    await menuRow(p, 'Present').click();
    await p.locator('.menu-item', { hasText: 'Frames & slide order' }).first().click();
    await expect(p.locator('.side-panel, .frames-panel').first()).toBeVisible();
  }],
  ['board list', async (p) => {
    await openMenu(p);
    await menuRow(p, 'My boards').click();
    await expect(dialog(p)).toBeVisible();
  }],
  ['profile', async (p) => {
    await p.locator('.profile-btn').click();
    await p.locator('.profile-dropdown .menu-item', { hasText: 'Edit profile' }).click();
    await expect(dialog(p)).toBeVisible();
  }],
  ['templates', async (p) => {
    await openMenu(p);
    await menuRow(p, 'Templates').click();
    await expect(dialog(p)).toBeVisible();
  }],
  ['themes', async (p) => {
    await openMenu(p);
    await menuRow(p, 'Style').click();
    await p.locator('.menu-item', { hasText: 'Application theme' }).first().click();
    await expect(dialog(p)).toBeVisible();
  }],
  ['import (Mermaid)', async (p) => {
    await openMenu(p);
    await menuRow(p, 'Import').click();
    await p.locator('.menu-item', { hasText: 'Mermaid' }).first().click();
    await expect(dialog(p)).toBeVisible();
  }],
  ['import (draw.io)', async (p) => {
    await openMenu(p);
    await menuRow(p, 'Import').click();
    await p.locator('.menu-item', { hasText: 'draw.io' }).first().click();
    await expect(dialog(p)).toBeVisible();
  }],
  ['save to cloud', async (p) => {
    await openMenu(p);
    await menuRow(p, 'Save').click();
    await p.locator('.menu-item', { hasText: 'Save to cloud' }).first().click();
    await expect(dialog(p)).toBeVisible();
  }],
  ['elements list', async (p) => {
    await drawRectangle(p);
    await p.keyboard.press('Escape');
    await p.keyboard.press('Alt+Shift+KeyE');
    await expect(p.locator('.elements-panel')).toBeVisible();
  }],
];

test.describe('axe', () => {
  for (const theme of ['light', 'dark'] as const) {
    for (const [name, open] of SCREENS) {
      test(`${name} (${theme})`, async ({ app }) => {
        await setTheme(app, theme);
        await open(app);
        await scan(app, `${name} (${theme})`);
      });
    }
  }

  test('first-visit onboarding', async ({ page }) => {
    await page.addInitScript(() => localStorage.clear());
    await page.goto('/');
    await expect(dialog(page)).toBeVisible({ timeout: 5000 });
    await scan(page, 'onboarding');
  });
});

test.describe('page', () => {
  test('declares its language and a title', async ({ app }) => {
    await expect(app.locator('html')).toHaveAttribute('lang', /^[a-z]{2}/);
    await expect(app).toHaveTitle(/Slate/);
  });

  test('has a main landmark and a heading', async ({ app }) => {
    await expect(app.getByRole('main')).toHaveCount(1);
    await expect(app.getByRole('heading', { level: 1 })).toHaveCount(1);
  });

  test('reflows at 320px without sideways scrolling', async ({ app }) => {
    await app.setViewportSize({ width: 320, height: 640 });
    const overflow = await app.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('keeps working with increased text spacing', async ({ app }) => {
    await app.addStyleTag({ content: '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }' });
    const overflow = await app.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await expect(app.locator('.toolbar')).toBeVisible();
  });

  test('targets are at least 24 by 24 pixels, or spaced as if they were (2.5.8)', async ({ app }) => {
    const check = () =>
      app.evaluate(() => {
        const targets = [...document.querySelectorAll<HTMLElement>('button, [role="button"], a[href], input, select, textarea, [role="separator"][tabindex]')]
          .filter((el) => el.offsetParent !== null && getComputedStyle(el).visibility !== 'hidden')
          // a control inside its own <label> is as big as the label
          .map((el) => ({ el, r: (el.closest('label') ?? el).getBoundingClientRect() }))
          .filter(({ r }) => r.width > 0 && r.height > 0);
        // the spacing exception: a 24px circle on an undersized target's centre may not touch another
        // target, nor the circle of another undersized target
        const small = targets.filter(({ r }) => r.width < 24 || r.height < 24);
        const centre = (r: DOMRect) => [r.left + r.width / 2, r.top + r.height / 2];
        const related = (a: HTMLElement, b: HTMLElement) => a === b || a.contains(b) || b.contains(a);
        return small
          .filter(({ el, r }) => {
            const [cx, cy] = centre(r);
            const hitsRect = targets.some(({ el: o, r: or }) => {
              if (related(el, o)) return false;
              const dx = Math.max(or.left - cx, 0, cx - or.right);
              const dy = Math.max(or.top - cy, 0, cy - or.bottom);
              return Math.hypot(dx, dy) < 12;
            });
            const hitsCircle = small.some(({ el: o, r: or }) => !related(el, o) && Math.hypot(centre(or)[0] - cx, centre(or)[1] - cy) < 24);
            return hitsRect || hitsCircle;
          })
          .map(({ el, r }) => `${el.className || el.tagName} "${el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 20)}" ${Math.round(r.width)}×${Math.round(r.height)}`);
      });
    expect(await check(), 'main screen').toEqual([]);
    await drawRectangle(app);
    await expect(app.locator('.quick-toolbar')).toBeVisible();
    await app.waitForTimeout(300);
    expect(await check(), 'with a shape selected').toEqual([]);
    await app.keyboard.press('Escape');
    await openMenu(app);
    expect(await check(), 'main menu').toEqual([]);
    await menuRow(app, 'Export image').click();
    await expect(dialog(app)).toBeVisible();
    expect(await check(), 'export dialog').toEqual([]);
  });

  test('turns motion off when the system asks for less', async ({ app }) => {
    await app.emulateMedia({ reducedMotion: 'reduce' });
    const slow = await app.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('*')].filter((el) => {
        const cs = getComputedStyle(el);
        const long = (v: string) => v.split(',').some((d) => parseFloat(d) * (d.trim().endsWith('ms') ? 1 : 1000) > 10);
        return long(cs.transitionDuration) || (cs.animationName !== 'none' && long(cs.animationDuration));
      }).length,
    );
    expect(slow).toBe(0);
  });
});

test.describe('keyboard only', () => {
  test('creates, selects, moves and resizes a shape without a mouse', async ({ app, browserName }) => {
    // skip link → canvas (Safari's Tab skips links; Option-Tab reaches them)
    await app.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
    const skip = app.getByRole('link', { name: 'Skip to canvas' });
    await expect(skip).toBeFocused();
    await app.keyboard.press('Enter');
    const canvas = app.getByRole('application', { name: /Canvas/ });
    await expect(canvas).toBeFocused();

    // R then Enter places a rectangle in the middle of the view
    await app.keyboard.press('r');
    await app.keyboard.press('Enter');
    const live = app.locator('#a11y-announcer');
    await expect(live).toContainText(/Rectangle/);
    const pos = () => app.evaluate(() => (window as unknown as { __xd: { selected(): { x: number; y: number; width: number; height: number } } }).__xd.selected());
    const before = await pos();

    await app.keyboard.press('ArrowRight');
    await app.keyboard.press('Shift+ArrowDown');
    await expect.poll(async () => (await pos()).x).toBe(before.x + 1);
    await expect.poll(async () => (await pos()).y).toBe(before.y + 10);

    await app.keyboard.press('ControlOrMeta+Shift+ArrowRight');
    await expect.poll(async () => (await pos()).width).toBe(before.width + 10);
    await expect(live).toContainText(/wide/);

    // a second shape, then Tab moves the selection between them and out of the canvas
    await app.keyboard.press('Escape');
    await app.keyboard.press('o');
    await app.keyboard.press('Enter');
    await expect(live).toContainText(/Ellipse/);
    await app.keyboard.press('Escape');
    await expect(canvas).toBeFocused();
    await app.keyboard.press('Tab');
    await expect(live).toContainText(/1 of 2/);
    await app.keyboard.press('Tab');
    await expect(live).toContainText(/2 of 2/);
    await app.keyboard.press('Tab');
    await expect(canvas).not.toBeFocused();
  });

  test('connects two shapes from the keyboard', async ({ app }) => {
    await app.getByRole('application', { name: /Canvas/ }).focus();
    await app.keyboard.press('r');
    await app.keyboard.press('Enter');
    await app.keyboard.press('Alt+ArrowRight'); // adds a connected shape
    await expect.poll(() => app.evaluate(() => (window as unknown as { __xd: { count(t: string): number } }).__xd.count('arrow'))).toBe(1);
  });

  test('dialogs take focus, keep it inside and give it back', async ({ app }) => {
    const share = app.locator('[data-tour="share"]');
    await share.focus();
    await app.keyboard.press('Enter');
    const d = app.getByRole('dialog');
    await expect(d).toBeVisible();
    await expect(d).toHaveAttribute('aria-modal', 'true');
    // focus is inside, and Tab never leaves
    for (let i = 0; i < 15; i++) {
      expect(await d.evaluate((el) => el.contains(document.activeElement))).toBe(true);
      await app.keyboard.press('Tab');
    }
    await app.keyboard.press('Escape');
    await expect(d).toHaveCount(0);
    await expect(share).toBeFocused();
  });

  test('the main menu opens from the keyboard and gives focus back', async ({ app }) => {
    const button = app.locator('.main-menu > button');
    await button.focus();
    await app.keyboard.press('Enter');
    await expect(app.locator('.main-dropdown')).toBeVisible();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await app.keyboard.press('Escape');
    await expect(app.locator('.main-dropdown')).toHaveCount(0);
    await expect(button).toBeFocused();
  });

  test('help opens with ? and closes back to the canvas', async ({ app }) => {
    const canvas = app.getByRole('application', { name: /Canvas/ });
    await canvas.focus();
    await app.keyboard.press('Shift+?');
    await expect(app.getByRole('dialog', { name: /Help/ })).toBeVisible();
    await closeDialog(app);
    await expect(canvas).toBeFocused();
  });

  test('the elements list selects and connects shapes', async ({ app }) => {
    const canvas = app.getByRole('application', { name: /Canvas/ });
    await canvas.focus();
    await app.keyboard.press('r');
    await app.keyboard.press('Enter');
    await app.keyboard.press('Escape');
    await app.keyboard.press('o');
    await app.keyboard.press('Enter');
    await app.keyboard.press('Escape');
    await app.keyboard.press('Alt+Shift+KeyE');
    const list = app.locator('.elements-panel');
    await expect(list).toBeVisible();
    const rows = list.locator('.element-row');
    await expect(rows).toHaveCount(2);
    // focus moved into the list; pick the first, then add the second with Shift
    await expect(rows.first()).toBeFocused();
    await app.keyboard.press('Enter');
    await app.keyboard.press('ArrowDown');
    await app.keyboard.press('Shift+Enter');
    await expect(rows.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await list.getByRole('button', { name: 'Connect selected' }).click();
    await expect.poll(() => app.evaluate(() => (window as unknown as { __xd: { count(t: string): number } }).__xd.count('arrow'))).toBe(1);
  });

  test('single-key shortcuts can be turned off, and still work on the canvas', async ({ app }) => {
    await openMenu(app);
    await menuRow(app, 'View').click();
    await app.locator('.menu-item', { hasText: 'Turn off single-key shortcuts' }).first().click();
    await app.locator('body').click({ position: { x: 5, y: 5 }, force: true }).catch(() => {});
    await app.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await app.keyboard.press('r');
    await expect(app.locator('[data-tour="tool-rectangle"]')).not.toHaveClass(/active/);
    await app.getByRole('application', { name: /Canvas/ }).focus();
    await app.keyboard.press('r');
    await expect(app.locator('[data-tour="tool-rectangle"]')).toHaveClass(/active/);
  });
});

test.describe('without dragging', () => {
  test('moves, resizes and rotates a shape from the style panel fields', async ({ app }) => {
    test.skip(app.viewportSize()!.width <= 900, 'the style panel is a sheet on small screens');
    await drawRectangle(app);
    const field = (name: string) => app.locator('.style-panel').getByRole('spinbutton', { name: new RegExp(`^${name}`) });
    await field('X').fill('100');
    await field('Width').fill('200');
    await field('Angle').fill('90');
    const el = await app.evaluate(() => (window as unknown as { __xd: { selected(): { x: number; width: number; angle: number } } }).__xd.selected());
    expect(el.x).toBe(100);
    expect(el.width).toBe(200);
    expect(el.angle).toBeCloseTo(Math.PI / 2, 3);
  });

  test('the panel width steps with buttons, and a stray click on the handle changes nothing', async ({ app }) => {
    test.skip(app.viewportSize()!.width <= 900, 'panels are full width on small screens');
    await app.keyboard.press('ControlOrMeta+k');
    const resizer = app.getByRole('separator', { name: 'Resize panel' });
    const width = async () => Number(await resizer.getAttribute('aria-valuenow'));
    const before = await width();
    await resizer.click();
    await app.waitForTimeout(400);
    expect(await width()).toBe(before);
    await app.locator('.code-panel').hover();
    await app.getByRole('button', { name: 'Wider panel' }).click();
    await expect.poll(width).toBeGreaterThan(before);
    await app.getByRole('button', { name: 'Narrower panel' }).click();
    await expect.poll(width).toBe(before);
  });

  test('editing a position field is one undo step, and only focusing one keeps redo', async ({ app }) => {
    test.skip(app.viewportSize()!.width <= 900, 'the style panel is a sheet on small screens');
    await drawRectangle(app);
    const field = (name: string) => app.locator('.style-panel').getByRole('spinbutton', { name: new RegExp(`^${name}`) });
    const x = () => app.evaluate(() => (window as unknown as { __xd: { selected(): { x: number } } }).__xd.selected().x);
    const start = await x();
    await field('X').fill('300');
    await field('X').press('Enter');
    expect(await x()).toBe(300);
    await app.keyboard.press('ControlOrMeta+z');
    expect(await x()).toBe(start);
    // focusing (and leaving) a field without changing it must not wipe redo
    await field('Y').focus();
    await field('Y').press('Enter');
    await app.keyboard.press('ControlOrMeta+Shift+z');
    expect(await x()).toBe(300);
  });
});

test.describe('focus on boxed fields', () => {
  // a search box is a rounded box around a borderless input: the box shows the focus, not the input
  test('search boxes and the find bar ring the whole field', async ({ app }) => {
    const outline = (sel: string) => app.locator(sel).evaluate((el) => getComputedStyle(el).outlineStyle);
    await app.locator('.canvas-container').focus();
    await app.keyboard.press('ControlOrMeta+Shift+p');
    await app.keyboard.type('library');
    await app.keyboard.press('Enter');
    const search = app.locator('.side-panel .search').first();
    await search.locator('input').click();
    expect(await outline('.side-panel .search input >> nth=0')).toBe('none');
    expect(await search.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid');

    await app.locator('.canvas-container').focus();
    await app.keyboard.press('ControlOrMeta+f');
    await expect(app.locator('.find-bar input')).toBeFocused();
    expect(await outline('.find-bar input')).toBe('none');
    const ring = await app.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--focus-ring').trim());
    const border = await app.locator('.find-bar').evaluate((el) => getComputedStyle(el).borderTopColor);
    const expected = await app.evaluate((c) => {
      const d = document.createElement('div');
      d.style.color = c;
      document.body.append(d);
      const v = getComputedStyle(d).color;
      d.remove();
      return v;
    }, ring);
    expect(border).toBe(expected);
    await app.keyboard.press('Escape');

    // the command palette's input row is underlined, with no box around the bare input
    await app.locator('.canvas-container').focus();
    await app.keyboard.press('ControlOrMeta+Shift+p');
    await expect(app.locator('.palette-input input')).toBeFocused();
    expect(await outline('.palette-input input')).toBe('none');
    expect(await app.locator('.palette-input').evaluate((el) => getComputedStyle(el).boxShadow)).toContain('inset');
  });
});

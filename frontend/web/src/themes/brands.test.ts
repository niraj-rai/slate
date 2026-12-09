import { describe, expect, it } from 'vitest';
import { THEME_COLOR_KEYS } from '@slate/ui/src/tokens/types';
import { colorToHex } from '@slate/ui/src/theme/color';
import { APP_THEMES, DEFAULT_APP_THEME, brandOf, customAppTheme, findAppTheme } from './appThemes';
import { PLATFORM_BRANDS } from './brands';
import { BUILTIN_THEMES } from './themes';

/** Every application theme Canvas had before the platform's brands came in: none may go. */
const CANVAS_APP_THEMES = [
  'petrol', 'xp-kesari', 'xp-mor', 'xp-gulaal', 'xp-mitti', 'xp-kajal', 'xp-indigo', 'wealth',
  'slate-ember', 'slate-sage', 'slate-royal', 'slate-midnight', 'slate-sand',
  'violet', 'ocean', 'forest', 'rose', 'graphite',
];

describe('application themes from the platform', () => {
  it('offers the platform’s five brands first, with Deep Petrol as the default', () => {
    expect(APP_THEMES.slice(0, 5).map((t) => t.name)).toEqual(['Deep Petrol', 'Cobalt Blue', 'Violet Ember', 'Electric Lime', 'Antique Gold']);
    expect(APP_THEMES.slice(0, 5).every((t) => t.group === 'platform')).toBe(true);
    expect(DEFAULT_APP_THEME.id).toBe('xp-deep-petrol');
    expect(findAppTheme('not-a-theme', '#000000').id).toBe('xp-deep-petrol');
  });

  it('keeps every application theme Canvas already had, and the custom accent', () => {
    const ids = APP_THEMES.map((t) => t.id);
    for (const id of CANVAS_APP_THEMES) expect(ids, id).toContain(id);
    expect(findAppTheme('custom', '#c2255c').id).toBe('custom');
  });

  it('paints the editor with the brand’s own colours', () => {
    for (const { id, brand } of PLATFORM_BRANDS) {
      const theme = findAppTheme(id, '');
      for (const mode of ['light', 'dark'] as const) {
        expect(theme[mode].accent).toBe(colorToHex(brand.colors[mode].primary));
        expect(theme[mode].bg).toBe(colorToHex(brand.colors[mode].background));
        expect(theme[mode].text).toBe(colorToHex(brand.colors[mode].foreground));
        expect(Object.values(theme[mode]).every((c) => /^#[0-9a-f]{6}$/.test(c)), `${id} ${mode}`).toBe(true);
      }
    }
  });

  it('gives every theme a complete platform brand, so the account pages can wear it', () => {
    for (const theme of [...APP_THEMES, customAppTheme('#2f7d4f')]) {
      const brand = brandOf(theme);
      for (const mode of ['light', 'dark'] as const) {
        for (const key of THEME_COLOR_KEYS) expect(brand.colors[mode][key], `${theme.id} ${mode} ${key}`).toBeTruthy();
        if (!theme.brand) expect(brand.colors[mode].primary).toBe(theme[mode].accent);
      }
    }
    // the platform's own brands are used as the platform ships them
    expect(brandOf(findAppTheme('xp-violet-ember', ''))).toBe(PLATFORM_BRANDS[2].brand);
  });

  it('leaves the canvas themes (the board and its shapes) as Canvas’s own', () => {
    expect(BUILTIN_THEMES.length).toBeGreaterThan(5);
    expect(BUILTIN_THEMES.map((t) => t.id)).toContain('classic');
  });
});

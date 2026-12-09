import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyTheme } from './theme';

const PREFS = 'slate:prefs';
// a frame in Safari: the system is dark, but the frame is told light
const frameSaysLight = () => vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }));

describe('applyTheme', () => {
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
    document.documentElement.classList.remove('dark');
  });

  it('wears the dark the editor showed, even where the frame is told the system is light', () => {
    frameSaysLight();
    localStorage.setItem(PREFS, JSON.stringify({ theme: 'dark', themeMode: 'system' }));
    applyTheme();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('wears what the editor says when it changes', () => {
    frameSaysLight();
    localStorage.setItem(PREFS, JSON.stringify({ theme: 'light', themeMode: 'system' }));
    applyTheme(true);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    applyTheme(false);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('works it out from the system before the editor has said anything', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} }));
    applyTheme();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });
});

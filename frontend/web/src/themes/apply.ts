import type { Theme } from '../types';
import { useStore } from '../store/store';
import { findTheme, recolorElements } from './themes';
import { fitTextElement } from '../lib/element';

export function activeTheme(): Theme {
  const s = useStore.getState();
  return findTheme(s.themeId, s.customThemes);
}

export function useActiveTheme(): Theme {
  const themeId = useStore((s) => s.themeId);
  const custom = useStore((s) => s.customThemes);
  return findTheme(themeId, custom);
}

/**
 * Makes `theme` the board's theme: new shapes use its defaults, the canvas takes its
 * background and (optionally) existing elements are re-coloured by palette position.
 */
export function applyTheme(theme: Theme, opts: { recolor: boolean; canvas: boolean }) {
  const s = useStore.getState();
  const prev = findTheme(s.themeId, s.customThemes);
  if (opts.recolor && s.elements.length) {
    s.record();
    s.setElements(recolorElements(s.elements, prev, theme).map((e) => (e.type === 'text' ? fitTextElement(e) : e)));
  }
  s.set({
    themeId: theme.id,
    canvas: opts.canvas ? { ...theme.canvas } : s.canvas,
    style: { ...s.style, strokeColor: theme.stroke[0], backgroundColor: 'transparent', fontFamily: theme.font, roughness: theme.roughness },
  });
}

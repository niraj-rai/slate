import { useStore } from '../store/store';
import { findAppTheme, type AppPalette } from './appThemes';

/** The current application palette, resolved for light or dark mode. */
export function useAppPalette(): AppPalette {
  const id = useStore((s) => s.appThemeId);
  const accent = useStore((s) => s.appAccent);
  const mode = useStore((s) => s.theme);
  const t = findAppTheme(id, accent);
  return mode === 'dark' ? t.dark : t.light;
}

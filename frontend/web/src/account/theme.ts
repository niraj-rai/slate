import { applyBrand } from '@slate/ui/src/theme/applyBrand';
import { brandOf, DEFAULT_APP_THEME, findAppTheme } from '../themes/appThemes';

/**
 * Wears the application theme the person chose in the editor, as the platform's brand for it
 * (themes/brands.ts), in their light or dark choice. The platform's own applyBrand paints it, as
 * in a sister app and Money; Deep Petrol when nothing has been chosen.
 */
export function applyTheme() {
  let prefs: { themeMode?: string; appThemeId?: string; appAccent?: string } = {};
  try {
    prefs = JSON.parse(localStorage.getItem('slate:prefs') ?? '{}');
  } catch {
    /* no preferences yet */
  }
  const mode = prefs.themeMode ?? 'auto';
  const dark = mode === 'dark' || (mode !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  const theme = findAppTheme(prefs.appThemeId ?? DEFAULT_APP_THEME.id, prefs.appAccent || '#0e5f73');
  applyBrand(brandOf(theme), dark ? 'dark' : 'light');
}

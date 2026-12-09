import { afterEach, describe, expect, it } from 'vitest';
import { LANGUAGES, STORAGE_KEY, initialLanguage, interpolate, matchLanguage, setLanguage, t, useI18n, type TKey } from './index';
import en from './en';

// every translation, loaded eagerly here (the app loads them one at a time, on demand)
const locales = import.meta.glob<{ default: Record<string, string> }>('./locales/*.ts', { eager: true });
const translations = Object.fromEntries(Object.entries(locales).map(([path, m]) => [path.replace(/^.*\/(.+)\.ts$/, '$1'), m.default]));

const PLURAL = /_(zero|one|two|few|many|other)$/;
const english = en as Record<string, string>;
const placeholders = (s: string) => [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();
/** For a plural form, the English text to compare with (its `_other` form). */
const englishFor = (key: string) => english[key] ?? english[key.replace(PLURAL, '_other')];

afterEach(async () => {
  localStorage.clear();
  await setLanguage('en', false);
});

describe('language detection', () => {
  it('matches exact tags, base languages and regional variants', () => {
    expect(matchLanguage(['fr-CA'])).toBe('fr');
    expect(matchLanguage(['pt-PT'])).toBe('pt-BR');
    expect(matchLanguage(['pt-br'])).toBe('pt-BR');
    expect(matchLanguage(['zh-CN'])).toBe('zh-CN');
    expect(matchLanguage(['zh-Hans-SG'])).toBe('zh-CN');
    expect(matchLanguage(['ar-EG'])).toBe('ar');
    expect(matchLanguage(['de-AT', 'en'])).toBe('de');
  });

  it('skips unsupported languages (and Traditional Chinese) and falls back to English', () => {
    expect(matchLanguage(['zh-TW', 'ja'])).toBe('ja');
    expect(matchLanguage(['nl', 'sv'])).toBe('en');
    expect(matchLanguage([])).toBe('en');
  });

  it('prefers the saved choice over the browser language', () => {
    localStorage.setItem(STORAGE_KEY, 'hi');
    expect(initialLanguage()).toBe('hi');
    localStorage.setItem(STORAGE_KEY, 'klingon');
    expect(initialLanguage()).not.toBe('klingon');
  });
});

describe('t()', () => {
  it('fills in placeholders and leaves unknown ones alone', () => {
    expect(interpolate('Saved to {provider} as {name}', { provider: 'Drive', name: 'a.xdraw' })).toBe('Saved to Drive as a.xdraw');
    expect(interpolate('Hi {name}', {})).toBe('Hi {name}');
  });

  it('returns the key itself for unknown keys', () => {
    expect(t('nope.missing' as TKey)).toBe('nope.missing');
  });

  it('switches language, sets the document direction and remembers the choice', async () => {
    await setLanguage('ar');
    expect(useI18n.getState().lang).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('ar');
    expect(localStorage.getItem(STORAGE_KEY)).toBe('ar');
    expect(t('common.close')).toBe(translations.ar['common.close']);
    await setLanguage('fr');
    expect(document.documentElement.dir).toBe('ltr');
  });

  it('falls back to English for keys a translation leaves out', async () => {
    await setLanguage('de', false);
    useI18n.setState({ dict: {} });
    expect(t('common.close')).toBe('Close');
  });

  it('picks plural forms by the language’s rules', async () => {
    const pluralKeys = Object.keys(english).filter((k) => k.endsWith('_one'));
    if (!pluralKeys.length) return;
    const base = pluralKeys[0].replace(/_one$/, '') as TKey;
    expect(t(base, { count: 1 })).toBe(interpolate(english[`${base}_one`], { count: 1 }));
    expect(t(base, { count: 5 })).toBe(interpolate(english[`${base}_other`], { count: 5 }));
  });
});

describe('translations', () => {
  it('has a file for every listed language, and none unlisted', () => {
    const codes = LANGUAGES.map((l) => l.code).filter((c) => c !== 'en');
    expect(Object.keys(translations).sort()).toEqual(codes.sort());
  });

  for (const [code, dict] of Object.entries(translations)) {
    describe(code, () => {
      it('translates every English key (anything missing falls back to English)', () => {
        const missing = Object.keys(english).filter((k) => dict[k] === undefined && !(PLURAL.test(k) && dict[k.replace(PLURAL, '_other')] !== undefined));
        expect(missing, `${code} is missing ${missing.length} keys, which show in English`).toEqual([]);
      });

      it('has no keys English doesn’t have (typos or removed text)', () => {
        const unknown = Object.keys(dict).filter((k) => englishFor(k) === undefined);
        expect(unknown).toEqual([]);
      });

      it('keeps the same {placeholders} as English', () => {
        const wrong = Object.entries(dict)
          .filter(([k, v]) => englishFor(k) !== undefined && v !== undefined)
          // a language may say "{count}" where English says "one", or leave it out
          .filter(([k, v]) => placeholders(englishFor(k)).filter((p) => p !== 'count').join() !== placeholders(v!).filter((p) => p !== 'count').join())
          .map(([k]) => k);
        expect(wrong).toEqual([]);
      });

      it('has no empty strings', () => {
        expect(Object.entries(dict).filter(([, v]) => !v?.trim()).map(([k]) => k)).toEqual([]);
      });
    });
  }
});

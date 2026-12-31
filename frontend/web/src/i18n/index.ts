/**
 * A small i18n layer. English is bundled and is the source; every other language is a lazily
 * loaded chunk (`locales/<code>.ts`) that may leave keys out — those fall back to English.
 *
 *   t('menu.myBoards')                      → "My boards"
 *   t('boards.count', { count: 3 })         → picks `boards.count_one` / `_other` (or `_few`, …)
 *   t('share.savedTo', { name: 'Drive' })   → replaces `{name}`
 *
 * Components call `useT()` so they re-render when the language changes. Plain modules call `t()`
 * when they build a message, never at module load (the language isn't known yet then).
 */
import { create } from 'zustand';
import en from './en';
import { ASSISTANT, ASSISTANT_SHORT, BRAND } from '../brand';

type EnKey = keyof typeof en;
/** `foo_one` / `foo_other` are looked up as `foo` with a `count`. */
type PluralBase<K> = K extends `${infer B}_${Intl.LDMLPluralRule}` ? B : never;
export type TKey = Exclude<EnKey, `${string}_${Intl.LDMLPluralRule}`> | PluralBase<EnKey>;
export type TVars = Record<string, string | number>;
import type { Translation } from './types';
export type { Translation };

export interface Language {
  code: string;
  /** The language's own name for itself, as shown in the picker. */
  name: string;
  /** Its name in English, for people who can't read the script. */
  english: string;
  dir: 'ltr' | 'rtl';
}

export const LANGUAGES: Language[] = [
  { code: 'en', name: 'English', english: 'English', dir: 'ltr' },
  { code: 'es', name: 'Español', english: 'Spanish', dir: 'ltr' },
  { code: 'fr', name: 'Français', english: 'French', dir: 'ltr' },
  { code: 'de', name: 'Deutsch', english: 'German', dir: 'ltr' },
  { code: 'pt-BR', name: 'Português (Brasil)', english: 'Portuguese (Brazil)', dir: 'ltr' },
  { code: 'zh-CN', name: '简体中文', english: 'Chinese (Simplified)', dir: 'ltr' },
  { code: 'ja', name: '日本語', english: 'Japanese', dir: 'ltr' },
  { code: 'hi', name: 'हिन्दी', english: 'Hindi', dir: 'ltr' },
  { code: 'ar', name: 'العربية', english: 'Arabic', dir: 'rtl' },
];

export const STORAGE_KEY = 'slate:language';
const DEFAULT = 'en';

// each language is its own chunk, fetched from this site the first time it's picked
const loaders = import.meta.glob<{ default: Translation }>('./locales/*.ts');
const loaderFor = (code: string) => loaders[`./locales/${code}.ts`];

interface I18nState {
  lang: string;
  dict: Translation;
}

export const useI18n = create<I18nState>(() => ({ lang: DEFAULT, dict: {} }));

const languageOf = (code: string) => LANGUAGES.find((l) => l.code === code);

/** The best supported language for a list of BCP 47 tags (most preferred first), or English. */
export function matchLanguage(tags: readonly string[]): string {
  for (const raw of tags) {
    const tag = raw.toLowerCase();
    const exact = LANGUAGES.find((l) => l.code.toLowerCase() === tag);
    if (exact) return exact.code;
    const [base, ...rest] = tag.split('-');
    // Chinese: only Simplified is translated, so Traditional (zh-TW, zh-HK, zh-Hant) isn't matched
    if (base === 'zh') {
      if (!rest.length || rest.includes('cn') || rest.includes('sg') || rest.includes('hans')) return 'zh-CN';
      continue;
    }
    if (base === 'pt') return 'pt-BR';
    const loose = LANGUAGES.find((l) => l.code.split('-')[0].toLowerCase() === base);
    if (loose) return loose.code;
  }
  return DEFAULT;
}

function storedLanguage(): string | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v && languageOf(v) ? v : null;
  } catch {
    return null;
  }
}

/** The language to start in: the saved choice, else the browser's language if supported, else English. */
export function initialLanguage(): string {
  const nav = typeof navigator === 'undefined' ? [] : navigator.languages?.length ? navigator.languages : [navigator.language ?? ''];
  return storedLanguage() ?? matchLanguage(nav);
}

function applyToDocument(code: string) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.lang = code;
  root.dir = languageOf(code)?.dir ?? 'ltr';
}

/** Switches the interface language (loading it if needed) and, unless `remember` is false, saves the choice. */
export async function setLanguage(code: string, remember = true): Promise<void> {
  if (!languageOf(code)) code = DEFAULT;
  const dict = code === DEFAULT ? {} : ((await loaderFor(code)?.())?.default ?? {});
  useI18n.setState({ lang: code, dict });
  applyToDocument(code);
  if (remember) {
    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch {
      /* private mode: the choice just isn't remembered */
    }
  }
}

/** Loads the starting language before the first render, so the app doesn't flash English. */
export function initI18n(): Promise<void> {
  return setLanguage(initialLanguage(), false).catch(() => setLanguage(DEFAULT, false));
}

const plurals = new Map<string, Intl.PluralRules>();
function pluralCategory(lang: string, n: number): Intl.LDMLPluralRule {
  let rules = plurals.get(lang);
  if (!rules) plurals.set(lang, (rules = new Intl.PluralRules(lang)));
  return rules.select(n);
}

const english = en as Translation;

function lookup(key: string, vars: TVars | undefined): string {
  const { lang, dict } = useI18n.getState();
  const count = vars?.count;
  if (typeof count === 'number') {
    const own = dict[`${key}_${pluralCategory(lang, count)}`] ?? dict[`${key}_other`];
    if (own !== undefined) return own;
    const base = english[`${key}_${pluralCategory(DEFAULT, count)}`] ?? english[`${key}_other`];
    if (base !== undefined) return base;
  }
  return dict[key] ?? english[key] ?? key;
}

/** Replaces `{name}` placeholders. Unknown placeholders are left as they are. */
export function interpolate(text: string, vars?: TVars): string {
  // `{product}` is the product's name in every string, and `{assistant}` the assistant's, unless a caller says otherwise
  const all: TVars = { product: BRAND.name, assistant: ASSISTANT, assistantShort: ASSISTANT_SHORT, ...vars };
  return text.replace(/\{(\w+)\}/g, (m, name: string) => (name in all ? String(all[name]) : m));
}

/** Translates a key into the current language, falling back to English. */
export function t(key: TKey, vars?: TVars): string {
  return interpolate(lookup(key, vars), vars);
}

/** The raw template for a key (placeholders not filled in), for rich text — see `rich.tsx`. */
export function template(key: TKey, vars?: TVars): string {
  return lookup(key, vars);
}

/** Re-renders the calling component when the language changes, and returns `t`. */
export function useT(): typeof t {
  useI18n((s) => s.lang);
  return t;
}

/** The current language code. */
export const useLanguage = () => useI18n((s) => s.lang);

/** The current text direction. */
export const isRTL = () => languageOf(useI18n.getState().lang)?.dir === 'rtl';

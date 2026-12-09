/**
 * Describing a locale well enough to render a picker.
 *
 * The names come from `Intl.DisplayNames` rather than from a table here, and
 * that is not only about saving maintenance. A hand-written table can hold one
 * name per language, so 'en-US', 'en-GB' and 'en-IN' all come out as "English"
 * — three identical rows in a menu, which is not a choice anybody can make.
 * `Intl` knows the region belongs in the name, and knows how to say it in every
 * language it is asked in.
 *
 * What stays hand-written is direction, which `Intl` does not expose, and a
 * fallback name for an environment whose ICU data does not cover a tag.
 */
import type { Direction, LocaleCode, LocaleDefinition } from './types';

/**
 * Languages written right to left, by base language.
 *
 * By base language because direction is a property of the script, not of the
 * region: 'ar-EG' and 'ar-MA' both run right to left, and enumerating regions
 * would be a list that is wrong the moment somebody adds one.
 */
const RTL_LANGUAGES = new Set(['ar', 'he', 'fa', 'ur', 'ps', 'sd', 'ug', 'yi', 'dv']);

/** Fallback names, for a runtime whose ICU data is trimmed. Base languages only — see above. */
const FALLBACK_NAMES: Record<string, { label: string; endonym: string }> = {
    en: { label: 'English', endonym: 'English' },
    es: { label: 'Spanish', endonym: 'Español' },
    fr: { label: 'French', endonym: 'Français' },
    de: { label: 'German', endonym: 'Deutsch' },
    pt: { label: 'Portuguese', endonym: 'Português' },
    hi: { label: 'Hindi', endonym: 'हिन्दी' },
    ta: { label: 'Tamil', endonym: 'தமிழ்' },
    bn: { label: 'Bengali', endonym: 'বাংলা' },
    id: { label: 'Indonesian', endonym: 'Bahasa Indonesia' },
    zh: { label: 'Chinese', endonym: '中文' },
    ja: { label: 'Japanese', endonym: '日本語' },
    ar: { label: 'Arabic', endonym: 'العربية' },
    he: { label: 'Hebrew', endonym: 'עברית' },
    ur: { label: 'Urdu', endonym: 'اردو' },
    fa: { label: 'Persian', endonym: 'فارسی' },
};

export function baseLanguageOf(code: LocaleCode): string {
    return code.split('-')[0]!.toLowerCase();
}

export function directionOf(code: LocaleCode): Direction {
    return RTL_LANGUAGES.has(baseLanguageOf(code)) ? 'rtl' : 'ltr';
}

/**
 * `Intl.DisplayNames` is expensive to construct and these are called per row of
 * a menu that reopens on every click.
 */
const displayNames = new Map<string, Intl.DisplayNames | null>();

function namesIn(locale: LocaleCode): Intl.DisplayNames | null {
    if (!displayNames.has(locale)) {
        try {
            // 'standard', not the default 'dialect': the data has dialect
            // names for some locales and not others, so a picker read
            // "American English" beside "Deutsch (Deutschland)". Standard
            // names every one the same way — "English (United States)".
            displayNames.set(locale, new Intl.DisplayNames([locale], { type: 'language', languageDisplay: 'standard' }));
        } catch {
            displayNames.set(locale, null);
        }
    }
    return displayNames.get(locale) ?? null;
}

function nameOf(code: LocaleCode, inLocale: LocaleCode, fallback: string): string {
    try {
        // `of` returns the tag itself when it knows nothing about it, which is
        // not a name — fall back rather than showing somebody "de-DE".
        const name = namesIn(inLocale)?.of(code);
        if (name && name !== code) return name;
    } catch {
        /* unsupported tag */
    }
    return fallback;
}

const described = new Map<LocaleCode, LocaleDefinition>();

/**
 * What we know about a locale tag.
 *
 * `endonym` is the language's name *in that language* — "Deutsch (Deutschland)",
 * not "German (Germany)". A language picker written in a language you cannot
 * read is a picker you cannot use, which is precisely the situation of the
 * person who needs it. `label` is the same name in English, for the row's second
 * line and for administrative screens.
 */
export function describeLocale(code: LocaleCode): LocaleDefinition {
    const cached = described.get(code);
    if (cached) return cached;

    const fallback = FALLBACK_NAMES[baseLanguageOf(code)];

    const definition: LocaleDefinition = {
        code,
        label: nameOf(code, 'en', fallback?.label ?? code),
        endonym: nameOf(code, code, fallback?.endonym ?? code),
        dir: directionOf(code),
    };

    described.set(code, definition);
    return definition;
}

/**
 * The best of `available` for this browser, or `fallback`.
 *
 * Exact tag first, then the base language — a browser asking for 'en-AU' should
 * get 'en-GB' over the deployment's default, which may be a language the person
 * does not read.
 */
export function negotiateLocale(
    preferred: readonly string[],
    available: readonly LocaleCode[],
    fallback: LocaleCode,
): LocaleCode {
    for (const want of preferred) {
        const exact = available.find((a) => a.toLowerCase() === want.toLowerCase());
        if (exact) return exact;

        const wantBase = baseLanguageOf(want);
        const byBase = available.find((a) => baseLanguageOf(a) === wantBase);
        if (byBase) return byBase;
    }
    return fallback;
}

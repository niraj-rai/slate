/**
 * Turning a catalog entry into a finished string: plural selection, then
 * placeholder substitution.
 */
import type { Catalog, LocaleCode, Message, TranslateValues } from './types';

/**
 * Keys already complained about.
 *
 * `translate` runs on every render of every string, so an unguarded warning for
 * one missing key is thousands of identical lines and a console nobody reads.
 * Warned unconditionally rather than behind a dev flag for the reason the rest
 * of this package does: it knows nothing about the bundler building it, so
 * there is no build-time constant to test — and a missing message is an
 * authoring mistake worth hearing about wherever it is found.
 */
const warned = new Set<string>();

function warnOnce(message: string): void {
    if (warned.has(message)) return;
    warned.add(message);
    console.warn(message);
}

type PluralSelector = Pick<Intl.PluralRules, 'select'>;

const pluralRules = new Map<LocaleCode, PluralSelector>();

/**
 * English's rule, for a runtime with no `Intl.PluralRules` at all — Hermes on
 * iOS, which the phone app runs on. One and everything else: right for
 * English, and for any other language `other` is the wording every catalogue
 * is required to have, so the sentence is still there.
 */
const ONE_OR_OTHER: PluralSelector = { select: (n: number) => (n === 1 ? 'one' : 'other') };

function rulesFor(locale: LocaleCode): PluralSelector {
    let rules = pluralRules.get(locale);
    if (!rules) {
        if (typeof Intl.PluralRules !== 'function') {
            rules = ONE_OR_OTHER;
        } else {
            try {
                rules = new Intl.PluralRules(locale);
            } catch {
                rules = new Intl.PluralRules('en');
            }
        }
        pluralRules.set(locale, rules);
    }
    return rules;
}

/**
 * Picks the wording for `count`.
 *
 * `other` is the safety net rather than a category we hope is present: a
 * translator who filled in only `one` and `other` for a language that also uses
 * `few` should get slightly-wrong grammar, not an empty string where a sentence
 * belongs.
 */
function selectPlural(message: Message, locale: LocaleCode, count: number | undefined): string {
    if (typeof message === 'string') return message;
    if (count === undefined) return message.other ?? '';

    const category = rulesFor(locale).select(count);
    return message[category] ?? message.other ?? '';
}

/**
 * Substitutes `{name}` from `values`.
 *
 * Numbers go through `Intl.NumberFormat`, so "1,240 rows" in English is
 * "1.240 rows" in German without every call site remembering to format first —
 * the commonest way an otherwise translated screen still reads as foreign.
 *
 * A placeholder with no matching value is left as written. Blanking it would
 * produce a sentence with a hole in it and no clue as to which key is at fault.
 */
function interpolate(template: string, values: TranslateValues | undefined, locale: LocaleCode): string {
    if (!values) return template;

    return template.replace(/\{(\w+)\}/g, (whole, name: string) => {
        const value = values[name];
        if (value === undefined) return whole;
        return typeof value === 'number' ? formatNumber(value, locale) : String(value);
    });
}

/**
 * The lookup itself: active locale, then source language, then the key.
 *
 * Returning the key rather than an empty string is deliberate. A screen missing
 * a translation should still be operable — a button reading
 * `loans.actions.approve` is ugly, but it is a button you can find, name in a
 * bug report, and grep for. An empty one is a dead end.
 */
/**
 * The message for a key, plural form chosen, placeholders left standing.
 *
 * The half of `translate` that rich interpolation needs: word order differs
 * between languages, so a sentence with emphasised values inside it cannot be
 * assembled from fragments at the call site — `Showing <b>1</b>–<b>13</b> of
 * <b>13</b>` has to be one translatable string, and the components go in
 * afterwards where the placeholders are.
 */
export function resolveTemplate(
    key: string,
    count: number | undefined,
    locale: LocaleCode,
    active: Catalog | undefined,
    base: Catalog | undefined,
): string | null {
    const message = active?.[key] ?? base?.[key];
    if (message === undefined) return null;
    return selectPlural(message, locale, count);
}

/** Splits a resolved template into literal text and the placeholder names between it. */
export function splitTemplate(template: string): { text: string; placeholder?: string }[] {
    const parts: { text: string; placeholder?: string }[] = [];
    const pattern = /\{(\w+)\}/g;

    let cursor = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(template)) !== null) {
        if (match.index > cursor) parts.push({ text: template.slice(cursor, match.index) });
        parts.push({ text: match[0]!, placeholder: match[1]! });
        cursor = match.index + match[0]!.length;
    }
    if (cursor < template.length) parts.push({ text: template.slice(cursor) });

    return parts;
}

export function translate(
    key: string,
    values: TranslateValues | undefined,
    locale: LocaleCode,
    active: Catalog | undefined,
    base: Catalog | undefined,
): string {
    const message = active?.[key] ?? base?.[key];
    if (message === undefined) {
        warnOnce(`[slate/ui] i18n: no message "${key}" in any catalog (locale "${locale}").`);
        return key;
    }
    return interpolate(selectPlural(message, locale, values?.count), values, locale);
}

const numberFormats = new Map<string, Intl.NumberFormat>();

function numberFormat(locale: LocaleCode, options?: Intl.NumberFormatOptions): Intl.NumberFormat {
    // Formatter construction is the expensive part of Intl, and these are called
    // per cell of a table. Cached on the arguments that define them.
    const cacheKey = `${locale}|${JSON.stringify(options ?? {})}`;
    let format = numberFormats.get(cacheKey);
    if (!format) {
        try {
            format = new Intl.NumberFormat(locale, options);
        } catch {
            format = new Intl.NumberFormat('en', options);
        }
        numberFormats.set(cacheKey, format);
    }
    return format;
}

export function formatNumber(value: number, locale: LocaleCode, options?: Intl.NumberFormatOptions): string {
    return numberFormat(locale, options).format(value);
}

export function formatCurrency(
    value: number,
    locale: LocaleCode,
    currency: string,
    options?: Intl.NumberFormatOptions,
): string {
    return numberFormat(locale, { style: 'currency', currency, ...options }).format(value);
}

export function formatDate(
    value: Date | string | number,
    locale: LocaleCode,
    options?: Intl.DateTimeFormatOptions,
): string {
    const date = value instanceof Date ? value : new Date(value);
    try {
        return new Intl.DateTimeFormat(locale, options).format(date);
    } catch {
        return new Intl.DateTimeFormat('en', options).format(date);
    }
}

const RELATIVE_UNITS: readonly [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 31_536_000_000],
    ['month', 2_592_000_000],
    ['week', 604_800_000],
    ['day', 86_400_000],
    ['hour', 3_600_000],
    ['minute', 60_000],
    ['second', 1000],
];

/**
 * "3 days ago", in the reader's language.
 *
 * Every console grows a hand-rolled version of this and every one of them is
 * English-only, because the phrasing is baked into the string concatenation.
 * `Intl.RelativeTimeFormat` knows the phrasing for every locale.
 */
export function formatRelativeTime(
    value: Date | string | number,
    locale: LocaleCode,
    now: Date = new Date(),
): string {
    const date = value instanceof Date ? value : new Date(value);
    const deltaMs = date.getTime() - now.getTime();

    // No formatter at all — Hermes on iOS. The date itself, in the reader's
    // language, says when without needing words this runtime cannot supply.
    if (typeof Intl.RelativeTimeFormat !== 'function') {
        return formatDate(date, locale, { dateStyle: 'medium' });
    }

    let formatter: Intl.RelativeTimeFormat;
    try {
        formatter = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    } catch {
        formatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
    }

    for (const [unit, ms] of RELATIVE_UNITS) {
        if (Math.abs(deltaMs) >= ms) return formatter.format(Math.round(deltaMs / ms), unit);
    }
    return formatter.format(0, 'second');
}

/**
 * "Approved, Funded and Closed" — a list joined the way the locale joins lists.
 *
 * The Oxford comma is a locale rule, not a house style, and `', '` is wrong in
 * most languages.
 */
export function formatList(
    items: readonly string[],
    locale: LocaleCode,
    type: Intl.ListFormatType = 'conjunction',
): string {
    try {
        return new Intl.ListFormat(locale, { style: 'long', type }).format(items);
    } catch {
        return items.join(', ');
    }
}

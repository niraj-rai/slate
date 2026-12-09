/**
 * The i18n contract: what a message is, and how an app hands us its messages.
 *
 * Deliberately small. The engine here does lookup, interpolation, plural
 * selection and direction — everything else a translation library usually
 * carries (its own date formatting, its own number formatting, its own plural
 * tables) is `Intl`, which the browser already ships and which is correct for
 * every locale rather than the ones a bundled table happened to cover.
 */

/**
 * A BCP 47 tag — 'en', 'en-GB', 'de-DE', 'ar-EG'.
 *
 * Kept as a plain string rather than a union of the locales we ship today,
 * because the set of locales is a deployment's decision and a union here would
 * make adding one a change to the framework.
 */
export type LocaleCode = string;

/** Which way the script runs. Applied to `<html dir>`; Tailwind's logical properties do the rest. */
export type Direction = 'ltr' | 'rtl';

/**
 * One locale a deployment can offer.
 *
 * `endonym` is the language's name *in that language* — "Deutsch", not "German".
 * A language picker written in a language you cannot read is a picker you
 * cannot use, which is precisely the situation of the person who needs it.
 */
export interface LocaleDefinition {
    code: LocaleCode;
    /** English name, for administrative screens and logs. */
    label: string;
    /** The language's own name for itself, for the picker. */
    endonym: string;
    dir: Direction;
}

/**
 * One translatable message.
 *
 * A plain string in the ordinary case. An object when the wording depends on a
 * count, keyed by the CLDR plural categories `Intl.PluralRules` returns for the
 * locale — which is why this cannot be the familiar `{ one, other }` pair:
 * Arabic uses six categories, Polish three, Japanese one, and a hand-rolled
 * singular/plural check is wrong in most of the world. Even inside the locales
 * shipped here it earns itself: French "mois" is invariable, so both forms are
 * the same word, and the catalog says so rather than the code guessing.
 */
export type Message = string | Partial<Record<Intl.LDMLPluralRule, string>>;

/** A namespace's messages for one locale, flat keys: `'status.approved'`. */
export type Catalog = Record<string, Message>;

/** Defers a translation catalog to its own chunk — React.lazy's signature, for the same reason. */
export type CatalogLoader = () => Promise<{ default: Catalog }>;

/**
 * One namespace's messages, as a module or an app contributes them.
 *
 * `base` is not optional and is not lazy, and that is the whole design. It is
 * the source language, bundled synchronously, so `t()` has something correct to
 * return on the very first render — no flash of raw `loans.status.approved`
 * while a chunk is in flight, and no async cost at all for the people reading
 * the app in the language it was written in. Translations arrive over the wire
 * and swap in when they land.
 *
 * It also makes the opt-in you'd want: a module ships `base` and is a normal
 * module. Adding `translations` is the entire act of supporting a language.
 */
export interface MessageSource {
    /** Lookup scope — a module's id, or 'common' for the shell's own strings. */
    namespace: string;
    /** The source language, always present, always synchronous. */
    base: Catalog;
    /** locale code → loader. A locale absent here falls back to `base`. */
    translations?: Record<LocaleCode, CatalogLoader>;
}

/** Values substituted into `{placeholders}`; `count` additionally selects the plural form. */
export type TranslateValues = Record<string, string | number> & { count?: number };

/** Looks up a key in the bound namespace and returns display-ready text. */
export type TranslateFn = (key: string, values?: TranslateValues) => string;

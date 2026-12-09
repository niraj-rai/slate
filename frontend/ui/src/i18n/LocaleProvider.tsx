/**
 * The active language, and the catalogs that go with it.
 *
 * Sits beside ThemeProvider in the provider stack and works the same way: the
 * app supplies configuration, the framework owns the mechanism, and every
 * primitive downstream gets the behaviour without knowing it happened.
 */
import {
    Fragment,
    createContext,
    useCallback,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import { describeLocale, negotiateLocale } from './locales';
import {
    formatCurrency,
    formatDate,
    formatList,
    formatNumber,
    formatRelativeTime,
    resolveTemplate,
    splitTemplate,
    translate,
} from './format';
import type {
    Catalog,
    Direction,
    LocaleCode,
    LocaleDefinition,
    MessageSource,
    TranslateFn,
    TranslateValues,
} from './types';

interface LocaleContextValue {
    locale: LocaleCode;
    /** The language the catalogs are written in — what everything falls back to. */
    sourceLocale: LocaleCode;
    dir: Direction;
    /** What this deployment offers, described well enough to render a picker. */
    locales: LocaleDefinition[];
    /** The person chose this. Persists it and fires `onLocaleChange`. */
    setLocale: (locale: LocaleCode) => void;
    /**
     * Something else already decided this — a resolved server setting, say.
     *
     * Distinct from `setLocale` because it must not echo: `onLocaleChange`
     * exists to write a choice back, and calling it with a value that just
     * arrived from the server would write the server's own answer back to it on
     * every load.
     */
    adoptLocale: (locale: LocaleCode) => void;
    /** True while catalogs for a newly chosen locale are still arriving. */
    loading: boolean;
    translate: (namespace: string, key: string, values?: TranslateValues) => string;
    /**
     * As `translate`, but the substituted values may be React nodes.
     *
     * For a sentence with something emphasised inside it. Assembling those from
     * fragments at the call site bakes English word order into the layout, and
     * the first language that puts the verb elsewhere renders nonsense; this
     * keeps the sentence whole in the catalog and drops the nodes in wherever
     * the translator put the placeholders.
     */
    translateNodes: (namespace: string, key: string, values: Record<string, ReactNode>) => ReactNode[];
    formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
    formatCurrency: (value: number, currency: string, options?: Intl.NumberFormatOptions) => string;
    formatDate: (value: Date | string | number, options?: Intl.DateTimeFormatOptions) => string;
    formatRelativeTime: (value: Date | string | number) => string;
    formatList: (items: readonly string[], type?: Intl.ListFormatType) => string;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

/** `dir` must be on the element before the frame that uses it paints, or the first frame is mirrored wrong. */
const useBeforePaintEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

function readStoredLocale(storageKey: string): LocaleCode | null {
    if (typeof window === 'undefined') return null;
    try {
        return window.localStorage.getItem(storageKey);
    } catch {
        return null; /* private mode */
    }
}

export interface LocaleProviderProps {
    children: ReactNode;
    /**
     * Every namespace's messages, from module manifests and from the app itself.
     *
     * Read once on mount. Modules are compile-time, so the set does not change
     * during a session, and treating it as reactive would mean re-running
     * catalog loads on every render of the app root.
     */
    sources: MessageSource[];
    /**
     * Which locales this deployment offers, in picker order.
     *
     * Defaults to the source language alone, which is the honest default: an
     * app that has translated nothing should not offer languages it does not
     * have. Widening this is the act of shipping a language.
     */
    locales?: LocaleCode[];
    /** The language `MessageSource.base` is written in. */
    sourceLocale?: LocaleCode;
    /**
     * Forces a locale, e.g. from a resolved user setting. Leave undefined to let
     * the provider choose: stored choice, then the browser's languages, then
     * the source language.
     */
    locale?: LocaleCode;
    /** localStorage key for the chosen locale — namespace per app. */
    storageKey?: string;
    /** Called when the person picks a language, so the app can persist it server-side. */
    onLocaleChange?: (locale: LocaleCode) => void;
}

export function LocaleProvider({
    children,
    sources,
    locales,
    sourceLocale = 'en',
    locale: controlledLocale,
    storageKey = 'slate-ui-locale',
    onLocaleChange,
}: LocaleProviderProps) {
    // Captured once: see `sources` above.
    const sourcesRef = useRef(sources);

    const available = useMemo(() => locales ?? [sourceLocale], [locales, sourceLocale]);

    const baseCatalogs = useMemo(() => {
        const byNamespace = new Map<string, Catalog>();
        for (const source of sourcesRef.current) {
            // Merged rather than replaced, so an app can add keys to a namespace
            // a module already contributes without owning the whole thing.
            byNamespace.set(source.namespace, { ...byNamespace.get(source.namespace), ...source.base });
        }
        return byNamespace;
    }, []);

    const [uncontrolledLocale, setUncontrolledLocale] = useState<LocaleCode>(() => {
        const stored = readStoredLocale(storageKey);
        if (stored && available.includes(stored)) return stored;

        const preferred =
            typeof navigator !== 'undefined' ? (navigator.languages ?? [navigator.language]) : [];
        return negotiateLocale(preferred.filter(Boolean), available, sourceLocale);
    });

    const locale = controlledLocale ?? uncontrolledLocale;
    const definition = useMemo(() => describeLocale(locale), [locale]);
    /** 'de' from 'de-DE' — the granularity catalogs are keyed at. */
    const baseLanguage = useMemo(() => locale.split('-')[0]!, [locale]);

    /**
     * Loaded translations, keyed `locale|namespace`.
     *
     * Held in state rather than a ref because arrival must repaint: the whole
     * point is that the source language shows immediately and the translation
     * replaces it a moment later.
     */
    const [loaded, setLoaded] = useState<Map<string, Catalog>>(() => new Map());
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        // Nothing to fetch when the reader's language is the one the catalogs
        // are written in — including 'en-GB' against an 'en' source.
        if (baseLanguage === sourceLocale.split('-')[0]) {
            setLoading(false);
            return;
        }

        const pending = sourcesRef.current
            .map((source) => {
                // Exact tag first, then the base language. Formatting is
                // region-sensitive and takes the full tag — 'en-GB' writes dates
                // differently from 'en-US' — but wording usually is not, so
                // 'de-DE' reads the 'de' catalog and one file serves every
                // region that speaks the language. A source that genuinely needs
                // regional wording still declares the full tag and wins here.
                const loader = source.translations?.[locale] ?? source.translations?.[baseLanguage];
                return loader ? { namespace: source.namespace, loader } : null;
            })
            .filter(
                (entry): entry is { namespace: string; loader: () => Promise<{ default: Catalog }> } =>
                    entry !== null,
            )
            // Already in hand from an earlier switch — catalogs are immutable, so
            // coming back to a language costs nothing the second time.
            .filter((entry) => !loaded.has(`${locale}|${entry.namespace}`));

        if (pending.length === 0) {
            setLoading(false);
            return;
        }

        let cancelled = false;
        setLoading(true);

        void Promise.all(
            pending.map(async (entry) => {
                try {
                    return { namespace: entry.namespace, catalog: (await entry.loader()).default };
                } catch (error) {
                    // One namespace failing to load must not take the language
                    // with it: that module renders in the source language and
                    // the rest of the app is still translated.
                    console.error(`[i18n] failed to load "${entry.namespace}" for "${locale}"`, error);
                    return null;
                }
            }),
        ).then((results) => {
            if (cancelled) return;
            setLoaded((prev) => {
                const next = new Map(prev);
                for (const result of results) {
                    if (result) next.set(`${locale}|${result.namespace}`, result.catalog);
                }
                return next;
            });
            setLoading(false);
        });

        return () => {
            cancelled = true;
        };
        // `loaded` is read to skip work already done, not to trigger this —
        // depending on it would re-run the effect with the results it just set.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [locale, baseLanguage, sourceLocale]);

    useBeforePaintEffect(() => {
        const root = document.documentElement;
        root.setAttribute('lang', locale);
        root.setAttribute('dir', definition.dir);
    }, [locale, definition.dir]);

    const setLocale = useCallback(
        (next: LocaleCode) => {
            setUncontrolledLocale(next);
            try {
                window.localStorage.setItem(storageKey, next);
            } catch {
                /* ignore */
            }
            onLocaleChange?.(next);
        },
        [storageKey, onLocaleChange],
    );

    const adoptLocale = useCallback((next: LocaleCode) => setUncontrolledLocale(next), []);

    const value = useMemo<LocaleContextValue>(() => {
        const describedLocales = available.map(describeLocale);

        return {
            locale,
            sourceLocale,
            dir: definition.dir,
            locales: describedLocales,
            setLocale,
            adoptLocale,
            loading,
            translate: (namespace, key, values) =>
                translate(
                    key,
                    values,
                    locale,
                    loaded.get(`${locale}|${namespace}`),
                    baseCatalogs.get(namespace),
                ),
            translateNodes: (namespace, key, values) => {
                const template = resolveTemplate(
                    key,
                    typeof values.count === 'number' ? values.count : undefined,
                    locale,
                    loaded.get(`${locale}|${namespace}`),
                    baseCatalogs.get(namespace),
                );
                // Same fallback as `translate`: a missing key renders as the key,
                // which is findable and greppable rather than a blank sentence.
                if (template === null) return [key];

                return splitTemplate(template).map((part, index) => {
                    const value = part.placeholder ? values[part.placeholder] : undefined;
                    const content = value ?? part.text;
                    // Parts come from one split of one string, so the index is a
                    // stable identity for this render and every re-render of it.
                    return <Fragment key={index}>{content}</Fragment>;
                });
            },
            formatNumber: (v, options) => formatNumber(v, locale, options),
            formatCurrency: (v, currency, options) => formatCurrency(v, locale, currency, options),
            formatDate: (v, options) => formatDate(v, locale, options),
            formatRelativeTime: (v) => formatRelativeTime(v, locale),
            formatList: (items, type) => formatList(items, locale, type),
        };
    }, [
        locale,
        sourceLocale,
        definition.dir,
        available,
        setLocale,
        adoptLocale,
        loading,
        loaded,
        baseCatalogs,
    ]);

    return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

/**
 * The locale itself, plus the locale-aware formatters.
 *
 * For everything that isn't a message: money in a table cell, a timestamp in a
 * detail header, a row count.
 */
export function useLocale(): LocaleContextValue {
    const ctx = useContext(LocaleContext);
    if (!ctx) throw new Error('useLocale must be used within a LocaleProvider');
    return ctx;
}

/**
 * The translator for one namespace.
 *
 * Namespaced rather than global because a module's keys are the module's own:
 * `useT('loans')` and `useT('collections')` can both have a `status.closed`
 * without either team consulting the other, and a module dropped from the build
 * takes its keys with it.
 *
 * ```tsx
 * const { t } = useT('loans');
 * t('status.approved');            // "Approved"
 * t('rows.count', { count: 3 });   // "3 rows", pluralised per locale
 * ```
 */
export function useT(namespace: string): {
    t: TranslateFn;
    /** `t` for a sentence with React nodes inside it. See `translateNodes`. */
    tNodes: (key: string, values: Record<string, ReactNode>) => ReactNode[];
    locale: LocaleCode;
    dir: Direction;
} {
    const ctx = useLocale();
    const t = useCallback<TranslateFn>(
        (key, values) => ctx.translate(namespace, key, values),
        [ctx, namespace],
    );
    const tNodes = useCallback(
        (key: string, values: Record<string, ReactNode>) => ctx.translateNodes(namespace, key, values),
        [ctx, namespace],
    );
    return { t, tNodes, locale: ctx.locale, dir: ctx.dir };
}

/**
 * The locale context when there may not be one.
 *
 * For primitives in this package that must work in an app which has not adopted
 * i18n at all — they take an optional label prop, fall back to English, and
 * neither the app nor the primitive has to care.
 */
export function useOptionalLocale(): LocaleContextValue | null {
    return useContext(LocaleContext);
}

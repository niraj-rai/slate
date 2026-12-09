import { useCallback, type ReactNode } from 'react';
import { resolveTemplate, splitTemplate, translate } from './format';
import { translateLabel } from './labels';
import { useOptionalLocale } from './LocaleProvider';
import { UI_NAMESPACE } from './messages';
import en from './messages/en';
import type { TranslateValues } from './types';

/**
 * The framework's own strings, for components inside `@slate/ui`.
 *
 * Distinct from `useT` in the one way that matters here: it does not require a
 * `LocaleProvider`. Pagination and empty states are in every app that uses this
 * package, including the ones that have adopted none of this — and a primitive
 * that throws "must be used within a LocaleProvider" would make the i18n
 * capability compulsory rather than optional, which is the opposite of the
 * arrangement. Without a provider it reads the bundled English catalog
 * directly.
 */
export function useUiT(): {
    t: (key: string, values?: TranslateValues) => string;
    tNodes: (key: string, values: Record<string, ReactNode>) => ReactNode[];
    /**
     * A label that lives in data — a manifest's `title` with its `titleKey`, a
     * suggestion's `label` with its `labelKey`. The key is `namespace:key`;
     * without one, or without a provider, or when the catalog lacks it, the
     * plain text comes back untouched. See `translateLabel`.
     */
    label: (text: string, key: string | undefined) => string;
    /**
     * The active locale, for `Intl` calls. Undefined without a provider, which
     * `Intl` reads as the runtime's own language — what these components did
     * before there was a locale to ask.
     */
    locale: string | undefined;
} {
    const ctx = useOptionalLocale();

    const t = useCallback(
        (key: string, values?: TranslateValues) =>
            ctx ? ctx.translate(UI_NAMESPACE, key, values) : translate(key, values, 'en', undefined, en),
        [ctx],
    );

    const tNodes = useCallback(
        (key: string, values: Record<string, ReactNode>): ReactNode[] => {
            if (ctx) return ctx.translateNodes(UI_NAMESPACE, key, values);

            const template = resolveTemplate(key, undefined, 'en', undefined, en);
            if (template === null) return [key];
            return splitTemplate(template).map(
                (part) => (part.placeholder ? values[part.placeholder] : part.text) ?? part.text,
            );
        },
        [ctx],
    );

    const label = useCallback(
        (text: string, key: string | undefined) =>
            ctx && key ? translateLabel(text, key, (namespace, k) => ctx.translate(namespace, k)) : text,
        [ctx],
    );

    return { t, tNodes, label, locale: ctx?.locale };
}

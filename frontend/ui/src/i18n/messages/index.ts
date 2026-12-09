import type { MessageSource } from '../types';
import en from './en';

/**
 * The namespace the framework's own strings live under.
 *
 * Prefixed so it cannot collide with a module id: an app is free to have a
 * module called `common`, and the chrome must not be at its mercy.
 */
export const UI_NAMESPACE = 'slate.ui';

/**
 * The framework's chrome, ready to hand to `LocaleProvider`.
 *
 * An app composes this with its own sources:
 *
 * ```ts
 * <LocaleProvider sources={[UI_MESSAGES, ...registry.getMessageSources()]} />
 * ```
 *
 * The translations are lazy for the same reason a module's are — an English
 * deployment never fetches them.
 */
export const UI_MESSAGES: MessageSource = {
    namespace: UI_NAMESPACE,
    base: en,
    translations: {
        es: () => import('./es'),
        fr: () => import('./fr'),
        de: () => import('./de'),
    },
};

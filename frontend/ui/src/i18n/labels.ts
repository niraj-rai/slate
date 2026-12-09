/**
 * Translating labels that live in data rather than in JSX.
 *
 * Nav items and module tabs are declared as plain objects in manifests, far
 * from any component and long before there is a locale. These helpers close
 * that gap: the manifest carries a key, the app resolves it once at the point
 * it hands the data to the shell.
 */
import type { NavItemConfig } from '../layout/types';

/**
 * Resolves a `namespace:key` label, falling back to the source-language text.
 *
 * The fallback is the reason this is safe to adopt one module at a time: an
 * item with no `labelKey` returns its `label` untouched, and one whose key is
 * missing from the catalog returns its `label` rather than the key — a sidebar
 * is not a place to discover a translation gap.
 */
export function translateLabel(
    label: string,
    labelKey: string | undefined,
    translate: (namespace: string, key: string) => string,
): string {
    if (!labelKey) return label;

    const separator = labelKey.indexOf(':');
    if (separator < 1) return label;

    const namespace = labelKey.slice(0, separator);
    const key = labelKey.slice(separator + 1);

    const resolved = translate(namespace, key);
    // `translate` returns the key when it finds nothing, which here means the
    // module declared a key its catalog does not have.
    return resolved === key ? label : resolved;
}

/** `translateLabel` over a nav tree, children included. Returns a new tree; the input is untouched. */
export function translateNavItems(
    items: NavItemConfig[],
    translate: (namespace: string, key: string) => string,
): NavItemConfig[] {
    return items.map((item) => ({
        ...item,
        label: translateLabel(item.label, item.labelKey, translate),
        children: item.children ? translateNavItems(item.children, translate) : undefined,
    }));
}

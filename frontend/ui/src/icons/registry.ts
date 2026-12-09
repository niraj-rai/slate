import { createElement, useEffect, useState, type ComponentType } from 'react';
import dynamicIconImports from 'lucide-react/dynamicIconImports';
import { ICON_ALIASES } from './aliases';

export type IconComponent = ComponentType<{ className?: string }>;

type IconFile = keyof typeof dynamicIconImports;

/**
 * The file an icon is kept in, from its export name: "LayoutDashboard" is
 * layout-dashboard, "Grid2x2" grid-2x2 — or, for a renamed icon kept under its
 * old name, whatever the alias table says ("AlertTriangle" is triangle-alert).
 * The same rule scripts/generate-icon-aliases.mjs applies.
 */
function fileNameOf(name: string): IconFile | undefined {
    const bare = name.replace(/Icon$/, '').replace(/^Lucide/, '');
    const file =
        ICON_ALIASES[bare] ??
        bare
            .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
            .replace(/([a-zA-Z])([0-9])/g, '$1-$2')
            .toLowerCase();
    return file in dynamicIconImports ? (file as IconFile) : undefined;
}

/** Icons already fetched, so a second use of one draws at once. */
const fetched = new Map<IconFile, IconComponent>();

/** One component per icon, so React sees the same component for the same name. */
const components = new Map<IconFile, IconComponent>();

/**
 * An icon that fetches itself the first time it is drawn.
 *
 * <b>Why not the whole catalogue.</b> Icons are named by string — in a
 * module's manifest, in a Copilot card, in a setting the server sends — so
 * nothing at build time can say which are used, and importing them by name
 * meant every one of lucide's ~1,500 went into the app's first download (1.2 MB
 * of source, before anything else). Each is now its own file of a few hundred
 * bytes, fetched when something first draws it.
 *
 * Until it arrives, an empty `<svg>` with the same class holds its place, so a
 * row does not shift when the icon lands.
 */
function lazyIcon(file: IconFile): IconComponent {
    const existing = components.get(file);
    if (existing) return existing;

    function LazyIcon(props: { className?: string }) {
        const [Icon, setIcon] = useState<IconComponent | undefined>(() => fetched.get(file));

        useEffect(() => {
            if (Icon) return;
            let live = true;
            dynamicIconImports[file]().then((module) => {
                const loaded = module.default as IconComponent;
                fetched.set(file, loaded);
                if (live) setIcon(() => loaded);
            });
            return () => {
                live = false;
            };
        }, [Icon]);

        return Icon
            ? createElement(Icon, props)
            : createElement('svg', {
                  className: props.className,
                  width: 24,
                  height: 24,
                  viewBox: '0 0 24 24',
                  'aria-hidden': true,
              });
    }
    LazyIcon.displayName = `LazyIcon(${file})`;

    components.set(file, LazyIcon);
    return LazyIcon;
}

/**
 * Resolves a lucide-react icon by its export name (e.g. "LayoutDashboard").
 * Lets `NavItemConfig.icon` / `ActionDef.icon` reference any icon in the full
 * lucide catalog as a plain string — fully JSON-serializable, no per-app icon
 * map required. Apps that want a curated/renamed set can still pass their own
 * `IconMap` to `PageShell`/`ActionBar`/etc.; that takes precedence when given.
 *
 * Undefined for a name lucide does not have, as before.
 */
export function resolveIcon(name: string): IconComponent | undefined {
    const file = fileNameOf(name);
    return file ? lazyIcon(file) : undefined;
}

/** Looks up `key` in an optional app-supplied map first, falling back to the full lucide catalog by name. */
export function getIcon(
    key: string | undefined,
    iconMap?: Record<string, IconComponent>,
): IconComponent | undefined {
    if (!key) return undefined;
    return iconMap?.[key] ?? resolveIcon(key);
}

import type { WidgetDefinition, WidgetSurface } from './types';

/**
 * Every widget the installed modules contribute.
 *
 * The same shape as the module registry and for the same reason: a module
 * declares what it offers, the host collects it, and nothing has a hand-written
 * list of what exists. A module removed from the build takes its widgets with
 * it, and no page needs editing.
 */
export interface WidgetRegistry {
    register(widget: WidgetDefinition): void;
    registerAll(widgets: WidgetDefinition[]): void;

    get(id: string): WidgetDefinition | undefined;
    getAll(): WidgetDefinition[];

    /** Widgets that make sense on a given page. */
    forSurface(surface: WidgetSurface): WidgetDefinition[];
}

export function createWidgetRegistry(): WidgetRegistry {
    const widgets = new Map<string, WidgetDefinition>();

    return {
        register(widget) {
            if (widgets.has(widget.id)) {
                // Loud, because the second registration silently replacing the
                // first is a bug that only shows up as the wrong chart in the
                // wrong place.
                throw new Error(
                    `Widget '${widget.id}' is already registered by module ` +
                        `'${widgets.get(widget.id)!.module}'. Widget ids must be unique.`,
                );
            }
            widgets.set(widget.id, widget);
        },

        registerAll(list) {
            list.forEach((w) => this.register(w));
        },

        get: (id) => widgets.get(id),
        getAll: () => [...widgets.values()],

        forSurface(surface) {
            return [...widgets.values()].filter((w) => {
                // No declared surfaces means anywhere. Most widgets are specific,
                // but a handful genuinely are not, and forcing every author to
                // enumerate every page would make adding a page a change to every
                // widget.
                if (!w.surfaces || w.surfaces.length === 0) return true;
                return w.surfaces.includes('global') || w.surfaces.includes(surface);
            });
        },
    };
}

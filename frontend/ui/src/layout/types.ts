import type { ComponentType, ReactNode } from 'react';
import type { Permission } from '../rbac/types';

/** JSON-serializable nav config — icons are string keys into an app-supplied icon map (JSX isn't serializable). */
export interface NavItemConfig {
    id: string;
    /**
     * What the sidebar shows. Always present, and in the source language.
     *
     * It stays required with `labelKey` alongside it rather than becoming one or
     * the other, because a module that never translates anything must keep
     * working unchanged — and because a label that failed to resolve should fall
     * back to real words rather than to a key.
     */
    label: string;
    /**
     * Translation key for `label`, qualified as `namespace:key`
     * (`'loans:nav.title'`).
     *
     * Qualified rather than bare because nav items are flattened across every
     * module before anything renders them, so by the time a label needs
     * translating there is nothing left to say which module it came from.
     * Resolved by `translateNavItems`, which the app calls — the framework
     * carries the key, the app decides whether to look it up.
     */
    labelKey?: string;
    /**
     * A shorter name for the phone's bottom bar, where five items share the
     * width of a phone and a long label is cut to "Agents & wo…". The menu,
     * the breadcrumb and the More sheet keep `label`.
     */
    shortLabel?: string;
    icon?: string;
    path: string;
    /**
     * A heading this item sits under, e.g. `'Platform'`.
     *
     * <b>Consecutive items sharing one become a block, rather than every item
     * with that group being gathered into one.</b> Order stays the module's:
     * the nav is assembled from manifests in their declared order, and
     * rearranging it by group would let one module's heading pull another
     * module's items up the list.
     *
     * Ungrouped items render as they always have, so a console that does not
     * use this is unchanged. Omit it unless there is a real boundary to draw —
     * a heading over every item is a heading that says nothing, and the AI
     * studio's reason for wanting one is specific: most of its nav means "in
     * this workspace" and a few items mean "for every workspace", which is not
     * a difference a reader can infer from the labels.
     */
    group?: string;

    /**
     * Where this item sits, overriding its module's own order.
     *
     * <b>Because a module's nav items are not always one block.</b> Order is a
     * property of a module, so everything one module contributes arrives
     * together — which is right until a console wants one module's screen
     * between two of another's. The AI studio's registry contributes four items
     * and two of them belong at the far end of the menu, beside the things they
     * are read with rather than beside the things they were written with.
     *
     * Unset, an item takes its module's order, so a console that does not use
     * this is unchanged. Ties break the way they always did: by the order
     * modules registered, then by declaration within a module.
     */
    order?: number;
    permission?: Permission | Permission[];
    children?: NavItemConfig[];
    badge?: string | number;
    /**
     * Second key of this destination's "go to" sequence — `'L'` binds `G` then
     * `L`. One character; the shell owns the `G` prefix so a module never has
     * to know what the others chose for theirs.
     *
     * Declared here rather than in a table in the shell for the same reason
     * the nav item itself is: adding a section is adding a folder.
     */
    shortcut?: string;
}

/**
 * Minimal router surface `PageShell` needs — pass your app's real router's
 * `Link` component and an `useActivePath()` hook that returns the current
 * pathname. Keeps `PageShell` from hard-locking to one router implementation.
 */
export interface RouterAdapter {
    Link: ComponentType<{ to: string; className?: string; children?: ReactNode }>;
    useActivePath: () => string;
}

/** Maps a NavItemConfig.icon string key to a renderable icon component. */
export type IconMap = Record<string, ComponentType<{ className?: string }>>;

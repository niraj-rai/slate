import type { ComponentType } from 'react';
import type { Permission } from '../rbac/types';

/**
 * How much room a widget takes.
 *
 * A fixed scale rather than free resizing. Arbitrary pixel sizes give every user
 * a slightly different broken layout and make it impossible for a widget author
 * to design for anything; four named sizes let a widget say "I am a number" or
 * "I am a chart" and be laid out coherently next to widgets that say something
 * else.
 *
 * The names describe the shape, not the pixels — a `wide` widget is wide at
 * every breakpoint, and how wide is the grid's business.
 */
export type WidgetSize = 'small' | 'medium' | 'wide' | 'large';

/**
 * Columns and rows each size occupies in the twelve-column grid.
 *
 * <b>Not what places a cell — see <see cref="WIDGET_SPAN_CLASSES"/> for that.</b>
 * These numbers describe a size in the abstract and are read by things that
 * reason about one: auto-arrange sorts by them, and a copilot block computes its
 * height from the rows.
 */
export const WIDGET_SPANS: Record<WidgetSize, { columns: number; rows: number }> = {
    small: { columns: 3, rows: 1 },
    medium: { columns: 6, rows: 1 },
    wide: { columns: 12, rows: 1 },
    large: { columns: 6, rows: 2 },
};

/**
 * What actually places a cell, as classes rather than as a computed span.
 *
 * <b>An inline `grid-column: span N` cannot be overridden by a breakpoint, and
 * that is the whole of the bug this replaces.</b> The grid is one column on a
 * phone, six from `sm`, twelve from `xl`; a cell carrying `span 6` as a style
 * kept it at every width, and below `sm` the browser answered by inventing five
 * implicit columns to put it in. Two `medium` panels then sat side by side on a
 * 375px screen at 101px and 226px, with their titles clipped — on every board in
 * every product, since the grid was written.
 *
 * <b>The set is closed, which is what makes this possible at all.</b>
 * <see cref="WidgetSize"/> has four members, so the classes can be written out
 * and Tailwind can see them at build time. The original comment was right that a
 * computed span is invisible to the scanner, and wrong that the span had to be
 * computed.
 *
 * Only the sub-`sm` behaviour changes: everything becomes full width, which is
 * what a single-column grid meant in the first place. At `sm` and above each
 * size occupies exactly what it did before.
 */
export const WIDGET_SPAN_CLASSES: Record<WidgetSize, string> = {
    // A quarter of a wide grid, half of a narrow one, and the whole of a phone.
    small: 'col-span-full sm:col-span-3',

    // Half at `xl`. At `sm` the grid is six columns, so a medium is the row —
    // two side by side at 700px would be two 300px panels, which is a chart
    // nobody can read rather than two columns of information.
    medium: 'col-span-full sm:col-span-6',

    wide: 'col-span-full sm:col-span-6 xl:col-span-12',

    // A medium that is twice as tall. The row span is unconditional: a tall
    // card on a phone is a tall card, and the widget inside it was built
    // expecting the height.
    large: 'col-span-full sm:col-span-6 row-span-2',
};

/**
 * Which band of the page a widget belongs to.
 *
 * A page has two: a KPI band across the top, and the board beneath it. The
 * split is the widget's own property rather than a placement's, because it is
 * a fact about what the widget *is* — a single figure or a panel — and not
 * something a user should be able to get wrong by dragging.
 *
 * Without it, the four numbers someone opens the page to read end up
 * interleaved with charts, in whatever order the widgets were added.
 */
export type WidgetZone = 'kpi' | 'board';

/**
 * How tall one grid row is in each band.
 *
 * Fixed rather than content-sized, so a `large` widget spanning two rows is
 * exactly twice a `small` one and the band has a flat top and bottom edge.
 */
export const ZONE_ROW_HEIGHT: Record<WidgetZone, string> = {
    kpi: '7rem',
    // Enough for a panel's header plus a plot that still reads as a plot. The
    // grid holds cells to exactly this, so a widget with more content than fits
    // scrolls inside itself rather than pushing the row — and the page — taller.
    board: '16rem',
};

/**
 * Something a module contributes to a dashboard.
 *
 * Declared as data with a lazy component, exactly like a module's routes — so
 * a widget's code is its own chunk and a page that nobody added it to never
 * loads it.
 */
export interface WidgetDefinition {
    /** Globally unique. Convention is `{module}.{name}`. */
    id: string;

    /** Which module contributed it. Used for grouping in the picker. */
    module: string;

    title: string;

    /**
     * Translation key for `title`, qualified as `namespace:key` — the same
     * convention as `NavItemConfig.labelKey`. Optional: without it, or when
     * the catalog lacks it, `title` is shown as written.
     */
    titleKey?: string;

    /** One line, shown in the picker. What question does this widget answer? */
    description: string;

    /** Translation key for `description`, as `titleKey`. */
    descriptionKey?: string;

    icon?: string;

    /** Sizes this widget is designed to work at. The first is the default. */
    sizes: WidgetSize[];

    /**
     * At `wide`, takes two rows instead of one.
     *
     * For the few widgets that need the page's width and the height to go with
     * it — a world map, a timeline. One 16 rem row across the page is a strip:
     * a map drawn to fit it came out a quarter of the width it was given. A
     * property of the widget rather than a fifth size, because the sizes are a
     * closed set that boards and products map exhaustively, and no other
     * widget needs it. Every other size is unaffected.
     */
    tall?: boolean;

    /**
     * Which band it sits in. Defaults to the board.
     *
     * `kpi` is for a widget that is one figure and its label — the things
     * someone reads at a glance before deciding whether to look further.
     */
    zone?: WidgetZone;

    /**
     * Everything the caller must hold for this widget to work.
     *
     * <b>All of them, not any.</b> This is the set of permissions the widget
     * depends on rather than a list of alternatives, and most widgets depend on
     * two: their own module's view permission, and the one guarding wherever
     * they actually read their figures from. A KPI about applications is a
     * query against the analytics module, so it needs both — and under `any`,
     * holding either was enough to be offered a widget that would then refuse
     * to load.
     *
     * Enforced when rendering and when listing: a widget someone cannot see
     * should not appear in the picker either, or they will add it and get an
     * empty box.
     */
    permission?: Permission | Permission[];

    /**
     * Where this widget makes sense.
     *
     * A widget scoped to `dashboard` will not be offered on the collections
     * overview. `global` means anywhere.
     */
    surfaces?: WidgetSurface[];

    component: () => Promise<{ default: ComponentType<WidgetProps> }>;
}

/**
 * A page that can host widgets.
 *
 * Named rather than free-form so the picker can ask "what fits here" and a
 * module can contribute a widget to another module's overview without either
 * one knowing about the other.
 */
export type WidgetSurface = 'global' | 'dashboard' | `overview:${string}`;

/** What every widget receives. */
export interface WidgetProps {
    /** The size the user chose, so a widget can render differently when small. */
    size: WidgetSize;
}

/** One widget on one page, as the user arranged it. */
export interface WidgetPlacement {
    widgetId: string;
    size: WidgetSize;
}

/** A page's arrangement. Order in the array is order on screen. */
export interface WidgetLayout {
    placements: WidgetPlacement[];
}

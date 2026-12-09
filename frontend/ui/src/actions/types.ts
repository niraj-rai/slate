import type { Permission } from '../rbac/types';

export type ActionPlacement = 'toolbar' | 'row' | 'bulk' | 'context-menu';

/**
 * JSON-serializable action metadata. The actual side effect is never part of
 * this payload — it's resolved at render time via an ActionRegistry (see
 * registry.ts), because JSON can't carry functions. This split lets action
 * metadata be shared/backend-driven later while the implementation stays
 * real TypeScript colocated with the page that knows how to perform it.
 */
export interface ActionDef {
    /** Key into the ActionRegistry this action bar/menu is given. */
    id: string;
    label: string;
    /** Key into an app-supplied icon map. */
    icon?: string;
    permission?: Permission | Permission[];
    placement: ActionPlacement;
    /**
     * How much of a claim this action has on a button, as opposed to a line in
     * the More menu.
     *
     * - `'primary'` — the one thing the page is *for* (New application, Record
     *   payment, Save changes). At most one per placement; always first, and
     *   the last to be given up when space runs out. Renders filled.
     * - `'secondary'` — a real action worth a button when there is room for
     *   one (Discard changes, Close loan, Upload theme). Renders outline, in
     *   declaration order, and drops into the menu when the header narrows.
     * - `'more'` — the default — never takes a button, however much room
     *   there is. This is where everything that acts on the page rather than
     *   through it belongs: Manage widgets, Columns, Export, Print, Refresh.
     *   They are worth having and worth a shortcut, but a header whose most
     *   prominent control is Refresh is leading with nothing.
     *
     * Declared rather than inferred from list order, so that reordering an
     * array can never quietly change which control a header leads with.
     */
    priority?: 'primary' | 'secondary' | 'more';
    /**
     * On a phone, in ⋯ More rather than a button — the design system's
     * `hide-sm` on a page header action. From 640 px of shell it is ranked by
     * `priority` like any other. For the secondaries a phone has no room for
     * beside the primary: "Import from Git", "Export CSV".
     */
    hideOnPhone?: boolean;
    /**
     * Marks an action as dangerous — red text in a menu, a filled destructive
     * button inline. Nothing to do with prominence: `priority` decides that,
     * and a destructive action is very rarely a page's primary one.
     */
    variant?: 'default' | 'destructive';
    confirm?: {
        title: string;
        description?: string;
        confirmLabel?: string;
        cancelLabel?: string;
    };
    /** Given the current context, whether the action should render disabled. */
    disabled?: (ctx: unknown) => boolean;
    /**
     * Why it is disabled, shown on hover and read with the control — "Blocked
     * by EV-8801: the evaluation gate failed". A disabled button with no
     * reason is a question the screen refuses to answer.
     */
    disabledReason?: (ctx: unknown) => string | undefined;
    /**
     * Whether the action's work is already in flight — renders a spinner in
     * place of the icon and disables the control. Use this for state the page
     * owns (a refetch, a mutation); an async handler's own run time is
     * tracked automatically and needs no `busy`.
     */
    busy?: (ctx: unknown) => boolean;
    /** Rendering mode for ActionBar's inline buttons only (ActionMenu/dropdown
     *  items always show icon+label — a dropdown row needs its text). Omitted
     *  or 'icon-label' preserves the always-icon+label rendering. 'icon'
     *  renders a square IconButton (auto-tooltipped, requires `icon` to be
     *  set). 'auto' keeps icon+label at `sm` and up, collapsing to icon-only
     *  below it. */
    displayMode?: 'icon' | 'icon-label' | 'auto';
    /** Optional grouping key for dropdown rendering (ActionMenu/PageActions'
     *  overflow menu) — a separator is inserted between two consecutive
     *  *visible* actions whose group differs. Ignored by ActionBar. */
    group?: string;
    /**
     * Keys that trigger this action, e.g. `['R']` or `['Meta','K']`.
     *
     * Declaring it here is all that's needed: whichever component renders the
     * action registers the binding with `ShortcutsProvider` and shows the key
     * tag next to it, so the shortcut appears in the reference dialog and on
     * the control itself without being wired up twice.
     */
    shortcut?: string[];
    /**
     * Variants this action fans out into (Export → CSV / Excel / PDF). One
     * level deep only.
     *
     * In a menu the parent is a submenu trigger: its own id is never
     * dispatched, only the child's. In a bar it is a split button — the main
     * half runs the parent's own id and the caret opens the children — because
     * a toolbar's leading control is the one thing the page is for, and making
     * it a menu costs a click on the case that is nearly always the answer
     * ("New agent" with "from a template…" beside it, not "New agent ▾" with
     * "blank" as the first line of a menu).
     *
     * An action meant to be a menu in both places simply does nothing in its
     * own handler.
     */
    children?: ActionDef[];
}

export type ActionHandler<TCtx = unknown> = (ctx: TCtx) => void | Promise<void>;

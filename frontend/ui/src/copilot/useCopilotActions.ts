import { useEffect, useMemo, useRef } from 'react';
import type { ActionDef } from '../actions/types';
import type { ActionRegistry } from '../actions/registry';
import { useOptionalCopilot } from './CopilotProvider';
import type { CopilotPageAction } from './types';

/**
 * Offers what this screen can do to the assistant, for as long as it is mounted.
 *
 * Pass only what is available right now — the step that is next, not the ones
 * already taken — and pass a new list when that changes. The assistant is told
 * these with every turn and may suggest one as a button; pressing it asks the
 * person and then calls `run`, which should be the very handler the page's own
 * button calls. Nothing about who may do what changes: the endpoint behind it
 * checks exactly what it checks when the page's button is pressed.
 *
 * Safe in a product with no assistant wired up, where it does nothing.
 */
export function useCopilotActions(actions: CopilotPageAction[] | undefined): void {
    const copilot = useOptionalCopilot();
    const offer = copilot?.offerActions;
    const owner = useRef(Symbol('copilot-actions'));

    // The latest handlers, read when one runs rather than captured when it was
    // offered — a page re-renders with new closures far more often than what it
    // offers changes, and re-registering on each would churn the provider.
    const latest = useRef(actions);
    latest.current = actions;

    // Re-offered when what is offered changes, not when a closure does.
    const signature = (actions ?? [])
        .map((a) => `${a.id}|${a.label}|${a.description ?? ''}|${a.destructive ? 1 : 0}|${a.kind ?? ''}`)
        .join('\n');

    useEffect(() => {
        if (!offer) return;

        const stable = (latest.current ?? []).map<CopilotPageAction>((action) => ({
            ...action,
            run: () => (latest.current?.find((a) => a.id === action.id) ?? action).run(),
        }));

        return offer(owner.current, stable);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [offer, signature]);
}

/**
 * A page's action bar, as actions the assistant may offer.
 *
 * For a page that already declares `ActionDef`s and a registry: the same ids,
 * labels, permissions and confirmation wording, and the same handlers. Only
 * actions with a handler registered are offered, and `exclude` keeps out the
 * ones that act on the page rather than the record — Refresh, Columns, Export.
 */
export function useCopilotActionsFrom<TCtx>(
    actions: ActionDef[],
    registry: ActionRegistry<TCtx>,
    context: TCtx,
    options: {
        exclude?: string[];
        describe?: Record<string, string>;
        /** Ids whose handler only opens a form on the page. See `CopilotPageAction.kind`. */
        forms?: string[];
    } = {},
): void {
    const { exclude, describe, forms } = options;

    const offered = useMemo<CopilotPageAction[]>(
        () =>
            actions
                .flatMap((action) => (action.children?.length ? action.children : [action]))
                .filter((action) => !exclude?.includes(action.id))
                .filter((action) => !action.disabled?.(context))
                .filter((action) => registry.resolve(action.id) !== undefined)
                .map((action) => ({
                    id: action.id,
                    label: action.label,
                    description: describe?.[action.id],
                    permission: action.permission,
                    destructive: action.variant === 'destructive',
                    kind: forms?.includes(action.id) ? ('form' as const) : ('change' as const),
                    confirm: action.confirm,
                    run: () => registry.resolve(action.id)?.(context),
                })),
        [actions, registry, context, exclude, describe, forms],
    );

    useCopilotActions(offered);
}

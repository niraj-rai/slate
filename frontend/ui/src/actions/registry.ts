import type { ActionHandler } from './types';

export interface ActionRegistry<TCtx = unknown> {
    register: (id: string, handler: ActionHandler<TCtx>) => void;
    resolve: (id: string) => ActionHandler<TCtx> | undefined;
}

/**
 * Creates the imperative half of the action-bar framework. Each
 * page/screen creates one registry, registers real handlers
 * (`registry.register('loans.disburse', async (loan) => {...})`), and hands
 * `{ actions, registry }` to ActionBar/ActionMenu/DataTable.
 */
export function createActionRegistry<TCtx = unknown>(): ActionRegistry<TCtx> {
    const handlers = new Map<string, ActionHandler<TCtx>>();
    return {
        register: (id, handler) => {
            handlers.set(id, handler);
        },
        resolve: (id) => handlers.get(id),
    };
}

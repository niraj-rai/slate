/**
 * How a walkthrough step finds the thing it is pointing at.
 *
 * One attribute, `data-walkthrough`, and a helper that spreads it. The
 * indirection buys two things a CSS selector cannot: a component declares that
 * it is tourable (so the anchor survives refactoring, because moving the element
 * moves the attribute with it), and an authoring tool has a stable vocabulary of
 * targets to offer instead of asking an administrator to write selectors.
 */

export const ANCHOR_ATTRIBUTE = 'data-walkthrough';

/**
 * Anchors the framework itself places, for the regions an app cannot reach.
 *
 * An app anchors its own screens by putting `anchorProps` on its own elements.
 * It cannot do that for the shell: it hands `PageShell` a `navItems` array and
 * gets a rendered sidebar back, with no element of its own to mark. These are
 * the names that DOM answers to, so an orientation tour — the one every product
 * has, and the one that has to work on every screen — can point at it.
 */
export const SHELL_ANCHORS = {
    /** The primary navigation list in the desktop sidebar. */
    nav: 'shell.nav',
    /**
     * The page header's "More actions" menu, on a screen whose menu holds that
     * screen's own guided tour.
     *
     * Anchored only where the tour is actually in it, rather than on every More
     * button in the product — so a step pointing here can be declared `optional`
     * and simply not happen on a screen with no tour, instead of highlighting a
     * menu while the words describe an entry that is not in it.
     */
    pageTour: 'shell.page-tour',
} as const;

/**
 * Marks an element as a walkthrough target.
 *
 * ```tsx
 * <Card {...anchorProps('loans.pipeline')}>
 * ```
 */
export function anchorProps(id: string): { [ANCHOR_ATTRIBUTE]: string } {
    return { [ANCHOR_ATTRIBUTE]: id };
}

/** CSS.escape isn't in every environment we build for, and anchor ids are ours. */
function escapeValue(id: string): string {
    return id.replace(/["\\]/g, '\\$&');
}

/**
 * The element for an anchor id, if it is currently on screen.
 *
 * Returns the first match. Duplicates mean two components claimed the same id,
 * which is a bug in the app rather than something to resolve at runtime — the
 * dev warning says so rather than picking a winner quietly.
 */
export function findAnchor(id: string): HTMLElement | null {
    const matches = document.querySelectorAll<HTMLElement>(`[${ANCHOR_ATTRIBUTE}="${escapeValue(id)}"]`);
    if (matches.length > 1) {
        // Warned unconditionally, as elsewhere in this package: there is no
        // build-time flag to test, and two components claiming one anchor id is
        // an authoring mistake worth hearing about wherever it is found.
        console.warn(
            `[slate/ui] walkthrough anchor "${id}" matches ${matches.length} elements; using the first.`,
        );
    }
    return matches[0] ?? null;
}

/**
 * Waits for an anchor to exist, up to `timeoutMs`.
 *
 * Steps run against pages that lazy-load their chunk and then their data, so the
 * element a step points at routinely does not exist at the moment the step
 * becomes current. Polling on animation frames rather than a MutationObserver
 * because we also need the element to have been laid out — an element that
 * exists but has no box yet gives a spotlight of zero size.
 */
export function waitForAnchor(id: string, timeoutMs = 3000): Promise<HTMLElement | null> {
    return new Promise((resolve) => {
        const started = performance.now();

        const poll = () => {
            const element = findAnchor(id);
            if (element && element.getBoundingClientRect().width > 0) return resolve(element);
            if (performance.now() - started > timeoutMs) return resolve(null);
            requestAnimationFrame(poll);
        };

        poll();
    });
}

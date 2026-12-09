import * as React from 'react';

/**
 * Where focus goes when a dialog closes.
 *
 * <b>The bug this exists for.</b> Radix returns focus to the dialog's
 * `DialogTrigger` when it closes — and only to that. A dialog opened from
 * state, by a button's `onClick` or a menu item's `onSelect`, has no trigger,
 * so on close focus went nowhere and landed on the page body. For a keyboard
 * user that means the next Tab starts again from the top of the page, every
 * time they cancel a dialog (WCAG 2.4.3). Most dialogs in the products are
 * opened that way.
 *
 * <b>What it does instead.</b> Remember what had focus when the dialog opened
 * and give it back on close. When that was an item in a menu, the item is gone
 * by then — the menu closed to open the dialog — so it falls back to the last
 * thing focused outside any menu, which is the button that opened the menu.
 * A dialog that does have a trigger gets the same answer Radix would give it.
 */

const MENU = '[role="menu"], [role="menubar"], [role="listbox"]';

/**
 * The last few elements focused outside any menu, newest last.
 *
 * A history rather than only the latest, for a dialog opened from a menu item:
 * the item has focus as the dialog opens and is gone by the time it closes, so
 * the answer is the newest thing before it that was not in a menu — the button
 * that opened the menu.
 */
const recent: HTMLElement[] = [];
let tracking = false;

/**
 * Follows focus for the life of the page.
 *
 * Installed once, on first use, rather than per dialog: the element worth
 * returning to was focused before any dialog existed.
 */
function track() {
    if (tracking || typeof document === 'undefined') return;
    tracking = true;

    document.addEventListener(
        'focusin',
        (event) => {
            const target = event.target;
            if (!(target instanceof HTMLElement) || target.closest(MENU)) return;

            recent.push(target);
            if (recent.length > 20) recent.shift();
        },
        true,
    );
}

function usable(el: HTMLElement | null): el is HTMLElement {
    return !!el && el.isConnected && el !== document.body && !el.closest(MENU);
}

type AutoFocusHandler = (event: Event) => void;

/** The opener: what has focus now, or the newest thing focused outside a menu. */
function opener(): HTMLElement | null {
    const active = document.activeElement as HTMLElement | null;
    return [active, ...[...recent].reverse()].find(usable) ?? null;
}

/**
 * Remembers the opener while a dialog is open, and composes onto its own
 * close handler.
 *
 * <b>Captured while rendering, not in Radix's open event.</b> The open event
 * is skipped entirely when something inside the dialog already has focus — and
 * an `autoFocus` field has it before Radix gets there, because React applies
 * `autoFocus` as it commits. Rendering comes first, so the `Capture` element
 * placed inside the content, which only renders once the dialog opens, still
 * sees the opener.
 *
 * Whatever the caller passes as `onCloseAutoFocus` still runs first and still
 * wins: a dialog that calls `preventDefault` there has decided where focus goes.
 */
export function useReturnFocus(onCloseAutoFocus?: AutoFocusHandler) {
    track();

    const returnTo = React.useRef<HTMLElement | null>(null);

    const Capture = React.useCallback(function Capture() {
        // Once per opening: the content, and this with it, mounts when the
        // dialog opens and unmounts when it closes.
        React.useState(() => {
            returnTo.current = opener();
            return null;
        });

        return null;
    }, []);

    const onClose = (event: Event) => {
        onCloseAutoFocus?.(event);
        if (event.defaultPrevented) return;

        const target = returnTo.current;
        returnTo.current = null;

        if (!usable(target)) return;

        // Instead of Radix's trigger-only return, which is a no-op with no
        // trigger. With one, the trigger is what was focused at open, so the
        // answer is the same.
        event.preventDefault();
        target.focus();
    };

    return { Capture, onCloseAutoFocus: onClose };
}

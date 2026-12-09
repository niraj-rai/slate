import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * The semantic type roles from tokens/theme.css, taught to tailwind-merge.
 *
 * This is not optional bookkeeping — without it every one of these silently
 * deletes a colour.
 *
 * tailwind-merge resolves `text-*` against two class groups: `font-size`, whose
 * members it knows by name (xs, sm, base, …), and `text-color`, whose validator
 * accepts more or less any remaining string. A custom size like `text-label`
 * matches no known size, falls through to the colour group, and is then treated
 * as conflicting with the real colour on the same element — so
 * `cn('text-primary-foreground', 'text-label')` returned just `text-label`, and
 * every button in the system rendered its label in the inherited colour instead
 * of its own. In dark mode that happens to look right, which is what made it
 * worth writing down.
 *
 * Registering the roles here puts them in `font-size`, where they conflict with
 * each other and with text-xs/text-sm/… and with nothing else.
 */
const TYPE_ROLES = [
    'caption',
    'label',
    'body-sm',
    'body',
    'subheading',
    'heading',
    'title',
    'display',
] as const;

const twMerge = extendTailwindMerge({
    extend: {
        classGroups: {
            'font-size': [{ text: [...TYPE_ROLES] }],
        },
    },
});

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

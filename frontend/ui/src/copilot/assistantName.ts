/**
 * What the assistant is called, everywhere a person reads or hears it.
 *
 * The one place the name is written for every product's web and phone app: a
 * rename is a change to these two lines and to their backend twin,
 * `Slate.Copilot.AssistantName`. `AssistantNameTests` fails when the two
 * disagree.
 *
 * The code, routes, tables and settings keys still say `copilot`. Those are
 * identifiers, and nobody reads them as the assistant's name.
 */
export const ASSISTANT_NAME = 'Assist';

/** For a button or a menu row, where the full name does not fit. */
export const ASSISTANT_SHORT_NAME = 'Assist';

/**
 * The name to use under a deployment's brand (its `brandName` or `appName`).
 *
 * A bank running a product under its own name should not have ours greeting its
 * staff, so a renamed deployment gets the short name alone.
 */
export function assistantNameFor(brand: string): string {
    return /^slate\b/i.test(brand.trim()) ? ASSISTANT_NAME : ASSISTANT_SHORT_NAME;
}

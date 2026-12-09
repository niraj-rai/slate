import type { CopilotCommand, CopilotCommandSummary, CopilotContext } from './types';

/**
 * What a turn tells the server beyond what the host said — the screen's
 * actions, the application's commands, and the person's time zone.
 *
 * Plain functions with no React and no DOM, shared by the web's provider and
 * the phone's, because the server reads one shape and holds one limit: a turn
 * built differently on a phone is a turn the server sanitises differently.
 */

/** Most commands one turn describes. The server holds the same line. */
export const MAX_COMMANDS = 80;

/**
 * What the turn tells the server the person can do. Shapes only — never a handler.
 *
 * <b>In English, whatever language the person reads.</b> A command's label,
 * description and input labels go as written — the source text — and never
 * through its `labelKey`, `descriptionKey` or any other key; a select sends
 * its values, not its labels. The model works in English and replies in the
 * person's language, and the card translates what it draws. Nothing here reads
 * the locale, so the server is told the same thing in every language and its
 * contract does not change.
 */
export function summariseCommands(commands: CopilotCommand[]): CopilotCommandSummary[] {
    return commands.slice(0, MAX_COMMANDS).map((c) => ({
        id: c.id,
        label: c.label,
        description: c.description,
        destructive: c.destructive || undefined,
        inputs: c.inputs?.map((field) => ({
            name: field.name,
            label: field.label,
            kind: field.kind,
            required: 'required' in field ? field.required : undefined,
            options: field.kind === 'select' ? field.options.map((o) => o.value) : undefined,
        })),
    }));
}

/**
 * The host's context, carrying what the screen and the application offer and
 * the time zone — or as it was, when there is none of that.
 */
export function withOffered(
    context: CopilotContext | undefined,
    actions: NonNullable<CopilotContext['actions']>,
    commands: CopilotCommandSummary[],
    timeZone: string | undefined,
): CopilotContext | undefined {
    if (actions.length === 0 && commands.length === 0 && !timeZone) return context;
    return {
        ...context,
        ...(timeZone ? { timeZone } : {}),
        ...(actions.length > 0 ? { actions } : {}),
        ...(commands.length > 0 ? { commands } : {}),
    };
}

/**
 * The device's time zone, so the assistant is told the person's today.
 *
 * A model does not know the date: asked for a quote "good through today" it
 * filled in one six months gone. The zone rather than the date, because the
 * server works the date out from its own clock — a device whose clock is
 * wrong cannot move it.
 */
export function deviceTimeZone(): string | undefined {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
    } catch {
        return undefined;
    }
}

import type { CopilotMessage } from './types';

/**
 * The words the providers put in an error turn of their own making.
 *
 * Stored in English, because a turn is data — it goes to local history and may
 * be read back in another language — and translated where it is shown. A
 * failure the server described is shown as the server described it.
 */
export const COPILOT_LOAD_FAILED = 'That conversation could not be loaded.';
export const COPILOT_SEND_FAILED = 'Something went wrong answering that.';

/**
 * The `error` of a reply the person stopped. Not a failure: the words written
 * before they pressed stop are kept and drawn as a reply, marked as stopped.
 * The platform's server marks a stopped reply it keeps the same way.
 */
export const COPILOT_STOPPED = 'stopped';

/** An error turn's text in the reader's language, when the framework wrote it. */
export function copilotErrorText(message: CopilotMessage, t: (key: string) => string): string {
    if (message.error === 'load-failed' && message.text === COPILOT_LOAD_FAILED)
        return t('copilot.error.load');
    if (message.error === 'send-failed' && message.text === COPILOT_SEND_FAILED)
        return t('copilot.error.send');
    return message.text;
}

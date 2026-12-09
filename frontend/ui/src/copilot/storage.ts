import type { CopilotConversation } from './types';

/**
 * Where the transcript lives when the server does not keep one.
 *
 * A deployment whose transport implements `listConversations` never touches
 * this — the server's copy is the copy, and two of them would disagree the
 * first time somebody opened the console on a second machine. It exists for the
 * other case: a product wiring up a stateless assistant endpoint still gets
 * history, and gets it without pretending the history is portable.
 *
 * Wrapped in try/catch throughout because localStorage throws rather than
 * returning null in a private window and under a storage quota, and a chat
 * panel that cannot open because the browser declined to remember the last
 * conversation is a worse failure than forgetting it.
 */
export interface CopilotStore {
    read(): CopilotConversation[];
    write(conversations: CopilotConversation[]): void;
}

/** How many conversations to keep locally. Older ones fall off the end. */
const KEEP = 30;

export function createLocalCopilotStore(storageKey: string): CopilotStore {
    return {
        read() {
            if (typeof window === 'undefined') return [];
            try {
                const raw = window.localStorage.getItem(storageKey);
                if (!raw) return [];
                const parsed = JSON.parse(raw);
                return Array.isArray(parsed) ? (parsed as CopilotConversation[]) : [];
            } catch {
                return [];
            }
        },

        write(conversations) {
            if (typeof window === 'undefined') return;
            try {
                window.localStorage.setItem(storageKey, JSON.stringify(conversations.slice(0, KEEP)));
            } catch {
                /* A browser that will not store this is not a reason to stop talking. */
            }
        },
    };
}

/** A store that remembers nothing, for a transport that keeps its own history. */
export const noCopilotStore: CopilotStore = {
    read: () => [],
    write: () => {},
};

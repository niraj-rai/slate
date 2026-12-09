/**
 * The person's own Anthropic key, for Copilot in this browser (transport.ts): kept in this browser
 * only, and sent only to Anthropic.
 *
 * Kept where the old AI assistant kept it (`slate:ai`, retired in phase 3 slice 7), so a key
 * saved there is the one Copilot uses, and nobody has to enter it again. Its saved model is the
 * model Copilot answers on until another is chosen in the composer's picker.
 */
const STORAGE = 'slate:ai';

/** The models offered in this browser's picker, best first. */
export const BROWSER_MODELS = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5' },
] as const;

export interface BrowserKey {
  apiKey: string;
  /** The model that answers when none is chosen in the picker. */
  model: string;
}

export function loadBrowserKey(): BrowserKey {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE) ?? '{}');
    const model = BROWSER_MODELS.some((m) => m.id === raw.model) ? (raw.model as string) : BROWSER_MODELS[0].id;
    return { apiKey: typeof raw.apiKey === 'string' ? raw.apiKey : '', model };
  } catch {
    return { apiKey: '', model: BROWSER_MODELS[0].id };
  }
}

/** Saves the key (or forgets it, given ''), keeping the model it had. */
export function saveBrowserKey(apiKey: string) {
  try {
    localStorage.setItem(STORAGE, JSON.stringify({ ...loadBrowserKey(), apiKey }));
  } catch {
    /* a browser that won't keep it: Copilot asks again next time */
  }
}

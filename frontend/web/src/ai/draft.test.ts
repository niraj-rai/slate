import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearCopilotDraft, showCopilotDraft, useCopilotDraft } from './draft';
import { useStore } from '../store/store';

/** The diagram Copilot is writing, drawn as a ghost: whole lines only, never on the board itself. */
const ghost = () => useCopilotDraft.getState().elements;
const settle = () => vi.waitFor(() => expect(ghost().length).toBeGreaterThan(0), { timeout: 10_000 });

afterEach(() => {
  clearCopilotDraft();
  vi.useRealTimers();
});

describe('The ghost of a diagram being written', () => {
  it('draws the whole lines written so far, and never touches the board', async () => {
    const before = useStore.getState().elements;
    showCopilotDraft('flowchart\nApi > Ledger\nLedger > Ba');
    await settle();
    const texts = ghost().map((e) => e.text).filter(Boolean);
    expect(texts).toContain('Ledger');
    expect(texts).not.toContain('Ba');
    expect(useStore.getState().elements).toBe(before);
  });

  it('goes when the real one is placed, and a draw under way then does not bring it back', async () => {
    showCopilotDraft('flowchart\nApi > Ledger\n');
    clearCopilotDraft();
    await new Promise((r) => setTimeout(r, 200));
    expect(ghost()).toEqual([]);
  });

  it('goes a moment after a reply ends with no diagram', async () => {
    showCopilotDraft('flowchart\nApi > Ledger\n');
    await settle();
    vi.useFakeTimers();
    showCopilotDraft(null);
    expect(ghost().length).toBeGreaterThan(0);
    vi.advanceTimersByTime(4000);
    expect(ghost()).toEqual([]);
  });
});

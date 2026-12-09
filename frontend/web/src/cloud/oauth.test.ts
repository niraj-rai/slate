import { afterEach, describe, expect, it, vi } from 'vitest';
import { popupAuthorize } from './oauth';

/** What public/oauth-callback.html sends back to the app, under a given message type and channel name. */
function callback(type: string, channel: string, data: Record<string, string>) {
  const c = new BroadcastChannel(channel);
  c.postMessage({ type, ...data });
  c.close();
}

describe('sign-in popup', () => {
  afterEach(() => vi.restoreAllMocks());

  it('takes the code from the callback page', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window);
    const code = popupAuthorize('https://example.com/auth', 's1');
    expect(open.mock.calls[0][1]).toBe('slate-signin');
    callback('slate-oauth', 'slate-oauth', { code: 'abc', state: 's1' });
    await expect(code).resolves.toBe('abc');
  });

  it('still understands a callback page cached before the rename', async () => {
    vi.spyOn(window, 'open').mockReturnValue({} as Window);
    const code = popupAuthorize('https://example.com/auth', 's2');
    callback('slate-oauth', 'slate-oauth', { code: 'old', state: 's2' });
    await expect(code).resolves.toBe('old');
  });

  it('ignores a callback for another sign-in', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.spyOn(window, 'open').mockReturnValue({} as Window);
    const code = popupAuthorize('https://example.com/auth', 's3');
    callback('slate-oauth', 'slate-oauth', { code: 'other', state: 'nope' });
    await new Promise((r) => queueMicrotask(() => r(null)));
    vi.advanceTimersByTime(5 * 60_000 + 1);
    await expect(code).rejects.toThrow();
    vi.useRealTimers();
  });
});

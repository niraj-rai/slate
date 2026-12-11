import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSaveSchedule } from './saveSchedule';

describe('createSaveSchedule', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('saves a moment after changes pause', () => {
    const run = vi.fn();
    const saves = createSaveSchedule(run, { delay: 400, maxWait: 2000 });
    saves.request();
    vi.advanceTimersByTime(300);
    saves.request();
    vi.advanceTimersByTime(300);
    expect(run).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(run).toHaveBeenCalledTimes(1);
    expect(saves.pending).toBe(false);
  });

  it('never holds a save off longer than maxWait while changes keep coming', () => {
    const run = vi.fn();
    const saves = createSaveSchedule(run, { delay: 400, maxWait: 2000 });
    for (let t = 0; t < 1900; t += 100) {
      saves.request();
      vi.advanceTimersByTime(100);
    }
    expect(run).not.toHaveBeenCalled();
    saves.request(); // at 1900: due at the cap (2000), not 2300
    vi.advanceTimersByTime(100);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('saves a choice made once straight away, and later changes don’t delay it', () => {
    const run = vi.fn();
    const saves = createSaveSchedule(run, { delay: 400, maxWait: 2000 });
    saves.request();
    saves.request(true);
    saves.request(); // the view moves on at once, as when a presentation starts
    vi.advanceTimersByTime(0);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('take drops the waiting save and says there was one', () => {
    const run = vi.fn();
    const saves = createSaveSchedule(run);
    expect(saves.take()).toBe(false);
    saves.request();
    expect(saves.take()).toBe(true);
    vi.advanceTimersByTime(5000);
    expect(run).not.toHaveBeenCalled();
  });
});

/**
 * When the open board is saved. Changes that keep coming (a drag, the view gliding during a
 * presentation) are saved a moment after they stop, but never later than `maxWait` after the first
 * one, so a stream of them can't hold a save off for ever. A choice made once (a slide transition,
 * a theme) is saved straight away.
 */
export function createSaveSchedule(run: () => void, { delay = 400, maxWait = 2000 } = {}) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let since = 0;
  // the waiting save is already as soon as it will be: later changes don't move it
  let firm = false;

  const clear = () => {
    clearTimeout(timer);
    timer = undefined;
    firm = false;
  };

  return {
    /** Asks for a save: `now` for a choice made once, otherwise after the changes pause. */
    request(now = false) {
      if (timer !== undefined && firm) return;
      const at = Date.now();
      if (timer === undefined) since = at;
      const cap = since + maxWait;
      const due = now ? at : Math.min(at + delay, cap);
      firm = now || due === cap;
      clearTimeout(timer);
      timer = setTimeout(() => {
        clear();
        run();
      }, due - at);
    },
    /** True while a save is waiting. */
    get pending() {
      return timer !== undefined;
    },
    /** Drops the waiting save, if any, and says whether there was one (the caller saves now instead). */
    take() {
      const was = timer !== undefined;
      clear();
      return was;
    },
  };
}

import { create } from 'zustand';
import { useStore } from '../store/store';
import { generateFromCode } from '../dsl/generate';
import { getCommonBounds } from '../lib/geometry';
import { viewportCenterWorld } from '../lib/insert';
import { activeTheme } from '../themes/apply';
import type { XElement } from '../types';

/**
 * The diagram Copilot is still writing, drawn on the board as it grows, in Auto mode.
 *
 * A ghost, not a change: these elements live here rather than in the board's store, so they are
 * never saved, sent to a live session, or put in undo history. When the reply arrives, its checked
 * diagram is placed the ordinary way (ai/place.ts), as one change that one undo removes, and the
 * ghost goes. A reply that ends with no diagram (stopped, failed, or Copilot thought better of it)
 * takes the ghost away a moment later.
 */
export const useCopilotDraft = create<{ elements: XElement[] }>(() => ({ elements: [] }));

/** How long a ghost stays after its reply ended, waiting for the diagram to be placed. */
const LINGER_MS = 4000;

let drawn = '';
let pending: { code: string; replace: boolean } | null = null;
let drawing = false;
// moves on when the ghost is cleared, so a draw that was under way then doesn't bring it back
let epoch = 0;
// the reply has ended: once nothing is left to draw, the ghost waits a moment, then goes
let ended = false;
let linger: ReturnType<typeof setTimeout> | undefined;

/**
 * Draws the code written so far, or, with null, says the reply has ended. Only whole lines are
 * drawn, since the last one is usually half written, and a draw already under way is followed by
 * the latest code only.
 */
export function showCopilotDraft(code: string | null, replace = false) {
  clearTimeout(linger);
  if (code === null) {
    // the latest draft is still drawn; the wait starts once it has been
    ended = true;
    if (!drawing) linger = setTimeout(clearCopilotDraft, LINGER_MS);
    return;
  }
  ended = false;
  const whole = code.slice(0, code.lastIndexOf('\n') + 1).trimEnd();
  if (!whole || whole === drawn) return;
  pending = { code: whole, replace };
  if (!drawing) void drawPending();
}

/** Takes the ghost off the board: the diagram it stood for has been placed, or isn't coming. */
export function clearCopilotDraft() {
  clearTimeout(linger);
  pending = null;
  drawn = '';
  ended = false;
  epoch++;
  if (useCopilotDraft.getState().elements.length) useCopilotDraft.setState({ elements: [] });
}

async function drawPending() {
  drawing = true;
  try {
    while (pending) {
      const { code, replace } = pending;
      pending = null;
      const began = epoch;
      const s = useStore.getState();
      const res = await generateFromCode(code, s.style.roughness > 0, activeTheme()).catch(() => null);
      // cleared meanwhile, or nothing that draws yet: keep what is shown
      if (began !== epoch || !res?.elements.length) continue;
      drawn = code;
      useCopilotDraft.setState({ elements: placed(res.elements, replace) });
    }
  } finally {
    drawing = false;
    if (ended) linger = setTimeout(clearCopilotDraft, LINGER_MS);
  }
}

/** Where the diagram will go, as ai/place.ts puts it: over the board's own diagram, else mid-view. */
function placed(elements: XElement[], replace: boolean): XElement[] {
  const s = useStore.getState();
  const nb = getCommonBounds(elements)!;
  const old = replace ? s.elements.filter((e) => e.meta?.source === 'code') : [];
  let anchor: [number, number];
  if (old.length) {
    const ob = getCommonBounds(old)!;
    anchor = [ob.minX, ob.minY];
  } else {
    const [cx, cy] = viewportCenterWorld();
    anchor = [cx - (nb.maxX - nb.minX) / 2, cy - (nb.maxY - nb.minY) / 2];
  }
  const dx = anchor[0] - nb.minX;
  const dy = anchor[1] - nb.minY;
  return elements.map((e) => ({ ...e, x: e.x + dx, y: e.y + dy }));
}

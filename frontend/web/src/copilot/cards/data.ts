import { checkOps, type CopilotOp } from '../tools/ops';
import type { LibraryKind } from '../catalog';

/**
 * The data of Canvas's action cards, checked and rebuilt from their fields alone: in the browser
 * before a reply reaches the panel (browser/sanitise.ts), and again by each card before it draws,
 * since a reply from the server is checked there by its own rules (CanvasBlocks).
 */

export const MOST_LIBRARY = 8;
export const MOST_STEPS = 5;

const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, most: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= most;
const optional = (v: unknown, most: number) => (str(v, most) ? v : undefined);
const ID = /^[\w.:-]{1,80}$/;

export interface ChangesData {
  /** One sentence on what the plan does, in the person's language. */
  summary?: string;
  ops: CopilotOp[];
}

/** A plan of changes: the operations that pass; null when none does. */
export function checkChanges(data: unknown): ChangesData | null {
  if (!obj(data)) return null;
  const { ops } = checkOps(data.ops);
  if (!ops.length) return null;
  const summary = optional(data.summary, 300);
  return { ...(summary ? { summary } : {}), ops };
}

export interface LibraryData {
  items: { kind: LibraryKind; id: string }[];
}

/** Templates, shapes and icons to offer: 1 to 8, each named by kind and id. */
export function checkLibrary(data: unknown): LibraryData | null {
  if (!obj(data) || !Array.isArray(data.items)) return null;
  const items = data.items
    .filter((i): i is Record<string, unknown> => obj(i) && ['template', 'shape', 'icon'].includes(i.kind as string) && typeof i.id === 'string' && ID.test(i.id))
    .slice(0, MOST_LIBRARY)
    .map((i) => ({ kind: i.kind as LibraryKind, id: i.id as string }));
  return items.length ? { items } : null;
}

export interface NextStep {
  label: string;
  /** Asked as the person's next turn when they choose it. */
  prompt?: string;
  /** Or done on the board when they choose it, as one undo step. */
  ops?: CopilotOp[];
}

/** What to do next: 1 to 5 steps, each something to ask or something to do; null when none passes. */
export function checkNextSteps(data: unknown): { steps: NextStep[] } | null {
  if (!obj(data) || !Array.isArray(data.steps)) return null;
  const steps: NextStep[] = [];
  for (const s of data.steps.slice(0, MOST_STEPS)) {
    if (!obj(s) || !str(s.label, 120)) continue;
    const prompt = optional(s.prompt, 1_000);
    const ops = s.ops === undefined ? [] : checkOps(s.ops).ops;
    if (!prompt && !ops.length) {
      // a step with neither is asked as its label
      steps.push({ label: s.label });
      continue;
    }
    steps.push({ label: s.label, ...(ops.length ? { ops } : prompt ? { prompt } : {}) });
  }
  return steps.length ? { steps } : null;
}

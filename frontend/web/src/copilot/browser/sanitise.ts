import type { CopilotBlock } from '@slate/ui/src/copilot';
import { checkChanges, checkLibrary, checkNextSteps } from '../cards/data';

/**
 * What a reply may draw when Copilot runs in the browser.
 *
 * On the platform's server every block is checked before the panel sees it (CopilotBlocks). Here
 * the model's answer comes straight to the panel, so the same discipline is kept in the browser:
 * a small allow-list of the platform's blocks that only show things, and Canvas's own blocks with
 * the same bounds the server's CanvasBlocks keeps. Anything else is dropped, not repaired.
 * No block here can navigate, submit or run anything by itself: the only buttons are Canvas's own,
 * which change the board when the person presses them, as one undo step.
 */

const MOST_BLOCKS = 12;
const MOST_TEXT = 8_000;
const MOST_ITEMS = 25;
const MOST_CODE = 20_000;

const str = (v: unknown, most = MOST_TEXT): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= most;
const optionalStr = (v: unknown, most = MOST_TEXT) => v === undefined || v === null || (typeof v === 'string' && v.length <= most);
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v: unknown, most = MOST_ITEMS): v is unknown[] => Array.isArray(v) && v.length > 0 && v.length <= most;

/** An element citation's link: only to an element of the board, never anywhere else. */
const ELEMENT_LINK = /^\/board\/elements\/[^/?#]+$/;

function check(block: Record<string, unknown>): CopilotBlock | null {
  switch (block.kind) {
    case 'text':
      return str(block.text) ? { kind: 'text', text: block.text } : null;

    case 'notice':
      return str(block.text) && optionalStr(block.title, 200) && ['info', 'success', 'warning', 'danger'].includes(String(block.tone ?? 'info'))
        ? ({ kind: 'notice', tone: (block.tone as 'info') ?? 'info', title: block.title as string | undefined, text: block.text } as CopilotBlock)
        : null;

    case 'facts':
      return optionalStr(block.title, 200) && list(block.facts) && block.facts.every((f) => obj(f) && str(f.label, 200) && str(f.value, 1_000))
        ? ({ kind: 'facts', title: block.title, facts: block.facts.map((f) => ({ label: (f as { label: string }).label, value: (f as { value: string }).value })) } as CopilotBlock)
        : null;

    case 'citations':
      return list(block.citations) &&
        block.citations.every((c) => obj(c) && str(c.id, 200) && str(c.label, 300) && (c.url === undefined || (typeof c.url === 'string' && ELEMENT_LINK.test(c.url))))
        ? ({
            kind: 'citations',
            citations: block.citations.map((c) => {
              const { id, label, url } = c as { id: string; label: string; url?: string };
              return url ? { id, label, url } : { id, label };
            }),
          } as CopilotBlock)
        : null;

    case 'suggestions':
      return list(block.suggestions, 4) && block.suggestions.every((s) => obj(s) && str(s.label, 200))
        ? ({ kind: 'suggestions', suggestions: block.suggestions.map((s) => ({ label: (s as { label: string }).label })) } as CopilotBlock)
        : null;

    case 'custom':
      return custom(block);

    default:
      return null;
  }
}

/** Canvas's own blocks, as the server's CanvasBlocks checks them; rebuilt from their fields alone. */
function custom(block: Record<string, unknown>): CopilotBlock | null {
  const data = block.data;
  if (!obj(data)) return null;
  const title = typeof block.title === 'string' && block.title.trim() && block.title.length <= 200 ? block.title : undefined;

  if (block.renderer === 'canvas.diagram-preview') {
    const mode = data.mode ?? 'insert';
    if (!str(data.code, MOST_CODE) || (mode !== 'insert' && mode !== 'replace')) return null;
    return { kind: 'custom', renderer: 'canvas.diagram-preview', title, data: { code: data.code, mode } };
  }

  if (block.renderer === 'canvas.stickies-preview') {
    if (!str(data.topic, 120) || !list(data.themes, 6)) return null;
    const themes = data.themes;
    const fits = themes.every((t) => obj(t) && str(t.name, 80) && list(t.ideas, 10) && t.ideas.every((i) => str(i, 160)));
    if (!fits) return null;
    return {
      kind: 'custom',
      renderer: 'canvas.stickies-preview',
      title,
      data: { topic: data.topic, themes: themes.map((t) => ({ name: (t as { name: string }).name, ideas: [...(t as { ideas: string[] }).ideas] })) },
    };
  }

  // the action cards (cards/data.ts): rebuilt from what passes
  const checked =
    block.renderer === 'canvas.changes' ? checkChanges(data) : block.renderer === 'canvas.library' ? checkLibrary(data) : block.renderer === 'canvas.next-steps' ? checkNextSteps(data) : null;
  return checked ? { kind: 'custom', renderer: block.renderer as string, title, data: checked } : null;
}

/** The blocks in what the model wrote under `blocks` that survive checking. */
export function sanitiseBlocks(raw: unknown): CopilotBlock[] {
  if (!Array.isArray(raw)) return [];
  const kept: CopilotBlock[] = [];
  for (const block of raw) {
    if (kept.length >= MOST_BLOCKS) break;
    if (!obj(block)) continue;
    const checked = check(block);
    if (checked) kept.push(checked);
  }
  return kept;
}

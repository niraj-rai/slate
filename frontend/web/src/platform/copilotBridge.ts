/**
 * Copilot beside the board (docs/platform-plan.md §10, phase 3 slice 2).
 *
 * The platform's Copilot panel is built with its design system (@slate/ui, Tailwind), which would
 * restyle the editor's own CSS, so it runs on a page of its own (copilot.html) in a frame over the
 * board. The board and the frame talk only through these messages, same-origin and checked:
 *
 * - to the frame: open or close it, what the board shows (with every change), "the theme changed",
 *   and a question to ask that the person wrote or picked outside the panel (help/askCopilot.ts);
 * - from the frame: it's ready, where the panel is now (closed, docked, floating, expanded),
 *   "select these elements" when a reply's citation is clicked, a request for the access token, and
 *   a diagram or sticky notes the person pressed a reply's button to put on the board, a plan of
 *   changes they applied (and taking it back), and what Copilot's tools read from the board.
 *
 * Nothing here imports the design system, so the editor never loads it.
 */
import type { XElement } from '../types';
import { diagramCode, diagramIds, selectedDiagram } from '../dsl/diagrams';

export type CopilotPanelState = 'closed' | 'docked' | 'floating' | 'expanded';

/** What the board in front of the person shows, sent to Copilot with each turn. */
export interface CopilotBoardContext {
  /** The board's id in this browser. */
  boardId: string;
  /** Its id on the server when it's kept on the cloud, so Copilot's tools can read it too. */
  cloudId: string | null;
  /** The workspace it's in on the server, so Copilot answers on that workspace's AI provider; null for the person's own or this browser. */
  workspaceId?: string | null;
  name: string;
  /** Element ids the person has selected; "this" and "these" mean them. */
  selection: string[];
  /** The board, described as Copilot reads it (see describeForCopilot). */
  description: string;
  /** The person's other boards in this browser, newest first, so Copilot can open one by its id. */
  boards?: { id: string; name: string }[];
  /** Whether the board can be changed (not opened view-only). */
  editable?: boolean;
}

/** What the board did with each operation of a plan the frame asked it to run (ai/ops.ts). */
export interface CopilotRan {
  outcomes: { ok: boolean; problem?: string }[];
  /** Whether the plan changed the board's content, so the card can offer to take it back. */
  undoable: boolean;
}

/** An element as Copilot's tools read it: where it is, how big, and how it looks. */
export interface CopilotElementDetail {
  id: string;
  type: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  stroke: string;
  fill: string;
  from?: string;
  to?: string;
  group?: string;
  locked?: boolean;
}

export type ToFrame =
  | { type: 'copilot:open' }
  | { type: 'copilot:close' }
  | { type: 'copilot:board'; board: CopilotBoardContext | null }
  // `dark`: the appearance the editor shows, which the frame wears rather than working it out
  | { type: 'copilot:theme'; dark: boolean }
  | { type: 'copilot:token'; id: number; token: string | null }
  // a question the person asked from the knowledge center or the Explain panel, sent as their turn
  | { type: 'copilot:ask'; text: string }
  // what the board did with a plan, an undo, or a question the frame asked (see FromFrame)
  | { type: 'copilot:ran'; id: string; ran: CopilotRan }
  | { type: 'copilot:undone'; id: string; ok: boolean }
  | { type: 'copilot:answer'; id: string; answer: unknown };

/**
 * `copilot:token` asks the board for the person's access token: the frame never refreshes the
 * session itself (see currentToken in session.ts). `force` after the server refused the last one.
 */
export type FromFrame =
  | { type: 'copilot:ready' }
  | { type: 'copilot:state'; state: CopilotPanelState }
  | { type: 'copilot:select'; ids: string[] }
  | { type: 'copilot:token'; id: number; force?: boolean }
  | { type: 'copilot:diagram'; code: string; replace: boolean }
  // the diagram being written, to draw as a ghost (ai/draft.ts); null when the reply has ended
  | { type: 'copilot:draft'; code: string | null; replace: boolean }
  | { type: 'copilot:stickies'; topic: string; themes: CopilotStickiesTheme[] }
  // a plan of operations (copilot/tools/ops.ts) the person applied, run as one undo step; and taking it back
  | { type: 'copilot:run'; id: string; ops: unknown }
  | { type: 'copilot:undo'; id: string }
  // what Copilot's tools read from the board: elements in detail, or a picture of the selection
  | { type: 'copilot:query'; id: string; what: 'elements' | 'snapshot'; ids?: string[] };

/** One column of sticky notes a reply offers: a theme and its ideas. */
export interface CopilotStickiesTheme {
  name: string;
  ideas: string[];
}

/** The most a message from the frame may put on the board, whatever the server allowed. */
export const MOST_PLACED = { code: 20_000, themes: 6, ideas: 10, text: 160 } as const;

/** The longest question the board hands the frame to ask. */
export const MOST_ASKED = 2_000;

/** A message from the other side, if it is one of ours from this origin; null for anything else. */
export function received<T extends { type: string }>(event: MessageEvent): T | null {
  if (event.origin !== location.origin) return null;
  const data = event.data as { type?: unknown } | null;
  return data && typeof data.type === 'string' && data.type.startsWith('copilot:') ? (data as T) : null;
}

/** Where a citation of an element points: `/board/elements/<id>` (the persona tells Copilot so). */
export const ELEMENT_LINK = /^\/board\/elements\/([^/?#]+)$/;

/** The most of a board's description sent; the platform keeps 32,000 characters of the whole context. */
export const MOST_DESCRIBED = 24_000;

/**
 * A board as lines a model can read, with each element's id
 * in square brackets, so an answer can cite the elements it is about, and with the selection marked.
 * The server's BoardDescription writes cloud boards the same way.
 */
export function describeForCopilot(elements: XElement[], code: string, selection: string[] = [], drawnCode?: string | null): string {
  const byId = new Map(elements.map((e) => [e.id, e]));
  const selected = new Set(selection);
  const label = (e: XElement | undefined) => (e ? (e.text || e.name || e.icon?.id || e.type).replace(/\s+/g, ' ').trim().slice(0, 80) : '?');
  const frames = elements.filter((e) => e.type === 'frame');
  const inFrame = (e: XElement) =>
    frames.find((f) => f.id !== e.id && e.x >= f.x && e.y >= f.y && e.x + e.width <= f.x + f.width && e.y + e.height <= f.y + f.height);
  const mark = (e: XElement) => (selected.has(e.id) ? ' (selected)' : '');
  const lines: string[] = [];

  for (const e of elements) {
    if (e.type === 'arrow' || e.type === 'line') {
      const from = e.startBinding ? byId.get(e.startBinding.elementId) : undefined;
      const to = e.endBinding ? byId.get(e.endBinding.elementId) : undefined;
      if (from || to)
        lines.push(`[${e.id}] connection: ${label(from)} ${e.endArrowhead !== 'none' ? '->' : '--'} ${label(to)}${e.text ? ` [${e.text.replace(/\s+/g, ' ')}]` : ''}${mark(e)}`);
      continue;
    }
    if (e.type === 'freedraw' || (e.type === 'text' && !e.text.trim())) continue;
    const group = inFrame(e);
    const kind = e.type === 'sticky' ? 'sticky note' : e.type === 'frame' ? 'group/frame' : e.type === 'text' ? 'text' : e.type === 'image' ? 'image' : `${e.type} shape`;
    lines.push(`[${e.id}] ${kind}: "${label(e)}"${e.icon ? ` (icon ${e.icon.id})` : ''}${group ? ` in "${label(group)}"` : ''}${mark(e)}`);
  }

  let out = lines.length ? lines.join('\n') : '(the board is empty)';
  // shapes drawn by hand, read as code (dsl/toCode.ts), so Copilot can read and rewrite them as a diagram
  if (drawnCode) out += `\n\nThe shapes drawn by hand (not from code), read as diagram code:\n\`\`\`xdraw\n${drawnCode.trim()}\n\`\`\``;
  // each diagram's own code, so an edit can rewrite one of them (ai/place.ts picks which)
  const diagrams = diagramIds(elements)
    .map((id) => ({ code: (diagramCode(elements, id, code) ?? '').trim(), selected: selectedDiagram(elements, selection) === id }))
    .filter((d) => d.code);
  if (!diagrams.length && code.trim()) diagrams.push({ code: code.trim(), selected: false });
  diagrams.forEach((d, i) => {
    const which = diagrams.length > 1 ? ` (diagram ${i + 1} of ${diagrams.length}${d.selected ? ', selected' : ''})` : d.selected ? ' (selected)' : '';
    out += `\n\nDiagram code on this board${which}:\n\`\`\`xdraw\n${d.code}\n\`\`\``;
  });
  return out.length <= MOST_DESCRIBED ? out : `${out.slice(0, MOST_DESCRIBED)}\n… (cut: there was more)`;
}

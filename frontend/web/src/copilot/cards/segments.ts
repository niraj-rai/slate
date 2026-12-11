import type { CopilotMessage } from '@slate/ui/src/copilot';

/**
 * A reply's words, split into prose, fenced code and collapsible sections, for cards/Markdown.tsx.
 * Sections are written `<details><summary>Title</summary> … </details>` or `:::details Title … :::`;
 * the markers are read as text, never as HTML.
 */

export type Segment = { kind: 'text'; text: string } | { kind: 'code'; text: string; language?: string } | { kind: 'section'; title: string; body: Segment[]; open: boolean };

const FENCE = /^(\s*)(`{3,}|~{3,})\s*([\w+#.-]*)\s*$/;
const DETAILS_OPEN = /^\s*<details(\s+open)?\s*>\s*(?:<summary>(.*?)<\/summary>\s*)?$/i;
const SUMMARY = /^\s*<summary>(.*?)<\/summary>\s*$/i;
const DETAILS_CLOSE = /^\s*<\/details>\s*$/i;
const COLON_OPEN = /^\s*:::\s*details\s*(.*)$/i;
const COLON_CLOSE = /^\s*:::\s*$/;

/** Splits a reply into prose, code and sections. Unclosed code or sections run to the end, as a model cut off mid-way leaves them. */
export function segments(text: string): Segment[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  let i = 0;

  const read = (until: ((line: string) => boolean) | null): Segment[] => {
    const out: Segment[] = [];
    let prose: string[] = [];
    const flush = () => {
      const joined = prose.join('\n').trim();
      if (joined) out.push({ kind: 'text', text: joined });
      prose = [];
    };
    while (i < lines.length) {
      const line = lines[i];
      if (until?.(line)) {
        i++;
        break;
      }
      const fence = FENCE.exec(line);
      if (fence) {
        flush();
        const close = fence[2];
        const body: string[] = [];
        i++;
        while (i < lines.length && !new RegExp(`^\\s*${close[0] === '`' ? '`' : '~'}{${close.length},}\\s*$`).test(lines[i])) body.push(lines[i++]);
        i++;
        out.push({ kind: 'code', text: body.join('\n'), ...(fence[3] ? { language: fence[3] } : {}) });
        continue;
      }
      const details = DETAILS_OPEN.exec(line);
      const colon = COLON_OPEN.exec(line);
      if (details || colon) {
        flush();
        i++;
        let title = (details ? details[2] : colon![1])?.trim() ?? '';
        if (details && !title && i < lines.length && SUMMARY.test(lines[i])) title = SUMMARY.exec(lines[i++])![1].trim();
        const body = read(details ? (l) => DETAILS_CLOSE.test(l) : (l) => COLON_CLOSE.test(l));
        out.push({ kind: 'section', title, body, open: !!details?.[1] });
        continue;
      }
      prose.push(line);
      i++;
    }
    flush();
    return out;
  };

  return read(null);
}

/** Whether a reply needs this renderer rather than the platform's: it has code or a section. */
export const needsMarkdown = (text: string) => segments(text).some((s) => s.kind !== 'text');

/**
 * A reply as the panel draws it: one that needs this renderer has its words drawn by it, and an
 * empty text block after, which tells the panel its prose is already drawn (CopilotMessageView).
 * Its `text` stays as it was, for screen readers, search and history.
 */
export function withMarkdown(message: CopilotMessage): CopilotMessage {
  if (message.role !== 'assistant' || message.error || !message.text || !needsMarkdown(message.text)) return message;
  if (message.blocks?.some((b) => b.kind === 'custom' && b.renderer === 'canvas.markdown')) return message;
  return {
    ...message,
    blocks: [{ kind: 'custom', renderer: 'canvas.markdown', data: { text: message.text } }, ...(message.blocks ?? []), { kind: 'text', text: '' }],
  };
}


import { afterEach, describe, expect, it } from 'vitest';
import { segments, withMarkdown } from './segments';
import { checkLibrary, checkNextSteps } from './data';
import { attach, detach, selectionWanted, setSelectionWanted, useAttached, withAttachments } from '../context';
import { boardSuggestions } from '../suggestions';
import { t } from '../../i18n';
import type { CopilotMessage } from '@slate/ui/src/copilot';

describe('a reply’s words', () => {
  it('splits prose, fenced code and collapsible sections, either way of writing one', () => {
    const text = 'Intro\n\n```ts\nconst a = 1;\n```\n<details><summary>Why</summary>\nBecause.\n```\nraw\n```\n</details>\n:::details More\nLater\n:::\nEnd';
    expect(segments(text)).toEqual([
      { kind: 'text', text: 'Intro' },
      { kind: 'code', text: 'const a = 1;', language: 'ts' },
      { kind: 'section', title: 'Why', open: false, body: [{ kind: 'text', text: 'Because.' }, { kind: 'code', text: 'raw' }] },
      { kind: 'section', title: 'More', open: false, body: [{ kind: 'text', text: 'Later' }] },
      { kind: 'text', text: 'End' },
    ]);
  });

  it('runs code cut off mid-way to the end, and reads markup as text', () => {
    expect(segments('```\nhalf')).toEqual([{ kind: 'code', text: 'half' }]);
    expect(segments('<b onclick="x">hi</b>')).toEqual([{ kind: 'text', text: '<b onclick="x">hi</b>' }]);
  });

  it('is drawn by the frame only when it needs to be, with its text kept', () => {
    const plain: CopilotMessage = { id: 'm', role: 'assistant', text: 'Just words.', createdAt: '' };
    expect(withMarkdown(plain)).toBe(plain);
    const code = withMarkdown({ ...plain, text: '```\nx\n```', blocks: [{ kind: 'notice', tone: 'info', text: 'n' }] });
    expect(code.text).toBe('```\nx\n```');
    expect(code.blocks?.map((b) => (b.kind === 'custom' ? b.renderer : b.kind))).toEqual(['canvas.markdown', 'notice', 'text']);
    // once only
    expect(withMarkdown(code)).toBe(code);
  });
});

describe('the cards’ data', () => {
  it('keeps library items the app could have, and steps that say something to do', () => {
    expect(checkLibrary({ items: Array.from({ length: 12 }, (_, i) => ({ kind: 'icon', id: `aws:x${i}` })) })!.items).toHaveLength(8);
    expect(checkLibrary({ items: [{ kind: 'file', id: '/etc/passwd' }] })).toBeNull();
    expect(checkNextSteps({ steps: [{ label: 'Just this' }] })).toEqual({ steps: [{ label: 'Just this' }] });
    expect(checkNextSteps({ steps: [{ label: 'x'.repeat(121) }] })).toBeNull();
  });
});

describe('what goes with a message', () => {
  afterEach(() => useAttached.setState({ attached: [], selectionOff: null }));

  it('sends the attachments’ text and pictures once, then clears them; the catalogue stays last', () => {
    attach({ kind: 'template', id: 'kanban', name: 'Kanban' });
    attach({ kind: 'file', name: 'notes.md', text: '# Notes' });
    attach({ kind: 'picture', name: 'Board', image: { mediaType: 'image/png', data: 'AAAA' } });
    const sent = withAttachments({ text: 'Help', context: { extra: { shows: 'board', catalog: 'list' } } });
    expect(Object.keys(sent.context!.extra!)).toEqual(['shows', 'attached', 'catalog']);
    expect(sent.context!.extra!.attached).toContain('template "Kanban" (id kanban)');
    expect(sent.context!.extra!.attached).toContain('# Notes');
    expect(sent.images).toEqual([{ mediaType: 'image/png', data: 'AAAA' }]);
    expect(useAttached.getState().attached).toEqual([]);
    expect(withAttachments({ text: 'Again' })).toEqual({ text: 'Again' });
  });

  it('keeps one of each, the newest four, and lets one go', () => {
    attach({ kind: 'template', id: 'a', name: 'A' });
    attach({ kind: 'template', id: 'a', name: 'A' });
    expect(useAttached.getState().attached).toHaveLength(1);
    for (const n of ['1', '2', '3', '4']) attach({ kind: 'file', name: n, text: n });
    expect(useAttached.getState().attached.map((a) => a.name)).toEqual(['1', '2', '3', '4']);
    detach(0);
    expect(useAttached.getState().attached.map((a) => a.name)).toEqual(['2', '3', '4']);
  });

  it('sends the selection unless its chip was taken off, until something else is selected', () => {
    expect(selectionWanted(['a', 'b'])).toBe(true);
    setSelectionWanted(['b', 'a'], false);
    expect(selectionWanted(['a', 'b'])).toBe(false);
    expect(selectionWanted(['c'])).toBe(true);
    expect(selectionWanted([])).toBe(false);
  });
});

describe('prompts offered for the board', () => {
  const board = (description: string, selection: string[] = [], editable = true) => ({ boardId: 'b', cloudId: null, name: 'B', selection, description, editable });

  it('ways to start an empty board, things to do with a selection, and ways on with a full one', () => {
    expect(boardSuggestions(board('(the board is empty)'), t).map((s) => s.id)).toEqual(['template', 'architecture', 'flow', 'brainstorm']);
    expect(boardSuggestions(board('[a] rectangle shape: "A"', ['a']), t).map((s) => s.id)).toEqual(['explain', 'restyle', 'connect', 'next']);
    expect(boardSuggestions(board('[a] rectangle shape: "A"'), t).map((s) => s.id)).toEqual(['shows', 'tidy', 'next', 'slides']);
    // view-only: only questions
    expect(boardSuggestions(board('[a] rectangle shape: "A"', [], false), t).map((s) => s.id)).toEqual(['shows']);
    expect(boardSuggestions(null, t)).toEqual([]);
  });
});

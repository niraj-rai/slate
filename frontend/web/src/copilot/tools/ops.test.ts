import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { OPS_GUIDE, OP_NAMES, RUNNABLE_ACTIONS, changesContent, checkOp, checkOps, isDestructive, namedIds, type CopilotOp } from './ops';
import { describeOp, things } from '../cards/describe';
import { ACTIONS } from '../../actions/registry';
import { t } from '../../i18n';

/** Copilot's operations on a board: what passes, what is asked about first, and how a card words each. */
describe('checking an operation', () => {
  it('keeps the fields it knows, of the right kind, and nothing else', () => {
    expect(checkOp({ op: 'add', ref: 'a', shape: 'sticky', text: 'Idea', fill: 'yellow', onclick: 'alert(1)', html: '<b>' })).toEqual({ op: 'add', ref: 'a', shape: 'sticky', text: 'Idea', fill: 'yellow' });
    expect(checkOp({ op: 'style', ids: ['e1'], stroke: '#1971c2', strokeStyle: 'dashed', opacity: 50 })).toEqual({ op: 'style', ids: ['e1'], stroke: '#1971c2', strokeStyle: 'dashed', opacity: 50 });
    expect(checkOp({ op: 'layout' })).toEqual({ op: 'layout', direction: 'auto' }); // keeps each diagram's direction
    expect(checkOp({ op: 'layout', direction: 'right' })).toEqual({ op: 'layout', direction: 'right' });
    expect(checkOp({ op: 'action', id: 'layout.auto' })).toEqual({ op: 'action', id: 'layout.auto' });
    expect(checkOp({ op: 'diagram', code: 'flowchart\nA > B' })).toEqual({ op: 'diagram', code: 'flowchart\nA > B', mode: 'insert' });
  });

  it('fails one with a field that is there and wrong, rather than repairing it', () => {
    expect(checkOp({ op: 'add', shape: 'hexagon' })).toBeNull();
    expect(checkOp({ op: 'add', shape: 'rectangle', fill: 'url(javascript:x)' })).toBeNull();
    expect(checkOp({ op: 'add', shape: 'rectangle', x: Infinity })).toBeNull();
    expect(checkOp({ op: 'style', ids: ['e1'] })).toBeNull(); // nothing to change
    expect(checkOp({ op: 'delete', ids: [] })).toBeNull();
    expect(checkOp({ op: 'delete', ids: ['<script>'] })).toBeNull();
    expect(checkOp({ op: 'group', ids: ['only-one'] })).toBeNull();
    expect(checkOp({ op: 'align', ids: ['a', 'b'], to: 'diagonal' })).toBeNull();
    expect(checkOp({ op: 'layout', direction: 'diagonal' })).toBeNull();
    expect(checkOp({ op: 'action', id: 'openFile' })).toBeNull(); // not one Copilot may run
    expect(checkOp({ op: 'export', format: 'pdf' })).toBeNull();
    expect(checkOp({ op: 'diagram', code: 'x'.repeat(20_001) })).toBeNull();
    expect(checkOp('add')).toBeNull();
  });

  it('checks a plan whole: what passes, why the rest did not, and refs made once', () => {
    const { ops, problems } = checkOps([
      { op: 'add', ref: 'a', shape: 'rectangle', text: 'A' },
      { op: 'add', ref: 'a', shape: 'rectangle', text: 'again' },
      { op: 'connect', from: 'a', to: 'e1', label: 'calls' },
      { op: 'fly' },
      { op: 'update', ids: ['a'] },
    ]);
    expect(ops.map((o) => o.op)).toEqual(['add', 'connect']);
    expect(problems).toEqual([
      '#2: the ref "a" is used twice.',
      '#4 (fly): not an operation there is.',
      '#5 (update): a field is missing, of the wrong kind or too long.',
    ]);
    expect(checkOps('not a list').ops).toEqual([]);
    expect(checkOps(Array.from({ length: 80 }, () => ({ op: 'present' }))).ops).toHaveLength(60);
  });
});

describe('what an operation is', () => {
  it('asks first about anything that deletes or replaces', () => {
    const asks = (op: CopilotOp) => isDestructive(op);
    expect(asks({ op: 'delete', ids: ['e1'] })).toBe(true);
    expect(asks({ op: 'diagram', code: 'x', mode: 'replace' })).toBe(true);
    expect(asks({ op: 'action', id: 'clear' })).toBe(true);
    expect(asks({ op: 'diagram', code: 'x', mode: 'insert' })).toBe(false);
    expect(asks({ op: 'style', ids: ['e1'], fill: 'red' })).toBe(false);
  });

  it('knows which change the board’s content, and which elements each names', () => {
    expect(changesContent({ op: 'zoom', to: 'fit' })).toBe(false);
    expect(changesContent({ op: 'add', shape: 'text' })).toBe(true);
    expect(namedIds({ op: 'connect', from: 'a', to: 'b' })).toEqual(['a', 'b']);
    expect(namedIds({ op: 'align', ids: ['a', 'b'], to: 'left' })).toEqual(['a', 'b']);
    expect(namedIds({ op: 'present' })).toEqual([]);
  });

  it('is every operation, and every runnable action, the guide and the app have', () => {
    for (const name of OP_NAMES) expect(OPS_GUIDE).toContain(`"op":"${name}"`);
    const ids = new Set(ACTIONS.map((a) => a.id));
    expect(RUNNABLE_ACTIONS.filter((id) => !ids.has(id))).toEqual([]);
  });

  // an edition without the server (Slate) has no list to compare
  const SERVER_TOOLS = resolve(process.cwd(), '../../backend/dotnet/packages/the server/CanvasCopilotTools.cs');
  it.skipIf(!existsSync(SERVER_TOOLS))('is the list the server lets through (CanvasBlocks.Operations)', () => {
    const cs = readFileSync(SERVER_TOOLS, 'utf8');
    const list = /Operations = new HashSet<string>\(StringComparer\.Ordinal\)\s*\{([^}]*)\}/.exec(cs)![1];
    expect([...list.matchAll(/"([^"]+)"/g)].map((m) => m[1]).sort()).toEqual([...OP_NAMES].sort());
  });
});

describe('how a card words an operation', () => {
  const label = (id: string) => ({ e1: 'API', e2: 'Ledger' })[id] ?? null;

  it('names the elements it means, or says how many', () => {
    expect(things(['e1', 'e2'], t, label)).toBe('“API”, “Ledger”');
    expect(things(['e1', 'x'], t, label)).toBe('2 elements');
    expect(things(['x'], t, label)).toBe('1 element');
  });

  it('says what each will do, in a line', () => {
    expect(describeOp({ op: 'add', shape: 'sticky', text: 'Cache' }, t, label)).toBe('Add a sticky note: “Cache”');
    expect(describeOp({ op: 'connect', from: 'e1', to: 'e2' }, t, label)).toBe('Connect “API” to “Ledger”');
    expect(describeOp({ op: 'delete', ids: ['e1'] }, t, label)).toBe('Delete “API”');
    expect(describeOp({ op: 'align', ids: ['e1', 'e2'], to: 'left' }, t, label)).toMatch(/^Align .*: “API”, “Ledger”$/);
    expect(describeOp({ op: 'template', id: 'kanban' }, t, label, () => 'Kanban board')).toBe('Insert the template “Kanban board”');
    expect(describeOp({ op: 'layout' }, t, label)).toBe('Auto-layout the board');
    expect(describeOp({ op: 'action', id: 'layout.horizontal' }, t, label)).toBe('Auto-layout left to right');
    expect(describeOp({ op: 'action', id: 'layout.auto' }, t, label)).toBe('Auto-layout in the way it flows');
  });
});

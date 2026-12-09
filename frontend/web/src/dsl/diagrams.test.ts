import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { useStore } from '../store/store';
import { applyCode } from './apply';
import { placeDiagram } from '../ai/place';
import { diagramCode, diagramElements, diagramIds, editTarget, LEGACY, likeness, selectedDiagram } from './diagrams';
import { duplicateElements } from '../lib/element';
import { getCommonBounds } from '../lib/geometry';
import { sanitizeElement } from '../collab/validate';
import { describeForCopilot } from '../platform/copilotBridge';
import { loadIcons } from '../icons/registry';
import type { XElement } from '../types';

const FIRST = 'Web > API > Database';
const SECOND = 'Queue > Worker';

const board = () => useStore.getState();
const codeOf = (id: string) => diagramCode(board().elements, id, board().code);
const texts = (id: string) => diagramElements(board().elements, id).map((e) => e.text).filter(Boolean).sort();
const corner = (id: string) => {
  const b = getCommonBounds(diagramElements(board().elements, id))!;
  return [Math.round(b.minX), Math.round(b.minY)];
};

/** Two diagrams on one board, the second moved away from the first. */
async function twoDiagrams() {
  const a = (await applyCode(FIRST, false, 'replace')).diagram!;
  const b = (await applyCode(SECOND, false, 'insert')).diagram!;
  const s = board();
  s.set({ elements: s.elements.map((e) => (diagramElements([e], b).length ? { ...e, x: e.x + 2000, y: e.y + 1000 } : e)) });
  return { a, b };
}

// drawing names like Database looks up icons: the sets load once, first
beforeAll(() => loadIcons(), 60_000);

beforeEach(() => {
  useStore.setState({ elements: [], code: '', codeDiagram: null, selectedIds: [], past: [], future: [], viewOnly: false });
});

describe('each diagram keeps its own code', () => {
  it('remembers the code of every diagram drawn on a board', async () => {
    const { a, b } = await twoDiagrams();
    expect(a).not.toBe(b);
    expect(diagramIds(board().elements)).toEqual([a, b]);
    expect(codeOf(a)).toBe(FIRST);
    expect(codeOf(b)).toBe(SECOND);
    // the code sits on one element of each, not all of them
    expect(board().elements.filter((e) => typeof e.meta?.code === 'string')).toHaveLength(2);
  });

  it('redraws only the diagram being edited, where it was', async () => {
    const { a, b } = await twoDiagrams();
    const at = corner(a);
    const otherBefore = diagramElements(board().elements, b);

    await applyCode('Web > API > Cache', false, 'replace', a);

    expect(texts(a)).toEqual(['API', 'Cache', 'Web']);
    expect(codeOf(a)).toBe('Web > API > Cache');
    expect(corner(a)).toEqual(at);
    // the other diagram is just as it was
    expect(diagramElements(board().elements, b)).toEqual(otherBefore);
    expect(codeOf(b)).toBe(SECOND);

    await applyCode('Queue > Worker > Store', false, 'replace', b);
    expect(texts(b)).toEqual(['Queue', 'Store', 'Worker']);
    expect(texts(a)).toEqual(['API', 'Cache', 'Web']);
  });

  it('undoes and redoes an edit, code and all', async () => {
    const { a, b } = await twoDiagrams();
    await applyCode('Web > API > Cache', false, 'replace', a);
    board().undo();
    expect(codeOf(a)).toBe(FIRST);
    expect(texts(a)).toEqual(['API', 'Database', 'Web']);
    expect(codeOf(b)).toBe(SECOND);
    board().redo();
    expect(codeOf(a)).toBe('Web > API > Cache');
  });

  it("keeps a diagram editable when the element holding its code is deleted", async () => {
    const { a } = await twoDiagrams();
    const anchor = board().elements.find((e) => e.meta?.diagram === a && typeof e.meta.code === 'string')!;
    board().deleteElements([anchor.id]);
    expect(codeOf(a)).toBe(FIRST);
    expect(board().elements.find((e) => e.id === anchor.id)).toBeUndefined();
  });

  it('makes copies diagrams of their own, and part of one plain shapes', async () => {
    const { a } = await twoDiagrams();
    const whole = duplicateElements(diagramElements(board().elements, a));
    const copy = diagramIds(whole);
    expect(copy).toHaveLength(1);
    expect(copy[0]).not.toBe(a);
    expect(diagramCode(whole, copy[0], '')).toBe(FIRST);

    const part = duplicateElements(diagramElements(board().elements, a).filter((e) => typeof e.meta?.code !== 'string').slice(0, 1));
    expect(diagramIds(part)).toEqual([]);
  });

  it('knows which diagram is selected', async () => {
    const { a, b } = await twoDiagrams();
    const inB = diagramElements(board().elements, b)[0];
    expect(selectedDiagram(board().elements, [inB.id])).toBe(b);
    expect(selectedDiagram(board().elements, [])).toBeUndefined();
    expect(selectedDiagram(board().elements, [diagramElements(board().elements, a)[1].id, inB.id])).toBe(a);
  });

  it('keeps diagram ids and code through a live session', async () => {
    const { a } = await twoDiagrams();
    const anchor = board().elements.find((e) => e.meta?.diagram === a && typeof e.meta.code === 'string')!;
    const other = board().elements.find((e) => e.meta?.diagram === a && e.meta.code === undefined)!;
    expect(sanitizeElement(anchor.id, JSON.parse(JSON.stringify(anchor)))?.meta).toEqual({ source: 'code', diagram: a, code: FIRST });
    expect(sanitizeElement(other.id, JSON.parse(JSON.stringify(other)))?.meta).toEqual({ source: 'code', diagram: a });
    // ids that aren't ids are dropped
    expect(sanitizeElement(anchor.id, { ...JSON.parse(JSON.stringify(anchor)), meta: { source: 'code', diagram: '<script>', code: 'x' } })?.meta).toEqual({ source: 'code' });
  });
});

describe('an older board, with one code for the board', () => {
  /** Elements generated before diagrams had ids: `source: 'code'` only, the code in the board's `code`. */
  async function oldBoard() {
    await applyCode(FIRST, false, 'replace');
    const old: XElement[] = board().elements.map((e) => ({ ...e, meta: { source: 'code' } }));
    useStore.setState({ elements: old, code: FIRST, past: [] });
  }

  it("treats the board's code as its diagram's", async () => {
    await oldBoard();
    expect(diagramIds(board().elements)).toEqual([LEGACY]);
    expect(codeOf(LEGACY)).toBe(FIRST);
  });

  it('redraws it in place, as a diagram of its own from then on', async () => {
    await oldBoard();
    const at = corner(LEGACY);
    const res = await applyCode('Web > API > Cache', false, 'replace', LEGACY);
    expect(res.diagram).not.toBe(LEGACY);
    expect(diagramIds(board().elements)).toEqual([res.diagram]);
    expect(codeOf(res.diagram!)).toBe('Web > API > Cache');
    expect(corner(res.diagram!)).toEqual(at);
    // undo brings back the old diagram, and the board's code still describes it
    board().undo();
    expect(diagramIds(board().elements)).toEqual([LEGACY]);
    expect(codeOf(LEGACY)).toBe(FIRST);
  });

  it('keeps it when another diagram is added', async () => {
    await oldBoard();
    const b = (await applyCode(SECOND, false, 'insert')).diagram!;
    expect(diagramIds(board().elements)).toEqual([LEGACY, b]);
    expect(codeOf(LEGACY)).toBe(FIRST);
    expect(codeOf(b)).toBe(SECOND);
  });
});

describe('Copilot edits the diagram it is meant for', () => {
  it('draws the first diagram, then adds others beside it', async () => {
    await placeDiagram(FIRST, false);
    await placeDiagram(SECOND, false);
    const ids = diagramIds(board().elements);
    expect(ids).toHaveLength(2);
    expect(ids.map(codeOf)).toEqual([FIRST, SECOND]);
  });

  it('edits the selected diagram', async () => {
    const { a, b } = await twoDiagrams();
    board().set({ selectedIds: [diagramElements(board().elements, a)[0].id] });
    await placeDiagram('Mobile > Gateway', true);
    expect(codeOf(a)).toBe('Mobile > Gateway');
    expect(codeOf(b)).toBe(SECOND);
  });

  it('with nothing selected, edits the diagram whose code is most like the edit', async () => {
    const { a, b } = await twoDiagrams();
    await placeDiagram('Queue > Worker\nWorker > Archive', true);
    expect(codeOf(b)).toBe('Queue > Worker\nWorker > Archive');
    expect(codeOf(a)).toBe(FIRST);
    expect(diagramIds(board().elements)).toEqual([a, b]);
  });

  it('makes a new diagram when there is none to edit', async () => {
    await placeDiagram(SECOND, true);
    expect(diagramIds(board().elements).map(codeOf)).toEqual([SECOND]);
  });

  it('reads each diagram to Copilot on its own, marking the selected one', async () => {
    const { b } = await twoDiagrams();
    const sel = [diagramElements(board().elements, b)[0].id];
    const described = describeForCopilot(board().elements, board().code, sel);
    expect(described).toContain(`Diagram code on this board (diagram 1 of 2):\n\`\`\`xdraw\n${FIRST}\n\`\`\``);
    expect(described).toContain(`Diagram code on this board (diagram 2 of 2, selected):\n\`\`\`xdraw\n${SECOND}\n\`\`\``);
  });

  it('measures how alike two diagrams are', () => {
    expect(likeness('A > B\nB > C', 'A > B\nB > C')).toBe(1);
    expect(likeness('A > B', 'X > Y')).toBe(0);
    expect(likeness('A > B\nB > C', 'A > B\nB > D')).toBeCloseTo(1 / 3);
    expect(editTarget([], [], '', 'A')).toBeUndefined();
  });
});

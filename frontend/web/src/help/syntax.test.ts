import { beforeAll, describe, expect, it } from 'vitest';
import { SYNTAX, SYNTAX_GROUPS, synKey } from './syntax';
import { GUIDE } from './guide';
import { highlightCode } from './highlight';
import { generateFromCode } from '../dsl/generate';
import { lintCode } from '../dsl/lint';
import { isMermaid } from '../dsl/mermaid-detect';
import { getIcon, loadIcons } from '../icons/registry';
import en from '../i18n/en';

beforeAll(() => loadIcons(), 60_000);

const english = en as Record<string, string>;

describe('Help’s diagram code sections', () => {
  it('have unique ids, a listed group, and a guide entry that exists', () => {
    expect(new Set(SYNTAX.map((s) => s.id)).size).toBe(SYNTAX.length);
    for (const s of SYNTAX) {
      expect(SYNTAX_GROUPS.map((g) => g.id)).toContain(s.group);
      if (s.guide) expect(GUIDE.map((g) => g.id), s.id).toContain(s.guide);
    }
  });

  it('cover every kind the diagram language and Mermaid draw as shapes', () => {
    const ids = SYNTAX.map((s) => s.id);
    for (const id of ['flowchart', 'sequence', 'erd', 'swimlane', 'architecture', 'class', 'state', 'mindmap', 'timeline', 'kanban', 'gantt', 'journey', 'quadrant', 'requirement', 'block', 'archbeta', 'mermaid', 'animation', 'colors', 'icons']) expect(ids).toContain(id);
  });

  it('have English text for the name, description and every row', () => {
    const missing = SYNTAX.flatMap((s) => ['name', 'desc', ...s.rows.map((r) => r[1])].map((p) => synKey(s.id, p))).filter((k) => !english[k]);
    expect(missing).toEqual([]);
  });

  it('draw every example without errors, and our own examples lint clean', async () => {
    for (const s of SYNTAX) {
      if (!isMermaid(s.code)) expect(lintCode(s.code, { iconExists: (n) => !!getIcon(n) }).filter((p) => p.severity !== 'info'), s.id).toEqual([]);
      const { elements, errors } = await generateFromCode(s.code);
      expect(errors, s.id).toEqual([]);
      expect(elements.length, s.id).toBeGreaterThan(1);
    }
  });
});

describe('highlightCode', () => {
  it('keeps every character, line by line', () => {
    for (const s of SYNTAX) expect(highlightCode(s.code).map((l) => l.map((t) => t.text).join('')).join('\n'), s.id).toBe(s.code);
  });

  it('marks keywords, names, arrows, comments and options', () => {
    const kinds = (code: string) => Object.fromEntries(highlightCode(code).flat().filter((t) => t.kind).map((t) => [t.text.trim(), t.kind]));
    const ours = kinds('flowchart\n// note\nA [color: blue]\nA > B: yes');
    expect(ours).toMatchObject({ flowchart: 'keyword', '// note': 'comment', A: 'name', color: 'property', blue: 'atom', '>': 'operator', yes: 'label' });
    const mermaid = kinds('stateDiagram-v2\n  %% hi\n  A --> B : go');
    expect(mermaid).toMatchObject({ 'stateDiagram-v2': 'keyword', '%% hi': 'comment', '-->': 'operator', A: 'name' });
    expect(kinds('swimlane\nlane Sales {\n}')).toMatchObject({ swimlane: 'keyword', lane: 'keyword' });
  });
});

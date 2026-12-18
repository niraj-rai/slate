import { describe, expect, it } from 'vitest';

/**
 * Every field someone types into shows a placeholder: the sign-in, sign-up and password pages,
 * and every form in the editor. Checked in the source, so a new field without one fails here.
 *
 * Not counted: choices (checkboxes, radios, colours, ranges, files, buttons), read-only fields
 * (a link to copy), number fields (they always hold a value), and the canvas's own text editors
 * (plain text, and a note's lists and tables), which edit text in place on the board.
 */
const sources = import.meta.glob(['/src/**/*.tsx', '!/src/**/*.test.tsx'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

const NOT_TYPED = /type=(?:"|\{')(checkbox|radio|color|range|file|hidden|submit|button|number)/;
const EXEMPT_FILES = ['/src/canvas/TextEditor.tsx', '/src/canvas/RichEditors.tsx'];

/** The opening tag at `start`, up to its closing `>` (skipping any inside braces or strings). */
function tagAt(s: string, start: number): string {
  let depth = 0;
  let quote: string | null = null;
  for (let i = start + 1; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      if (c === quote && s[i - 1] !== '\\') quote = null;
    } else if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '{') depth++;
    else if (c === '}') depth--;
    else if (c === '>' && depth === 0) return s.slice(start, i);
  }
  return s.slice(start);
}

function fieldsWithoutPlaceholder(): string[] {
  const missing: string[] = [];
  for (const [file, source] of Object.entries(sources)) {
    if (EXEMPT_FILES.includes(file)) continue;
    for (const m of source.matchAll(/<(input|textarea|Input|Textarea|PasswordInput)\b/g)) {
      const tag = tagAt(source, m.index!);
      if (NOT_TYPED.test(tag) || /\breadOnly\b/.test(tag) || /placeholder=/.test(tag)) continue;
      missing.push(`${file}:${source.slice(0, m.index).split('\n').length}`);
    }
  }
  return missing;
}

describe('placeholders', () => {
  it('shows one in every field someone types into', () => {
    expect(fieldsWithoutPlaceholder()).toEqual([]);
  });

  it('looks at the editor', () => {
    expect(Object.keys(sources)).toEqual(expect.arrayContaining(['/src/ui/BoardsDialog.tsx']));
  });
});

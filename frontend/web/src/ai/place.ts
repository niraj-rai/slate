import { useStore } from '../store/store';
import { applyCode } from '../dsl/apply';
import { diagramIds, editTarget } from '../dsl/diagrams';
import { createElement, fitTextElement } from '../lib/element';
import { insertElementsAt } from '../lib/insert';
import { activeTheme } from '../themes/apply';
import type { XElement } from '../types';

/**
 * How Copilot puts a diagram it made on the board, as one change, so undo, live sessions and the
 * board's diagram code behave as they do for any other.
 */

/**
 * Puts diagram code on the board as a diagram of its own (dsl/diagrams.ts). An edit redraws the
 * diagram it is meant for, in place: the selected one, else the one whose code it is most like.
 * Anything else is a new diagram, inserted beside what's there (the board's first is just drawn).
 */
export async function placeDiagram(diagram: string, editing: boolean) {
  const s = useStore.getState();
  const sketch = s.style.roughness > 0;
  const target = editing ? editTarget(s.elements, s.selectedIds, s.code, diagram) : undefined;
  if (target) return applyCode(diagram, sketch, 'replace', target);
  return applyCode(diagram, sketch, diagramIds(s.elements).length ? 'insert' : 'replace');
}

/** Lays ideas out as columns of sticky notes, one column per theme. */
export function placeIdeas(topic: string, themes: { name: string; ideas: string[] }[]) {
  const s = useStore.getState();
  const theme = activeTheme();
  const els: XElement[] = [];
  const title = fitTextElement(createElement('text', { text: topic, x: 0, y: -70, fontSize: 28, textAlign: 'left' }, s.style));
  els.push(title);
  themes.forEach((t, i) => {
    const x = i * 230;
    els.push(fitTextElement(createElement('text', { text: t.name, x, y: 0, fontSize: 18, textAlign: 'left' }, s.style)));
    t.ideas.forEach((idea, j) =>
      els.push(
        createElement(
          'sticky',
          { x, y: 40 + j * 160, width: 200, height: 140, text: idea, fontSize: 16, textAlign: 'left', backgroundColor: theme.sticky[i % theme.sticky.length], strokeColor: '#1e1e1e' },
          s.style,
        ),
      ),
    );
  });
  insertElementsAt(els);
}

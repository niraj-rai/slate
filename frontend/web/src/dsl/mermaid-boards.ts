import type { StyleDefaults, XElement } from '../types';
import { mk, STICKY, TINT } from '../templates/kit';

/**
 * Mermaid mind maps, timelines and kanban boards, drawn as editable shapes. These are about where
 * things sit (a branch around its centre, a column, a point on a line) more than how they connect,
 * so they are placed here, in the same look as the templates, instead of by the automatic layout.
 */

/* ---------- mind map ---------- */

/** A node of Mermaid's mind map tree (`db.getMindmap()`). */
export interface MindmapNode {
  descr: string;
  /** Mermaid's node shape: 0 plain, 1 (rounded), 2 [square], 3 ((circle)), 4 )cloud(, 5 ))bang((, 6 {{hexagon}} */
  type: number;
  children: MindmapNode[];
}

const BRANCH = [TINT.blue, TINT.green, TINT.orange, TINT.purple, TINT.teal, TINT.red, TINT.yellow, TINT.gray];

const leaves = (n: MindmapNode): number => (n.children.length ? n.children.reduce((s, c) => s + leaves(c), 0) : 1);

/** About how wide a label is, for sizing its box before it's measured on the board. */
const widthFor = (text: string, size: number) => Math.min(320, Math.max(120, Math.max(...text.split('\n').map((l) => l.length)) * size * 0.6 + 40));

export function mindmapElements(root: MindmapNode, style: StyleDefaults): XElement[] {
  const h = mk(style);
  const shapeOf = (n: MindmapNode): XElement['type'] => (n.type === 3 || n.type === 4 || n.type === 5 ? 'ellipse' : 'rectangle');
  const box = (n: MindmapNode, cx: number, cy: number, size: number, h0: number, [stroke, bg]: readonly [string, string], depth: number) => {
    const w = widthFor(n.descr, size);
    return h.shape(shapeOf(n), cx - w / 2, cy - h0 / 2, w, h0, n.descr, {
      bg: depth > 1 ? 'transparent' : bg,
      stroke,
      fontSize: size,
      roundness: n.type !== 2,
      ...(depth > 1 && n.type === 0 && { strokeStyle: 'dotted' as const }),
    });
  };
  const centre = box(root, 0, 0, 24, 100, TINT.purple, 0);
  const out: XElement[] = [centre];
  // each branch gets a wedge of the circle as wide as its share of the leaves, and its children
  // share it the same way, one ring further out
  const place = (n: MindmapNode, parent: XElement, from: number, to: number, depth: number, color: readonly [string, string]) => {
    const total = leaves(n) || 1;
    let a = from;
    n.children.forEach((c, i) => {
      const span = ((to - from) * leaves(c)) / total;
      const mid = a + span / 2;
      const col = depth === 0 ? BRANCH[i % BRANCH.length] : color;
      const r = 300 + (depth * 240);
      const el = box(c, Math.cos(mid) * r * 1.5, Math.sin(mid) * r, depth === 0 ? 18 : 15, depth === 0 ? 64 : 48, col, depth + 1);
      out.push(el, h.link(parent, el, 'none', depth === 0 ? col[0] : '#adb5bd', '', 'curved'));
      place(c, el, a, a + span, depth + 1, col);
      a += span;
    });
  };
  place(root, centre, -Math.PI / 2, Math.PI * 1.5, 0, TINT.gray);
  return out;
}

/* ---------- timeline ---------- */

/** A point on Mermaid's timeline (`db.getTasks()`): its period and what happened then. */
export interface TimelinePeriod {
  section?: string;
  task: string;
  events: string[];
}

export function timelineElements(title: string | undefined, sections: string[], periods: TimelinePeriod[], style: StyleDefaults): XElement[] {
  const h = mk(style);
  const STEP = 230;
  const width = Math.max(1, periods.length) * STEP + 80;
  const out: XElement[] = [];
  if (title) out.push(h.text(0, -260, title, 32));
  out.push(h.line([[0, 0], [width, 0]], '#495057', 'arrow', 3));
  const colors = [TINT.blue, TINT.teal, TINT.green, TINT.yellow, TINT.orange, TINT.purple, TINT.red];
  const cardHOf = (p: TimelinePeriod) => 50 + Math.max(1, p.events.filter((e) => e.trim()).length) * 22;
  // the section bands go under the lowest card below the line
  const bandY = 50 + Math.max(0, ...periods.filter((_, i) => i % 2 === 1).map(cardHOf)) + 30;
  const colorOf = (p: TimelinePeriod, i: number) => colors[(sections.length ? Math.max(0, sections.indexOf(p.section ?? '')) : i) % colors.length];
  periods.forEach((p, i) => {
    const x = 100 + i * STEP;
    const up = i % 2 === 0;
    const [stroke, bg] = colorOf(p, i);
    const events = p.events.map((e) => e.trim()).filter(Boolean);
    const cardH = cardHOf(p);
    out.push(h.shape('ellipse', x - 14, -14, 28, 28, '', { bg: stroke, stroke }));
    out.push(h.line([[x, up ? -14 : 14], [x, up ? -50 : 50]], stroke, 'none', 2));
    out.push(h.shape('rectangle', x - 100, up ? -50 - cardH : 50, 200, cardH, events.join('\n'), { bg, stroke, fontSize: 15 }));
    out.push(h.textAt(x, up ? 32 : -32, p.task.trim(), 16, '#495057'));
  });
  // sections: a coloured band under the line across their periods, named at its start
  sections.forEach((name, s) => {
    const idx = periods.map((p, i) => (p.section === name ? i : -1)).filter((i) => i >= 0);
    if (!idx.length) return;
    const [stroke] = colors[s % colors.length];
    const x0 = 100 + idx[0] * STEP - 110;
    const x1 = 100 + idx[idx.length - 1] * STEP + 110;
    out.push(h.line([[x0, bandY], [x1, bandY]], stroke, 'none', 6));
    out.push(h.text(x0, bandY + 12, name, 18, stroke));
  });
  return out;
}

/* ---------- kanban ---------- */

/** A column or card of Mermaid's kanban board (`db.getData().nodes`). */
export interface KanbanNode {
  id: string;
  label: string;
  isGroup: boolean;
  parentId?: string;
  assigned?: string;
  ticket?: string;
  priority?: string;
}

const COLUMN = [STICKY.gray, STICKY.yellow, STICKY.blue, STICKY.green, STICKY.purple, STICKY.orange, STICKY.red];

export function kanbanElements(nodes: KanbanNode[], style: StyleDefaults): XElement[] {
  const h = mk(style);
  const columns = nodes.filter((n) => n.isGroup);
  const cardsOf = (c: KanbanNode) => nodes.filter((n) => !n.isGroup && n.parentId === c.id);
  const cardH = (n: KanbanNode) => (n.ticket || n.assigned || n.priority ? 150 : 120);
  const tallest = Math.max(1, ...columns.map((c) => cardsOf(c).reduce((s, n) => s + cardH(n) + 20, 0)));
  const out: XElement[] = [];
  columns.forEach((c, i) => {
    const x = i * 240;
    out.push(h.frame(x, 0, 220, Math.max(400, tallest + 50), c.label));
    let y = 30;
    for (const n of cardsOf(c)) {
      const meta = [n.ticket, n.assigned, n.priority].filter(Boolean).join(' · ');
      out.push(h.sticky(x + 20, y, meta ? `${n.label}\n\n${meta}` : n.label, COLUMN[i % COLUMN.length], 180, cardH(n)));
      y += cardH(n) + 20;
    }
  });
  return out;
}

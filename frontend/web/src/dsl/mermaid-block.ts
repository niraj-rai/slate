import type { StyleDefaults, XElement } from '../types';
import { mk, TINT } from '../templates/kit';

/**
 * Mermaid block diagrams as editable shapes. Blocks fill a grid of `columns` left to right, a block
 * `:n` wide taking n of them, and a nested `block … end` lays out its own blocks the same way inside
 * its box. Arrows join blocks after they are placed.
 */

export interface Block {
  id: string;
  label?: string;
  /** square, round, circle, doublecircle, diamond, stadium, hexagon, cylinder, space, composite, na… */
  type?: string;
  widthInColumns?: number;
  columns?: number;
  children?: Block[];
  styles?: string[];
}

export interface BlockEdge {
  start: string;
  end: string;
  label?: string;
  arrowTypeStart?: string;
  arrowTypeEnd?: string;
  pattern?: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function blocksFromDb(db: any, clean: (s: unknown) => string): { root: Block; edges: BlockEdge[] } {
  const flat = (db.getBlocksFlat?.() ?? []) as Block[];
  const root = flat.find((b) => b.id === 'root') ?? { id: 'root', type: 'composite', children: (db.getBlocks?.() ?? []) as Block[] };
  const tidy = (b: Block): Block => ({ ...b, label: b.label === b.id && b.type === 'composite' ? '' : clean(b.label ?? ''), children: b.children?.map(tidy) });
  const edges = ((db.getEdges?.() ?? []) as BlockEdge[]).map((e) => ({ ...e, label: clean(e.label ?? '') }));
  return { root: tidy(root), edges };
}

const CELL = 170;
const GAP = 20;
const ROW = 70;
const PAD = 20;
const INK = '#1e1e1e';

/** `style a fill:#f96,stroke:#333`: the fill and line colours it names. */
function colorsOf(b: Block): { bg?: string; stroke?: string } {
  const out: { bg?: string; stroke?: string } = {};
  for (const s of b.styles ?? []) {
    const [k, v] = s.split(':').map((x) => x.trim());
    if (!/^#[0-9a-f]{3,8}$/i.test(v ?? '')) continue;
    if (k === 'fill') out.bg = v;
    if (k === 'stroke') out.stroke = v;
  }
  return out;
}

const SHAPE: Record<string, XElement['type']> = { circle: 'ellipse', doublecircle: 'ellipse', diamond: 'diamond', cylinder: 'cylinder' };

export function blockElements(root: Block, edges: BlockEdge[], style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [];
  const byId = new Map<string, XElement>();
  const longest = (b: Block): number => Math.max((b.label ?? '').split('\n').reduce((m, l) => Math.max(m, l.length), 0), ...(b.children ?? []).map(longest));
  // wide enough for the longest label, so every block keeps its text on a line or two
  const cell = Math.min(260, Math.max(CELL, longest(root) * 8 + 30));

  /** Lays out a container's blocks inside width `w` from (x, y); returns the height used. */
  const place = (blocks: Block[], cols: number, x: number, y: number, w: number, depth: number): number => {
    const cw = (w - GAP * (cols - 1)) / cols;
    let col = 0;
    let rowY = y;
    let rowH = 0;
    for (const b of blocks) {
      const span = Math.max(1, Math.min(cols, b.widthInColumns ?? 1));
      if (col + span > cols) {
        rowY += rowH + GAP;
        col = 0;
        rowH = 0;
      }
      const bx = x + col * (cw + GAP);
      const bw = span * cw + (span - 1) * GAP;
      col += span;
      if (b.type === 'space') {
        rowH = Math.max(rowH, ROW);
        continue;
      }
      if (b.type === 'composite' || b.children?.length) {
        const kids = b.children ?? [];
        const inner = b.columns && b.columns > 0 ? b.columns : Math.max(1, kids.length);
        const head = b.label ? 34 : 0;
        const at = out.length;
        const ih = kids.length ? place(kids, inner, bx + PAD, rowY + PAD + head, bw - PAD * 2, depth + 1) : ROW;
        const bh = ih + PAD * 2 + head;
        const { bg, stroke } = colorsOf(b);
        const box = h.shape('rectangle', bx, rowY, bw, bh, b.label ?? '', {
          bg: bg ?? (depth % 2 ? TINT.gray[1] : TINT.blue[1]),
          stroke: stroke ?? '#adb5bd',
          strokeStyle: 'dashed',
          fontSize: 16,
          verticalAlign: 'top',
          roundness: true,
        });
        // the container goes under its blocks
        out.splice(at, 0, box);
        byId.set(b.id, box);
        rowH = Math.max(rowH, bh);
        continue;
      }
      const type = SHAPE[b.type ?? ''] ?? 'rectangle';
      const size = type === 'ellipse' || type === 'diamond' ? Math.min(bw, ROW + 30) : bw;
      const bh = type === 'diamond' ? size : ROW;
      const { bg, stroke } = colorsOf(b);
      const el = h.shape(type, bx + (bw - size) / 2, rowY, size, bh, b.label ?? b.id, {
        bg: bg ?? '#ffffff',
        stroke: stroke ?? INK,
        fontSize: 16,
        roundness: b.type === 'round' || b.type === 'stadium',
        ...(b.type === 'doublecircle' && { strokeWidth: 4 }),
      });
      out.push(el);
      byId.set(b.id, el);
      rowH = Math.max(rowH, bh);
    }
    return rowY + rowH - y;
  };

  const kids = root.children ?? [];
  const cols = root.columns && root.columns > 0 ? root.columns : Math.max(1, kids.length);
  place(kids, cols, 0, 0, cols * cell + (cols - 1) * GAP, 0);

  for (const e of edges) {
    const a = byId.get(e.start);
    const b = byId.get(e.end);
    if (!a || !b) continue;
    const head = (t?: string) => (t === 'arrow_point' ? 'arrow' : t === 'arrow_circle' ? 'dot' : t === 'arrow_cross' ? 'bar' : 'none') as XElement['endArrowhead'];
    const link = h.link(a, b, 'arrow', '#495057', e.label ?? '');
    out.push({ ...link, startArrowhead: head(e.arrowTypeStart), endArrowhead: head(e.arrowTypeEnd), strokeStyle: e.pattern === 'dotted' ? 'dashed' : 'solid' });
  }
  return out;
}

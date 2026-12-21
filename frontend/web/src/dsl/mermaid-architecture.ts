import type { Point, StyleDefaults, XElement } from '../types';
import { mk, TINT } from '../templates/kit';
import { getIcon } from '../icons/registry';

/**
 * Mermaid architecture diagrams as editable shapes: a box with its icon for each service, a dot for
 * each junction, a dashed box round each group, and the edges joined to the sides the code names
 * (`db:L -- R:server`). Mermaid works out from those sides where each service sits on a grid, and
 * the shapes go there.
 */

type Side = 'L' | 'R' | 'T' | 'B';

export interface ArchNode {
  id: string;
  type: 'service' | 'junction';
  title?: string;
  icon?: string;
  iconText?: string;
  in?: string;
}
export interface ArchGroup {
  id: string;
  title?: string;
  icon?: string;
  in?: string;
}
export interface ArchEdge {
  lhsId: string;
  lhsDir: Side;
  lhsInto?: boolean;
  lhsGroup?: boolean;
  rhsId: string;
  rhsDir: Side;
  rhsInto?: boolean;
  rhsGroup?: boolean;
  title?: string;
}
export interface Architecture {
  title?: string;
  nodes: ArchNode[];
  groups: ArchGroup[];
  edges: ArchEdge[];
  /** each connected part's grid: node id to [column, row], rows counting up */
  grids: Record<string, [number, number]>[];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function architectureFromDb(db: any, clean: (s: unknown) => string): Architecture {
  const title = db.getDiagramTitle?.() as string | undefined;
  const tidy = <T extends { title?: string }>(x: T): T => ({ ...x, title: x.title ? clean(x.title) : x.title });
  return {
    title: title ? clean(title) : undefined,
    nodes: ((db.getNodes?.() ?? []) as ArchNode[]).map(tidy),
    groups: ((db.getGroups?.() ?? []) as ArchGroup[]).map(tidy),
    edges: ((db.getEdges?.() ?? []) as ArchEdge[]).map(tidy),
    // Maps of id to cell; a second node Mermaid put on a taken cell moves along to the next free one
    grids: ((db.getDataStructures?.()?.spatialMaps ?? []) as (Map<string, [number, number]> | Record<string, [number, number]>)[]).map((m) => {
      const taken = new Set<string>();
      const out: Record<string, [number, number]> = {};
      for (const [id, [c, r]] of m instanceof Map ? m : Object.entries(m)) {
        let col = c;
        while (taken.has(`${col},${r}`)) col++;
        taken.add(`${col},${r}`);
        out[id] = [col, r];
      }
      return out;
    }),
  };
}

/** Mermaid's own icons, and the Canvas icon that matches each; other names are looked up as they are (`logos:aws-s3`). */
const ICONS: Record<string, string> = {
  cloud: 'lucide:cloud',
  database: 'lucide:database',
  disk: 'lucide:hard-drive',
  internet: 'lucide:globe',
  server: 'lucide:server',
};
export const archIcon = (name?: string) => (name ? (ICONS[name] ?? (getIcon(name) ? name : undefined)) : undefined);

const X = 250;
const Y = 200;
const SW = 140;
const SH = 104;
const J = 18;
const PAD = 28;
const HEAD = 34;

const ANCHOR: Record<Side, Point> = { L: [0, 0.5], R: [1, 0.5], T: [0.5, 0], B: [0.5, 1] };

export function architectureElements(a: Architecture, style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [];
  const top = a.title ? 80 : 0;
  if (a.title) out.push(h.text(0, 0, a.title, 28));

  // where each node's centre goes: its grid cell, each connected part to the right of the last
  const centre = new Map<string, Point>();
  let left = 0;
  for (const grid of a.grids) {
    const cells = Object.values(grid);
    if (!cells.length) continue;
    const minC = Math.min(...cells.map((c) => c[0]));
    const maxC = Math.max(...cells.map((c) => c[0]));
    const maxR = Math.max(...cells.map((c) => c[1]));
    for (const [id, [c, r]] of Object.entries(grid)) centre.set(id, [left + (c - minC) * X + SW / 2 + PAD * 2, top + (maxR - r) * Y + SH / 2 + PAD + HEAD]);
    left += (maxC - minC + 1) * X + PAD * 2;
  }
  // anything Mermaid left off the grid goes in a row underneath
  const below = Math.max(top, ...[...centre.values()].map((p) => p[1] + Y));
  a.nodes.filter((n) => !centre.has(n.id)).forEach((n, i) => centre.set(n.id, [i * X + SW / 2 + PAD * 2, below]));

  const byId = new Map<string, XElement>();
  const nodes: XElement[] = [];
  for (const n of a.nodes) {
    const [cx, cy] = centre.get(n.id)!;
    if (n.type === 'junction') {
      const el = h.shape('ellipse', cx - J / 2, cy - J / 2, J, J, '', { bg: '#495057', stroke: '#495057', strokeWidth: 1 });
      byId.set(n.id, el);
      nodes.push(el);
      continue;
    }
    const icon = archIcon(n.icon);
    const label = n.title || (n.iconText ? '' : n.id);
    const el = h.shape('rectangle', cx - SW / 2, cy - SH / 2, SW, SH, n.iconText ? [n.iconText, label].filter(Boolean).join('\n') : label, {
      bg: '#ffffff',
      stroke: TINT.blue[0],
      fontSize: 15,
      roundness: true,
      icon,
    });
    byId.set(n.id, el);
    nodes.push(el);
  }

  // groups, innermost first, each round its own nodes and the groups inside it
  const depth = (g: ArchGroup): number => (g.in ? 1 + depth(a.groups.find((x) => x.id === g.in) ?? { id: '' }) : 0);
  const groups = [...a.groups].sort((p, q) => depth(q) - depth(p));
  const boxes: XElement[] = [];
  for (const g of groups) {
    const inside = [...a.nodes.filter((n) => n.in === g.id).map((n) => byId.get(n.id)), ...a.groups.filter((x) => x.in === g.id).map((x) => byId.get(x.id))].filter(Boolean) as XElement[];
    if (!inside.length) continue;
    const x0 = Math.min(...inside.map((e) => e.x)) - PAD;
    const y0 = Math.min(...inside.map((e) => e.y)) - PAD - HEAD;
    const x1 = Math.max(...inside.map((e) => e.x + e.width)) + PAD;
    const y1 = Math.max(...inside.map((e) => e.y + e.height)) + PAD;
    const box = h.shape('rectangle', x0, y0, x1 - x0, y1 - y0, '', { bg: TINT.blue[1], stroke: '#74c0fc', strokeStyle: 'dashed', roundness: true, opacity: 60 });
    const icon = archIcon(g.icon);
    const name = h.text(x0 + (icon ? 44 : 14), y0 + 8, g.title || g.id, 16, TINT.blue[0]);
    byId.set(g.id, box);
    boxes.unshift(box);
    out.push(...h.icon(x0 + 12, y0 + 8, 24, icon ?? '', TINT.blue[0]), name);
  }
  // the outer groups under the inner ones, all under the services
  out.unshift(...boxes);
  out.push(...nodes);

  const groupOf = (id: string) => a.nodes.find((n) => n.id === id)?.in;
  for (const e of a.edges) {
    const from = byId.get(e.lhsGroup ? (groupOf(e.lhsId) ?? e.lhsId) : e.lhsId);
    const to = byId.get(e.rhsGroup ? (groupOf(e.rhsId) ?? e.rhsId) : e.rhsId);
    if (!from || !to) continue;
    const link = h.link(from, to, 'arrow', '#495057', e.title ?? '', 'elbow');
    out.push({
      ...link,
      startArrowhead: e.lhsInto ? 'arrow' : 'none',
      endArrowhead: e.rhsInto ? 'arrow' : 'none',
      startBinding: { elementId: from.id, anchor: ANCHOR[e.lhsDir] ?? ANCHOR.R },
      endBinding: { elementId: to.id, anchor: ANCHOR[e.rhsDir] ?? ANCHOR.L },
    });
  }
  return out;
}

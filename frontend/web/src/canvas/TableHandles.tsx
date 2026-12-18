import { useRef } from 'react';
import type { Point, XElement } from '../types';
import { useStore, worldToScreen } from '../store/store';
import { LINE_HEIGHT } from '../lib/constants';
import { dragBorder, scaleWeights } from '../lib/richText';
import { richMetrics } from '../render/richLayout';
import { rotate } from '../lib/geometry';
import { useT } from '../i18n';

/**
 * Grips on the borders between a selected table's columns and rows: drag them, or focus one and
 * use the arrow keys, to share the room between its neighbours. The table keeps its overall size.
 */
export function TableHandles({ el }: { el: XElement }) {
  const t = useT();
  const viewport = useStore((s) => s.viewport);
  const drag = useRef<{ axis: 'col' | 'row'; i: number; start: Point; weights: number[]; recorded: boolean } | null>(null);
  const data = el.table;
  if (!data || data.rows.length === 0) return null;
  const z = viewport.zoom;
  const m = richMetrics(el.fontSize);
  const minCol = Math.max(16, m.minCol * 0.6);
  const minRow = el.fontSize * LINE_HEIGHT + m.pad * 2;
  const [ox, oy] = worldToScreen(el.x, el.y, viewport);
  const cx = el.width / 2;
  const cy = el.height / 2;
  const turn = el.angle ? ` translate(${cx}px, ${cy}px) rotate(${el.angle}rad) translate(${-cx}px, ${-cy}px)` : '';

  const resize = (axis: 'col' | 'row', i: number, weights: number[], delta: number, record: boolean) => {
    const s = useStore.getState();
    const cur = s.elements.find((e) => e.id === el.id);
    if (!cur?.table) return;
    if (record) s.record();
    const next = dragBorder(weights, axis === 'col' ? cur.width : cur.height, i, delta, axis === 'col' ? minCol : minRow);
    s.updateElements([el.id], { table: { ...cur.table, ...(axis === 'col' ? { cols: next } : { heights: next }) } });
  };

  const grip = (axis: 'col' | 'row', i: number, at: number, size: number, total: number) => {
    const thick = 10 / z;
    const style: React.CSSProperties =
      axis === 'col'
        ? { left: at - thick / 2, top: 0, width: thick, height: el.height, cursor: 'col-resize' }
        : { left: 0, top: at - thick / 2, width: el.width, height: thick, cursor: 'row-resize' };
    return (
      <div
        key={`${axis}${i}`}
        className={`table-grip ${axis}`}
        role="separator"
        tabIndex={0}
        aria-orientation={axis === 'col' ? 'vertical' : 'horizontal'}
        aria-label={t(axis === 'col' ? 'rich.columnBorder' : 'rich.rowBorder', { n: i + 1 })}
        aria-valuemin={0}
        aria-valuemax={Math.round(total)}
        aria-valuenow={Math.round(size)}
        data-testid={`table-grip-${axis}-${i}`}
        style={{ position: 'absolute', ...style }}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { axis, i, start: [e.clientX, e.clientY], weights: axis === 'col' ? data.cols : data.heights, recorded: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          // the pointer's move in the table's own (unturned) coordinates
          const [dx, dy] = rotate([(e.clientX - d.start[0]) / z, (e.clientY - d.start[1]) / z], [0, 0], -el.angle);
          resize(d.axis, d.i, d.weights, d.axis === 'col' ? dx : dy, !d.recorded);
          d.recorded = true;
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onDoubleClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          const grow = axis === 'col' ? { ArrowRight: 1, ArrowLeft: -1 } : { ArrowDown: 1, ArrowUp: -1 };
          const dir = grow[e.key as keyof typeof grow];
          if (!dir) return;
          e.preventDefault();
          e.stopPropagation();
          const cur = useStore.getState().elements.find((x) => x.id === el.id)?.table;
          if (cur) resize(axis, i, axis === 'col' ? cur.cols : cur.heights, dir * (e.shiftKey ? 20 : 4), true);
        }}
      />
    );
  };

  const cols = scaleWeights(data.cols, el.width);
  const rows = scaleWeights(data.heights, el.height);
  const grips: React.ReactNode[] = [];
  let at = 0;
  cols.slice(0, -1).forEach((w, i) => {
    at += w;
    grips.push(grip('col', i, at, w, el.width));
  });
  at = 0;
  rows.slice(0, -1).forEach((h, i) => {
    at += h;
    grips.push(grip('row', i, at, h, el.height));
  });

  return (
    <div
      className="table-grips"
      style={{ position: 'absolute', left: ox, top: oy, width: el.width, height: el.height, transform: `scale(${z})${turn}`, transformOrigin: '0 0', pointerEvents: 'none', zIndex: 4 }}
    >
      {grips}
    </div>
  );
}

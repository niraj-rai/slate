import type { Point, XElement } from '../types';
import { absolutePoints, isLinear } from '../lib/element';
import { getCommonBounds, rotate } from '../lib/geometry';
import { HANDLE_SIZE } from '../lib/constants';
import { useAppPalette } from '../themes/useAppPalette';
import { ROTATE_HANDLE_OFFSET, getTransformHandles } from './handles';
import { rotationCenter } from '../lib/rotation';

export function SelectionOverlay({ selected, zoom }: { selected: XElement[]; zoom: number }) {
  const ACCENT = useAppPalette().selection;
  if (!selected.length) return null;
  const sw = 1 / zoom;
  const hs = HANDLE_SIZE / zoom;
  const locked = selected.some((e) => e.locked);
  const items: React.ReactNode[] = [];

  // outline each selected element when multiple
  if (selected.length > 1) {
    selected.forEach((el) => {
      const b = getCommonBounds([el])!;
      items.push(
        <rect key={`o-${el.id}`} x={b.minX} y={b.minY} width={b.maxX - b.minX} height={b.maxY - b.minY} fill="none" stroke={ACCENT} strokeOpacity={0.5} strokeWidth={sw} strokeDasharray={`${4 / zoom} ${3 / zoom}`} />,
      );
    });
  }

  const single = selected.length === 1 ? selected[0] : null;
  if (single && isLinear(single)) {
    const pts = absolutePoints(single);
    if (!locked) {
      pts.forEach((p, i) => {
        // elbow connectors are routed automatically: only their ends are handles
        if (single.routing === 'elbow' && i > 0 && i < pts.length - 1) return;
        items.push(<circle key={`p-${i}`} cx={p[0]} cy={p[1]} r={hs / 1.6} fill="#fff" stroke={ACCENT} strokeWidth={sw * 1.5} />);
      });
      if (single.routing !== 'elbow')
        for (let i = 1; i < pts.length; i++) {
          const m = [(pts[i - 1][0] + pts[i][0]) / 2, (pts[i - 1][1] + pts[i][1]) / 2];
          items.push(<circle key={`m-${i}`} cx={m[0]} cy={m[1]} r={hs / 2.4} fill={ACCENT} fillOpacity={0.5} />);
        }
    }
    if (pts.length <= 2 || single.routing === 'elbow') return <g>{items}</g>;
  }

  // bounding box
  let poly: Point[];
  const pad = 4 / zoom;
  if (single && !isLinear(single) && single.type !== 'freedraw') {
    const c: Point = [single.x + single.width / 2, single.y + single.height / 2];
    poly = [
      [single.x - pad, single.y - pad],
      [single.x + single.width + pad, single.y - pad],
      [single.x + single.width + pad, single.y + single.height + pad],
      [single.x - pad, single.y + single.height + pad],
    ].map((p) => rotate(p as Point, c, single.angle));
  } else {
    const b = getCommonBounds(selected)!;
    poly = [
      [b.minX - pad, b.minY - pad],
      [b.maxX + pad, b.minY - pad],
      [b.maxX + pad, b.maxY + pad],
      [b.minX - pad, b.maxY + pad],
    ];
  }
  items.push(
    <polygon key="box" points={poly.map((p) => p.join(',')).join(' ')} fill="none" stroke={ACCENT} strokeWidth={sw} strokeDasharray={locked ? `${4 / zoom} ${4 / zoom}` : undefined} />,
  );

  getTransformHandles(selected, zoom).forEach((h) => {
    if (h.type === 'rotation') {
      // a short stem from the box up to a round handle with a rotate arrow in it
      const c = rotationCenter(selected);
      const d = Math.hypot(c[0] - h.p[0], c[1] - h.p[1]) || 1;
      const u = [(c[0] - h.p[0]) / d, (c[1] - h.p[1]) / d];
      const r = 9 / zoom;
      const stem = (ROTATE_HANDLE_OFFSET - 4) / zoom;
      items.push(
        <g key="rot" className="rotate-handle" data-x={h.p[0]} data-y={h.p[1]}>
          <line x1={h.p[0] + u[0] * r} y1={h.p[1] + u[1] * r} x2={h.p[0] + u[0] * stem} y2={h.p[1] + u[1] * stem} stroke={ACCENT} strokeWidth={sw} />
          <circle cx={h.p[0]} cy={h.p[1]} r={r} fill="#fff" stroke={ACCENT} strokeWidth={sw * 1.5} />
          <g transform={`translate(${h.p[0]} ${h.p[1]}) scale(${1 / zoom}) translate(-6 -6) scale(0.5)`} fill="none" stroke={ACCENT} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
            <path d="M21 3v5h-5" />
          </g>
        </g>,
      );
    } else
      items.push(
        <rect key={h.type} x={h.p[0] - hs / 2} y={h.p[1] - hs / 2} width={hs} height={hs} rx={2 / zoom} fill="#fff" stroke={ACCENT} strokeWidth={sw * 1.5} />,
      );
  });
  return <g>{items}</g>;
}

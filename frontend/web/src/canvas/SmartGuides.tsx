import { formatGap, type AlignGuide, type GapGuide, type Guide, type SizeGuide } from '../lib/smartGuides';

/**
 * Smart guides drawn over the board while a shape is moved, resized or drawn (lib/smartGuides.ts):
 * thin lines where edges or centres line up, measured gaps where spacing is equal (or the plain
 * distance to a neighbour), and size marks where a width or height matches. Drawn in board
 * coordinates inside the overlay's camera, with every stroke and label sized in screen pixels.
 * One saturated colour, with a light halo, reads on light and dark canvases alike.
 */
export const GUIDE_COLOR = '#f0397a';

export function SmartGuides({ guides, zoom }: { guides: Guide[]; zoom: number }) {
  if (!guides.length) return null;
  const px = 1 / zoom;
  return (
    <g className="smart-guides" pointerEvents="none" data-testid="smart-guides">
      {guides.map((g, i) =>
        g.kind === 'align' ? <Align key={i} g={g} px={px} /> : g.kind === 'gap' ? <Gap key={i} g={g} px={px} /> : <Size key={i} g={g} px={px} />,
      )}
    </g>
  );
}

const xy = (axis: 'x' | 'y', along: number, across: number): [number, number] => (axis === 'x' ? [along, across] : [across, along]);

function Align({ g, px }: { g: AlignGuide; px: number }) {
  // axis 'x' is a vertical line: across = x, along = y
  const p = (along: number) => (g.axis === 'x' ? [g.at, along] : [along, g.at]);
  const [x1, y1] = p(g.from);
  const [x2, y2] = p(g.to);
  const c = 3 * px;
  return (
    <g data-guide="align" data-axis={g.axis}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={GUIDE_COLOR} strokeWidth={px} />
      {[...new Set(g.marks)].map((m) => {
        const [x, y] = p(m);
        return <path key={m} d={`M${x - c} ${y - c}L${x + c} ${y + c}M${x - c} ${y + c}L${x + c} ${y - c}`} stroke={GUIDE_COLOR} strokeWidth={px} />;
      })}
    </g>
  );
}

/** A measured span: a line with end ticks and its length in a pill in the middle. */
function Span({ axis, from, to, at, label, px, faint }: { axis: 'x' | 'y'; from: number; to: number; at: number; label: string; px: number; faint?: boolean }) {
  const [x1, y1] = xy(axis, from, at);
  const [x2, y2] = xy(axis, to, at);
  const t = 4 * px;
  const tick = (along: number) => {
    const [a, b] = xy(axis, along, at - t);
    const [c, d] = xy(axis, along, at + t);
    return `M${a} ${b}L${c} ${d}`;
  };
  const [mx, my] = xy(axis, (from + to) / 2, at);
  const fs = 10.5 * px;
  const w = (label.length * 6.4 + 10) * px;
  const h = 16 * px;
  return (
    <g opacity={faint ? 0.8 : 1}>
      <path d={`M${x1} ${y1}L${x2} ${y2}${tick(from)}${tick(to)}`} stroke={GUIDE_COLOR} strokeWidth={px} strokeDasharray={faint ? `${3 * px} ${2 * px}` : undefined} fill="none" />
      <rect x={mx - w / 2} y={my - h / 2} width={w} height={h} rx={h / 2} fill={GUIDE_COLOR} stroke="#fff" strokeWidth={px} />
      <text x={mx} y={my} fill="#fff" fontSize={fs} fontFamily="system-ui, sans-serif" fontWeight={600} textAnchor="middle" dominantBaseline="central">
        {label}
      </text>
    </g>
  );
}

function Gap({ g, px }: { g: GapGuide; px: number }) {
  const label = formatGap(g.gap);
  return (
    <g data-guide={g.equal ? 'spacing' : 'distance'} data-axis={g.axis} data-gap={label}>
      {g.spans.map((s, i) => (
        <Span key={i} axis={g.axis} from={s.from} to={s.to} at={s.at} label={label} px={px} faint={!g.equal} />
      ))}
    </g>
  );
}

/** Matching sizes: a dimension line just outside each box (above for widths, left for heights), labelled on the dragged one. */
function Size({ g, px }: { g: SizeGuide; px: number }) {
  const axis = g.dim === 'width' ? 'x' : 'y';
  const off = 10 * px;
  return (
    <g data-guide="size" data-dim={g.dim} data-size={formatGap(g.size)}>
      {g.boxes.map((b, i) => {
        const from = axis === 'x' ? b.minX : b.minY;
        const to = axis === 'x' ? b.maxX : b.maxY;
        const at = (axis === 'x' ? b.minY : b.minX) - off;
        if (i === 0) return <Span key={i} axis={axis} from={from} to={to} at={at} label={formatGap(g.size)} px={px} />;
        const [x1, y1] = xy(axis, from, at);
        const [x2, y2] = xy(axis, to, at);
        const t = 4 * px;
        const [a1, b1] = xy(axis, from, at - t);
        const [a2, b2] = xy(axis, from, at + t);
        const [c1, d1] = xy(axis, to, at - t);
        const [c2, d2] = xy(axis, to, at + t);
        return <path key={i} d={`M${x1} ${y1}L${x2} ${y2}M${a1} ${b1}L${a2} ${b2}M${c1} ${d1}L${c2} ${d2}`} stroke={GUIDE_COLOR} strokeWidth={px} fill="none" />;
      })}
    </g>
  );
}

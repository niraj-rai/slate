import { memo, type CSSProperties, type ReactNode } from 'react';
import { getStroke } from 'perfect-freehand';
import type { IconData, LegendItem, VAlign, XElement } from '../types';
import { getPaths } from './rough';
import { FONT_STACKS, LINE_HEIGHT } from '../lib/constants';
import { isLinear, isShape } from '../lib/element';
import { arrowLabelLayout, BASELINE, containerLabelLayout, FRAME_LABEL, iconLabelLayout } from './textLayout';
import { cleanIconNodes, cleanIconSvg, safeImageHref } from '../lib/safe';
import { loopStyle, type LoopStyle } from '../lib/animation';
import { measureLine } from '../lib/text';
import { inkOf, textColorOf } from '../lib/textFormat';
import { activeRich, vOffset } from '../lib/richText';
import { layoutRich, measureMarked, richMetrics, tableShapeLayout, type LineMarks, type RichLayout } from './richLayout';
import { isMarkHref, LINK_COLOR, runs } from '../lib/marks';
import { legendLayout } from './legendLayout';

const dash = (el: XElement) =>
  el.strokeStyle === 'dashed' ? `${8 + el.strokeWidth} ${8 + el.strokeWidth * 2}` : el.strokeStyle === 'dotted' ? `1.5 ${6 + el.strokeWidth * 2}` : undefined;

function freedrawPath(el: XElement) {
  const pts = el.points ?? [];
  const input = pts.map(([x, y], i) => [x, y, el.pressures?.[i] ?? 0.5]);
  // clean = smooth, even-width marker; sketch = pressure ink; rough = expressive brush
  const look = el.roughness === 0 ? { thinning: 0, smoothing: 0.75, streamline: 0.7 } : el.roughness < 1.5 ? { thinning: 0.6, smoothing: 0.6, streamline: 0.55 } : { thinning: 0.8, smoothing: 0.4, streamline: 0.35 };
  const outline = getStroke(input, {
    size: el.strokeWidth * (el.roughness === 0 ? 3 : 4.25),
    ...look,
    simulatePressure: el.roughness !== 0 && !el.pressures?.length,
    start: { taper: el.roughness === 0 ? 0 : 8, cap: true },
    end: { taper: el.roughness === 0 ? 0 : 12, cap: true },
    last: true,
  });
  if (!outline.length) return '';
  const d = outline.reduce(
    (acc, [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length];
      acc.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
      return acc;
    },
    ['M', ...outline[0], 'Q'] as (string | number)[],
  );
  d.push('Z');
  return d.join(' ');
}

export function IconGlyph({ icon, x, y, size, color, useBrand }: { icon: IconData; x: number; y: number; size: number; color: string; useBrand?: boolean }) {
  if (icon.mode === 'svg') {
    if (icon.mono) return <svg x={x} y={y} width={size} height={size} viewBox={icon.viewBox} color={color} style={{ color }} dangerouslySetInnerHTML={{ __html: cleanIconSvg(icon.svg) }} />;
    return <svg x={x} y={y} width={size} height={size} viewBox={icon.viewBox} className="keep-color" dangerouslySetInnerHTML={{ __html: cleanIconSvg(icon.svg) }} />;
  }
  const fillColor = useBrand && icon.brandColor ? icon.brandColor : color;
  return (
    <svg x={x} y={y} width={size} height={size} viewBox={icon.viewBox} overflow="visible" className={useBrand && icon.brandColor ? 'keep-color' : undefined}>
      <g
        fill={icon.mode === 'fill' ? fillColor : 'none'}
        stroke={icon.mode === 'stroke' ? color : 'none'}
        strokeWidth={icon.mode === 'stroke' ? 2 : 0}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {cleanIconNodes(icon.nodes).map(([tag, attrs], i) => {
          const Tag = tag as 'path';
          return <Tag key={i} {...(attrs as Record<string, string>)} />;
        })}
      </g>
    </svg>
  );
}

/** Underline and strikethrough as lines, drawn rather than left to CSS so every browser and every export shows them alike. */
function Decorations({ el, lines, x, y, anchor, color }: { el: XElement; lines: string[]; x: number; y: number; anchor: 'start' | 'middle' | 'end'; color: string }) {
  if (!el.underline && !el.strikethrough) return null;
  const lh = el.fontSize * LINE_HEIGHT;
  const thick = Math.max(1, el.fontSize / 15);
  const out: ReactNode[] = [];
  lines.forEach((line, i) => {
    if (!line.trim()) return;
    const w = measureLine(line, el.fontSize, el.fontFamily, el);
    const x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    const base = y + i * lh + el.fontSize * BASELINE;
    if (el.underline) out.push(<line key={`u${i}`} x1={x0} x2={x0 + w} y1={base + el.fontSize * 0.12} y2={base + el.fontSize * 0.12} />);
    if (el.strikethrough) out.push(<line key={`s${i}`} x1={x0} x2={x0 + w} y1={base - el.fontSize * 0.3} y2={base - el.fontSize * 0.3} />);
  });
  return (
    <g stroke={color} strokeWidth={thick} strokeLinecap="butt" data-text-decoration="">
      {out}
    </g>
  );
}

/** One formatted line: a tspan per run, each with its weight, slant and colour, and its highlight, underline and strikethrough drawn behind and over it. */
function MarkedLine({ el, line, marks, x, base, anchor, color, keepBlank, i }: { el: XElement; line: string; marks: LineMarks[number]; x: number; base: number; anchor: 'start' | 'middle' | 'end'; color: string; keepBlank?: boolean; i: number }) {
  const parts = runs(line, marks);
  const total = measureMarked(line, marks, el);
  const x0 = anchor === 'start' ? x : anchor === 'end' ? x - total : x - total / 2;
  const thick = Math.max(1, el.fontSize / 15);
  const behind: ReactNode[] = [];
  const over: ReactNode[] = [];
  let px = x0;
  parts.forEach((p, k) => {
    const w = measureLine(p.text, el.fontSize, el.fontFamily, { bold: !!(el.bold || p.style.b), italic: !!(el.italic || p.style.i) });
    const href = isMarkHref(p.style.href) ? p.style.href : undefined;
    const fill = p.style.color ?? (href ? LINK_COLOR : color);
    if (p.style.hl) behind.push(<rect key={`h${k}`} x={px} y={base - el.fontSize * 0.92} width={w} height={el.fontSize * 1.2} fill={p.style.hl} data-mark-highlight="" />);
    // the whole run's box is the link, not only its strokes (and ⌘-click on the canvas finds it there)
    if (href)
      behind.push(
        <a key={`a${k}`} href={href} target="_blank" rel="noopener noreferrer" data-href={href}>
          <title>{href}</title>
          <rect x={px} y={base - el.fontSize * 0.92} width={w} height={el.fontSize * 1.2} fill="transparent" data-link-hit="" />
        </a>,
      );
    if ((el.underline || p.style.u || href) && p.text.trim()) over.push(<line key={`u${k}`} x1={px} x2={px + w} y1={base + el.fontSize * 0.12} y2={base + el.fontSize * 0.12} stroke={fill} strokeWidth={thick} />);
    if ((el.strikethrough || p.style.s) && p.text.trim()) over.push(<line key={`s${k}`} x1={px} x2={px + w} y1={base - el.fontSize * 0.3} y2={base - el.fontSize * 0.3} stroke={fill} strokeWidth={thick} />);
    px += w;
  });
  return (
    <g data-marked-line={i}>
      {behind}
      <text x={x0} y={base} fontSize={el.fontSize} fontFamily={FONT_STACKS[el.fontFamily]} fontWeight={el.bold ? 700 : undefined} fontStyle={el.italic ? 'italic' : undefined} fill={color} style={keepBlank ? { whiteSpace: 'pre' } : undefined}>
        {parts.map((p, k) => {
          const href = isMarkHref(p.style.href) ? p.style.href : undefined;
          const span = (
            <tspan key={k} fontWeight={p.style.b ? 700 : undefined} fontStyle={p.style.i ? 'italic' : undefined} fill={p.style.color ?? (href ? LINK_COLOR : undefined)} data-mark={markAttr(p.style)}>
              {p.text}
            </tspan>
          );
          return href ? (
            <a key={k} href={href} target="_blank" rel="noopener noreferrer" data-href={href}>
              {span}
            </a>
          ) : (
            span
          );
        })}
      </text>
      {over.length > 0 && (
        <g strokeLinecap="butt" data-text-decoration="">
          {over}
        </g>
      )}
    </g>
  );
}

const markAttr = (s: { b?: boolean; i?: boolean; u?: boolean; s?: boolean }) => [s.b && 'b', s.i && 'i', s.u && 'u', s.s && 's'].filter(Boolean).join('') || undefined;

/** Lines of text with the element's font, weight and slant, and its underline or strikethrough; lines with marks are drawn run by run. */
function TextLines({ el, lines, x, y, anchor, keepBlank, marks }: { el: XElement; lines: string[]; x: number; y: number; anchor: 'start' | 'middle' | 'end'; keepBlank?: boolean; marks?: LineMarks }) {
  const lh = el.fontSize * LINE_HEIGHT;
  const color = textColorOf(el);
  const marked = marks?.some((m) => m?.length) ? marks : undefined;
  // plain lines keep the one <text> they always had; marked lines are drawn apart
  const plain = marked ? lines.map((l, i) => (marked[i]?.length ? '' : l)) : lines;
  return (
    <>
      <text
        x={x}
        y={y}
        fontSize={el.fontSize}
        fontFamily={FONT_STACKS[el.fontFamily]}
        fontWeight={el.bold ? 700 : undefined}
        fontStyle={el.italic ? 'italic' : undefined}
        fill={color}
        textAnchor={anchor}
        style={keepBlank ? { whiteSpace: 'pre' } : undefined}
      >
        {plain.map((line, i) =>
          marked?.[i]?.length ? null : (
            <tspan key={i} x={x} y={y + i * lh + el.fontSize * BASELINE}>
              {keepBlank ? line || ' ' : line}
            </tspan>
          ),
        )}
      </text>
      <Decorations el={el} lines={plain} x={x} y={y} anchor={anchor} color={color} />
      {marked?.map((m, i) => (m?.length ? <MarkedLine key={`m${i}`} el={el} line={lines[i]} marks={m} x={x} base={y + i * lh + el.fontSize * BASELINE} anchor={anchor} color={color} keepBlank={keepBlank} i={i} /> : null))}
    </>
  );
}

function TextBlock({ el, lines, x, y, width }: { el: XElement; lines: string[]; x: number; y: number; width: number }) {
  const anchor = el.textAlign === 'left' ? 'start' : el.textAlign === 'right' ? 'end' : 'middle';
  const tx = el.textAlign === 'left' ? x : el.textAlign === 'right' ? x + width : x + width / 2;
  return <TextLines el={el} lines={lines} x={tx} y={y} anchor={anchor} keepBlank />;
}

/** Grid lines of a table: its outer box, and lines between the rows and the columns. */
function TableGrid({ x, y, colWidths, rowHeights, color, width, headers, headerFill }: { x: number; y: number; colWidths: number[]; rowHeights: number[]; color: string; width: number; headers: number; headerFill: string }) {
  const W = colWidths.reduce((a, w) => a + w, 0);
  const H = rowHeights.reduce((a, h) => a + h, 0);
  const inner: ReactNode[] = [];
  let cx = x;
  colWidths.slice(0, -1).forEach((w, i) => {
    cx += w;
    inner.push(<line key={`c${i}`} x1={cx} x2={cx} y1={y} y2={y + H} />);
  });
  let cy = y;
  rowHeights.slice(0, -1).forEach((h, i) => {
    cy += h;
    inner.push(<line key={`r${i}`} x1={x} x2={x + W} y1={cy} y2={cy} />);
  });
  return (
    <g data-table-grid="">
      {headers > 0 && rowHeights.length > 0 && <rect x={x} y={y} width={W} height={rowHeights.slice(0, headers).reduce((a, h) => a + h, 0)} fill={headerFill} data-table-header="" />}
      <g stroke={color} strokeWidth={Math.max(0.5, width / 2)}>{inner}</g>
      <rect x={x} y={y} width={W} height={H} fill="none" stroke={color} strokeWidth={width} />
    </g>
  );
}

/** Cell text, a cell at a time, header cells bold, each placed in its row by its vertical alignment. */
function TableCells({ el, x, y, colWidths, rowHeights, cells, cellMarks, headers, valigns, pad }: { el: XElement; x: number; y: number; colWidths: number[]; rowHeights: number[]; cells: string[][][]; cellMarks?: (LineMarks | undefined)[][]; headers: number; valigns: VAlign[][]; pad: number }) {
  const out: ReactNode[] = [];
  const lh = el.fontSize * LINE_HEIGHT;
  let ry = y;
  cells.forEach((row, ri) => {
    let rx = x;
    const cellEl = ri < headers ? { ...el, bold: true } : el;
    row.forEach((ls, ci) => {
      const w = colWidths[ci] ?? 0;
      if (ls.some((l) => l)) {
        const anchor = el.textAlign === 'center' ? 'middle' : el.textAlign === 'right' ? 'end' : 'start';
        const tx = anchor === 'start' ? rx + pad : anchor === 'end' ? rx + w - pad : rx + w / 2;
        const dy = vOffset(valigns[ri]?.[ci] ?? 'top', (rowHeights[ri] ?? 0) - pad * 2 - ls.length * lh);
        out.push(<TextLines key={`${ri}-${ci}`} el={cellEl} lines={ls} marks={cellMarks?.[ri]?.[ci]} x={tx} y={ry + pad + dy} anchor={anchor} keepBlank />);
      }
      rx += w;
    });
    ry += rowHeights[ri] ?? 0;
  });
  return <>{out}</>;
}

/** Lists and tables of a note or text box, laid out by layoutRich. */
function RichContent({ el, layout, x, y }: { el: XElement; layout: RichLayout; x: number; y: number }) {
  const color = textColorOf(el);
  const m = richMetrics(el.fontSize);
  return (
    <g data-rich="">
      {layout.blocks.map((b) => {
        if (b.kind === 'p') {
          const left = x + b.x;
          const anchor = b.align === 'left' ? 'start' : b.align === 'right' ? 'end' : 'middle';
          const tx = b.align === 'left' ? left : b.align === 'right' ? left + b.width : left + b.width / 2;
          return (
            <g key={b.index}>
              {b.marker && (
                <text x={left - m.fontGap} y={y + b.y + el.fontSize * BASELINE} fontSize={el.fontSize} fontFamily={FONT_STACKS[el.fontFamily]} fontWeight={el.bold ? 700 : undefined} fill={color} textAnchor="end" data-list-marker="">
                  {b.marker}
                </text>
              )}
              <TextLines el={el} lines={b.lines} marks={b.lineMarks} x={tx} y={y + b.y} anchor={anchor} keepBlank />
            </g>
          );
        }
        return (
          <g key={b.index} data-rich-table="">
            <TableGrid x={x + b.x} y={y + b.y} colWidths={b.colWidths} rowHeights={b.rowHeights} color={color} width={1} headers={b.headers} headerFill={headerFill(color)} />
            <TableCells el={el} x={x + b.x} y={y + b.y} colWidths={b.colWidths} rowHeights={b.rowHeights} cells={b.cells} cellMarks={b.cellMarks} headers={b.headers} valigns={b.valigns} pad={m.pad} />
          </g>
        );
      })}
    </g>
  );
}

/** A colour to paint with, or none for a transparent one. */
const visible = (c: string | undefined) => (c && c !== 'transparent' ? c : 'none');

/** A translucent tint of the text colour for header rows. */
const headerFill = (color: string) => (/^#[0-9a-f]{6}$/i.test(color) ? `${color}1a` : 'rgba(127,127,127,0.12)');

/** The table shape: its fill, grid and cells. While a cell is edited the editor draws the text. */
function TableShape({ el, editing }: { el: XElement; editing: boolean }) {
  const l = tableShapeLayout(el);
  const color = textColorOf(el);
  return (
    <>
      <rect width={el.width} height={el.height} fill={el.backgroundColor === 'transparent' ? 'transparent' : el.backgroundColor} />
      <TableGrid x={0} y={0} colWidths={l.colWidths} rowHeights={l.rowHeights} color={visible(el.strokeColor)} width={el.strokeWidth} headers={l.headers} headerFill={headerFill(inkOf(el))} />
      {!editing && <TableCells el={{ ...el, strokeColor: color, textColor: color }} x={0} y={0} colWidths={l.colWidths} rowHeights={l.rowHeights} cells={l.cells} cellMarks={l.cellMarks} headers={l.headers} valigns={l.valigns} pad={l.pad} />}
    </>
  );
}

const DASHES = { solid: undefined, dashed: (w: number) => `${w * 3} ${w * 2.5}`, dotted: (w: number) => `${w * 0.1} ${w * 2.2}` } as const;

/** A legend item's indicator in a w × h box at x, y: a swatch, dot, shape, line or icon in the item's colours. */
export function LegendMarkerGlyph({ item, x, y, w, h, ink }: { item: LegendItem; x: number; y: number; w: number; h: number; ink: string }) {
  const fill = visible(item.fill);
  const stroke = item.stroke && item.stroke !== 'transparent' ? item.stroke : ink;
  const sw = Math.max(1, h / 12);
  const dash = item.dash && item.dash !== 'solid' ? DASHES[item.dash](sw) : undefined;
  const common = { fill, stroke, strokeWidth: sw, strokeDasharray: dash, strokeLinejoin: 'round' as const };
  const cx = x + w / 2;
  const cy = y + h / 2;
  // shapes sit inside the box, their outline included
  const i = sw / 2;
  switch (item.marker) {
    case 'swatch':
      return <rect x={x + i} y={y + i} width={w - sw} height={h - sw} rx={h * 0.2} fill={item.fill && item.fill !== 'transparent' ? item.fill : stroke} stroke={item.stroke && item.fill && item.fill !== 'transparent' ? item.stroke : 'none'} strokeWidth={sw} />;
    case 'dot':
      return <circle cx={cx} cy={cy} r={h * 0.32} fill={item.fill && item.fill !== 'transparent' ? item.fill : stroke} stroke={item.stroke && item.fill && item.fill !== 'transparent' ? item.stroke : 'none'} strokeWidth={sw} />;
    case 'rectangle':
      return <rect x={x + i} y={y + h * 0.15 + i} width={w - sw} height={h * 0.7 - sw} rx={h * 0.08} {...common} />;
    case 'sticky':
      return <rect x={x + i} y={y + i} width={w - sw} height={h - sw} rx={h * 0.06} {...common} stroke="none" fill={item.fill && item.fill !== 'transparent' ? item.fill : '#fff3bf'} />;
    case 'ellipse':
      return <ellipse cx={cx} cy={cy} rx={w / 2 - i} ry={h * 0.38 - i} {...common} />;
    case 'diamond':
      return <polygon points={`${cx},${y + i} ${x + w - i},${cy} ${cx},${y + h - i} ${x + i},${cy}`} {...common} />;
    case 'triangle':
      return <polygon points={`${cx},${y + i} ${x + w - i},${y + h - i} ${x + i},${y + h - i}`} {...common} />;
    case 'cylinder': {
      const rx = w / 2 - i;
      const ry = h * 0.14;
      const top = y + ry + i;
      const bottom = y + h - ry - i;
      return (
        <g {...common}>
          <path d={`M${x + i},${top} L${x + i},${bottom} A${rx},${ry} 0 0 0 ${x + w - i},${bottom} L${x + w - i},${top}`} />
          <ellipse cx={cx} cy={top} rx={rx} ry={ry} />
        </g>
      );
    }
    case 'line': {
      const lw = Math.max(1.5, h / 9);
      const ld = item.dash && item.dash !== 'solid' ? DASHES[item.dash](lw) : undefined;
      const head = item.head ? lw * 3.2 : 0;
      return (
        <g stroke={stroke} fill={stroke} strokeWidth={lw} strokeLinecap={item.dash === 'dotted' ? 'round' : 'butt'}>
          <line x1={x + lw / 2} y1={cy} x2={x + w - head * 0.8} y2={cy} strokeDasharray={ld} />
          {item.head && <polygon points={`${x + w},${cy} ${x + w - head},${cy - head * 0.6} ${x + w - head},${cy + head * 0.6}`} stroke="none" />}
        </g>
      );
    }
    case 'icon':
      return item.icon ? <IconGlyph icon={item.icon} x={cx - h / 2} y={y} size={h} color={stroke} /> : <circle cx={cx} cy={cy} r={h * 0.32} fill="none" stroke={stroke} strokeWidth={sw} />;
  }
  return null;
}

/** A legend: an optional box, the title, and each item's indicator, name and description. */
function LegendShape({ el }: { el: XElement }) {
  const l = legendLayout(el);
  const ink = textColorOf(el);
  const f = el.fontSize;
  const detailed = l.data.detail === 'detailed';
  const plain = { ...el, bold: false, italic: false, underline: false, strikethrough: false, textColor: ink, strokeColor: ink };
  return (
    <>
      {l.data.boxed ? (
        <rect width={el.width} height={el.height} rx={Math.min(10, f * 0.5)} fill={el.backgroundColor === 'transparent' ? 'none' : el.backgroundColor} stroke={visible(el.strokeColor)} strokeWidth={el.strokeWidth} data-legend-box="" />
      ) : (
        <rect width={el.width} height={el.height} fill="transparent" />
      )}
      {l.title.length > 0 && <TextLines el={{ ...plain, fontSize: l.m.titleSize, bold: true }} lines={l.title} x={l.m.pad} y={l.m.pad} anchor="start" />}
      {l.items.map((it) => (
        <g key={it.item.id} data-legend-item={it.item.id}>
          <LegendMarkerGlyph item={it.item} x={it.mx} y={it.my} w={it.mw} h={it.mh} ink={ink} />
          <TextLines el={{ ...plain, bold: detailed }} lines={it.name} x={it.tx} y={it.y} anchor="start" />
          {it.desc.length > 0 && (
            <g opacity={0.75}>
              <TextLines el={{ ...plain, fontSize: l.m.descSize }} lines={it.desc} x={it.tx} y={it.descY} anchor="start" />
            </g>
          )}
        </g>
      ))}
    </>
  );
}

/** Label inside a container element (shape / sticky / icon). */
function ContainerLabel({ el, editing, iconLoop }: { el: XElement; editing: boolean; iconLoop?: LoopStyle | null }) {
  // laid out from the text even while it's being edited, so the icon doesn't move
  const { x, y, width, lines, iconSize, iconY, rich } = containerLabelLayout(el);
  const icon = el.icon && el.type !== 'icon' ? el.icon : null;
  return (
    <>
      {icon &&
        (iconLoop ? (
          <g className={iconLoop.className} style={iconLoop.vars as CSSProperties}>
            <IconGlyph icon={icon} x={(el.width - iconSize) / 2} y={iconY} size={iconSize} color={inkOf(el)} useBrand={el.useBrandColor} />
          </g>
        ) : (
          <IconGlyph icon={icon} x={(el.width - iconSize) / 2} y={iconY} size={iconSize} color={inkOf(el)} useBrand={el.useBrandColor} />
        ))}
      {lines.length > 0 && !editing && <TextBlock el={el} lines={lines} x={x} y={y} width={width} />}
      {rich && !editing && <RichContent el={el} layout={rich} x={x} y={y} />}
    </>
  );
}
function ArrowLabel({ el, editing, bg }: { el: XElement; editing: boolean; bg: string }) {
  // while editing, the background stays (so the line doesn't run through what's being typed) and
  // the editor draws the text
  if (!el.text && !editing) return null;
  const { x, y, lines, cx, boxY, boxW, boxH } = arrowLabelLayout(el);
  if (editing) {
    const w = Math.max(boxW, 40);
    return <rect x={cx - w / 2} y={boxY} width={w} height={boxH} fill={bg} rx={4} />;
  }
  return (
    <g>
      <rect x={x} y={boxY} width={boxW} height={boxH} fill={bg} rx={4} />
      <TextLines el={el} lines={lines} x={cx} y={y} anchor="middle" />
    </g>
  );
}

function Paths({ el, canvasBg, line }: { el: XElement; canvasBg?: string; line?: boolean }) {
  const d = dash(el);
  return (
    <>
      {getPaths(el, canvasBg).map((p, i) => (
        <path
          key={i}
          d={p.d}
          stroke={p.stroke}
          strokeWidth={p.strokeWidth}
          fill={p.fill ?? 'none'}
          strokeDasharray={p.noDash || (p.fill && p.stroke === 'none') ? undefined : d}
          // the line itself (not its arrowheads): flowing dashes animate these
          className={line && !p.noDash ? 'xd-line' : undefined}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </>
  );
}

interface Props {
  el: XElement;
  editing?: boolean;
  canvasBg?: string;
  /** A still picture (PNG export, thumbnails): no travelling dots. */
  still?: boolean;
}

export const ElementView = memo(function ElementView({ el, editing = false, canvasBg = '#ffffff', still = false }: Props) {
  const cx = el.width / 2;
  const cy = el.height / 2;
  const transform = `translate(${el.x} ${el.y})${el.angle ? ` rotate(${(el.angle * 180) / Math.PI} ${cx} ${cy})` : ''}`;
  let body: ReactNode = null;
  let loop = loopStyle(el);
  // a labelled shape with an icon spins just the icon, so the label stays readable
  const iconLoop = loop?.className.includes('xd-spin') && el.icon && el.type !== 'icon' && el.text ? loop : null;
  if (iconLoop) loop = null;

  if (isShape(el)) {
    body = (
      <>
        <Paths el={el} />
        <ContainerLabel el={el} editing={editing} iconLoop={iconLoop} />
      </>
    );
  } else if (isLinear(el)) {
    body = (
      <>
        <Paths el={el} canvasBg={canvasBg} line />
        <ArrowLabel el={el} editing={editing} bg={canvasBg} />
      </>
    );
  } else if (el.type === 'freedraw') {
    body = <path d={freedrawPath(el)} fill={el.strokeColor} shapeRendering="geometricPrecision" />;
  } else if (el.type === 'text') {
    const rich = activeRich(el);
    body = !editing && (rich ? <RichContent el={el} layout={layoutRich(rich, el, null)} x={0} y={0} /> : <TextBlock el={el} lines={el.text.split('\n')} x={0} y={0} width={el.width} />);
  } else if (el.type === 'table') {
    body = <TableShape el={el} editing={editing} />;
  } else if (el.type === 'legend') {
    body = <LegendShape el={el} />;
  } else if (el.type === 'sticky') {
    body = (
      <>
        {/* the shadow is a note's edge: with no stroke the note lies flat */}
        {el.strokeColor !== 'transparent' && <rect x={2} y={4} width={el.width} height={el.height} fill="rgba(0,0,0,0.08)" rx={3} data-sticky-shadow="" />}
        <rect width={el.width} height={el.height} fill={el.backgroundColor === 'transparent' ? '#fff3bf' : el.backgroundColor} rx={3} />
        <ContainerLabel el={{ ...el, strokeColor: el.strokeColor }} editing={editing} iconLoop={iconLoop} />
      </>
    );
  } else if (el.type === 'frame') {
    body = (
      <>
        <rect
          width={el.width}
          height={el.height}
          fill={el.backgroundColor === 'transparent' ? 'none' : el.backgroundColor}
          stroke={visible(el.strokeColor)}
          strokeWidth={el.strokeWidth}
          strokeDasharray={dash(el)}
          rx={8}
        />
        {!editing && (
          <text x={FRAME_LABEL.x} y={FRAME_LABEL.baseline} fontSize={FRAME_LABEL.fontSize} fontFamily={FONT_STACKS.sans} fill={inkOf(el)} fontWeight={600}>
            {el.name || 'Frame'}
          </text>
        )}
      </>
    );
  } else if (el.type === 'icon') {
    const size = Math.min(el.width, el.height);
    body = (
      <>
        <rect width={el.width} height={el.height} fill="transparent" />
        {el.icon && <IconGlyph icon={el.icon} x={(el.width - size) / 2} y={(el.height - size) / 2} size={size} color={inkOf(el)} useBrand={el.useBrandColor} />}
        {el.text && !editing && (
          <TextBlock el={{ ...el, textAlign: 'center' }} {...iconLabelLayout(el)} />
        )}
      </>
    );
  } else if (el.type === 'image' && safeImageHref(el.imageData)) {
    body = <image href={safeImageHref(el.imageData)!} width={el.width} height={el.height} preserveAspectRatio="none" className="keep-color" />;
  }

  return (
    <g transform={transform} opacity={el.opacity / 100} data-id={el.id}>
      {loop ? (
        <g className={loop.className} style={loop.vars as CSSProperties}>
          {body}
        </g>
      ) : (
        body
      )}
      {loop?.dots && !still && <Dots dots={loop.dots} color={inkOf(el)} />}
    </g>
  );
});

/** Dots travelling along a line (SVG motion, so it also plays in exported SVG files). */
function Dots({ dots, color }: { dots: NonNullable<LoopStyle['dots']>; color: string }) {
  return (
    <g className="xd-dot-run" fill={color}>
      {Array.from({ length: dots.count }, (_, i) => (
        <circle key={i} r={dots.r}>
          <animateMotion
            dur={`${dots.dur}s`}
            begin={`${-Math.round((dots.dur * i * 100) / dots.count) / 100}s`}
            repeatCount="indefinite"
            path={dots.path}
            keyPoints={dots.reverse ? '1;0' : '0;1'}
            keyTimes="0;1"
            calcMode="linear"
          />
        </circle>
      ))}
    </g>
  );
}

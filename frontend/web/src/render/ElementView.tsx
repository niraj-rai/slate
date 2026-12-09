import { memo, type CSSProperties, type ReactNode } from 'react';
import { getStroke } from 'perfect-freehand';
import type { IconData, XElement } from '../types';
import { getPaths } from './rough';
import { FONT_STACKS, LINE_HEIGHT } from '../lib/constants';
import { isLinear, isShape } from '../lib/element';
import { arrowLabelLayout, BASELINE, containerLabelLayout, FRAME_LABEL, iconLabelLayout } from './textLayout';
import { cleanIconNodes, cleanIconSvg, safeImageHref } from '../lib/safe';
import { loopStyle, type LoopStyle } from '../lib/animation';
import { measureLine } from '../lib/text';
import { textColorOf } from '../lib/textFormat';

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

/** Lines of text with the element's font, weight and slant, and its underline or strikethrough. */
function TextLines({ el, lines, x, y, anchor, keepBlank }: { el: XElement; lines: string[]; x: number; y: number; anchor: 'start' | 'middle' | 'end'; keepBlank?: boolean }) {
  const lh = el.fontSize * LINE_HEIGHT;
  const color = textColorOf(el);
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
        {lines.map((line, i) => (
          <tspan key={i} x={x} y={y + i * lh + el.fontSize * BASELINE}>
            {keepBlank ? line || ' ' : line}
          </tspan>
        ))}
      </text>
      <Decorations el={el} lines={lines} x={x} y={y} anchor={anchor} color={color} />
    </>
  );
}

function TextBlock({ el, lines, x, y, width }: { el: XElement; lines: string[]; x: number; y: number; width: number }) {
  const anchor = el.textAlign === 'left' ? 'start' : el.textAlign === 'right' ? 'end' : 'middle';
  const tx = el.textAlign === 'left' ? x : el.textAlign === 'right' ? x + width : x + width / 2;
  return <TextLines el={el} lines={lines} x={tx} y={y} anchor={anchor} keepBlank />;
}

/** Label inside a container element (shape / sticky / icon). */
function ContainerLabel({ el, editing, iconLoop }: { el: XElement; editing: boolean; iconLoop?: LoopStyle | null }) {
  // laid out from the text even while it's being edited, so the icon doesn't move
  const { x, y, width, lines, iconSize, iconY } = containerLabelLayout(el);
  const icon = el.icon && el.type !== 'icon' ? el.icon : null;
  return (
    <>
      {icon &&
        (iconLoop ? (
          <g className={iconLoop.className} style={iconLoop.vars as CSSProperties}>
            <IconGlyph icon={icon} x={(el.width - iconSize) / 2} y={iconY} size={iconSize} color={el.strokeColor} useBrand={el.useBrandColor} />
          </g>
        ) : (
          <IconGlyph icon={icon} x={(el.width - iconSize) / 2} y={iconY} size={iconSize} color={el.strokeColor} useBrand={el.useBrandColor} />
        ))}
      {lines.length > 0 && !editing && <TextBlock el={el} lines={lines} x={x} y={y} width={width} />}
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
    body = !editing && <TextBlock el={el} lines={el.text.split('\n')} x={0} y={0} width={el.width} />;
  } else if (el.type === 'sticky') {
    body = (
      <>
        <rect x={2} y={4} width={el.width} height={el.height} fill="rgba(0,0,0,0.08)" rx={3} />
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
          stroke={el.strokeColor}
          strokeWidth={el.strokeWidth}
          strokeDasharray={dash(el)}
          rx={8}
        />
        {!editing && (
          <text x={FRAME_LABEL.x} y={FRAME_LABEL.baseline} fontSize={FRAME_LABEL.fontSize} fontFamily={FONT_STACKS.sans} fill={el.strokeColor} fontWeight={600}>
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
        {el.icon && <IconGlyph icon={el.icon} x={(el.width - size) / 2} y={(el.height - size) / 2} size={size} color={el.strokeColor} useBrand={el.useBrandColor} />}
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
      {loop?.dots && !still && <Dots dots={loop.dots} color={el.strokeColor} />}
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

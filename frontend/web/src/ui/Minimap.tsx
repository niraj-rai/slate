import { memo, useMemo, useRef } from 'react';
import type { XElement } from '../types';
import { useStore, screenToWorld } from '../store/store';
import { getCommonBounds, getElementBounds, renderedPoints, type Bounds } from '../lib/geometry';
import { isLinear, isShape } from '../lib/element';
import { cancelViewportAnimation } from '../lib/viewport';
import { useAppPalette } from '../themes/useAppPalette';
import { useT } from '../i18n';

const W = 220;
const H = 150;

/** Simplified drawing of every element: cheap enough to re-render on each edit. */
const MiniScene = memo(function MiniScene({ elements, unit }: { elements: XElement[]; unit: number }) {
  const frames = elements.filter((e) => e.type === 'frame');
  const rest = elements.filter((e) => e.type !== 'frame');
  const sw = Math.max(unit * 1.2, 1);
  const fillOf = (e: XElement) => (e.backgroundColor !== 'transparent' && e.fillStyle !== 'none' ? e.backgroundColor : 'none');
  return (
    <>
      {frames.map((f) => (
        <rect key={f.id} x={f.x} y={f.y} width={f.width} height={f.height} fill={f.backgroundColor === 'transparent' ? '#f1f3f5' : f.backgroundColor} stroke="#adb5bd" strokeWidth={sw} rx={unit * 3} />
      ))}
      {rest.map((e) => {
        const rot = e.angle ? `rotate(${(e.angle * 180) / Math.PI} ${e.x + e.width / 2} ${e.y + e.height / 2})` : undefined;
        if (isLinear(e) || e.type === 'freedraw') {
          const pts = renderedPoints(e).map(([x, y]) => `${e.x + x},${e.y + y}`).join(' ');
          return <polyline key={e.id} points={pts} fill="none" stroke={e.strokeColor} strokeWidth={Math.max(sw, e.strokeWidth)} strokeLinejoin="round" />;
        }
        if (e.type === 'ellipse')
          return <ellipse key={e.id} cx={e.x + e.width / 2} cy={e.y + e.height / 2} rx={e.width / 2} ry={e.height / 2} fill={fillOf(e)} stroke={e.strokeColor} strokeWidth={sw} />;
        if (e.type === 'diamond') {
          const { x, y, width: w, height: h } = e;
          return <polygon key={e.id} points={`${x + w / 2},${y} ${x + w},${y + h / 2} ${x + w / 2},${y + h} ${x},${y + h / 2}`} fill={fillOf(e)} stroke={e.strokeColor} strokeWidth={sw} transform={rot} />;
        }
        if (e.type === 'triangle') {
          const { x, y, width: w, height: h } = e;
          return <polygon key={e.id} points={`${x + w / 2},${y} ${x + w},${y + h} ${x},${y + h}`} fill={fillOf(e)} stroke={e.strokeColor} strokeWidth={sw} transform={rot} />;
        }
        if (e.type === 'text') {
          const b = getElementBounds(e);
          return <rect key={e.id} x={b.minX} y={b.minY + (b.maxY - b.minY) * 0.3} width={b.maxX - b.minX} height={(b.maxY - b.minY) * 0.4} fill={e.strokeColor} opacity={0.35} />;
        }
        const fill = e.type === 'sticky' ? (e.backgroundColor === 'transparent' ? '#fff3bf' : e.backgroundColor) : e.type === 'image' ? '#ced4da' : e.type === 'icon' ? e.icon?.brandColor ?? '#868e96' : fillOf(e);
        return (
          <rect
            key={e.id}
            x={e.x}
            y={e.y}
            width={e.width}
            height={e.height}
            rx={isShape(e) && e.roundness ? Math.min(e.width, e.height) * 0.12 : 0}
            fill={fill}
            stroke={isShape(e) ? e.strokeColor : 'none'}
            strokeWidth={sw}
            opacity={e.type === 'icon' ? 0.7 : 1}
            transform={rot}
          />
        );
      })}
    </>
  );
});

export function Minimap() {
  const t = useT();
  const elements = useStore((s) => s.elements);
  const viewport = useStore((s) => s.viewport);
  const theme = useStore((s) => s.theme);
  const panelOpen = useStore((s) => s.panel !== null);
  const canvasBg = useStore((s) => s.canvas.background);
  const sel = useAppPalette().selection;
  const dragging = useRef(false);

  const content = useMemo(() => getCommonBounds(elements), [elements]);
  const [vx0, vy0] = screenToWorld(0, 0, viewport);
  const [vx1, vy1] = screenToWorld(window.innerWidth, window.innerHeight, viewport);
  const view: Bounds = { minX: vx0, minY: vy0, maxX: vx1, maxY: vy1 };

  // world area shown: content plus the current view, padded, fitted to the minimap aspect
  const area = content
    ? { minX: Math.min(content.minX, view.minX), minY: Math.min(content.minY, view.minY), maxX: Math.max(content.maxX, view.maxX), maxY: Math.max(content.maxY, view.maxY) }
    : view;
  const pad = Math.max(area.maxX - area.minX, area.maxY - area.minY) * 0.05;
  let aw = area.maxX - area.minX + pad * 2;
  let ah = area.maxY - area.minY + pad * 2;
  const cx = (area.minX + area.maxX) / 2;
  const cy = (area.minY + area.maxY) / 2;
  if (aw / ah > W / H) ah = aw * (H / W);
  else aw = ah * (W / H);
  const vb = { x: cx - aw / 2, y: cy - ah / 2, w: aw, h: ah };
  const unit = aw / W; // world units per minimap pixel

  const navigate = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const wx = vb.x + ((e.clientX - r.left) / r.width) * vb.w;
    const wy = vb.y + ((e.clientY - r.top) / r.height) * vb.h;
    const s = useStore.getState();
    cancelViewportAnimation();
    s.setViewport({ x: window.innerWidth / 2 - wx * s.viewport.zoom, y: window.innerHeight / 2 - wy * s.viewport.zoom });
  };

  return (
    <div className={`minimap island ${panelOpen ? 'beside-panel' : ''}`} title={t('app.minimapTitle', { key: 'M' })} data-tip-desc={t('app.minimapTip')} data-tour="minimap">
      <svg
        width={W}
        height={H}
        viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
        onPointerDown={(e) => {
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          navigate(e);
        }}
        onPointerMove={(e) => dragging.current && navigate(e)}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
        onWheel={(e) => {
          e.stopPropagation();
          useStore.getState().zoomAt(Math.exp(-e.deltaY * 0.002));
        }}
      >
        <g className={theme === 'dark' ? 'mini-dark' : undefined}>
          <rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} fill={canvasBg} />
          <MiniScene elements={elements} unit={unit} />
        </g>
        <rect
          className="minimap-view"
          x={view.minX}
          y={view.minY}
          width={view.maxX - view.minX}
          height={view.maxY - view.minY}
          fill={sel}
          fillOpacity={0.1}
          stroke={sel}
          strokeWidth={unit * 1.5}
          rx={unit * 3}
        />
      </svg>
    </div>
  );
}

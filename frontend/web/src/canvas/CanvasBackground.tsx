import { useId } from 'react';
import type { CanvasStyle, Viewport } from '../types';
import { GRID_SIZE } from '../lib/constants';
import { luminance } from '../themes/themes';

let noiseUrl: string | null = null;
/** A small tileable grain texture, generated once, for the paper background. */
function paperNoise(): string {
  if (noiseUrl) return noiseUrl;
  const size = 180;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = Math.random() < 0.5 ? 10 : 0; // very faint speckles
  }
  ctx.putImageData(img, 0, 0);
  // a few soft fibres
  ctx.strokeStyle = 'rgba(120, 100, 70, 0.05)';
  for (let i = 0; i < 14; i++) {
    ctx.beginPath();
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.random() * 40 - 20, y + Math.random() * 40 - 20, x + Math.random() * 60 - 30, y + Math.random() * 60 - 30);
    ctx.stroke();
  }
  noiseUrl = c.toDataURL('image/png');
  return noiseUrl;
}

/** Canvas background colour plus its pattern (dots, grid, graph, ruled or paper), in screen space. */
export function CanvasBackground({ canvas, viewport, showPattern }: { canvas: CanvasStyle; viewport: Viewport; showPattern: boolean }) {
  const uid = useId().replace(/:/g, '');
  const pid = `bg-pattern-${uid}`;
  const vid = `bg-vignette-${uid}`;
  const dark = luminance(canvas.background) < 0.3;
  const ink = (a: number) => (dark ? `rgba(255,255,255,${Math.min(1, a * 1.6)})` : `rgba(30,40,60,${a})`);
  const z = viewport.zoom;
  const step = GRID_SIZE * z * (z < 0.5 ? 5 : 1);
  const ox = viewport.x;
  const oy = viewport.y;
  const pattern = showPattern ? canvas.pattern : canvas.pattern === 'paper' ? 'paper' : 'none';

  let defs: React.ReactNode = null;
  switch (pattern) {
    case 'dots':
      defs = (
        <pattern id={pid} width={step} height={step} patternUnits="userSpaceOnUse" x={ox % step} y={oy % step}>
          <circle cx={1} cy={1} r={1} fill={ink(0.22)} />
        </pattern>
      );
      break;
    case 'grid':
      defs = (
        <pattern id={pid} width={step} height={step} patternUnits="userSpaceOnUse" x={ox % step} y={oy % step}>
          <path d={`M ${step} 0 L 0 0 0 ${step}`} fill="none" stroke={ink(0.09)} strokeWidth={1} />
        </pattern>
      );
      break;
    case 'graph': {
      const major = step * 5;
      defs = (
        <pattern id={pid} width={major} height={major} patternUnits="userSpaceOnUse" x={ox % major} y={oy % major}>
          {Array.from({ length: 5 }, (_, i) => (
            <path key={i} d={`M ${i * step} 0 V ${major} M 0 ${i * step} H ${major}`} stroke={ink(i === 0 ? 0.16 : 0.06)} strokeWidth={1} fill="none" />
          ))}
        </pattern>
      );
      break;
    }
    case 'ruled': {
      const line = 32 * z;
      defs = (
        <pattern id={pid} width={line} height={line} patternUnits="userSpaceOnUse" x={0} y={oy % line}>
          <path d={`M 0 ${line - 0.5} H ${line}`} stroke={dark ? 'rgba(160,200,255,0.25)' : 'rgba(80,140,210,0.28)'} strokeWidth={1} />
        </pattern>
      );
      break;
    }
    case 'paper':
      defs = (
        <pattern id={pid} width={180} height={180} patternUnits="userSpaceOnUse" x={ox % 180} y={oy % 180}>
          <image href={paperNoise()} width={180} height={180} />
        </pattern>
      );
      break;
  }

  return (
    <>
      <rect width="100%" height="100%" fill={canvas.background} />
      {defs && (
        <>
          <defs>{defs}</defs>
          <rect width="100%" height="100%" fill={`url(#${pid})`} />
        </>
      )}
      {pattern === 'paper' && showPattern && (
        // soft vignette so the paper feels lit
        <>
          <defs>
            <radialGradient id={vid} cx="50%" cy="45%" r="75%">
              <stop offset="60%" stopColor="#000" stopOpacity={0} />
              <stop offset="100%" stopColor="#5a4320" stopOpacity={0.06} />
            </radialGradient>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${vid})`} />
        </>
      )}
    </>
  );
}

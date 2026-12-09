import { useStore, screenToWorld } from '../store/store';
import type { XElement, XDrawFile } from '../types';
import { createElement, duplicateElements } from './element';
import { getCommonBounds } from './geometry';
import { fileToDataUrl } from './image';
import { getIcon, loadIcons } from '../icons/registry';
import { t } from '../i18n';

export function viewportCenterWorld(): [number, number] {
  const { viewport } = useStore.getState();
  return screenToWorld(window.innerWidth / 2, window.innerHeight / 2, viewport);
}

/** Inserts copies of elements centred at a world point. */
export function insertElementsAt(els: XElement[], at: [number, number] = viewportCenterWorld()) {
  const b = getCommonBounds(els);
  if (!b) return;
  const copies = duplicateElements(els, 0);
  const dx = at[0] - (b.minX + b.maxX) / 2;
  const dy = at[1] - (b.minY + b.maxY) / 2;
  copies.forEach((c) => {
    c.x += dx;
    c.y += dy;
  });
  const s = useStore.getState();
  s.addElements(copies);
  s.set({ tool: 'selection' });
}

export async function insertIcon(id: string, at: [number, number] = viewportCenterWorld()) {
  await loadIcons();
  const icon = getIcon(id);
  if (!icon) return;
  const s = useStore.getState();
  const size = 64;
  const el = createElement(
    'icon',
    {
      x: at[0] - size / 2,
      y: at[1] - size / 2,
      width: size,
      height: size,
      icon,
      useBrandColor: !!icon.brandColor,
      fontSize: 16,
      text: '',
    },
    s.style,
  );
  s.addElements([el]);
  s.set({ tool: 'selection' });
}

export async function insertImageFile(file: File, at: [number, number] = viewportCenterWorld()) {
  const s = useStore.getState();
  try {
    const { dataUrl, width, height } = await fileToDataUrl(file);
    const scale = Math.min(1, 600 / Math.max(width, height));
    const w = width * scale;
    const h = height * scale;
    s.addElements([createElement('image', { x: at[0] - w / 2, y: at[1] - h / 2, width: w, height: h, imageData: dataUrl, strokeColor: 'transparent' }, s.style)]);
    s.set({ tool: 'selection' });
  } catch {
    s.toast(t('canvas.couldNotReadImage'), 'error');
  }
}

export function parseXDrawFile(text: string): XDrawFile | null {
  try {
    const data = JSON.parse(text);
    if (data?.type === 'slate' && Array.isArray(data.elements)) return data as XDrawFile;
  } catch {
    /* not json */
  }
  return null;
}

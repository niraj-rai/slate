import { renderToStaticMarkup } from 'react-dom/server';
import { createElement as h } from 'react';
import type { XDrawFile, XElement } from '../types';
import { ElementView } from '../render/ElementView';
import { getCommonBounds } from './geometry';
import { ANIMATION_CSS } from './animation';
import kalamUrl from '@fontsource/kalam/files/kalam-latin-400-normal.woff2?url';
import kalamBoldUrl from '@fontsource/kalam/files/kalam-latin-700-normal.woff2?url';
import monoUrl from '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2?url';
import { useStore } from '../store/store';
import { t } from '../i18n';
import { withPngSource, withSvgSource } from './sourceImage';

const fontCss = new Map<string, string>();
async function fontFace(family: string, url: string, weight: number) {
  const key = `${family} ${weight}`;
  const cached = fontCss.get(key);
  if (cached !== undefined) return cached;
  let css = '';
  try {
    const buf = await (await fetch(url)).arrayBuffer();
    let bin = '';
    new Uint8Array(buf).forEach((b) => (bin += String.fromCharCode(b)));
    css = `@font-face{font-family:'${family}';font-weight:${weight};src:url(data:font/woff2;base64,${btoa(bin)}) format('woff2');}`;
  } catch {
    css = '';
  }
  fontCss.set(key, css);
  return css;
}

/** The hand-drawn font, inlined so the file looks the same anywhere; its bold face and the code font only when something uses them. */
async function embeddedFontCss(elements: XElement[]) {
  const regular = await fontFace('Kalam', kalamUrl, 400);
  const bold = elements.some((e) => e.bold && e.fontFamily === 'hand') ? await fontFace('Kalam', kalamBoldUrl, 700) : '';
  const mono = elements.some((e) => e.fontFamily === 'mono') ? await fontFace('JetBrains Mono', monoUrl, 400) : '';
  return regular + bold + mono;
}

export interface ExportOptions {
  background: boolean;
  dark: boolean;
  padding?: number;
  scale?: number;
  /** SVG only: keep element animations playing in the file. Off, the export is a still frame. */
  animated?: boolean;
  /** Keep this board inside the file, so it can be opened and edited again (lib/sourceImage.ts). */
  source?: XDrawFile;
}

export async function exportSvg(elements: XElement[], opts: ExportOptions): Promise<{ svg: string; width: number; height: number }> {
  const pad = opts.padding ?? 32;
  const b = getCommonBounds(elements) ?? { minX: 0, minY: 0, maxX: 100, maxY: 100 };
  const width = Math.ceil(b.maxX - b.minX + pad * 2);
  const height = Math.ceil(b.maxY - b.minY + pad * 2);
  const ordered = [...elements.filter((e) => e.type === 'frame'), ...elements.filter((e) => e.type !== 'frame')];
  const inner = renderToStaticMarkup(
    h(
      'g',
      { transform: `translate(${pad - b.minX} ${pad - b.minY})` },
      ordered.map((el) => h(ElementView, { key: el.id, el, canvasBg: useStore.getState().canvas.background, still: !opts.animated })),
    ),
  );
  const css = await embeddedFontCss(elements);
  const filter = opts.dark ? ' style="filter:invert(93%) hue-rotate(180deg)"' : '';
  const bg = opts.background ? `<rect width="100%" height="100%" fill="${useStore.getState().canvas.background}"/>` : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"${filter}><defs><style>${css}${opts.animated ? ANIMATION_CSS : ''}</style></defs>${bg}${inner}</svg>`;
  return { svg: opts.source ? await withSvgSource(svg, opts.source) : svg, width, height };
}

export async function exportPngBlob(elements: XElement[], opts: ExportOptions): Promise<Blob> {
  // a PNG is always a still frame
  const { svg, width, height } = await exportSvg(elements, { ...opts, dark: false, animated: false, source: undefined });
  const scale = opts.scale ?? 2;
  const img = new Image();
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  await new Promise<void>((res, rej) => {
    img.onload = () => res();
    img.onerror = rej;
    img.src = url;
  });
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d')!;
  if (opts.dark) ctx.filter = 'invert(93%) hue-rotate(180deg)';
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0);
  URL.revokeObjectURL(url);
  const png = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error(t('dialogs.pngExportFailed')))), 'image/png'));
  if (!opts.source) return png;
  return new Blob([(await withPngSource(new Uint8Array(await png.arrayBuffer()), opts.source)) as BlobPart], { type: 'image/png' });
}

export function download(blob: Blob, filename: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export const safeName = (s: string) => s.replace(/[^\w\- ]+/g, '').trim() || 'board';

/** The .xdraw file for a board, using the current board's theme and the local profile name. */
export function buildXDrawFile(name: string, elements: XElement[], code: string): XDrawFile {
  const { themeId, canvas, presentation, profile } = useStore.getState();
  return { type: 'slate', version: 1, name, elements, code, themeId, canvas, presentation, author: profile?.name || undefined };
}

export function saveXDraw(name: string, elements: XElement[], code: string) {
  download(new Blob([JSON.stringify(buildXDrawFile(name, elements, code), null, 2)], { type: 'application/json' }), `${safeName(name)}.xdraw`);
}

export function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.click();
  });
}

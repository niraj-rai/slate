import type { XDrawFile, XElement } from '../types';
import { NEUTRAL_BOARD_TYPE } from './boardFile';
import type { Bounds } from './geometry';
import { diagramCode, diagramIds, diagramOf } from '../dsl/diagrams';
import { isMermaid } from '../dsl/mermaid-detect';

/**
 * Embedding a board in another page (Confluence, Notion, SharePoint, Jira, a plain HTML page).
 *
 * An embed is the app opened with `?embed=1`: a read-only viewer with no menus, made to sit in an
 * `<iframe>`. What it shows comes from the address, in one of two ways:
 * - a snapshot: `…/?embed=1#share=…`, the board packed into the fragment exactly as a share link
 *   (lib/share.ts) packs it. No server is involved, so it works on any static host. Re-copy the
 *   embed to update it.
 * - live: `/b/<token>?embed=1`, a cloud board's view link. It always shows the board as it is now.
 *
 * Without `?embed`, the same address opens the app as usual (a snapshot imports a copy), which is
 * what the viewer's "Open in" link uses.
 */
export const EMBED_PARAM = 'embed';

export type EmbedTheme = 'light' | 'dark';

export interface EmbedRequest {
  /** Where the board comes from. */
  source: 'snapshot' | 'live' | 'none';
  /** A theme the embed asks for (`&theme=dark`); otherwise the viewer follows the system. */
  theme: EmbedTheme | null;
}

/** Whether this page was opened as an embed, and of what. */
export function embedRequest(loc: Pick<Location, 'search' | 'hash' | 'pathname'> = location): EmbedRequest | null {
  const params = new URLSearchParams(loc.search);
  if (!params.has(EMBED_PARAM) || params.get(EMBED_PARAM) === '0') return null;
  const theme = params.get('theme');
  const source = loc.hash.startsWith('#share=') ? 'snapshot' : /^\/b\/[A-Za-z0-9_-]{20,100}\/?$/.test(loc.pathname) ? 'live' : 'none';
  return { source, theme: theme === 'dark' || theme === 'light' ? theme : null };
}

/** The embed address for a share link or a board's view link. */
export function embedUrl(link: string, theme: EmbedTheme | null = null): string {
  const u = new URL(link);
  u.searchParams.set(EMBED_PARAM, '1');
  if (theme) u.searchParams.set('theme', theme);
  else u.searchParams.delete('theme');
  return u.toString();
}

/** The address that opens an embedded board in the app itself. */
export function openUrl(embed: string): string {
  const u = new URL(embed);
  u.searchParams.delete(EMBED_PARAM);
  u.searchParams.delete('theme');
  return u.toString();
}

const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** An `<iframe>` for pages that take HTML: Confluence's HTML/iframe macro, SharePoint, Jira, a web page. */
export function iframeSnippet(url: string, title: string, height = 480): string {
  return `<iframe src="${attr(url)}" title="${attr(title)}" width="100%" height="${Math.round(height)}" style="border:1px solid #e3e3e3;border-radius:8px" loading="lazy" allow="fullscreen" allowfullscreen></iframe>`;
}

/** A self-contained piece of HTML: the board as an inline SVG, captioned with a link to open it. */
export function htmlSnippet(svg: string, title: string, link?: string): string {
  const caption = link ? `<figcaption style="font:13px system-ui,sans-serif;margin-top:6px"><a href="${attr(link)}">${attr(title)}</a></figcaption>` : '';
  return `<figure style="margin:0;max-width:100%;overflow:auto">${svg.replace('<svg ', '<svg style="max-width:100%;height:auto" ')}${caption}</figure>`;
}

/** The same, as a page of its own, to download, attach or host anywhere. */
export function htmlDocument(svg: string, title: string, link?: string): string {
  return `<!DOCTYPE html>\n<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${attr(title)}</title></head><body style="margin:16px">${htmlSnippet(svg, title, link)}</body></html>\n`;
}

/**
 * The Mermaid code of the diagrams drawn from Mermaid on the board (or among `only`), as fenced
 * blocks that Confluence's and Jira's Mermaid apps, Notion, GitHub and GitLab render. Null when
 * no diagram is Mermaid.
 */
export function mermaidSnippet(elements: XElement[], boardCode: string, only?: XElement[]): string | null {
  const wanted = only ? new Set(only.map(diagramOf).filter(Boolean)) : null;
  const blocks = diagramIds(elements)
    .filter((id) => !wanted || wanted.has(id))
    .map((id) => diagramCode(elements, id, boardCode)?.trim())
    .filter((code): code is string => !!code && isMermaid(code))
    .map((code) => '```mermaid\n' + code + '\n```');
  return blocks.length ? blocks.join('\n\n') : null;
}

/**
 * What to embed when something is selected: the selection, plus the rest of any diagram it touches
 * (a diagram is embedded whole).
 */
export function embedElements(elements: XElement[], selectedIds: string[]): XElement[] {
  if (!selectedIds.length) return elements;
  const picked = new Set(selectedIds);
  const diagrams = new Set(elements.filter((e) => picked.has(e.id)).map(diagramOf).filter(Boolean));
  const groups = new Set(elements.filter((e) => picked.has(e.id)).flatMap((e) => e.groupIds ?? []));
  return elements.filter((e) => picked.has(e.id) || (diagramOf(e) && diagrams.has(diagramOf(e))) || (e.groupIds ?? []).some((g) => groups.has(g)));
}

/** A height for the `<iframe>` that suits the board's shape at the width it's usually shown (≈ 800 px). */
export function suggestedHeight(b: Bounds | null, width = 800): number {
  if (!b) return 480;
  const ratio = (b.maxY - b.minY) / Math.max(1, b.maxX - b.minX);
  return Math.min(720, Math.max(320, Math.round(width * ratio + 60)));
}

/** The viewport that shows all of `b` in a `w` × `h` frame, above a bar `bar` px tall, never past 100%. */
export function fitView(b: Bounds | null, w: number, h: number, pad = 24, bar = 48): { x: number; y: number; zoom: number } {
  if (!b) return { x: w / 2, y: h / 2, zoom: 1 };
  const aw = Math.max(1, w - pad * 2);
  const ah = Math.max(1, h - bar - pad * 2);
  const zoom = Math.min(1, Math.max(0.05, Math.min(aw / Math.max(1, b.maxX - b.minX), ah / Math.max(1, b.maxY - b.minY))));
  return { zoom, x: w / 2 - ((b.minX + b.maxX) / 2) * zoom, y: (h - bar) / 2 - ((b.minY + b.maxY) / 2) * zoom };
}

/** A fenced Markdown code block, its fence longer than any run of backticks in `body`. */
export function fenced(lang: string, body: string): string {
  const longest = Math.max(2, ...(body.match(/`+/g) ?? []).map((r) => r.length));
  const fence = '`'.repeat(longest + 1);
  return `${fence}${lang}\n${body}\n${fence}`;
}

/** The code block language note-app plugins show boards for (plugins/obsidian). */
export const BOARD_BLOCK = 'canvas-board';

/** The board as a code block for an Obsidian note, where the plugin shows it and edits it. */
export function obsidianSnippet(file: XDrawFile): string {
  return fenced(BOARD_BLOCK, JSON.stringify({ ...file, type: NEUTRAL_BOARD_TYPE }));
}

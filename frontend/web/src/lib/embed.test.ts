import { describe, expect, it } from 'vitest';
import { createElement } from './element';
import { embedElements, embedRequest, embedUrl, fitView, fenced, htmlDocument, htmlSnippet, iframeSnippet, mermaidSnippet, obsidianSnippet, openUrl, suggestedHeight } from './embed';
import type { XDrawFile } from '../types';
import type { XElement } from '../types';

const TOKEN = 'abcdefghijklmnopqrstuv';
const at = (search: string, hash = '', pathname = '/') => ({ search, hash, pathname });

/** A diagram's element; `code` marks the anchor, which keeps the diagram's code. */
const part = (diagram: string, code?: string): XElement => createElement('rectangle', { meta: { source: 'code', diagram, ...(code ? { code } : {}) } });

describe('embed addresses', () => {
  it('knows an embed from its ?embed parameter, and what it shows', () => {
    expect(embedRequest(at(''))).toBeNull();
    expect(embedRequest(at('', '#share=abc'))).toBeNull();
    expect(embedRequest(at('?embed=0', '#share=abc'))).toBeNull();
    expect(embedRequest(at('?embed=1', '#share=abc'))).toEqual({ source: 'snapshot', theme: null });
    expect(embedRequest(at('?embed', '#share=abc'))).toEqual({ source: 'snapshot', theme: null });
    expect(embedRequest(at('?organisation=acme&embed=1', '', `/b/${TOKEN}`))).toEqual({ source: 'live', theme: null });
    expect(embedRequest(at('?embed=1&theme=dark'))).toEqual({ source: 'none', theme: 'dark' });
    expect(embedRequest(at('?embed=1&theme=purple', '#share=x'))?.theme).toBeNull();
  });

  it('turns a share link or a view link into an embed and back', () => {
    const share = 'https://example.github.io/slate/#share=AbC-_1';
    const embed = embedUrl(share, 'dark');
    expect(embed).toBe('https://example.github.io/slate/?embed=1&theme=dark#share=AbC-_1');
    expect(embedRequest(new URL(embed))).toEqual({ source: 'snapshot', theme: 'dark' });
    expect(openUrl(embed)).toBe(share);

    const view = `https://canvas.example.com/b/${TOKEN}?organisation=acme`;
    expect(embedUrl(view)).toBe(`https://canvas.example.com/b/${TOKEN}?organisation=acme&embed=1`);
    expect(openUrl(embedUrl(view))).toBe(view);
  });
});

describe('snippets', () => {
  it('makes an iframe with the address and title escaped', () => {
    const html = iframeSnippet('https://x.test/?embed=1&theme=dark#share=a', 'Q3 "plan" <draft>', 400);
    expect(html).toMatch(/^<iframe src="https:\/\/x\.test\/\?embed=1&amp;theme=dark#share=a"/);
    expect(html).toContain('title="Q3 &quot;plan&quot; &lt;draft&gt;"');
    expect(html).toContain('height="400"');
    expect(html).toContain('allowfullscreen');
  });

  it('wraps an SVG as a responsive figure, and as a page of its own', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>';
    const fig = htmlSnippet(svg, 'Flow', 'https://x.test/#share=a');
    expect(fig).toContain('<svg style="max-width:100%;height:auto" xmlns=');
    expect(fig).toContain('<a href="https://x.test/#share=a">Flow</a>');
    expect(htmlSnippet(svg, 'Flow')).not.toContain('figcaption');
    const page = htmlDocument(svg, 'A & B');
    expect(page.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(page).toContain('<title>A &amp; B</title>');
  });

  it('collects the Mermaid diagrams as fenced blocks, and nothing for other code', () => {
    const flow = 'flowchart TD\n  A --> B';
    const seq = 'sequenceDiagram\n  A->>B: hi';
    const els = [part('d1', flow), part('d1'), part('d2', 'Web > API'), part('d3', seq), createElement('ellipse')];
    expect(mermaidSnippet(els, '')).toBe('```mermaid\n' + flow + '\n```\n\n```mermaid\n' + seq + '\n```');
    // only the diagrams among what's embedded
    expect(mermaidSnippet(els, '', [els[1]])).toBe('```mermaid\n' + flow + '\n```');
    expect(mermaidSnippet(els, '', [els[2]])).toBeNull();
    expect(mermaidSnippet([createElement('ellipse')], 'flowchart LR\n A-->B')).toBeNull();
  });
});

describe('what an embed shows', () => {
  it('is the whole board, or the selection with the rest of its diagrams and groups', () => {
    const a1 = part('d1', 'Web > API');
    const a2 = part('d1');
    const b = part('d2', 'Q > W');
    const g1 = createElement('rectangle', { groupIds: ['g'] });
    const g2 = createElement('ellipse', { groupIds: ['g'] });
    const lone = createElement('text');
    const all = [a1, a2, b, g1, g2, lone];
    expect(embedElements(all, [])).toBe(all);
    expect(embedElements(all, [a2.id]).map((e) => e.id)).toEqual([a1.id, a2.id]);
    expect(embedElements(all, [g1.id]).map((e) => e.id)).toEqual([g1.id, g2.id]);
    expect(embedElements(all, [lone.id]).map((e) => e.id)).toEqual([lone.id]);
  });

  it('suggests a frame height from the board’s shape, within limits', () => {
    expect(suggestedHeight(null)).toBe(480);
    expect(suggestedHeight({ minX: 0, minY: 0, maxX: 800, maxY: 400 })).toBe(460);
    expect(suggestedHeight({ minX: 0, minY: 0, maxX: 2000, maxY: 100 })).toBe(320);
    expect(suggestedHeight({ minX: 0, minY: 0, maxX: 100, maxY: 2000 })).toBe(720);
  });

  it('fits the board in the frame above the bar, never past 100%', () => {
    const v = fitView({ minX: 0, minY: 0, maxX: 1000, maxY: 500 }, 548, 348, 24, 48);
    expect(v.zoom).toBeCloseTo(0.5);
    // centred: the board's middle (500, 250) lands in the middle of the space above the bar
    expect(v.x + 500 * v.zoom).toBeCloseTo(274);
    expect(v.y + 250 * v.zoom).toBeCloseTo(150);
    expect(fitView({ minX: 0, minY: 0, maxX: 10, maxY: 10 }, 800, 600).zoom).toBe(1);
    expect(fitView(null, 800, 600)).toEqual({ x: 400, y: 300, zoom: 1 });
  });
});

describe('code blocks for note apps', () => {
  it('fences code with more backticks than it holds', () => {
    expect(fenced('x', 'a')).toBe('```x\na\n```');
    expect(fenced('x', 'see ```js``` and ````')).toBe('`````x\nsee ```js``` and ````\n`````');
  });

  it('writes a board as a canvas-board block, under the neutral type', () => {
    const file = { type: 'slate', version: 1, name: 'Plan', elements: [part('d')], code: '' } as XDrawFile;
    const block = obsidianSnippet(file);
    expect(block.startsWith('```canvas-board\n')).toBe(true);
    const json = JSON.parse(block.split('\n')[1]);
    expect(json.type).toBe('canvas-board');
    expect(json.name).toBe('Plan');
    expect(json.elements).toHaveLength(1);
  });
});

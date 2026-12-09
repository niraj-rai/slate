import { describe, expect, it } from 'vitest';
import { convertMiro, htmlText, parseMiroBoardId, type MiroBoard } from './miro';
import { convertEraserCode, extractEraserSources } from './eraser';
import { parseDiagram } from '../dsl/parser';

describe('Miro', () => {
  it('reads board ids from links and bare ids', () => {
    expect(parseMiroBoardId('https://miro.com/app/board/uXjVKabc123=/?share_link_id=1')).toBe('uXjVKabc123=');
    expect(parseMiroBoardId('uXjVKabc123=')).toBe('uXjVKabc123=');
    expect(parseMiroBoardId('https://example.com/board')).toBeNull();
  });

  it('turns rich text into plain text with line breaks', () => {
    expect(htmlText('<p>Hello <strong>world</strong></p><p>second&nbsp;line</p>')).toBe('Hello world\nsecond line');
  });

  // a board in the API v2 response format
  const board: MiroBoard = {
    name: 'Planning',
    images: {},
    items: [
      { id: 'f', type: 'frame', data: { title: 'Sprint' }, position: { x: 500, y: 300 }, geometry: { width: 1000, height: 600 } },
      { id: 'n', type: 'sticky_note', data: { content: '<p>Idea</p>' }, style: { fillColor: 'light_yellow' }, position: { x: 100, y: 100, relativeTo: 'parent_top_left' }, geometry: { width: 200, height: 200 }, parent: { id: 'f' } },
      { id: 's', type: 'shape', data: { shape: 'rhombus', content: 'Decide' }, style: { fillColor: '#ffffff', borderColor: '#1a1a1a' }, position: { x: 400, y: 100 }, geometry: { width: 160, height: 100 } },
      { id: 'c', type: 'shape', data: { shape: 'can', content: 'DB' }, position: { x: 700, y: 100 }, geometry: { width: 100, height: 120 } },
      { id: 'e', type: 'embed', data: { url: 'https://youtube.com/x' }, position: { x: 100, y: 500 }, geometry: { width: 300, height: 200 } },
    ],
    connectors: [
      { id: 'k1', shape: 'elbowed', startItem: { id: 's' }, endItem: { id: 'c' }, captions: [{ content: '<p>yes</p>' }] },
      { id: 'k2', startItem: { id: 's' }, endItem: { id: 'missing' } },
    ],
  };
  const res = convertMiro(board);
  const byId = new Map(res.elements.map((e) => [e.id, e]));

  it('converts frames, sticky notes and shapes, positioning children inside frames', () => {
    expect(byId.get('f')).toMatchObject({ type: 'frame', name: 'Sprint', x: 0, y: 0 });
    // centre (100,100) relative to the frame's top-left corner, 200×200
    expect(byId.get('n')).toMatchObject({ type: 'sticky', text: 'Idea', x: 0, y: 0 });
    expect(byId.get('s')).toMatchObject({ type: 'diamond', text: 'Decide' });
    expect(byId.get('c')).toMatchObject({ type: 'cylinder' });
  });

  it('keeps unsupported items as labelled placeholders and reports them', () => {
    expect(byId.get('e')).toMatchObject({ type: 'rectangle', strokeStyle: 'dashed', link: 'https://youtube.com/x' });
    expect(res.placeholders).toMatchObject({ embed: 1 });
  });

  it('binds connectors with captions and skips ones without both ends', () => {
    expect(byId.get('k1')).toMatchObject({ type: 'arrow', routing: 'elbow', text: 'yes' });
    expect(byId.get('k1')?.startBinding?.elementId).toBe('s');
    expect(byId.get('k1')?.endBinding?.elementId).toBe('c');
    expect(res.skippedConnectors).toBe(1);
  });
});

describe('Eraser.io', () => {
  it('converts a cloud architecture diagram into code our parser accepts', () => {
    const res = convertEraserCode(`cloud-architecture-diagram
title Shop
direction right
VPC [icon: aws-vpc] {
  API [icon: aws-api-gateway], Lambda [icon: aws-lambda]
}
DB [icon: aws-dynamodb]
API > Lambda: invoke
Lambda > DB`);
    expect(res.kind).toBe('architecture');
    expect(res.title).toBe('Shop');
    const d = parseDiagram(res.code);
    expect(d.errors).toEqual([]);
    expect([...d.nodes.keys()]).toEqual(expect.arrayContaining(['API', 'Lambda', 'DB']));
    expect(d.edges.map((e) => [e.from, e.to])).toEqual([
      ['API', 'Lambda'],
      ['Lambda', 'DB'],
    ]);
  });

  it('converts sequence diagrams and reports what had no equivalent', () => {
    const res = convertEraserCode(`sequence-diagram
User > API: login
loop [label: retry] {
  API > DB: query
}
API --> User: token`);
    expect(res.kind).toBe('sequence');
    const d = parseDiagram(res.code);
    expect(d.errors).toEqual([]);
    expect(d.kind).toBe('sequence');
    expect(d.edges).toHaveLength(3); // messages inside the loop are kept
    expect(res.dropped.length).toBeGreaterThan(0);
  });

  it('detects the diagram type when there is no header', () => {
    expect(convertEraserCode('users {\n  id string pk\n}\norders {\n  user_id string\n}\norders.user_id > users.id').kind).toBe('erd');
  });

  it('finds diagram code inside Markdown fences', () => {
    const found = extractEraserSources('# Notes\n```eraser\nA > B\n```\ntext\n```sequence-diagram\nA > B: hi\n```');
    expect(found.length).toBe(2);
  });
});

import { beforeAll, describe, expect, it } from 'vitest';
import { convertDrawio, isDrawioXml, loadDrawioLink, parseDrawioLink, readDrawioFile } from './drawio';
import { absolutePoints } from './element';
import { loadIcons } from '../icons/registry';

// the icon library loads once, cold, for stencil matching; give it time on a busy machine
beforeAll(() => loadIcons(), 60_000);

const MODEL = `<mxGraphModel><root>
  <mxCell id="0"/>
  <mxCell id="1" parent="0"/>
  <mxCell id="start" value="Start" style="ellipse;whiteSpace=wrap;html=1;fillColor=#d5e8d4;strokeColor=#82b366;" vertex="1" parent="1">
    <mxGeometry x="40" y="40" width="120" height="60" as="geometry"/>
  </mxCell>
  <mxCell id="check" value="Valid?" style="rhombus;whiteSpace=wrap;html=1;" vertex="1" parent="1">
    <mxGeometry x="40" y="160" width="120" height="80" as="geometry"/>
  </mxCell>
  <mxCell id="db" value="Orders" style="shape=cylinder3;whiteSpace=wrap;html=1;" vertex="1" parent="1">
    <mxGeometry x="300" y="160" width="80" height="100" as="geometry"/>
  </mxCell>
  <mxCell id="box" value="Container" style="swimlane;" vertex="1" parent="1">
    <mxGeometry x="500" y="40" width="300" height="200" as="geometry"/>
  </mxCell>
  <mxCell id="inner" value="&lt;b&gt;Inner&lt;/b&gt;&lt;br&gt;line two" style="rounded=1;whiteSpace=wrap;html=1;dashed=1;" vertex="1" parent="box">
    <mxGeometry x="20" y="40" width="120" height="60" as="geometry"/>
  </mxCell>
  <mxCell id="note" value="Remember" style="text;html=1;fontColor=#ff0000;" vertex="1" parent="1">
    <mxGeometry x="40" y="300" width="100" height="30" as="geometry"/>
  </mxCell>
  <mxCell id="lambda" value="Lambda" style="shape=mxgraph.aws4.resourceIcon;resIcon=mxgraph.aws4.lambda;" vertex="1" parent="1">
    <mxGeometry x="300" y="40" width="60" height="60" as="geometry"/>
  </mxCell>
  <mxCell id="e1" value="" style="edgeStyle=orthogonalEdgeStyle;endArrow=classic;exitX=0.5;exitY=1;entryX=0.5;entryY=0;" edge="1" parent="1" source="start" target="check">
    <mxGeometry relative="1" as="geometry"/>
  </mxCell>
  <mxCell id="e2" value="yes" style="endArrow=open;dashed=1;" edge="1" parent="1" source="check" target="db">
    <mxGeometry relative="1" as="geometry"><Array as="points"><mxPoint x="220" y="200"/></Array></mxGeometry>
  </mxCell>
  <mxCell id="e2label" value="writes" style="edgeLabel;html=1;" vertex="1" connectable="0" parent="e2">
    <mxGeometry x="-0.2" relative="1" as="geometry"/>
  </mxCell>
</root></mxGraphModel>`;

const FILE = `<mxfile host="app.diagrams.net"><diagram name="Main" id="p1">${MODEL}</diagram></mxfile>`;

/** draw.io's compressed page format: base64(deflate-raw(encodeURIComponent(xml))). */
async function compress(xml: string) {
  const stream = new Blob([new TextEncoder().encode(encodeURIComponent(xml))]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return Buffer.from(await new Response(stream).arrayBuffer()).toString('base64');
}

describe('recognising draw.io input', () => {
  it('detects diagram XML', () => {
    expect(isDrawioXml(FILE)).toBe(true);
    expect(isDrawioXml(MODEL)).toBe(true);
    expect(isDrawioXml('<?xml version="1.0"?>\n' + FILE)).toBe(true);
    expect(isDrawioXml('<svg></svg>')).toBe(false);
  });

  it('parses diagrams.net links', () => {
    expect(parseDrawioLink('https://app.diagrams.net/#Rabc%2Bdef')).toEqual({ kind: 'data', value: 'abc+def' });
    expect(parseDrawioLink('https://app.diagrams.net/#Uhttps%3A%2F%2Fx.com%2Fa.drawio')).toEqual({ kind: 'url', value: 'https://x.com/a.drawio' });
    expect(parseDrawioLink('https://example.com/#Rabc')).toBeNull();
    expect(parseDrawioLink('https://app.diagrams.net/#G1abc')).toBeNull(); // Google Drive: not readable
  });

  it('reads the diagram embedded in an editable SVG export', async () => {
    const escaped = FILE.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\n/g, '&#10;'); // as draw.io writes it
    const svg = new File([`<svg xmlns="http://www.w3.org/2000/svg" content="${escaped}"></svg>`], 'd.drawio.svg', { type: 'image/svg+xml' });
    expect(await readDrawioFile(svg)).toBe(FILE);
  });
});

describe('conversion', async () => {
  const [page] = await convertDrawio(FILE);
  const byId = new Map(page.elements.map((e) => [e.id, e]));

  it('names the page and converts every vertex and edge', () => {
    expect(page.name).toBe('Main');
    expect(byId.has('e2label')).toBe(false); // edge labels join their edge
    expect(page.elements).toHaveLength(9);
  });

  it('maps shapes and their styling', () => {
    expect(byId.get('start')).toMatchObject({ type: 'ellipse', text: 'Start', backgroundColor: '#d5e8d4', strokeColor: '#82b366', roughness: 0 });
    expect(byId.get('check')).toMatchObject({ type: 'diamond' });
    expect(byId.get('db')).toMatchObject({ type: 'cylinder' });
    expect(byId.get('box')).toMatchObject({ type: 'rectangle', verticalAlign: 'top' });
    expect(byId.get('note')).toMatchObject({ type: 'text', text: 'Remember', strokeColor: '#ff0000' });
  });

  it('turns HTML labels into text and places children inside their container', () => {
    expect(byId.get('inner')).toMatchObject({ text: 'Inner\nline two', strokeStyle: 'dashed', roundness: true, x: 520, y: 80 });
  });

  it('maps AWS stencils to cloud icons', () => {
    expect(byId.get('lambda')).toMatchObject({ type: 'icon' });
    expect(byId.get('lambda')?.icon?.id).toMatch(/^aws:/);
  });

  it('keeps connectors bound, with connection points, labels, waypoints and arrowheads', () => {
    expect(byId.get('e1')).toMatchObject({ type: 'arrow', routing: 'elbow', endArrowhead: 'triangle' });
    expect(byId.get('e1')?.startBinding).toEqual({ elementId: 'start', anchor: [0.5, 1] });
    expect(byId.get('e1')?.endBinding).toEqual({ elementId: 'check', anchor: [0.5, 0] });
    const e2 = byId.get('e2')!;
    expect(e2).toMatchObject({ text: 'yes\nwrites', strokeStyle: 'dashed', endArrowhead: 'arrow', startArrowhead: 'none' });
    expect(absolutePoints(e2).some(([x, y]) => x === 220 && y === 200)).toBe(true); // waypoint kept
  });
});

describe('compressed and multi-page files', () => {
  it('inflates compressed pages and makes one page per diagram', async () => {
    const file = `<mxfile><diagram name="One">${await compress(MODEL)}</diagram><diagram name="Two">${MODEL}</diagram><diagram name="Empty"></diagram></mxfile>`;
    const pages = await convertDrawio(file);
    expect(pages.map((p) => p.name)).toEqual(['One', 'Two']);
    expect(pages[0].elements).toHaveLength(pages[1].elements.length);
  });

  it('loads a #R link', async () => {
    const xml = await loadDrawioLink({ kind: 'data', value: await compress(MODEL) });
    expect(xml).toBe(MODEL);
  });

  it('rejects invalid XML clearly', async () => {
    await expect(convertDrawio('<mxfile><diagram>')).rejects.toThrow(/invalid XML/);
  });
});

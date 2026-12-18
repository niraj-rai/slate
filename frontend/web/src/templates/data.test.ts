import { beforeAll, describe, expect, it } from 'vitest';
import { TEMPLATES, categoryLabel, type TemplateCategory } from './templates';
import { templateElements } from './insert';
import { loadIcons } from '../icons/registry';
import { DEFAULT_STYLE } from '../lib/constants';
import { GUIDE } from '../help/guide';
import { TEMPLATE_SETS } from '../parts/detect';
import { boardDiagrams, explainDiagram } from '../help/explain';
import { ACTIONS } from '../actions/registry';
import { rankItems } from '../lib/fuzzy';
import { parseDiagram } from '../dsl/parser';
import type { XElement } from '../types';

beforeAll(() => loadIcons(), 60_000);

const DATA: Record<string, string[]> = {
  'Data engineering': ['batch-etl', 'streaming-pipeline', 'lambda-architecture', 'kappa-architecture', 'medallion', 'modern-data-stack', 'cdc', 'data-mesh', 'orchestration-dag', 'data-observability', 'reverse-etl', 'data-lineage', 'star-schema', 'snowflake-schema', 'data-pipeline'],
  'AI data engineering': ['rag-ingestion', 'embedding-pipeline', 'feature-store', 'llm-finetune-data', 'labeling-loop', 'synthetic-data', 'llm-eval-pipeline', 'agent-data-flow', 'pii-redaction'],
  'Data science & ML': ['crisp-dm', 'ml-lifecycle', 'feature-engineering', 'data-split', 'experiment-tracking', 'mlops-platform', 'ab-testing', 'drift-retraining', 'batch-vs-realtime', 'notebook-to-production'],
};
const ALL = Object.values(DATA).flat();
const tpl = (id: string) => TEMPLATES.find((x) => x.id === id)!;
const els = (id: string, roughness = 0) => templateElements(tpl(id), { ...DEFAULT_STYLE, roughness });

/** Boxes that hold content: group frames, shapes, icons and free text (not arrows or lines). */
const solid = (e: XElement) => !['arrow', 'line', 'freedraw'].includes(e.type);
const overlaps = (a: XElement, b: XElement) => a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1;
const contains = (a: XElement, b: XElement) => a.x <= b.x + 1 && a.y <= b.y + 1 && a.x + a.width >= b.x + b.width - 1 && a.y + a.height >= b.y + b.height - 1;

describe('data engineering, AI data and data science templates', () => {
  it('sit in their categories, each with a guide and a part set', () => {
    for (const [cat, ids] of Object.entries(DATA)) {
      expect(categoryLabel(cat as TemplateCategory)).toBe(cat);
      for (const id of ids) {
        const t = tpl(id);
        expect(t, id).toBeDefined();
        expect(t.category, id).toBe(cat);
        expect(GUIDE.some((g) => g.id === t.guide), id).toBe(true);
        expect(TEMPLATE_SETS[id], id).toBeDefined();
      }
    }
  });

  it.each(ALL)('%s lays out without overlapping shapes, in both looks', async (id) => {
    for (const roughness of [0, 1]) {
      const all = (await els(id, roughness)).filter(solid);
      expect(all.length, id).toBeGreaterThan(5);
      const clashes: string[] = [];
      for (let i = 0; i < all.length; i++)
        for (let j = i + 1; j < all.length; j++) {
          const [a, b] = [all[i], all[j]];
          if (overlaps(a, b) && !contains(a, b) && !contains(b, a)) clashes.push(`${a.type} “${a.text}” × ${b.type} “${b.text}”`);
        }
      expect(clashes, id).toEqual([]);
    }
  });

  it('declare every node they connect (a comma in a name would split it in two)', () => {
    for (const id of ALL) {
      const code = tpl(id).code;
      if (!code) continue;
      const lines = code.split('\n').map((l) => l.trim());
      const stray = [...parseDiagram(code).nodes.keys()].filter((name) => !lines.some((l) => l === name || l.startsWith(`${name} [`)));
      expect(stray, id).toEqual([]);
    }
  });

  it('are described by Explain without errors', async () => {
    for (const id of ALL) {
      const diagrams = boardDiagrams(await els(id), '');
      expect(diagrams.length, id).toBeGreaterThan(0);
      expect(explainDiagram(diagrams[0]).title, id).toBeTruthy();
    }
  });

  it('keep brand-coloured icons visible on light and dark canvases', async () => {
    // a logo drawn in its own colour (no node colour) must stand out from white and from the dark theme
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a: string, b: string) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
      return (x + 0.05) / (y + 0.05);
    };
    const faint: string[] = [];
    for (const id of ALL)
      for (const e of await els(id))
        if (e.useBrandColor && e.icon?.brandColor && /^#[0-9a-f]{6}$/i.test(e.icon.brandColor))
          for (const bg of ['#ffffff', '#1e1e1e']) if (contrast(e.icon.brandColor, bg) < 1.6) faint.push(`${id}: ${e.text || e.icon.id} on ${bg}`);
    expect(faint).toEqual([]);
  });

  it('use brand and cloud icons where a product is named', async () => {
    const icons = (all: XElement[]) => all.filter((e) => e.icon).map((e) => e.icon!.id);
    expect(icons(await els('streaming-pipeline'))).toEqual(expect.arrayContaining(['si:apachekafka', 'si:apacheflink']));
    expect(icons(await els('modern-data-stack'))).toEqual(expect.arrayContaining(['logos:dbt', 'logos:snowflake-icon']));
    expect(icons(await els('batch-etl'))).toEqual(expect.arrayContaining(['aws:glue', 'si:apacheairflow']));
  });
});

describe('command palette ranking with the new templates', () => {
  // the commands people type most; a template's tags must never push them down
  const QUERIES: [string, string][] = [
    ['duplicate', 'duplicate'],
    ['delete', 'delete'],
    ['group', 'group'],
    ['copy', 'copy'],
    ['zoom in', 'zoomIn'],
    ['toggle grid', 'grid'],
    ['undo', 'undo'],
    ['line', 'tool.line'],
    ['export', 'export'],
    ['select all', 'selectAll'],
  ];
  it.each(QUERIES)('“%s” still puts its command first', (query, id) => {
    const ranked = rankItems(ACTIONS, query);
    expect(ranked[0]?.item.id, query).toBe(id);
  });

  it('finds the new templates by their tags', () => {
    const top = (q: string) => rankItems(ACTIONS, q)[0]?.item.id;
    expect(top('medallion')).toBe('template.medallion');
    expect(top('crisp-dm')).toBe('template.crisp-dm');
    expect(top('kappa')).toBe('template.kappa-architecture');
    expect(top('feature store')).toBe('template.feature-store');
  });
});

import { t } from '../i18n';
import { DEFAULT_STYLE } from '../lib/constants';
import type { XElement } from '../types';

/**
 * What Copilot can offer from the app's own collections: the template gallery, the library's
 * shapes, and its icons. Read in the frame, for the model (a list to choose ids from, and a search)
 * and for the cards that show and insert them. Everything here loads on first use.
 */

export type LibraryKind = 'template' | 'shape' | 'icon';

export interface LibraryItem {
  kind: LibraryKind;
  id: string;
  /** In the person's language. */
  name: string;
  /** A template's category or a shape's group, in the person's language. */
  detail?: string;
}

const templates = () => import('../templates/templates');
const library = () => import('../templates/library');

/** Every template and library shape, as items. */
export async function catalogItems(): Promise<LibraryItem[]> {
  const [{ TEMPLATES, categoryLabel }, { SHAPE_GROUPS }] = await Promise.all([templates(), library()]);
  return [
    ...TEMPLATES.map((x): LibraryItem => ({ kind: 'template', id: x.id, name: x.name, detail: categoryLabel(x.category) })),
    ...SHAPE_GROUPS.flatMap((g) => g.items.map((s): LibraryItem => ({ kind: 'shape', id: s.id, name: t(s.nameKey), detail: t(g.labelKey) }))),
  ];
}

/** The templates and shapes as lines for the model: `id: name (group)`, one kind after the other. */
export async function catalogForModel(): Promise<string> {
  const items = await catalogItems();
  const lines = (kind: LibraryKind) =>
    items
      .filter((i) => i.kind === kind)
      .map((i) => `${i.id}: ${i.name}${i.detail ? ` (${i.detail})` : ''}`)
      .join('\n');
  return `Templates (op "template"):\n${lines('template')}\n\nLibrary shapes (op "shape"):\n${lines('shape')}\n\nIcons (op "icon"): ids like aws:lambda, azure:function-apps, gcp:cloud-run, lucide:server, si:docker, logos:react.`;
}

const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Templates, shapes and icons whose name or words match, best first. Icons only when asked for them, or when nothing else matches. */
export async function searchLibrary(query: string, kinds: LibraryKind[] = ['template', 'shape', 'icon'], most = 12): Promise<LibraryItem[]> {
  const wanted = words(query);
  if (!wanted.length) return [];
  const [{ TEMPLATES }, { SHAPE_ITEMS }] = await Promise.all([templates(), library()]);
  const items = await catalogItems();
  const extra = new Map<string, string>([
    ...TEMPLATES.map((x): [string, string] => [`template:${x.id}`, `${x.id} ${x.category} ${x.tags ?? ''} ${x.description}`]),
    ...SHAPE_ITEMS.map((x): [string, string] => [`shape:${x.id}`, `${x.id} ${x.tags ?? ''}`]),
  ]);
  const score = (text: string) => {
    const have = words(text);
    return wanted.reduce((sum, w) => sum + (have.includes(w) ? 3 : have.some((h) => h.startsWith(w) || (w.length > 3 && h.includes(w))) ? 1 : 0), 0);
  };
  const found = items
    .filter((i) => kinds.includes(i.kind))
    .map((i) => ({ i, s: score(`${i.name} ${i.detail ?? ''} ${extra.get(`${i.kind}:${i.id}`) ?? ''}`) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.i);

  if (kinds.includes('icon')) {
    const { loadIcons } = await import('../icons/registry');
    const icons = await loadIcons();
    const matches = icons
      .map((e) => ({ e, s: score(`${e.id} ${e.name} ${e.search}`) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, most)
      .map((x): LibraryItem => ({ kind: 'icon', id: x.e.id, name: x.e.name, detail: x.e.set }));
    found.push(...matches);
  }
  return found.slice(0, most);
}

/** One item as the cards name it; null when the app has no such thing. */
export async function findItem(kind: LibraryKind, id: string): Promise<LibraryItem | null> {
  if (kind === 'icon') {
    const { getIcon, loadIcons, SET_LABELS } = await import('../icons/registry');
    await loadIcons();
    const icon = getIcon(id);
    if (!icon) return null;
    const set = icon.id.split(':')[0] as keyof typeof SET_LABELS;
    return { kind, id: icon.id, name: icon.id.split(':').slice(1).join(':').replace(/[-_]/g, ' '), detail: SET_LABELS[set] ?? set };
  }
  return (await catalogItems()).find((i) => i.kind === kind && i.id === id) ?? null;
}

/** The elements an item puts on the board, in the default look: what its card draws small. */
export async function itemElements(item: Pick<LibraryItem, 'kind' | 'id'>): Promise<XElement[]> {
  if (item.kind === 'template') {
    const { TEMPLATES } = await templates();
    const template = TEMPLATES.find((x) => x.id === item.id);
    if (!template) return [];
    if (template.build) {
      const { loadIcons } = await import('../icons/registry');
      await loadIcons();
      return template.build(DEFAULT_STYLE);
    }
    const { generateFromCode } = await import('../dsl/generate');
    return (await generateFromCode(template.code ?? '', false)).elements;
  }
  if (item.kind === 'shape') {
    const { SHAPE_ITEMS, buildShape } = await library();
    const shape = SHAPE_ITEMS.find((x) => x.id === item.id);
    return shape ? buildShape(shape, DEFAULT_STYLE) : [];
  }
  const [{ getIcon, loadIcons }, { createElement }] = await Promise.all([import('../icons/registry'), import('../lib/element')]);
  await loadIcons();
  const icon = getIcon(item.id);
  return icon ? [createElement('icon', { width: 64, height: 64, icon, useBrandColor: !!icon.brandColor, text: '' })] : [];
}

/** An item drawn small, as an SVG data URL; null when it draws nothing. */
export async function itemPreview(item: Pick<LibraryItem, 'kind' | 'id'>, dark: boolean): Promise<string | null> {
  const els = await itemElements(item);
  if (!els.length) return null;
  const { exportSvg } = await import('../lib/export');
  const { svg } = await exportSvg(els, { background: false, dark, padding: 8 });
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

import { getIcon, iconsLoaded, loadIcons, SET_LABELS, type IconEntry } from '../icons/registry';

/**
 * Icon names for the code editor: the shortest name that `icon:` resolves to each icon, ranked
 * search for completion, and "did you mean" suggestions for names that don't exist.
 */

let all: IconEntry[] = [];
export const ensureIcons = () => (iconsLoaded() ? Promise.resolve() : loadIcons().then((e) => void (all = e)));
if (iconsLoaded()) void loadIcons().then((e) => (all = e));

const SET_RANK: Record<string, number> = { lucide: 0, si: 1, aws: 2, azure: 2, gcp: 2, logos: 3, devicon: 3, tabler: 4, mdi: 5, carbon: 6 };
const CLOUD_LABEL: Record<string, string> = { aws: 'AWS ', azure: 'Azure ', gcp: 'Google Cloud ' };
const shortNames = new Map<string, string>();

/** What to write after `icon:` for this icon: a short name when it resolves to the same icon. */
export function iconName(entry: IconEntry): string {
  const cached = shortNames.get(entry.id);
  if (cached) return cached;
  const [set, name] = entry.id.split(':');
  const label = CLOUD_LABEL[set] && entry.name.startsWith(CLOUD_LABEL[set]) ? entry.name.slice(CLOUD_LABEL[set].length) : '';
  const tries = label ? [`${set}-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`, entry.id] : [name, entry.id];
  const target = getIcon(entry.id)?.id;
  const best = tries.find((t) => t && getIcon(t)?.id === target) ?? entry.id;
  shortNames.set(entry.id, best);
  return best;
}

export interface IconHit {
  entry: IconEntry;
  name: string;
  set: string;
}

/** Icons matching what's typed, best first. */
export function searchIcons(query: string, limit = 50): IconHit[] {
  const q = query.trim().toLowerCase();
  if (!all.length && iconsLoaded()) void loadIcons().then((e) => (all = e));
  const scored: { e: IconEntry; s: number }[] = [];
  for (const e of all) {
    const name = e.id.slice(e.id.indexOf(':') + 1).toLowerCase();
    let s: number;
    if (!q) s = e.set === 'lucide' ? 2 : 9;
    else if (name === q || e.id === q) s = 0;
    else if (name.startsWith(q)) s = 1;
    else if (e.search.includes(` ${q}`) || e.search.startsWith(q)) s = 2;
    else if (e.search.includes(q) || e.id.includes(q)) s = 3;
    else continue;
    scored.push({ e, s: s * 10 + (SET_RANK[e.set] ?? 7) });
  }
  scored.sort((a, b) => a.s - b.s || a.e.id.length - b.e.id.length);
  return scored.slice(0, limit).map(({ e }) => ({ entry: e, name: iconName(e), set: SET_LABELS[e.set] ?? e.set }));
}

/** undefined until icons are loaded */
export const iconExists = (name: string) => (iconsLoaded() ? !!getIcon(name) : undefined);

/** Close icon names for one that doesn't exist. */
export function suggestIcons(name: string): string[] {
  const q = name.toLowerCase().replace(/[\s_]+/g, '-');
  const hits = searchIcons(q, 3).map((h) => h.name);
  if (hits.length) return hits;
  // typos: try dropping each letter in turn, then the first half of the word
  for (let i = 0; i < q.length && q.length > 3; i++) {
    const h = searchIcons(q.slice(0, i) + q.slice(i + 1), 3);
    if (h.length) return h.map((x) => x.name);
  }
  return searchIcons(q.slice(0, Math.ceil(q.length / 2)), 3).map((h) => h.name);
}

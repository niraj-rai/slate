import { PanelResizer } from './PanelResizer';
import { useEffect, useMemo, useState } from 'react';
import { Download, Search, Trash2, Upload, X } from 'lucide-react';
import { useStore } from '../store/store';
import {
  CLOUD_PROVIDERS,
  ICON_CATEGORIES,
  SET_GROUPS,
  SET_LABELS,
  getIcon,
  loadIcons,
  subscribeIcons,
  type CloudProvider,
  type IconEntry,
  type IconSet,
} from '../icons/registry';
import { IconGlyph, ElementView } from '../render/ElementView';
import { insertElementsAt, insertIcon } from '../lib/insert';
import { getCommonBounds } from '../lib/geometry';
import type { XElement } from '../types';
import { SHAPE_GROUPS, buildShape } from '../templates/library';
import { saveLibrary } from '../store/boards';
import { download, pickFile } from '../lib/export';
import { useT, type TKey } from '../i18n';
import { LoadingRegion, Skeleton, SkeletonGrid } from './Skeleton';

type Group = 'all' | 'general' | 'brands' | CloudProvider;
// vendor names stay as they are; the rest are translated at render
const GROUPS: { v: Group; labelKey?: TKey; label?: string }[] = [
  { v: 'all', labelKey: 'library.groupAll' },
  { v: 'general', labelKey: 'library.groupGeneral' },
  { v: 'brands', labelKey: 'library.groupBrands' },
  { v: 'aws', label: 'AWS' },
  { v: 'azure', label: 'Azure' },
  { v: 'gcp', label: 'GCP' },
];
const SET_ORDER: IconSet[] = ['lucide', 'si', 'logos', 'tabler', 'aws', 'azure', 'gcp', 'devicon', 'mdi', 'carbon'];
const PAGE = 240;

/** Icon category headings (from the registry) that are words rather than vendor names. */
const CATEGORY_KEYS: Record<string, TKey> = {
  Architecture: 'library.catArchitecture',
  Tech: 'library.catTech',
  'AI & agents': 'library.catAI',
  'AI models & tooling': 'library.catAIModels',
  'People & collaboration': 'library.catPeople',
  'Data & analytics': 'library.catData',
  'Devices & infrastructure': 'library.catDevices',
  'Enterprise & IBM Carbon': 'library.catEnterprise',
  'Logos (full colour)': 'library.catLogos',
};
/** Icon source names that are descriptions rather than product names. */
const SOURCE_KEYS: Partial<Record<IconSet, TKey>> = { logos: 'library.sourceLogos' };

function setsFor(group: Group, source: IconSet | 'any'): IconSet[] | null {
  if (source !== 'any') return [source];
  if (group === 'all') return null;
  if (group === 'general' || group === 'brands') return SET_GROUPS[group];
  return [group];
}

function IconButton({ entry, loading }: { entry: Pick<IconEntry, 'id' | 'name'>; loading?: boolean }) {
  const icon = getIcon(entry.id);
  // its set hasn't arrived yet: hold its place so the grid doesn't reflow when it does
  if (!icon) return loading ? <Skeleton className="icon-cell" radius={8} /> : null;
  return (
    <button
      className="icon-cell"
      title={`${entry.name} (${entry.id})`}
      draggable
      onDragStart={(e) => e.dataTransfer.setData('application/x-xdraw-icon', entry.id)}
      onClick={() => insertIcon(entry.id)}
    >
      <svg width="26" height="26" viewBox="0 0 26 26">
        <IconGlyph icon={icon} x={1} y={1} size={24} color="currentColor" useBrand={!!icon.brandColor} />
      </svg>
    </button>
  );
}

function LibraryPreview({ elements }: { elements: XElement[] }) {
  const b = getCommonBounds(elements);
  if (!b) return null;
  const pad = Math.max(8, Math.max(b.maxX - b.minX, b.maxY - b.minY) * 0.04);
  return (
    <svg viewBox={`${b.minX - pad} ${b.minY - pad} ${b.maxX - b.minX + pad * 2} ${b.maxY - b.minY + pad * 2}`} width="100%" height="72" aria-hidden="true">
      {elements.map((el) => (
        <ElementView key={el.id} el={el} still />
      ))}
    </svg>
  );
}

/** Built-in shapes (process pieces, device frames, UI widgets), drawn in the current look. */
function ShapesTab() {
  const t = useT();
  const style = useStore((s) => s.style);
  const [query, setQuery] = useState('');
  const [built, setBuilt] = useState<Map<string, XElement[]> | null>(null);
  useEffect(() => {
    // device frames and widgets use icons (status bars, tab bars…)
    let cancelled = false;
    loadIcons().then(() => {
      if (!cancelled) setBuilt(new Map(SHAPE_GROUPS.flatMap((g) => g.items).map((i) => [i.id, buildShape(i, style)])));
    });
    return () => {
      cancelled = true;
    };
  }, [style]);
  const q = query.toLowerCase().trim();
  const groups = SHAPE_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((i) => !q || q.split(/\s+/).every((w) => `${t(i.nameKey)} ${i.tags ?? ''} ${t(g.labelKey)} ${i.id}`.toLowerCase().includes(w))),
  })).filter((g) => g.items.length);
  return (
    <>
      <div className="search">
        <Search size={14} />
        <input autoFocus aria-label={t('library.searchShapes')} placeholder={t('library.searchShapes')} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
      </div>
      <LoadingRegion className="panel-scroll shapes-tab" busy={!built} label={t('loading.icons')}>
        {groups.map((g) => (
          <section key={g.id} aria-label={t(g.labelKey)}>
            <h4>{t(g.labelKey)}</h4>
            <div className="lib-grid">
              {g.items.map((item) => {
                const els = built?.get(item.id);
                return els ? (
                  <button
                    key={item.id}
                    className="lib-item"
                    data-shape={item.id}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData('application/x-xdraw-shape', item.id)}
                    onClick={() => insertElementsAt(els)}
                    title={t('library.clickToInsert')}
                  >
                    <LibraryPreview elements={els} />
                    <div className="lib-meta">
                      <span>{t(item.nameKey)}</span>
                    </div>
                  </button>
                ) : (
                  <Skeleton key={item.id} className="lib-item" radius={8} />
                );
              })}
            </div>
          </section>
        ))}
        {!groups.length && <p className="hint">{t('library.noShapes', { query })}</p>}
        <p className="hint">{t('library.shapesHint')}</p>
      </LoadingRegion>
    </>
  );
}

export function LibraryPanel() {
  const t = useT();
  const set = useStore((s) => s.set);
  const library = useStore((s) => s.library);
  const [tab, setTab] = useState<'icons' | 'shapes' | 'library'>('icons');
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<Group>('all');
  const [source, setSource] = useState<IconSet | 'any'>('any');
  const [entries, setEntries] = useState<IconEntry[]>([]);
  const [done, setDone] = useState(false);
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => {
    const off = subscribeIcons(setEntries);
    loadIcons().then((all) => {
      setEntries(all);
      setDone(true);
    });
    return () => {
      off();
    };
  }, []);

  // back to the first page whenever the filters change
  const filterKey = `${query}|${group}|${source}`;
  const [pagedFor, setPagedFor] = useState(filterKey);
  if (pagedFor !== filterKey) {
    setPagedFor(filterKey);
    setLimit(PAGE);
  }

  const results = useMemo(() => {
    const q = query.toLowerCase().trim();
    const sets = setsFor(group, source);
    const inSets = (e: IconEntry) => !sets || sets.includes(e.set);
    // browsing a single source or a cloud provider with no query lists its whole catalogue
    if (!q) return source !== 'any' || CLOUD_PROVIDERS.includes(group as CloudProvider) ? entries.filter(inSets) : null;
    const terms = q.split(/\s+/);
    const dashed = q.replace(/\s+/g, '-');
    const score = (e: IconEntry) => {
      const name = e.name.toLowerCase();
      if (name === q || name === dashed) return 0;
      if (name.startsWith(q) || name.startsWith(dashed)) return 1;
      if (e.search.startsWith(q)) return 2;
      return 3;
    };
    return entries
      .filter((e) => inSets(e) && terms.every((term) => e.search.includes(term)))
      .map((e) => ({ e, s: score(e), o: SET_ORDER.indexOf(e.set) }))
      .sort((a, b) => a.s - b.s || a.o - b.o || a.e.name.length - b.e.name.length)
      .map((x) => x.e);
  }, [entries, query, group, source]);

  const sets = setsFor(group, 'any');
  const sourceOptions = group === 'general' || group === 'brands' ? SET_GROUPS[group] : null;
  const counts = useMemo(() => {
    const c: Partial<Record<IconSet, number>> = {};
    entries.forEach((e) => (c[e.set] = (c[e.set] ?? 0) + 1));
    return c;
  }, [entries]);

  return (
    <aside className="side-panel island library-panel">
      <PanelResizer />
      <header>
        <div className="tabs">
          <button className={tab === 'icons' ? 'active' : ''} onClick={() => setTab('icons')}>
            {t('library.icons')}
          </button>
          <button className={tab === 'shapes' ? 'active' : ''} onClick={() => setTab('shapes')}>
            {t('library.shapes')}
          </button>
          <button className={tab === 'library' ? 'active' : ''} onClick={() => setTab('library')}>
            {library.length ? t('library.myLibraryCount', { count: library.length }) : t('library.myLibrary')}
          </button>
        </div>
        <div className="spacer" />
        <button className="icon-btn ghost" onClick={() => set({ panel: null })} title={t('common.close')}>
          <X size={16} />
        </button>
      </header>

      {tab === 'icons' && (
        <>
          <div className="search">
            <Search size={14} />
            <input
              autoFocus
              placeholder={entries.length ? t('library.searchIcons', { n: entries.length.toLocaleString() }) : t('loading.searchIcons')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.stopPropagation()}
            />
          </div>
          <div className="seg small">
            {GROUPS.map((g) => (
              <button
                key={g.v}
                className={group === g.v ? 'active' : ''}
                onClick={() => {
                  setGroup(g.v);
                  setSource('any');
                }}
              >
                {g.labelKey ? t(g.labelKey) : g.label}
              </button>
            ))}
          </div>
          {sourceOptions && (
            <div className="source-chips">
              <button className={source === 'any' ? 'active' : ''} onClick={() => setSource('any')}>
                {t('library.allSources')}
              </button>
              {sourceOptions.map((src) => (
                <button key={src} className={source === src ? 'active' : ''} onClick={() => setSource(src)}>
                  {SOURCE_KEYS[src] ? t(SOURCE_KEYS[src]) : SET_LABELS[src]} <span>{counts[src]?.toLocaleString() ?? <Skeleton className="inline" />}</span>
                </button>
              ))}
            </div>
          )}
          {/* while the sets load it holds only placeholders, so the region itself takes focus and can be scrolled from the keyboard */}
          <LoadingRegion className="panel-scroll" busy={!done} label={t('loading.icons')} tabIndex={done ? undefined : 0}>
            {results && (
              <>
                {query && <p className="hint result-count">{t(done ? 'library.resultCount' : 'library.resultCountLoading', { count: results.length, n: results.length.toLocaleString() })}</p>}
                <div className="icon-grid">
                  {results.slice(0, limit).map((e) => (
                    <IconButton key={e.id} entry={e} />
                  ))}
                </div>
                {results.length > limit && (
                  <button className="pill show-more" onClick={() => setLimit(limit + PAGE * 2)}>
                    {t('library.showMore', { n: (results.length - limit).toLocaleString() })}
                  </button>
                )}
                {!results.length && (done ? <p className="hint">{t('library.noMatch', { query })}</p> : <SkeletonGrid className="icon-grid" cellClassName="icon-cell" radius={8} count={24} />)}
              </>
            )}
            {!results &&
              ICON_CATEGORIES.filter((c) => !sets || sets.includes(c.set)).map((c) => (
                <div key={c.name}>
                  <h4>{CATEGORY_KEYS[c.name] ? t(CATEGORY_KEYS[c.name]) : c.name}</h4>
                  <div className="icon-grid">
                    {c.ids.map((id) => (
                      <IconButton key={id} entry={{ id, name: id.split(':')[1] }} loading={!done} />
                    ))}
                  </div>
                </div>
              ))}
            {!results && (group === 'general' || group === 'brands' || group === 'all') && (
              <p className="hint">{t('library.browseHint')}</p>
            )}
            <p className="hint">
              {t('library.sourcesHint')}
            </p>
          </LoadingRegion>
        </>
      )}

      {tab === 'shapes' && <ShapesTab />}

      {tab === 'library' && (
        <div className="panel-scroll">
          <div className="row">
            <button
              className="pill"
              onClick={() => download(new Blob([JSON.stringify({ type: 'slate-library', items: library })], { type: 'application/json' }), 'library.xdrawlib')}
              disabled={!library.length}
            >
              <Download size={14} /> {t('common.export')}
            </button>
            <button
              className="pill"
              onClick={async () => {
                const f = await pickFile('.xdrawlib,.json');
                if (!f) return;
                try {
                  const data = JSON.parse(await f.text());
                  if (Array.isArray(data.items)) saveLibrary([...data.items, ...library]);
                } catch {
                  useStore.getState().toast(t('library.invalidFile'), 'error');
                }
              }}
            >
              <Upload size={14} /> {t('common.import')}
            </button>
          </div>
          {!library.length && <p className="hint">{t('library.emptyHint')}</p>}
          <div className="lib-grid">
            {library.map((item) => (
              <div key={item.id} className="lib-item" draggable onDragStart={(e) => e.dataTransfer.setData('application/x-xdraw-library', item.id)} onClick={() => insertElementsAt(item.elements)} title={t('library.clickToInsert')}>
                <LibraryPreview elements={item.elements} />
                <div className="lib-meta">
                  <span>{item.name}</span>
                  <button
                    className="icon-btn ghost"
                    onClick={(e) => {
                      e.stopPropagation();
                      saveLibrary(library.filter((l) => l.id !== item.id));
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}

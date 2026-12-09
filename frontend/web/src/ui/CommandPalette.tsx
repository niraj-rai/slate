import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Command, Search } from 'lucide-react';
import { useStore } from '../store/store';
import { ACTIONS, isEnabled, loadRecent, pushRecent, type Action } from '../actions/registry';
import { rankItems } from '../lib/fuzzy';
import { useLanguage, useT, type TKey } from '../i18n';
import { useEscape } from './useEscape';
import { Kbd } from './Tooltip';

interface Row {
  action: Action;
  indices: number[];
  enabled: boolean;
  recent: boolean;
}

/** Label with the fuzzy-matched letters marked. */
function Highlighted({ text, indices }: { text: string; indices: number[] }) {
  if (!indices.length) return <>{text}</>;
  const hit = new Set(indices);
  const parts: React.ReactNode[] = [];
  let i = 0;
  while (i < text.length) {
    const on = hit.has(i);
    let j = i;
    while (j < text.length && hit.has(j) === on) j++;
    parts.push(on ? <mark key={i}>{text.slice(i, j)}</mark> : text.slice(i, j));
    i = j;
  }
  return <>{parts}</>;
}

/** ⌘⇧P / ⌘/: fuzzy search over every action in the registry. */
export function CommandPalette() {
  const open = useStore((s) => s.paletteOpen);
  return open ? <PaletteDialog /> : null;
}

function PaletteDialog() {
  const t = useT();
  // labels are translated, so matching re-runs in a new language
  const lang = useLanguage();
  const set = useStore((s) => s.set);
  // re-rank when what is selected (and so what is available) changes
  const selectedCount = useStore((s) => s.selectedIds.length);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [recent] = useState(loadRecent);
  const listRef = useRef<HTMLUListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const close = () => set({ paletteOpen: false });
  useEscape(close);

  const rows = useMemo<Row[]>(() => {
    const s = useStore.getState();
    const all = rankItems(ACTIONS, query, recent).map(({ item: action, indices }) => ({
      action,
      indices,
      enabled: isEnabled(action, s),
      recent: !query.trim() && recent.includes(action.id),
    }));
    // actions that can't run right now sink below the ones that can
    return [...all.filter((r) => r.enabled), ...all.filter((r) => !r.enabled)];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, recent, selectedCount, lang]);

  const enabledCount = rows.filter((r) => r.enabled).length;
  const current = Math.min(active, Math.max(0, enabledCount - 1));

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [current, rows]);
  useEffect(() => inputRef.current?.focus(), []);

  const run = (row: Row | undefined) => {
    if (!row?.enabled) return;
    pushRecent(row.action.id);
    close();
    // after the palette has gone, so dialogs the action opens get the focus
    requestAnimationFrame(() => row.action.run());
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    e.stopPropagation(); // keep canvas shortcuts out of the search box
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!enabledCount) return;
      const d = e.key === 'ArrowDown' ? 1 : -1;
      setActive((current + d + enabledCount) % enabledCount);
    } else if (e.key === 'PageDown' || e.key === 'PageUp') {
      e.preventDefault();
      setActive(Math.max(0, Math.min(enabledCount - 1, current + (e.key === 'PageDown' ? 8 : -8))));
    } else if (e.key === 'Home' && e.ctrlKey) {
      setActive(0);
    } else if (e.key === 'End' && e.ctrlKey) {
      setActive(Math.max(0, enabledCount - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run(rows[current]);
    } else if ((e.metaKey || e.ctrlKey) && (e.key.toLowerCase() === 'p' || e.key === '/')) {
      e.preventDefault();
      close();
    }
  };

  const optionId = (i: number) => `${listId}-opt-${i}`;
  const showRecentHeader = rows.some((r) => r.recent);

  return (
    <div className="palette-backdrop" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="palette island" role="dialog" aria-modal="true" aria-label={t('palette.label')}>
        <div className="palette-input">
          <Search size={16} aria-hidden />
          <input
            ref={inputRef}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={rows.length && rows[current]?.enabled ? optionId(current) : undefined}
            aria-label={t('palette.label')}
            placeholder={t('palette.placeholder')}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            spellCheck={false}
            autoComplete="off"
          />
          <kbd className="kbd-chip esc-hint" aria-hidden>
            Esc
          </kbd>
        </div>
        <ul className="palette-list" role="listbox" id={listId} ref={listRef} aria-label={t('palette.label')}>
          {rows.map((row, i) => {
            const { action } = row;
            const Icon = action.icon;
            const header = !showRecentHeader ? null : i === 0 && row.recent ? t('palette.recent') : rows[i - 1]?.recent && !row.recent ? t('palette.all') : null;
            return (
              <li key={action.id} role="presentation">
                {header && (
                  <div className="palette-section" aria-hidden>
                    {header}
                  </div>
                )}
                <div
                  id={optionId(i)}
                  role="option"
                  aria-selected={row.enabled && i === current}
                  aria-disabled={!row.enabled}
                  className={`palette-row ${row.enabled && i === current ? 'active' : ''} ${row.enabled ? '' : 'disabled'}`}
                  title={row.enabled ? undefined : action.needsSelection ? t('palette.needsSelection') : undefined}
                  onPointerMove={() => row.enabled && i !== current && setActive(i)}
                  onClick={() => run(row)}
                >
                  <Icon size={16} className="palette-icon" aria-hidden />
                  <span className="palette-label">
                    <Highlighted text={action.label} indices={row.indices} />
                  </span>
                  <span className="palette-group">{t(`group.${action.group}` as TKey)}</span>
                  {action.keys && <Kbd keys={action.keys} />}
                </div>
              </li>
            );
          })}
          {!rows.length && <li className="palette-empty">{t('palette.empty')}</li>}
        </ul>
        <footer className="palette-footer" aria-hidden>
          <Command size={12} /> {t('palette.hint')}
        </footer>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useRef } from 'react';
import { Link2, ListTree, Trash2, X } from 'lucide-react';
import { PanelResizer } from './PanelResizer';
import { useStore } from '../store/store';
import { describe, kindName, labelOf, readingOrder, revealElement } from '../a11y/canvasA11y';
import { announce } from '../a11y/announce';
import { canQuickConnect, connect } from '../lib/quick';
import { isLinear } from '../lib/element';
import { useT } from '../i18n';

/**
 * Every element on the board as a list, in reading order: the non-visual alternative to the canvas
 * (WCAG 1.1.1, 2.1.1, 2.5.7). Pick an element to select it on the canvas; Ctrl/⌘ or Shift adds to
 * the selection. Two selected shapes can be connected with an arrow from here.
 */
export function ElementsPanel() {
  const elements = useStore((s) => s.elements);
  const selectedIds = useStore((s) => s.selectedIds);
  const set = useStore((s) => s.set);
  const order = useMemo(() => readingOrder(elements), [elements]);
  const listRef = useRef<HTMLUListElement>(null);
  const t = useT();

  // keep the selected row in view when the selection changes on the canvas
  useEffect(() => {
    listRef.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [selectedIds]);

  const pick = (id: string, add: boolean) => {
    const s = useStore.getState();
    const ids = add ? (s.selectedIds.includes(id) ? s.selectedIds.filter((x) => x !== id) : [...s.selectedIds, id]) : [id];
    s.set({ selectedIds: ids, tool: 'selection' });
    const el = s.elements.find((e) => e.id === id);
    if (el) revealElement(el);
  };

  const selected = elements.filter((e) => selectedIds.includes(e.id));
  const pair = selected.length === 2 && selected.every((e) => canQuickConnect(e)) ? selected : null;

  const onConnect = () => {
    if (!pair) return;
    connect(pair[0].id, pair[1].id);
    announce(t('a11y.connected', { from: kindName(pair[0]), to: kindName(pair[1]) }));
  };

  const onDelete = () => {
    const s = useStore.getState();
    const ids = s.selectedIds.filter((id) => !s.elements.find((e) => e.id === id)?.locked);
    if (!ids.length) return;
    s.deleteElements(ids);
    announce(t('a11y.deleted', { count: ids.length }));
  };

  // Up/Down/Home/End move between rows; Delete removes the selection. Other plain keys stay in the
  // list so the canvas shortcuts (Enter to edit, arrows to move) don't also fire.
  const onListKey = (e: React.KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.key === 'Escape' || e.key === 'Tab') return;
    e.stopPropagation();
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      return onDelete();
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
    const rows = [...(listRef.current?.querySelectorAll<HTMLButtonElement>('button.element-row') ?? [])];
    const i = rows.indexOf(document.activeElement as HTMLButtonElement);
    const j = e.key === 'Home' ? 0 : e.key === 'End' ? rows.length - 1 : i + (e.key === 'ArrowDown' ? 1 : -1);
    if (rows[j]) {
      e.preventDefault();
      rows[j].focus();
    }
  };

  return (
    <aside className="side-panel island elements-panel" aria-labelledby="elements-title">
      <PanelResizer />
      <header>
        <ListTree size={16} aria-hidden />
        <h2 id="elements-title" className="panel-title">
          {t('a11y.elementsList')}
        </h2>
        <span className="muted">({elements.length})</span>
        <div className="spacer" />
        <button className="icon-btn ghost" onClick={() => set({ panel: null })} title={t('common.close')} aria-label={t('common.close')}>
          <X size={16} />
        </button>
      </header>
      <div className="row elements-actions">
        <button className="pill small" disabled={!pair} onClick={onConnect} title={t('a11y.connectSelectedTip')}>
          <Link2 size={13} aria-hidden /> {t('a11y.connectSelected')}
        </button>
        <button className="pill small" disabled={!selectedIds.length} onClick={onDelete}>
          <Trash2 size={13} aria-hidden /> {t('a11y.deleteSelected')}
        </button>
      </div>
      <div className="panel-scroll">
        {!order.length && <p className="hint">{t('a11y.elementsEmpty')}</p>}
        <ul className="element-list" ref={listRef} onKeyDown={onListKey} aria-label={t('a11y.elementsOnBoard')}>
          {order.map((el) => {
            const on = selectedIds.includes(el.id);
            return (
              <li key={el.id}>
                <button
                  className={`element-row ${on ? 'active' : ''}`}
                  aria-pressed={on}
                  aria-label={describe(el, elements)}
                  onClick={(e) => pick(el.id, e.shiftKey || e.metaKey || e.ctrlKey)}
                  onDoubleClick={() => set({ selectedIds: [el.id], editingId: isLinear(el) ? null : el.id })}
                >
                  <span className="element-kind">{kindName(el)}</span>
                  <span className="element-label">{labelOf(el) || '—'}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="hint">{t('a11y.elementsHint')}</p>
    </aside>
  );
}

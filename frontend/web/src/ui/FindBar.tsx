import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, MousePointerClick, Search, X } from 'lucide-react';
import { useStore } from '../store/store';
import { findMatches, type FindMatch } from '../lib/find';
import { getElementBounds, type Bounds } from '../lib/geometry';
import { animateViewport, viewportFor } from '../lib/viewport';
import type { Viewport } from '../types';
import { useT } from '../i18n';
import { useEscape } from './useEscape';

/** The visible part of the board, in board coordinates. */
function viewBounds(v: Viewport): Bounds {
  return { minX: -v.x / v.zoom, minY: -v.y / v.zoom, maxX: (window.innerWidth - v.x) / v.zoom, maxY: (window.innerHeight - v.y) / v.zoom };
}

// the last search comes back when the bar is reopened, like a browser's find
let lastQuery = '';

/** ⌘F: find text anywhere on the board. */
export function FindBar() {
  const open = useStore((s) => s.findOpen);
  return open ? <FindBox /> : null;
}

function FindBox() {
  const t = useT();
  const elements = useStore((s) => s.elements);
  const set = useStore((s) => s.set);
  const [query, setQuery] = useState(lastQuery);
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const close = () => set({ findOpen: false });
  useEscape(close);

  // ranked against the view at the time of typing, so moving between matches doesn't reorder them
  const matches = useMemo(() => findMatches(elements, query, { view: viewBounds(useStore.getState().viewport) }), [elements, query]);
  const current: FindMatch | undefined = matches[Math.min(index, matches.length - 1)];

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  // pan and zoom to the current match (after a short pause while typing)
  const currentId = current?.id;
  useEffect(() => {
    if (!currentId) return;
    const timer = setTimeout(() => {
      const el = useStore.getState().elements.find((e) => e.id === currentId);
      if (!el) return;
      // keep clear of an open side panel on wide screens
      const panel = document.querySelector('.side-panel')?.getBoundingClientRect();
      const w = panel && panel.left > window.innerWidth / 2 ? panel.left : window.innerWidth;
      void animateViewport(viewportFor(getElementBounds(el), useStore.getState().viewport, w), 300);
    }, 120);
    return () => clearTimeout(timer);
  }, [currentId, index]);

  const step = (d: number) => matches.length && setIndex((i) => (Math.min(i, matches.length - 1) + d + matches.length) % matches.length);

  const confirm = () => {
    if (!current) return;
    const s = useStore.getState();
    s.set({ tool: 'selection', editingId: null });
    s.select([current.id]);
    close();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation(); // typing here never reaches the canvas shortcuts
    const mod = e.metaKey || e.ctrlKey;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (mod) confirm();
      else step(e.shiftKey ? -1 : 1);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      step(e.key === 'ArrowDown' ? 1 : -1);
    } else if (mod && e.key.toLowerCase() === 'f') {
      // ⌘F again selects the query instead of opening the browser's find
      e.preventDefault();
      inputRef.current?.select();
    }
  };

  const count = matches.length ? t('find.count', { n: Math.min(index, matches.length - 1) + 1, m: matches.length }) : query.trim() ? t('find.none') : '';

  return (
    <>
      <FindHighlights matches={matches} currentId={currentId} />
      <div className="find-bar island" role="search" aria-label={t('find.label')}>
        <Search size={15} className="find-icon" aria-hidden />
        <input
          ref={inputRef}
          type="search"
          aria-label={t('find.label')}
          placeholder={t('find.placeholder')}
          value={query}
          onChange={(e) => {
            lastQuery = e.target.value;
            setQuery(e.target.value);
            setIndex(0);
          }}
          onKeyDown={onKeyDown}
          spellCheck={false}
          autoComplete="off"
          enterKeyHint="search"
        />
        <span className={`find-count ${query.trim() && !matches.length ? 'none' : ''}`} aria-live="polite">
          {count}
        </span>
        <button className="icon-btn ghost" disabled={matches.length < 2} onClick={() => step(-1)} title={t('find.previous')} aria-label={t('find.previous')}>
          <ChevronUp size={16} />
        </button>
        <button className="icon-btn ghost" disabled={matches.length < 2} onClick={() => step(1)} title={t('find.next')} aria-label={t('find.next')}>
          <ChevronDown size={16} />
        </button>
        <button className="icon-btn ghost" disabled={!current} onClick={confirm} title={t('find.select')} aria-label={t('find.select')}>
          <MousePointerClick size={16} />
        </button>
        <button className="icon-btn ghost" onClick={close} title={t('find.close')} aria-label={t('find.close')}>
          <X size={16} />
        </button>
      </div>
    </>
  );
}

const MAX_HIGHLIGHTS = 200;

/** Outlines every match on screen and rings the current one. */
function FindHighlights({ matches, currentId }: { matches: FindMatch[]; currentId?: string }) {
  const viewport = useStore((s) => s.viewport);
  const elements = useStore((s) => s.elements);
  const byId = useMemo(() => new Map(elements.map((e) => [e.id, e])), [elements]);
  const pad = 4;
  return (
    <div className="find-highlights" aria-hidden>
      {matches.slice(0, MAX_HIGHLIGHTS).map((m) => {
        const el = byId.get(m.id);
        if (!el) return null;
        const b = getElementBounds(el);
        const left = b.minX * viewport.zoom + viewport.x - pad;
        const top = b.minY * viewport.zoom + viewport.y - pad;
        const width = (b.maxX - b.minX) * viewport.zoom + pad * 2;
        const height = (b.maxY - b.minY) * viewport.zoom + pad * 2;
        if (left > window.innerWidth || top > window.innerHeight || left + width < 0 || top + height < 0) return null;
        return <div key={m.id} className={`find-hit ${m.id === currentId ? 'current' : ''}`} data-id={m.id} style={{ left, top, width, height }} />;
      })}
    </div>
  );
}

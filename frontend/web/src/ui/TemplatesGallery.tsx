import { useEffect, useMemo, useRef, useState } from 'react';
import { Code2, LayoutTemplate, Plus, Search, SquarePlus } from 'lucide-react';
import { CloseButton } from './Dialogs';
import { useStore } from '../store/store';
import { CATEGORIES, TEMPLATES, categoryLabel, type Template, type TemplateCategory } from '../templates/templates';
import { ElementView } from '../render/ElementView';
import { getCommonBounds } from '../lib/geometry';
import { insertElementsAt } from '../lib/insert';
import { applyCode } from '../dsl/apply';
import { createBoard } from '../store/boards';
import { zoomToFit } from '../lib/viewport';
import type { StyleDefaults, XElement } from '../types';
import { insertTemplate, templateElements } from '../templates/insert';
import { useLanguage, useT } from '../i18n';
import { LoadingRegion, Skeleton } from './Skeleton';
import { useLoading } from './skeleton/useLoading';


export function Preview({ tpl, style }: { tpl: Template; style: StyleDefaults }) {
  const [els, setEls] = useState<XElement[] | null>(null);
  // generating (in view, not done yet): keeps the gallery `aria-busy` until it's done
  const [started, setStarted] = useState(false);
  useLoading(started && !els);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // generate only when the card scrolls into view
    const node = ref.current;
    if (!node) return;
    let cancelled = false;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        io.disconnect();
        setStarted(true);
        templateElements(tpl, style).then((r) => !cancelled && setEls(r));
      }
    });
    io.observe(node);
    return () => {
      cancelled = true;
      io.disconnect();
    };
  }, [tpl, style]);
  const b = els && getCommonBounds(els);
  const pad = b ? Math.max(b.maxX - b.minX, b.maxY - b.minY) * 0.04 : 0;
  const ordered = els ? [...els.filter((e) => e.type === 'frame'), ...els.filter((e) => e.type !== 'frame')] : [];
  return (
    <div className="tpl-preview" ref={ref}>
      {b ? (
        <svg viewBox={`${b.minX - pad} ${b.minY - pad - 20} ${b.maxX - b.minX + pad * 2} ${b.maxY - b.minY + pad * 2 + 20}`} preserveAspectRatio="xMidYMid meet">
          {ordered.map((el) => (
            <ElementView key={el.id} el={el} />
          ))}
        </svg>
      ) : (
        // two boxes and a connector, in the preview's own box
        <span className="skeleton-diagram" aria-hidden="true">
          <Skeleton />
          <Skeleton />
          <Skeleton />
        </span>
      )}
    </div>
  );
}


export function TemplatesGallery() {
  const t = useT();
  const open = useStore((s) => s.templatesOpen);
  const set = useStore((s) => s.set);
  const style = useStore((s) => s.style);
  const [category, setCategory] = useState<TemplateCategory | 'All'>('All');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const lang = useLanguage();

  const list = useMemo(() => {
    const q = query.toLowerCase().trim();
    return TEMPLATES.filter(
      (tpl) =>
        (category === 'All' || tpl.category === category) &&
        (!q || `${tpl.name} ${tpl.description} ${categoryLabel(tpl.category)} ${tpl.category} ${tpl.tags ?? ''}`.toLowerCase().includes(q)),
    );
    // names are translated, so the search re-runs in a new language
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [category, query, lang]);

  if (!open) return null;
  const close = () => set({ templatesOpen: false });
  const sketch = style.roughness > 0;

  const insertHere = async (tpl: Template) => {
    setBusy(tpl.id);
    try {
      close();
      await insertTemplate(tpl);
    } finally {
      setBusy(null);
    }
  };

  const newBoard = async (tpl: Template) => {
    setBusy(tpl.id);
    try {
      close();
      if (tpl.code) {
        // code templates keep their code, so the diagram stays editable in the code panel
        await createBoard(tpl.name, [], tpl.code);
        await applyCode(tpl.code, sketch, 'replace');
      } else {
        await createBoard(tpl.name, [], '');
        insertElementsAt(await templateElements(tpl, style));
        zoomToFit();
        useStore.getState().set({ selectedIds: [] });
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal island templates" onKeyDown={(e) => e.stopPropagation()}>
        <header>
          <h3>
            <LayoutTemplate size={18} /> {t('templates.title')}
          </h3>
          <div className="search tpl-search">
            <Search size={14} />
            <input autoFocus aria-label={t('templates.search')} placeholder={t('templates.search')} value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <CloseButton onClose={close} />
        </header>
        <div className="tpl-body">
          <nav className="tpl-cats">
            {(['All', ...CATEGORIES] as const).map((c) => (
              <button key={c} className={category === c ? 'active' : ''} onClick={() => setCategory(c)}>
                {c === 'All' ? t('templates.all') : categoryLabel(c)}
                <span>{c === 'All' ? TEMPLATES.length : TEMPLATES.filter((tpl) => tpl.category === c).length}</span>
              </button>
            ))}
            <p className="hint">{t('templates.followStyle', { style: sketch ? t('templates.styleSketch') : t('templates.styleClean') })}</p>
          </nav>
          <LoadingRegion className="tpl-grid" label={t('loading.templates')}>
            {list.map((tpl) => (
              <div key={tpl.id} className="tpl-card">
                <button className="tpl-main" onClick={() => insertHere(tpl)} disabled={busy === tpl.id} title={t('templates.insertHere')}>
                  <Preview tpl={tpl} style={style} />
                  <div className="tpl-info">
                    <strong>
                      {tpl.name}
                      {tpl.code && (
                        <span className="tpl-badge" title={t('templates.fromCode')}>
                          <Code2 size={11} /> {t('templates.codeBadge')}
                        </span>
                      )}
                    </strong>
                    <small>{tpl.description}</small>
                  </div>
                </button>
                <div className="tpl-actions">
                  <button className="pill small primary" disabled={busy === tpl.id} onClick={() => insertHere(tpl)}>
                    <Plus size={13} /> {t('common.insert')}
                  </button>
                  <button className="pill small" disabled={busy === tpl.id} onClick={() => newBoard(tpl)}>
                    <SquarePlus size={13} /> {t('templates.newBoard')}
                  </button>
                </div>
              </div>
            ))}
            {!list.length && <p className="hint">{t('templates.noMatch', { query })}</p>}
          </LoadingRegion>
        </div>
      </div>
    </div>
  );
}

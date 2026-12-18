import { useEffect, useId, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { IconData, LegendData, LegendItem, LegendMarker, StrokeStyle, XElement } from '../types';
import { useT } from '../i18n';
import { addItem, isShapeMarker, legendItem, MARKER_NAMES, MARKERS, moveItem, removeItem, updateItem, usableLegend } from '../lib/legend';
import { changeLegend, regenerateLegend } from '../lib/legendActions';
import { LegendMarkerGlyph } from '../render/ElementView';
import { useActiveTheme } from '../themes/apply';
import { announce } from '../a11y/announce';
import { LEGEND_EDIT_EVENT } from './legendEditorControl';
import { getIcon, loadIcons } from '../icons/registry';
import { useStore } from '../store/store';

const SIZES = [12, 14, 16, 20, 24, 28, 32];
const ICONS = ['star', 'circle-check', 'circle-x', 'triangle-alert', 'info', 'user', 'server', 'database', 'cloud', 'lock', 'flag', 'zap'];

/** A preview of an item's indicator, the size it has in the editor. */
function MarkerPreview({ item }: { item: LegendItem }) {
  const w = item.marker === 'line' ? 34 : 18;
  // drawn in the board's colours, so in dark mode it is turned like the board is
  const dark = useStore((s) => s.theme === 'dark');
  return (
    <svg className={`lg-preview ${dark ? 'dark' : ''}`} width={w + 2} height={20} viewBox={`-1 -1 ${w + 2} 20`} aria-hidden="true">
      <LegendMarkerGlyph item={item} x={0} y={1} w={w} h={16} ink="#1e1e1e" />
    </svg>
  );
}

/** A row of colour buttons for one of an item's colours. */
function ColorRow({ label, colors, value, onPick }: { label: string; colors: string[]; value: string | undefined; onPick: (c: string) => void }) {
  const id = useId();
  return (
    <div className="lg-colors">
      <span id={id} className="lg-sub">
        {label}
      </span>
      <div role="group" aria-labelledby={id} className="lg-swatches">
        {colors.map((c) => (
          <button
            key={c}
            type="button"
            className={`lg-swatch ${value?.toLowerCase() === c.toLowerCase() ? 'active' : ''}`}
            style={{ background: c === 'transparent' ? undefined : c }}
            data-transparent={c === 'transparent' || undefined}
            aria-label={c}
            title={c}
            aria-pressed={value?.toLowerCase() === c.toLowerCase()}
            onClick={() => onPick(c)}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * The legend editor, at the top of the style panel while one legend is selected: title, layout,
 * detail and background, then each item's indicator, colours, name and description, which can be
 * added, removed and reordered (buttons, or Alt+↑/↓ in an item), and "Generate from diagram".
 */
export function LegendEditor({ el }: { el: XElement }) {
  const t = useT();
  const theme = useActiveTheme();
  const d = usableLegend(el.legend);
  const listRef = useRef<HTMLOListElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  // typing in a field is one step of undo history: recorded at its first change, until it loses focus
  const typing = useRef(false);
  const [icons, setIcons] = useState<IconData[]>([]);
  const uid = useId();

  const change = (fn: (x: LegendData) => LegendData, record = true) => changeLegend(el.id, fn, record);
  const typed = (fn: (x: LegendData) => LegendData) => {
    change(fn, !typing.current);
    typing.current = true;
  };
  const fieldProps = { onFocus: () => (typing.current = false), onBlur: () => (typing.current = false) };

  const focusItem = (id: string | undefined, part: 'name' | 'up' | 'down' = 'name') =>
    requestAnimationFrame(() => {
      const li = id ? listRef.current?.querySelector<HTMLElement>(`[data-item="${id}"]`) : null;
      const target = li?.querySelector<HTMLElement>(`[data-part="${part}"]:not(:disabled)`) ?? li?.querySelector<HTMLElement>('[data-part="name"]');
      (target ?? addRef.current)?.focus();
    });

  // "Edit legend", a double-click on the board or Enter: focus an item's name
  useEffect(() => {
    const on = (e: Event) => {
      const want = (e as CustomEvent<{ itemId?: string }>).detail?.itemId;
      const first = usableLegend(useStore.getState().elements.find((x) => x.id === el.id)?.legend).items[0]?.id;
      focusItem(want ?? first);
    };
    window.addEventListener(LEGEND_EDIT_EVENT, on);
    return () => window.removeEventListener(LEGEND_EDIT_EVENT, on);
  }, [el.id]);

  const hasIcon = d.items.some((i) => i.marker === 'icon');
  useEffect(() => {
    if (!hasIcon) return;
    let live = true;
    void loadIcons().then(() => live && setIcons(ICONS.map((n) => getIcon(`lucide:${n}`)).filter((x): x is IconData => !!x)));
    return () => {
      live = false;
    };
  }, [hasIcon]);

  const move = (item: LegendItem, by: -1 | 1) => {
    const i = d.items.findIndex((x) => x.id === item.id);
    if (i + by < 0 || i + by >= d.items.length) return;
    change((x) => moveItem(x, item.id, by));
    announce(t('legend.moved', { name: item.name, n: i + by + 1 }));
    // the button pressed stays focused, unless the item reached the end it was moving to
    focusItem(item.id, by < 0 ? (i + by > 0 ? 'up' : 'down') : i + by < d.items.length - 1 ? 'down' : 'up');
  };
  const remove = (item: LegendItem) => {
    const i = d.items.findIndex((x) => x.id === item.id);
    change((x) => removeItem(x, item.id));
    announce(t('legend.removed', { name: item.name }));
    focusItem(d.items[i + 1]?.id ?? d.items[i - 1]?.id);
  };
  const add = () => {
    const item = legendItem('swatch', t('legend.newItem'), { fill: theme.fill[2] ?? '#b2f2bb', stroke: theme.stroke[2] ?? '#2f9e44' });
    change((x) => addItem(x, item));
    announce(t('legend.added'));
    focusItem(item.id);
  };
  const setMarker = (item: LegendItem, marker: LegendMarker) => {
    const patch: Partial<LegendItem> = { marker };
    if (marker === 'line' && !item.dash) patch.dash = 'solid';
    if (marker === 'icon' && !item.icon) patch.icon = getIcon('lucide:star') ?? undefined;
    if ((marker === 'swatch' || marker === 'dot' || isShapeMarker(marker)) && (!item.fill || item.fill === 'transparent')) patch.fill = theme.fill[1] ?? '#a5d8ff';
    change((x) => updateItem(x, item.id, patch));
    if (marker === 'icon') void loadIcons().then(() => !patch.icon && change((x) => updateItem(x, item.id, { icon: getIcon('lucide:star') ?? undefined }), false));
  };
  // a bigger or smaller font scales the width with it, so the layout keeps its shape
  const setSize = (size: number) => {
    const s = useStore.getState();
    s.record();
    s.updateElements([el.id], { fontSize: size, width: Math.round((el.width * size) / el.fontSize) });
  };
  const onItemKey = (e: React.KeyboardEvent, item: LegendItem) => {
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      e.stopPropagation();
      move(item, e.key === 'ArrowUp' ? -1 : 1);
    }
  };
  const seg = <T extends string | boolean>(label: string, value: T, options: { v: T; label: string }[], onChange: (v: T) => void) => (
    <div className="sp-field">
      <h4 id={`${uid}-${label}`}>{label}</h4>
      <div className="seg" role="group" aria-labelledby={`${uid}-${label}`}>
        {options.map((o) => (
          <button key={String(o.v)} type="button" className={value === o.v ? 'active' : ''} aria-pressed={value === o.v} onClick={() => onChange(o.v)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <section className="sp-group open legend-editor" data-group="legend" aria-labelledby={`${uid}-h`} data-testid="legend-editor">
      <h3 className="sp-group-head" id={`${uid}-h`}>
        <span className="lg-head">{t('legend.panel')}</span>
      </h3>
      <div className="sp-body">
        <label className="lg-field">
          <span className="lg-sub">{t('legend.title')}</span>
          <input type="text" value={d.title ?? ''} placeholder={t('legend.titlePlaceholder')} maxLength={200} {...fieldProps} onChange={(e) => typed((x) => ({ ...x, title: e.target.value || undefined }))} data-testid="legend-title" />
        </label>
        <div className="sp-pair">
          {seg(t('legend.layout'), d.layout, [{ v: 'vertical', label: t('legend.vertical') }, { v: 'horizontal', label: t('legend.horizontal') }], (v) => change((x) => ({ ...x, layout: v })))}
        </div>
        <div className="sp-pair">
          {seg(t('legend.detail'), d.detail, [{ v: 'compact', label: t('legend.compact') }, { v: 'detailed', label: t('legend.detailed') }], (v) => change((x) => ({ ...x, detail: v })))}
        </div>
        <div className="sp-pair lg-pair">
          {seg(t('legend.background'), d.boxed, [{ v: true, label: t('legend.boxed') }, { v: false, label: t('legend.plain') }], (v) => change((x) => ({ ...x, boxed: v })))}
          <label className="lg-field lg-size">
            <span className="lg-sub">{t('style.fontSize')}</span>
            <select value={SIZES.includes(el.fontSize) ? el.fontSize : ''} onChange={(e) => setSize(Number(e.target.value))}>
              {!SIZES.includes(el.fontSize) && <option value="">{el.fontSize}</option>}
              {SIZES.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>

        <h4 className="lg-items-head" id={`${uid}-items`}>
          {t('legend.items')}
        </h4>
        {d.items.length === 0 && <p className="lg-empty">{t('legend.empty')}</p>}
        <ol className="lg-items" ref={listRef} aria-labelledby={`${uid}-items`}>
          {d.items.map((item, i) => {
            const named = t('legend.item', { n: i + 1, name: item.name });
            const shape = item.marker === 'swatch' || item.marker === 'dot' || isShapeMarker(item.marker);
            return (
              <li key={item.id} data-item={item.id} className="lg-item" aria-label={named} onKeyDown={(e) => onItemKey(e, item)}>
                <div className="lg-row">
                  <MarkerPreview item={item} />
                  <input type="text" className="lg-name" data-part="name" aria-label={`${t('legend.name')}, ${named}`} placeholder={t('legend.name')} maxLength={200} value={item.name} {...fieldProps} onChange={(e) => typed((x) => updateItem(x, item.id, { name: e.target.value }))} />
                  <button type="button" className="icon-btn ghost" data-part="up" title={t('legend.moveUp')} aria-label={`${t('legend.moveUp')}: ${named}`} disabled={i === 0} onClick={() => move(item, -1)}>
                    <ArrowUp size={14} />
                  </button>
                  <button type="button" className="icon-btn ghost" data-part="down" title={t('legend.moveDown')} aria-label={`${t('legend.moveDown')}: ${named}`} disabled={i === d.items.length - 1} onClick={() => move(item, 1)}>
                    <ArrowDown size={14} />
                  </button>
                  <button type="button" className="icon-btn ghost" data-part="remove" title={t('legend.remove')} aria-label={`${t('legend.remove')}: ${named}`} onClick={() => remove(item)}>
                    <Trash2 size={14} />
                  </button>
                </div>
                <input type="text" className="lg-desc" data-part="desc" aria-label={`${t('legend.desc')}, ${named}`} placeholder={t('legend.descPlaceholder')} maxLength={1000} value={item.desc ?? ''} {...fieldProps} onChange={(e) => typed((x) => updateItem(x, item.id, { desc: e.target.value || undefined }))} />
                <label className="lg-field lg-marker">
                  <span className="lg-sub">{t('legend.marker')}</span>
                  <select value={item.marker} onChange={(e) => setMarker(item, e.target.value as LegendMarker)} data-part="marker">
                    {MARKERS.map((m) => (
                      <option key={m} value={m}>
                        {t(MARKER_NAMES[m])}
                      </option>
                    ))}
                  </select>
                </label>
                {shape && <ColorRow label={t('legend.fill')} colors={item.marker === 'sticky' ? theme.sticky : item.marker === 'swatch' || item.marker === 'dot' ? [...new Set([...theme.fill.filter((c) => c !== 'transparent'), ...theme.stroke])] : theme.fill} value={item.fill} onPick={(c) => change((x) => updateItem(x, item.id, { fill: c }))} />}
                {(item.marker !== 'swatch' && item.marker !== 'dot' && item.marker !== 'sticky') && <ColorRow label={t('legend.color')} colors={theme.stroke} value={item.stroke} onPick={(c) => change((x) => updateItem(x, item.id, { stroke: c }))} />}
                {(item.marker === 'line' || isShapeMarker(item.marker)) && item.marker !== 'sticky' && (
                  <div className="lg-row lg-line">
                    <div className="seg" role="group" aria-label={`${t('legend.lineStyle')}, ${named}`}>
                      {(['solid', 'dashed', 'dotted'] as StrokeStyle[]).map((s) => (
                        <button key={s} type="button" className={(item.dash ?? 'solid') === s ? 'active' : ''} aria-label={t(`legend.${s}`)} title={t(`legend.${s}`)} aria-pressed={(item.dash ?? 'solid') === s} onClick={() => change((x) => updateItem(x, item.id, { dash: s === 'solid' ? (item.marker === 'line' ? 'solid' : undefined) : s }))}>
                          <svg width="26" height="10" aria-hidden="true">
                            <line x1="2" y1="5" x2="24" y2="5" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeDasharray={s === 'dashed' ? '6 4' : s === 'dotted' ? '0.5 4' : undefined} />
                          </svg>
                        </button>
                      ))}
                    </div>
                    {item.marker === 'line' && (
                      <button type="button" className={`lg-toggle ${item.head ? 'active' : ''}`} aria-pressed={!!item.head} onClick={() => change((x) => updateItem(x, item.id, { head: !item.head || undefined }))}>
                        {t('legend.arrowhead')}
                      </button>
                    )}
                  </div>
                )}
                {item.marker === 'icon' && icons.length > 0 && (
                  <div className="lg-icons" role="group" aria-label={`${t('legend.icon')}, ${named}`}>
                    {icons.map((ic) => (
                      <button key={ic.id} type="button" className={`lg-icon ${item.icon?.id === ic.id ? 'active' : ''}`} aria-pressed={item.icon?.id === ic.id} aria-label={ic.id.split(':')[1]} title={ic.id.split(':')[1]} onClick={() => change((x) => updateItem(x, item.id, { icon: ic }))}>
                        <svg width={16} height={16} aria-hidden="true">
                          <LegendMarkerGlyph item={{ id: '', marker: 'icon', name: '', icon: ic }} x={0} y={0} w={16} h={16} ink="currentColor" />
                        </svg>
                      </button>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        <div className="lg-actions">
          <button type="button" ref={addRef} className="lg-btn" onClick={add} data-testid="legend-add">
            <Plus size={14} aria-hidden="true" />
            {t('legend.add')}
          </button>
          <button type="button" className="lg-btn" title={t('legend.generateTip')} onClick={() => regenerateLegend(el.id)} data-testid="legend-generate">
            <Sparkles size={14} aria-hidden="true" />
            {t('legend.generate')}
          </button>
        </div>
      </div>
    </section>
  );
}

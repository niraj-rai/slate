import { useId, useRef, useState } from 'react';
import { GeometryFields } from './GeometryFields';
import { AnimationFields } from './AnimationFields';
import { FontSizeSelect, FormatToggles, ListControls, TableControls } from './TextFormatControls';
import { canHoldRich } from '../lib/richText';
import { LegendEditor } from './LegendEditor';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  ArrowDown,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUp,
  ArrowUpToLine,
  BookPlus,
  Copy,
  Group as GroupIcon,
  Lock,
  Trash2,
  Ungroup,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignVerticalJustifyCenter,
  ChevronDown,
  Link2,
  X,
} from 'lucide-react';
import { effectiveVAlign } from '../lib/element';
import { useStore } from '../store/store';
import { useMediaQuery } from './useMediaQuery';
import { usePanelClearance } from './usePanelClearance';
import { COMPACT_QUERY } from './layout';
import { useActiveTheme } from '../themes/apply';
import type { Arrowhead, StyleDefaults, XElement } from '../types';
import { NO_STROKE, canHaveNoStroke, isLinear, isShape, newId, styleInk } from '../lib/element';
import { saveLibrary } from '../store/boards';
import { canFlip } from '../actions/registry';
import { useT, type TKey } from '../i18n';
import { textColorOf } from '../lib/textFormat';
import { setTextColor } from '../lib/textActions';
import { formatSelected } from '../canvas/richFormat';

/** A setting the selected elements don't share: no option is shown as chosen. */
const MIXED: unique symbol = Symbol('mixed');
type Mixed = typeof MIXED;

/** The value every element has, or MIXED. */
function common<T>(els: XElement[], get: (e: XElement) => T, fallback: T): T | Mixed {
  if (!els.length) return fallback;
  const v = get(els[0]);
  return els.every((e) => get(e) === v) ? v : MIXED;
}

function Swatches({ colors, value, onChange, labelledBy, noneLabel }: { colors: string[]; value: string | Mixed; onChange: (c: string) => void; labelledBy?: string; noneLabel?: string }) {
  const t = useT();
  const cur = value === MIXED ? '' : value;
  const none = noneLabel ?? t('style.fillNone');
  return (
    <div className="swatches" role="group" aria-labelledby={labelledBy}>
      {colors.map((c) => (
        <button
          key={c}
          className={`swatch ${cur === c ? 'active' : ''} ${c === 'transparent' ? 'transparent' : ''}`}
          style={{ background: c === 'transparent' ? undefined : c }}
          title={c === 'transparent' ? none : c}
          aria-label={c === 'transparent' ? none : c}
          data-color={c}
          aria-pressed={cur === c}
          onClick={() => onChange(c)}
        />
      ))}
      <label className="swatch custom" title={t('style.customColor')}>
        <input type="color" aria-label={t('style.customColor')} value={cur.startsWith('#') && cur.length === 7 ? cur : '#000000'} onChange={(e) => onChange(e.target.value)} />
      </label>
    </div>
  );
}

function Seg<T extends string | number | boolean>({ options, value, onChange, labelledBy, disabled }: { options: { v: T; label: React.ReactNode; title?: string }[]; value: T | Mixed; onChange: (v: T) => void; labelledBy?: string; disabled?: string }) {
  return (
    // `disabled` says why the setting does nothing now; the buttons are dimmed and the reason is their tooltip
    <div className="seg" role="group" aria-labelledby={labelledBy} aria-disabled={!!disabled || undefined} data-mixed={value === MIXED || undefined}>
      {options.map((o) => (
        // icon-only options are named by their title; text options keep their visible text as the name
        <button key={String(o.v)} className={value === o.v ? 'active' : ''} title={disabled ?? o.title} aria-label={typeof o.label === 'string' ? undefined : o.title} aria-pressed={value === o.v} disabled={!!disabled} onClick={() => onChange(o.v)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A labelled setting: its heading names the group of buttons below it, and says when the selection is mixed. */
function Field({ label, mixed, wide, children }: { label: string; mixed?: boolean; wide?: boolean; children: (labelId: string) => React.ReactNode }) {
  const t = useT();
  const id = useId();
  return (
    <div className={`sp-field ${wide ? 'wide' : ''}`}>
      <h4 id={id}>
        {label}
        {mixed && <span className="sp-mixed"> · {t('style.mixed')}</span>}
      </h4>
      {children(id)}
    </div>
  );
}

// which groups are open, remembered on this device
const GROUPS_KEY = 'slate:style-groups';
type GroupId = 'style' | 'text' | 'arrange' | 'animation';
const GROUP_DEFAULTS: Record<GroupId, boolean> = { style: true, text: true, arrange: true, animation: false };
function loadGroups(): Record<GroupId, boolean> {
  try {
    return { ...GROUP_DEFAULTS, ...JSON.parse(localStorage.getItem(GROUPS_KEY) ?? '{}') };
  } catch {
    return { ...GROUP_DEFAULTS };
  }
}
let groupState = loadGroups();

const GROUP_TITLE: Record<GroupId, TKey> = { style: 'style.sectionStyle', text: 'style.sectionText', arrange: 'style.sectionArrange', animation: 'anim.title' };

/** A collapsible group of settings: a heading with a disclosure button, and its body. */
function Group({ id, children }: { id: GroupId; children: React.ReactNode }) {
  const t = useT();
  const [open, setOpen] = useState(groupState[id]);
  const uid = useId();
  const toggle = () => {
    const next = !open;
    setOpen(next);
    groupState = { ...groupState, [id]: next };
    try {
      localStorage.setItem(GROUPS_KEY, JSON.stringify(groupState));
    } catch {
      /* storage blocked: the panel still works, it just forgets */
    }
  };
  return (
    <section className={`sp-group ${open ? 'open' : ''}`} data-group={id}>
      <h3 className="sp-group-head">
        <button type="button" id={`${uid}-h`} aria-expanded={open} aria-controls={`${uid}-b`} onClick={toggle}>
          <ChevronDown size={14} className="sp-chevron" aria-hidden="true" />
          {t(GROUP_TITLE[id])}
        </button>
      </h3>
      <div id={`${uid}-b`} className="sp-body" hidden={!open}>
        {children}
      </div>
    </section>
  );
}

const line = (w: number, dash?: string) => (
  <svg width="22" height="12">
    <line x1="2" y1="6" x2="20" y2="6" stroke="currentColor" strokeWidth={w} strokeDasharray={dash} strokeLinecap="round" />
  </svg>
);

/** Tiny line drawing for the sloppiness buttons. */
const sloppy = (d: string, d2?: string) => (
  <svg width="22" height="16" viewBox="0 0 22 16" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round">
    <path d={d} />
    {d2 && <path d={d2} opacity={0.75} />}
  </svg>
);

const HEADS: { v: Arrowhead; label: string }[] = [
  { v: 'none', label: '—' },
  { v: 'arrow', label: '→' },
  { v: 'triangle', label: '▶' },
  { v: 'triangle-outline', label: '▷' },
  { v: 'diamond', label: '◆' },
  { v: 'diamond-outline', label: '◇' },
  { v: 'dot', label: '●' },
  { v: 'bar', label: '⊢' },
  { v: 'crowfoot', label: '⋲' },
];

export function StylePanel() {
  const t = useT();
  const tool = useStore((s) => s.tool);
  const selectedIds = useStore((s) => s.selectedIds);
  const elements = useStore((s) => s.elements);
  const style = useStore((s) => s.style);
  const theme = useActiveTheme();
  const s = useStore.getState();
  const selected = elements.filter((e) => selectedIds.includes(e.id));

  const drawingTool = !['selection', 'hand', 'eraser', 'laser', 'legend'].includes(tool);
  // phones and tablets: the panel would cover the drawing, so it opens on demand as a sheet
  const compact = useMediaQuery(COMPACT_QUERY);
  const sheetOpen = useStore((st) => st.styleSheet);
  const shapeRecognition = useStore((st) => st.shapeRecognition);
  const recognitionHint = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  // a selection that opens the panel (or the sheet) underneath it is nudged out beside it
  usePanelClearance(panelRef, (selected.length > 0 || drawingTool) && (!compact || sheetOpen), selectedIds);
  if (!selected.length && !drawingTool) return null;
  if (compact && !sheetOpen) return null;

  const types = new Set(selected.length ? selected.map((e) => e.type) : [tool]);
  const has = (...kinds: string[]) => kinds.some((x) => types.has(x as XElement['type']));
  const anyShape = selected.some(isShape) || has('rectangle', 'ellipse', 'diamond', 'cylinder', 'triangle');
  const anyLinear = selected.some(isLinear) || has('arrow', 'line');
  // flipping is offered only when every selected element is an arrow or line
  const onlyLinear = selected.length > 0 && selected.every(isLinear);
  const anyText = has('text', 'sticky') || selected.some((e) => !!e.text && e.type !== 'legend') || anyShape || anyLinear;
  const onlyImage = selected.length > 0 && selected.every((e) => e.type === 'image');
  const onlyText = selected.length > 0 && selected.every((e) => e.type === 'text');
  const onlyPen = selected.length ? selected.every((e) => e.type === 'freedraw') : tool === 'freedraw';
  const set = (p: Partial<StyleDefaults & XElement>) => s.setStyle(p as Partial<StyleDefaults>);

  // Each control shows what the selection really has, read from the elements it applies to; with nothing
  // selected (a drawing tool), the defaults for the next element. Different values show as mixed.
  const pick = <T,>(applies: (e: XElement) => boolean, get: (e: XElement) => T, fallback: T): T | Mixed => (selected.length ? common(selected.filter(applies), get, fallback) : fallback);
  const all = () => true;
  const stroked = (e: XElement) => isShape(e) || isLinear(e) || e.type === 'freedraw' || e.type === 'frame' || e.type === 'table';
  // a legend's text is its items', set in the legend editor
  const texty = (e: XElement) => e.type !== 'legend' && (e.type === 'text' || e.type === 'sticky' || isShape(e) || isLinear(e) || !!e.text);
  const v = {
    stroke: pick(
      (e) => e.type !== 'image',
      (e) => e.strokeColor,
      // a tool that can't draw without a stroke draws in the ink "no stroke" kept
      canHaveNoStroke(tool as XElement['type']) ? style.strokeColor : styleInk(style),
    ),
    background: pick(
      (e) => isShape(e) || e.type === 'sticky' || e.type === 'frame' || e.type === 'table' || e.type === 'legend',
      (e) => e.backgroundColor,
      style.backgroundColor,
    ),
    fill: pick(isShape, (e) => e.fillStyle, style.fillStyle),
    strokeWidth: pick(stroked, (e) => e.strokeWidth, style.strokeWidth),
    strokeStyle: pick(
      (e) => stroked(e) && e.type !== 'freedraw',
      (e) => e.strokeStyle,
      style.strokeStyle,
    ),
    roughness: pick(
      (e) => isShape(e) || isLinear(e) || e.type === 'freedraw',
      (e) => e.roughness,
      style.roughness,
    ),
    // rectangles drawn from code may have no roundness saved: they are drawn with sharp corners, so they read as sharp
    roundness: pick(
      (e) => e.type === 'rectangle',
      (e) => !!e.roundness,
      style.roundness,
    ),
    font: pick(texty, (e) => e.fontFamily, style.fontFamily),
    fontSize: pick(texty, (e) => e.fontSize, style.fontSize),
    textAlign: pick(texty, (e) => e.textAlign, style.textAlign),
    vAlign: pick((e) => isShape(e) || e.type === 'sticky', effectiveVAlign, 'middle' as const),
    textColor: pick(texty, textColorOf, style.strokeColor),
    opacity: pick(all, (e) => e.opacity, style.opacity),
    brand: pick(
      (e) => !!e.icon?.brandColor,
      (e) => !!e.useBrandColor,
      false,
    ),
  } as const;
  const first: Partial<XElement> & StyleDefaults = selected[0] ? { ...style, ...selected[0] } : style;
  const textEls = selected.filter((e) => texty(e) && !e.locked);
  const showStroke = !onlyImage && !onlyText;
  // "no stroke" is offered where the stroke is an outline (shapes, notes, frames, tables, legends): never
  // for lines, freehand, icons or text, which are their stroke and would vanish
  const canGoStrokeless = selected.length ? selected.every((e) => canHaveNoStroke(e.type)) : canHaveNoStroke(tool as XElement['type']);
  const strokeColors = canGoStrokeless ? [NO_STROKE, ...theme.stroke] : theme.stroke;
  // with no stroke, its width and dash change nothing
  const strokeless = v.stroke === NO_STROKE ? t('style.noStrokeHint') : undefined;
  const showFill = anyShape;
  const showEdges = has('rectangle');
  const showStrokeWidth = anyShape || anyLinear || has('freedraw', 'frame', 'table');
  const showStrokeStyle = showStrokeWidth && !has('freedraw', 'table');
  const showSloppy = anyShape || anyLinear || has('freedraw');
  const animatable = selected.some((e) => e.type !== 'frame');
  const legendEl = selected.length === 1 && selected[0].type === 'legend' && !selected[0].locked ? selected[0] : null;

  return (
    <div ref={panelRef} className={`style-panel island ${compact ? 'sheet' : ''}`} role="region" aria-label={t('style.title')}>
      {compact && (
        <div className="sheet-head">
          <strong>{t('style.title')}</strong>
          <button className="icon-btn ghost" title={t('common.close')} aria-label={t('common.close')} onClick={() => s.set({ styleSheet: false })}>
            <X size={16} />
          </button>
        </div>
      )}
      {legendEl && <LegendEditor el={legendEl} />}
      <Group id="style">
        {showStroke && (
          <Field label={t('style.stroke')} mixed={v.stroke === MIXED} wide>
            {(id) => <Swatches labelledBy={id} colors={strokeColors} value={v.stroke} onChange={(c) => set({ strokeColor: c })} noneLabel={t('style.strokeNone')} />}
          </Field>
        )}
        {(anyShape || has('sticky', 'frame', 'table', 'legend')) && (
          <Field label={t('style.background')} mixed={v.background === MIXED} wide>
            {(id) => <Swatches labelledBy={id} colors={has('sticky') ? theme.sticky : theme.fill} value={v.background} onChange={(c) => set({ backgroundColor: c })} />}
          </Field>
        )}
        {(showFill || showEdges) && (
          <div className="sp-pair">
            {showFill && (
              <Field label={t('style.fill')} mixed={v.fill === MIXED}>
                {(id) => (
                  <Seg
                    labelledBy={id}
                    value={v.fill}
                    onChange={(x) => set({ fillStyle: x })}
                    options={[
                      { v: 'hachure', label: '▤', title: t('style.fillHachure') },
                      { v: 'cross-hatch', label: '▦', title: t('style.fillCrossHatch') },
                      { v: 'solid', label: '■', title: t('style.fillSolid') },
                      { v: 'none', label: '□', title: t('style.fillNone') },
                    ]}
                  />
                )}
              </Field>
            )}
            {showEdges && (
              <Field label={t('style.edges')} mixed={v.roundness === MIXED}>
                {(id) => (
                  <Seg
                    labelledBy={id}
                    value={v.roundness}
                    onChange={(x) => set({ roundness: x })}
                    options={[
                      { v: false, label: t('style.edgesSharp') },
                      { v: true, label: t('style.edgesRound') },
                    ]}
                  />
                )}
              </Field>
            )}
          </div>
        )}
        {showStrokeWidth && (
          <div className="sp-pair">
            <Field label={t('style.strokeWidth')} mixed={v.strokeWidth === MIXED}>
              {(id) => (
                <Seg
                  labelledBy={id}
                  value={v.strokeWidth}
                  disabled={strokeless}
                  onChange={(x) => set({ strokeWidth: x })}
                  options={[1, 2, 4].map((w) => ({ v: w, label: line(w), title: t(w === 1 ? 'a11y.strokeThin' : w === 2 ? 'a11y.strokeBold' : 'a11y.strokeExtraBold') }))}
                />
              )}
            </Field>
            {showStrokeStyle && (
              <Field label={t('style.strokeStyle')} mixed={v.strokeStyle === MIXED}>
                {(id) => (
                  <Seg
                    labelledBy={id}
                    value={v.strokeStyle}
                    disabled={strokeless}
                    onChange={(x) => set({ strokeStyle: x })}
                    options={[
                      { v: 'solid', label: line(2), title: t('a11y.strokeSolid') },
                      { v: 'dashed', label: line(2, '5 4'), title: t('a11y.strokeDashed') },
                      { v: 'dotted', label: line(2, '1 4'), title: t('a11y.strokeDotted') },
                    ]}
                  />
                )}
              </Field>
            )}
          </div>
        )}
        {showSloppy && (
          <Field label={onlyPen ? t('style.penStyle') : t('style.sloppiness')} mixed={v.roughness === MIXED} wide>
            {(id) => (
              <Seg
                labelledBy={id}
                value={v.roughness}
                onChange={(x) => set({ roughness: x })}
                options={
                  onlyPen
                    ? [
                        { v: 0, label: t('style.penSmooth'), title: t('style.penSmoothHint') },
                        { v: 1, label: t('style.penInk'), title: t('style.penInkHint') },
                        { v: 2, label: t('style.penBrush'), title: t('style.penBrushHint') },
                      ]
                    : [
                        { v: 0, label: sloppy('M3 13 C 7 5, 15 5, 19 13'), title: t('style.sloppyClean') },
                        { v: 0.5, label: sloppy('M3 13 C 7 6, 15 6, 19 13', 'M3 12.4 C 7 5.4, 15 5.6, 19 12.6'), title: t('style.sloppyArchitect') },
                        { v: 1, label: sloppy('M3 13 C 6 4, 9 9, 11 7 S 16 5, 19 12', 'M3 12 C 6 5, 9 8, 11 8 S 16 6, 19 13'), title: t('style.sloppyArtist') },
                        { v: 2, label: sloppy('M3 13 C 5 3, 8 11, 11 5 S 15 12, 19 7', 'M3 11 C 6 5, 8 9, 11 7 S 16 4, 19 12'), title: t('style.sloppyCartoonist') },
                      ]
                }
              />
            )}
          </Field>
        )}
        {tool === 'freedraw' && !selected.length && (
          <div className="sp-field wide sp-recognise">
            <label className="check">
              <input type="checkbox" checked={shapeRecognition} aria-describedby={recognitionHint} onChange={(e) => s.set({ shapeRecognition: e.target.checked })} data-testid="shape-recognition" />{' '}
              {t('style.shapeRecognition')}
            </label>
            <p id={recognitionHint} className="sp-note">
              {t('style.shapeRecognitionHint')}
            </p>
          </div>
        )}
        {anyLinear && (
          <>
            <Field label={t('style.arrowheads')} wide>
              {() => (
                <div className="row">
                  <select value={first.startArrowhead ?? 'none'} onChange={(e) => set({ startArrowhead: e.target.value as Arrowhead })} title={t('style.arrowheadStartTitle')} aria-label={t('a11y.startArrowhead')}>
                    {HEADS.map((h) => (
                      <option key={h.v} value={h.v}>
                        {t('style.arrowheadStart', { head: h.label })}
                      </option>
                    ))}
                  </select>
                  {onlyLinear && (
                    <button type="button" className="sp-flip" title={t('style.flipDirection', { shortcut: 'Shift+F' })} aria-label={t('action.flipDirection')} disabled={!canFlip(s)} onClick={() => s.flipDirection()} data-testid="flip-direction">
                      <ArrowLeftRight size={15} aria-hidden="true" />
                    </button>
                  )}
                  <select value={first.endArrowhead ?? 'none'} onChange={(e) => set({ endArrowhead: e.target.value as Arrowhead })} title={t('style.arrowheadEndTitle')} aria-label={t('a11y.endArrowhead')}>
                    {HEADS.map((h) => (
                      <option key={h.v} value={h.v}>
                        {t('style.arrowheadEnd', { head: h.label })}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </Field>
            <Field label={t('style.routing')} wide>
              {(id) => (
                <Seg
                  labelledBy={id}
                  value={first.routing ?? 'straight'}
                  onChange={(x) => set({ routing: x })}
                  options={[
                    { v: 'straight', label: t('style.routingStraight') },
                    { v: 'elbow', label: t('style.routingElbow') },
                    { v: 'curved', label: t('style.routingCurved') },
                  ]}
                />
              )}
            </Field>
          </>
        )}
        {selected.some((e) => e.icon?.brandColor) && (
          <Field label={t('style.iconColor')} mixed={v.brand === MIXED} wide>
            {(id) => (
              <Seg
                labelledBy={id}
                value={v.brand}
                onChange={(x) => set({ useBrandColor: x } as Partial<XElement>)}
                options={[
                  { v: true, label: t('style.iconColorBrand') },
                  { v: false, label: t('style.iconColorStroke') },
                ]}
              />
            )}
          </Field>
        )}
        <Field label={t('style.opacity')} mixed={v.opacity === MIXED} wide>
          {() => (
            <div className="sp-range">
              <input type="range" aria-label={t('style.opacity')} min={10} max={100} step={10} value={v.opacity === MIXED ? first.opacity : v.opacity} onChange={(e) => set({ opacity: Number(e.target.value) })} />
              <output aria-hidden="true">{v.opacity === MIXED ? '–' : `${v.opacity}%`}</output>
            </div>
          )}
        </Field>
      </Group>

      {anyText && (
        <Group id="text">
          <Field label={t('style.font')} mixed={v.font === MIXED} wide>
            {(id) => (
              <Seg
                labelledBy={id}
                value={v.font}
                onChange={(x) => set({ fontFamily: x })}
                options={[
                  { v: 'hand', label: <span style={{ fontFamily: 'Kalam' }}>{t('style.fontHand')}</span> },
                  { v: 'sans', label: t('style.fontSans') },
                  { v: 'mono', label: <span style={{ fontFamily: 'monospace' }}>{t('style.fontCode')}</span> },
                ]}
              />
            )}
          </Field>
          <Field label={t('style.fontSize')} mixed={v.fontSize === MIXED} wide>
            {(id) => (
              <div className="sp-inline">
                <Seg
                  labelledBy={id}
                  value={v.fontSize}
                  onChange={(x) => set({ fontSize: x })}
                  options={[
                    { v: 14, label: t('style.sizeS') },
                    { v: 20, label: t('style.sizeM') },
                    { v: 28, label: t('style.sizeL') },
                    { v: 40, label: t('style.sizeXL') },
                  ]}
                />
                {textEls.length > 0 && <FontSizeSelect els={textEls} className="sp-size" />}
              </div>
            )}
          </Field>
          <div className="sp-pair">
            {textEls.length > 0 && (
              <Field label={t('style.format')}>
                {(id) => (
                  <div className="seg" role="group" aria-labelledby={id}>
                    <FormatToggles els={textEls} size={14} />
                  </div>
                )}
              </Field>
            )}
            <Field label={t('style.textAlign')} mixed={v.textAlign === MIXED}>
              {(id) => (
                <Seg
                  labelledBy={id}
                  value={v.textAlign}
                  onChange={(x) => set({ textAlign: x })}
                  options={[
                    { v: 'left', label: <AlignLeft size={14} />, title: t('style.alignLeft') },
                    { v: 'center', label: <AlignCenter size={14} />, title: t('style.alignCenter') },
                    { v: 'right', label: <AlignRight size={14} />, title: t('style.alignRight') },
                  ]}
                />
              )}
            </Field>
            {(anyShape || has('sticky')) && (
              <Field label={t('style.verticalAlign')} mixed={v.vAlign === MIXED}>
                {(id) => (
                  <Seg
                    labelledBy={id}
                    value={v.vAlign}
                    onChange={(x) => {
                      if (!selected.length) return;
                      s.record();
                      s.updateElements(selectedIds, (el) => ({ verticalAlign: x, meta: { ...el.meta, valign: x } }));
                    }}
                    options={[
                      { v: 'top', label: <ArrowUpToLine size={14} />, title: t('style.vAlignTop') },
                      { v: 'middle', label: <AlignVerticalJustifyCenter size={14} />, title: t('style.vAlignMiddle') },
                      { v: 'bottom', label: <ArrowDownToLine size={14} />, title: t('style.vAlignBottom') },
                    ]}
                  />
                )}
              </Field>
            )}
          </div>
          {textEls.some(canHoldRich) && (
            <Field label={t('rich.lists')}>
              {(id) => (
                <div className="seg" role="group" aria-labelledby={id}>
                  <ListControls els={textEls} size={14} />
                </div>
              )}
            </Field>
          )}
          {selected.length === 1 && selected[0].type === 'table' && !selected[0].locked && (
            <Field label={t('canvas.menuTable')} wide>
              {(id) => (
                <div className="seg" role="group" aria-labelledby={id}>
                  <TableControls el={selected[0]} />
                </div>
              )}
            </Field>
          )}
          {(textEls.length > 0 || onlyText) && (
            <Field label={t('style.textColor')} mixed={v.textColor === MIXED} wide>
              {(id) => <Swatches labelledBy={id} colors={theme.stroke} value={v.textColor} onChange={(c) => (formatSelected({ key: 'color', value: c }) ? undefined : textEls.length ? setTextColor(c, textEls) : set({ strokeColor: c }))} />}
            </Field>
          )}
        </Group>
      )}

      {selected.length > 0 && (
        <Group id="arrange">
          {selected.length === 1 && <GeometryFields el={selected[0]} />}
          <Field label={t('style.layers')} wide>
            {() => (
              <div className="icon-row">
                <button title={t('style.sendToBack', { shortcut: 'Ctrl+Shift+[' })} onClick={() => s.sendBackward(true)}>
                  <ArrowDownToLine size={15} />
                </button>
                <button title={t('style.sendBackward', { shortcut: 'Ctrl+[' })} onClick={() => s.sendBackward(false)}>
                  <ArrowDown size={15} />
                </button>
                <button title={t('style.bringForward', { shortcut: 'Ctrl+]' })} onClick={() => s.bringForward(false)}>
                  <ArrowUp size={15} />
                </button>
                <button title={t('style.bringToFront', { shortcut: 'Ctrl+Shift+]' })} onClick={() => s.bringForward(true)}>
                  <ArrowUpToLine size={15} />
                </button>
              </div>
            )}
          </Field>
          {selected.length > 1 && (
            <Field label={t('style.align')} wide>
              {() => (
                <div className="icon-row">
                  <button title={t('style.alignLeft')} onClick={() => s.align('left')}>
                    <AlignStartVertical size={15} />
                  </button>
                  <button title={t('style.alignCenter')} onClick={() => s.align('hcenter')}>
                    <AlignCenterVertical size={15} />
                  </button>
                  <button title={t('style.alignRight')} onClick={() => s.align('right')}>
                    <AlignEndVertical size={15} />
                  </button>
                  <button title={t('style.alignTop')} onClick={() => s.align('top')}>
                    <AlignStartHorizontal size={15} />
                  </button>
                  <button title={t('style.alignMiddle')} onClick={() => s.align('vcenter')}>
                    <AlignCenterHorizontal size={15} />
                  </button>
                  <button title={t('style.alignBottom')} onClick={() => s.align('bottom')}>
                    <AlignEndHorizontal size={15} />
                  </button>
                  <button title={t('style.distributeH')} onClick={() => s.distribute('h')}>
                    <AlignHorizontalDistributeCenter size={15} />
                  </button>
                  <button title={t('style.distributeV')} onClick={() => s.distribute('v')}>
                    <AlignVerticalDistributeCenter size={15} />
                  </button>
                </div>
              )}
            </Field>
          )}
          <Field label={t('style.actions')} wide>
            {() => (
              <div className="icon-row">
                <button title={t('style.duplicate', { shortcut: 'Ctrl+D' })} onClick={() => s.duplicateSelected()}>
                  <Copy size={15} />
                </button>
                <button
                  className={selected.some((e) => e.link) ? 'active' : ''}
                  title={selected[0]?.link ? t('style.linkEdit', { url: selected[0].link }) : t('style.linkAdd')}
                  onClick={() => {
                    const cur = selected.find((e) => e.link)?.link ?? '';
                    const url = window.prompt(t('style.linkPrompt'), cur || 'https://');
                    if (url === null) return;
                    const clean = url.trim() === 'https://' ? '' : url.trim();
                    const safe = !clean || /^(https?:|mailto:)/i.test(clean) ? clean : `https://${clean}`;
                    s.record();
                    s.updateElements(selectedIds, { link: safe || undefined });
                  }}
                >
                  <Link2 size={15} />
                </button>
                <button title={t('style.delete', { shortcut: 'Del' })} onClick={() => s.deleteElements(selectedIds)}>
                  <Trash2 size={15} />
                </button>
                <button title={t('style.group', { shortcut: 'Ctrl+G' })} onClick={() => s.group()}>
                  <GroupIcon size={15} />
                </button>
                <button title={t('style.ungroup', { shortcut: 'Ctrl+Shift+G' })} onClick={() => s.ungroup()}>
                  <Ungroup size={15} />
                </button>
                <button className={selected.every((e) => e.locked) ? 'active' : ''} title={t('style.lock', { shortcut: 'Ctrl+Shift+L' })} onClick={() => s.toggleLock()}>
                  <Lock size={15} />
                </button>
                <button
                  title={t('style.addToLibrary')}
                  onClick={() => {
                    const st = useStore.getState();
                    saveLibrary([{ id: newId(), name: selected.find((e) => e.text)?.text.slice(0, 24) || t('style.libraryItemName', { n: st.library.length + 1 }), createdAt: Date.now(), elements: structuredClone(selected) }, ...st.library]);
                    st.toast(t('style.addedToLibrary'));
                  }}
                >
                  <BookPlus size={15} />
                </button>
              </div>
            )}
          </Field>
        </Group>
      )}

      {animatable && (
        <Group id="animation">
          <AnimationFields selected={selected} />
        </Group>
      )}
    </div>
  );
}

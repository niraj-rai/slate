import { useState } from 'react';
import { AppWindow, Check, Copy, Download, Monitor, Moon, Plus, Shapes, Sun, Trash2, Upload } from 'lucide-react';
import { APP_THEMES, customAppTheme, type AppPalette, type AppTheme } from '../themes/appThemes';
import { SlateMark } from './Logo';
import { Modal } from './Dialogs';
import { useStore } from '../store/store';
import { BUILTIN_THEMES, findTheme, newCustomTheme } from '../themes/themes';
import { applyTheme } from '../themes/apply';
import { saveCustomThemes } from '../store/boards';
import { CanvasBackground } from '../canvas/CanvasBackground';
import { download, pickFile } from '../lib/export';
import type { CanvasPattern, CanvasStyle, FontFamily, Theme, ThemeMode } from '../types';
import { useT, type TKey } from '../i18n';
import { rich } from '../i18n/rich';

const PATTERNS: { v: CanvasPattern; labelKey: TKey }[] = [
  { v: 'none', labelKey: 'themes.patternPlain' },
  { v: 'dots', labelKey: 'themes.patternDots' },
  { v: 'grid', labelKey: 'themes.patternGrid' },
  { v: 'graph', labelKey: 'themes.patternGraph' },
  { v: 'ruled', labelKey: 'themes.patternRuled' },
  { v: 'paper', labelKey: 'themes.patternPaper' },
];
const FONT_KEYS: Record<FontFamily, TKey> = { hand: 'style.fontHand', sans: 'style.fontSans', mono: 'style.fontCode' };
const SLOPPINESS: [number, TKey][] = [
  [0, 'style.levelClean'],
  [0.5, 'style.levelArchitect'],
  [1, 'style.levelArtist'],
  [2, 'style.levelCartoonist'],
];
const CANVAS_COLORS = ['#ffffff', '#f8f9fa', '#fbf7ee', '#fefefa', '#f1f5f9', '#eef6f1', '#fff8f0', '#1d4b82', '#1f2933'];

function CanvasSwatch({ canvas, size = 64 }: { canvas: CanvasStyle; size?: number }) {
  return (
    <svg width={size} height={size * 0.62} className="canvas-swatch">
      <CanvasBackground canvas={canvas} viewport={{ x: 0, y: 0, zoom: 0.9 }} showPattern />
    </svg>
  );
}

function Palette({ theme }: { theme: Theme }) {
  return (
    <div className="palette-strip">
      {theme.stroke.slice(0, 6).map((c, i) => (
        <span key={`s${i}`} style={{ background: c }} />
      ))}
      {theme.fill.slice(1, 5).map((c, i) => (
        <span key={`f${i}`} style={{ background: c }} />
      ))}
    </div>
  );
}

function ColorRow({ label, colors, onChange, fixedFirst }: { label: string; colors: string[]; onChange: (c: string[]) => void; fixedFirst?: boolean }) {
  return (
    <div className="color-row">
      <span>{label}</span>
      <div>
        {colors.map((c, i) =>
          fixedFirst && i === 0 ? (
            <span key={i} className="swatch transparent" title="transparent" />
          ) : (
            <label key={i} className="color-input" style={{ background: c }} title={c}>
              <input
                type="color"
                value={/^#[0-9a-f]{6}$/i.test(c) ? c : '#ffffff'}
                onChange={(e) => {
                  const next = [...colors];
                  next[i] = e.target.value;
                  onChange(next);
                }}
              />
            </label>
          ),
        )}
      </div>
    </div>
  );
}

function ThemeEditor({ theme, onChange }: { theme: Theme; onChange: (t: Theme) => void }) {
  const t = useT();
  const up = (p: Partial<Theme>) => onChange({ ...theme, ...p });
  const pair = (label: string, value: [string, string], set: (v: [string, string]) => void) => (
    <ColorRow label={label} colors={value} onChange={(c) => set([c[0], c[1]])} />
  );
  return (
    <div className="theme-editor">
      <label className="field">
        <span>{t('themes.name')}</span>
        <input value={theme.name} placeholder={t('themes.namePlaceholder')} onChange={(e) => up({ name: e.target.value })} onKeyDown={(e) => e.stopPropagation()} />
      </label>
      <ColorRow label={t('themes.strokeColours')} colors={theme.stroke} onChange={(stroke) => up({ stroke })} />
      <ColorRow label={t('themes.fillColours')} colors={theme.fill} onChange={(fill) => up({ fill })} fixedFirst />
      <ColorRow label={t('themes.stickyNotes')} colors={theme.sticky} onChange={(sticky) => up({ sticky })} />
      {pair(t('themes.diagramNodes'), theme.diagram.node, (node) => up({ diagram: { ...theme.diagram, node } }))}
      {pair(t('themes.diagramGroups'), theme.diagram.group, (group) => up({ diagram: { ...theme.diagram, group } }))}
      <ColorRow label={t('themes.diagramArrows')} colors={[theme.diagram.edge]} onChange={(c) => up({ diagram: { ...theme.diagram, edge: c[0] } })} />
      <div className="color-row">
        <span>{t('style.font')}</span>
        <div className="seg">
          {(['hand', 'sans', 'mono'] as FontFamily[]).map((f) => (
            <button key={f} className={theme.font === f ? 'active' : ''} onClick={() => up({ font: f })}>
              {t(FONT_KEYS[f])}
            </button>
          ))}
        </div>
      </div>
      <div className="color-row">
        <span>{t('style.sloppiness')}</span>
        <div className="seg">
          {SLOPPINESS.map(([v, l]) => (
            <button key={v} className={theme.roughness === v ? 'active' : ''} onClick={() => up({ roughness: v })}>
              {t(l)}
            </button>
          ))}
        </div>
      </div>
      <CanvasPicker canvas={theme.canvas} onChange={(canvas) => up({ canvas })} />
    </div>
  );
}

function CanvasPicker({ canvas, onChange }: { canvas: CanvasStyle; onChange: (c: CanvasStyle) => void }) {
  const t = useT();
  return (
    <>
      <div className="color-row">
        <span>{t('themes.canvasColour')}</span>
        <div>
          {CANVAS_COLORS.map((c) => (
            <button key={c} className={`swatch ${canvas.background === c ? 'active' : ''}`} style={{ background: c }} title={c} onClick={() => onChange({ ...canvas, background: c })} />
          ))}
          <label className="swatch custom" title={t('themes.customColour')}>
            <input type="color" value={/^#[0-9a-f]{6}$/i.test(canvas.background) ? canvas.background : '#ffffff'} onChange={(e) => onChange({ ...canvas, background: e.target.value })} />
          </label>
        </div>
      </div>
      <div className="pattern-grid">
        {PATTERNS.map((p) => (
          <button key={p.v} className={canvas.pattern === p.v ? 'active' : ''} onClick={() => onChange({ ...canvas, pattern: p.v })}>
            <CanvasSwatch canvas={{ background: canvas.background, pattern: p.v }} size={72} />
            <small>{t(p.labelKey)}</small>
          </button>
        ))}
      </div>
    </>
  );
}

/** Tiny mock of the app UI in a palette's colours. */
function AppPreview({ palette: p }: { palette: AppPalette }) {
  return (
    <svg width="92" height="58" viewBox="0 0 92 58" className="app-preview">
      <rect width="92" height="58" rx="6" fill={p.bg} />
      <rect x="20" y="5" width="52" height="11" rx="3" fill={p.island} stroke={p.border} />
      <rect x="31" y="7.5" width="7" height="6" rx="1.5" fill={p.accentSoft} />
      <rect x="62" y="7.5" width="7" height="6" rx="1.5" fill={p.accent} />
      <rect x="5" y="21" width="22" height="31" rx="3" fill={p.island} stroke={p.border} />
      <rect x="9" y="26" width="14" height="3" rx="1.5" fill={p.muted} opacity="0.6" />
      <rect x="9" y="33" width="10" height="5" rx="1.5" fill={p.accentSoft} />
      <rect x="44" y="28" width="26" height="16" rx="2" fill="none" stroke={p.selection} strokeDasharray="2 1.5" />
    </svg>
  );
}

function AppThemeCard({ theme, active, dark, onClick }: { theme: AppTheme; active: boolean; dark: boolean; onClick: () => void }) {
  useT();
  return (
    <div className={`app-theme-card ${active ? 'active' : ''}`}>
      <button className="app-theme-main" onClick={onClick}>
        <AppPreview palette={dark ? theme.dark : theme.light} />
        <div>
          <strong>
            {theme.name} {active && <Check size={13} />}
          </strong>
          <small>{theme.description}</small>
        </div>
      </button>
    </div>
  );
}

export function ThemesDialog() {
  const t = useT();
  const open = useStore((s) => s.themesOpen);
  const themeMode = useStore((s) => s.themeMode);
  const themeId = useStore((s) => s.themeId);
  const canvas = useStore((s) => s.canvas);
  const custom = useStore((s) => s.customThemes);
  const set = useStore((s) => s.set);
  const [recolor, setRecolor] = useState(true);
  const [useCanvas, setUseCanvas] = useState(true);
  const [editing, setEditing] = useState<Theme | null>(null);
  const tab = useStore((s) => s.themesTab);
  const appThemeId = useStore((s) => s.appThemeId);
  const appAccent = useStore((s) => s.appAccent);
  const dark = useStore((s) => s.theme === 'dark');
  if (!open) return null;

  const active = findTheme(themeId, custom);
  const close = () => {
    set({ themesOpen: false });
    setEditing(null);
  };
  const use = (th: Theme) => {
    applyTheme(th, { recolor, canvas: useCanvas });
    useStore.getState().toast(t('themes.applied', { name: th.name }));
  };
  const saveEdited = (th: Theme, apply: boolean) => {
    const exists = custom.some((c) => c.id === th.id);
    saveCustomThemes(exists ? custom.map((c) => (c.id === th.id ? th : c)) : [...custom, th]);
    if (apply || th.id === themeId) applyTheme(th, { recolor, canvas: true });
    setEditing(null);
  };

  const card = (th: Theme) => (
    <div key={th.id} className={`theme-card ${th.id === themeId ? 'active' : ''}`}>
      <button className="theme-main" onClick={() => use(th)} title={t('themes.apply', { name: th.name })}>
        <CanvasSwatch canvas={th.canvas} size={88} />
        <div>
          <strong>
            {th.name} {th.id === themeId && <Check size={13} />}
          </strong>
          <small>{th.description}</small>
          <Palette theme={th} />
        </div>
      </button>
      <div className="theme-actions">
        <button className="icon-btn ghost" title={t('themes.duplicate')} onClick={() => setEditing(newCustomTheme(th, t('themes.customCopyName', { name: th.name })))}>
          <Copy size={14} />
        </button>
        {!th.builtIn && (
          <>
            <button className="icon-btn ghost" title={t('common.edit')} onClick={() => setEditing(structuredClone(th))}>
              ✎
            </button>
            <button className="icon-btn ghost" title={t('themes.exportFile')} onClick={() => download(new Blob([JSON.stringify({ type: 'slate-theme', theme: th }, null, 2)], { type: 'application/json' }), `${th.name}.xtheme`)}>
              <Download size={14} />
            </button>
            <button
              className="icon-btn ghost danger"
              title={t('themes.deleteTheme')}
              onClick={() => confirm(t('themes.deleteConfirm', { name: th.name })) && saveCustomThemes(custom.filter((c) => c.id !== th.id))}
            >
              <Trash2 size={14} />
            </button>
          </>
        )}
      </div>
    </div>
  );

  return (
    <Modal title={editing ? t('themes.editTitle', { name: editing.name }) : t('themes.title')} onClose={close} wide>
      {editing ? (
        <>
          <ThemeEditor theme={editing} onChange={setEditing} />
          <div className="row">
            <button className="pill primary" onClick={() => saveEdited(editing, true)}>
              {t('themes.saveApply')}
            </button>
            <button className="pill" onClick={() => saveEdited(editing, false)}>
              {t('common.save')}
            </button>
            <button className="pill" onClick={() => setEditing(null)}>
              {t('common.cancel')}
            </button>
          </div>
        </>
      ) : (
        <div className="themes-dialog">
          <div className="seg theme-tabs">
            <button className={tab === 'app' ? 'active' : ''} onClick={() => set({ themesTab: 'app' })}>
              <span className="row" style={{ gap: 6 }}>
                <AppWindow size={14} /> {t('themes.tabApp')}
              </span>
            </button>
            <button className={tab === 'canvas' ? 'active' : ''} onClick={() => set({ themesTab: 'canvas' })}>
              <span className="row" style={{ gap: 6 }}>
                <Shapes size={14} /> {t('themes.tabCanvas')}
              </span>
            </button>
          </div>
          {tab === 'app' && (
          <>
          <section>
            <h4>{t('themes.appearance')}</h4>
            <div className="seg">
              {(
                [
                  ['light', Sun, 'themes.modeLight'],
                  ['dark', Moon, 'themes.modeDark'],
                  ['system', Monitor, 'themes.modeSystem'],
                ] as [ThemeMode, React.ElementType, TKey][]
              ).map(([m, Icon, label]) => (
                <button key={m} className={themeMode === m ? 'active' : ''} onClick={() => set({ themeMode: m })}>
                  <span className="row" style={{ gap: 6 }}>
                    <Icon size={14} /> {t(label)}
                  </span>
                </button>
              ))}
            </div>
          </section>
          <section>
            <h4>{t('themes.appTheme')}</h4>
            <p className="hint" style={{ marginTop: 0 }}>
              {t('themes.appThemeHint')}
            </p>
            {/* the platform's brands: the colours Slate's other products wear, on the account pages too */}
            <h5 className="theme-group-title">
              <SlateMark size={16} /> {t('themes.platformGroup')}
            </h5>
            <div className="app-theme-grid" data-testid="platform-themes">
              {APP_THEMES.filter((th) => th.group === 'platform').map((th) => (
                <AppThemeCard key={th.id} theme={th} active={appThemeId === th.id} dark={dark} onClick={() => set({ appThemeId: th.id })} />
              ))}
            </div>
            <h5 className="theme-group-title">
              <SlateMark size={16} /> Slate
            </h5>
            <div className="app-theme-grid">
              {APP_THEMES.filter((th) => th.group === 'featured' || th.group === 'classic').map((th) => (
                <AppThemeCard key={th.id} theme={th} active={appThemeId === th.id} dark={dark} onClick={() => set({ appThemeId: th.id })} />
              ))}
            </div>
            <h5 className="theme-group-title">{t('themes.moreLooks')}</h5>
            <div className="app-theme-grid">
              {APP_THEMES.filter((th) => th.group === 'more' || th.group === undefined).map((th) => (
                <AppThemeCard key={th.id} theme={th} active={appThemeId === th.id} dark={dark} onClick={() => set({ appThemeId: th.id })} />
              ))}
              <div className={`app-theme-card ${appThemeId === 'custom' ? 'active' : ''}`}>
                <button className="app-theme-main" onClick={() => set({ appThemeId: 'custom' })}>
                  <AppPreview palette={customAppTheme(appAccent)[dark ? 'dark' : 'light']} />
                  <div>
                    <strong>
                      {t('themes.customAccent')} {appThemeId === 'custom' && <Check size={13} />}
                    </strong>
                    <small>{t('themes.customAccentHint')}</small>
                  </div>
                </button>
                <label className="color-input big" style={{ background: appAccent }} title={t('themes.chooseAccent')}>
                  <input type="color" value={appAccent} onChange={(e) => set({ appAccent: e.target.value, appThemeId: 'custom' })} />
                </label>
              </div>
            </div>
          </section>
          </>
          )}
          {tab === 'canvas' && (
          <>
          <section>
            <h4>{t('themes.boardCanvas')}</h4>
            <CanvasPicker canvas={canvas} onChange={(c) => set({ canvas: c })} />
          </section>
          <section>
            <div className="row">
              <h4 style={{ margin: 0 }}>{t('themes.canvasThemes')}</h4>
              <div className="spacer" />
              <label className="check">
                <input type="checkbox" checked={recolor} onChange={(e) => setRecolor(e.target.checked)} /> {t('themes.recolour')}
              </label>
              <label className="check">
                <input type="checkbox" checked={useCanvas} onChange={(e) => setUseCanvas(e.target.checked)} /> {t('themes.useCanvas')}
              </label>
            </div>
            <p className="hint" style={{ marginTop: 4 }}>
              {rich('themes.currentHint', { name: <strong>{active.name}</strong>, shortcut: '⌘Z' })}
            </p>
            <div className="theme-grid">{BUILTIN_THEMES.map(card)}</div>
            <div className="row" style={{ marginTop: 14 }}>
              <h4 style={{ margin: 0 }}>{t('themes.myThemes')}</h4>
              <div className="spacer" />
              <button className="pill small" onClick={() => setEditing(newCustomTheme(active, t('themes.defaultName')))}>
                <Plus size={13} /> {t('themes.newTheme')}
              </button>
              <button
                className="pill small"
                onClick={async () => {
                  const f = await pickFile('.xtheme,.json');
                  if (!f) return;
                  try {
                    const data = JSON.parse(await f.text());
                    const th = data?.theme as Theme;
                    if (data?.type !== 'slate-theme' || !th?.stroke) throw new Error();
                    saveCustomThemes([...custom, { ...th, id: `custom-${Date.now().toString(36)}`, builtIn: false }]);
                  } catch {
                    useStore.getState().toast(t('themes.invalidFile'), 'error');
                  }
                }}
              >
                <Upload size={13} /> {t('common.import')}
              </button>
            </div>
            {custom.length ? <div className="theme-grid">{custom.map(card)}</div> : <p className="hint">{t('themes.emptyHint')}</p>}
          </section>
          </>
          )}
        </div>
      )}
    </Modal>
  );
}

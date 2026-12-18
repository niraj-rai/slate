import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, Code2, Compass, Grid3x3, HelpCircle, Keyboard, Library, Lightbulb, Map as MapIcon, Maximize, Minus, Palette, Pause, Play, Plus, Redo2, ScanSearch, Shapes, Sparkle, Undo2 } from 'lucide-react';
import { AutoLayoutButton } from './AutoLayoutMenu';
import { hasLoopingAnimation } from '../lib/animation';
import { toggleAnimations, toggleAutoAnimate } from '../lib/animationControl';
import { autoScope, autoState } from '../lib/autoAnimate';
import { isLinear } from '../lib/element';
import { startTour } from './tourControl';
import { canRedo, canUndo, useStore } from '../store/store';
import { zoomToFit } from '../lib/viewport';
import { StyleToggle } from './TopRight';
import { useFitInViewport } from './fitInViewport';
import { useScrollFade } from './useScrollFade';
import { useT } from '../i18n';

/** "?" button with quick links to the tour, shortcuts, syntax and tips. */
function HelpMenu() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const set = useStore((s) => s.set);
  useFitInViewport(menu, open);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [open]);
  const item = (icon: React.ReactNode, label: string, onClick: () => void, keys?: string) => (
    <button
      className="menu-item"
      onClick={() => {
        setOpen(false);
        onClick();
      }}
    >
      {icon}
      <span>{label}</span>
      {keys && <kbd>{keys}</kbd>}
    </button>
  );
  return (
    <div className="help-menu" ref={ref}>
      <button className={`island icon-btn help-btn ${open ? 'on' : ''}`} onClick={() => setOpen(!open)} title={t('app.helpTitle', { key: '?' })} data-tip-desc={t('app.helpTip')} data-tour="help">
        <HelpCircle size={18} />
      </button>
      {open && (
        <div className="dropdown island up" ref={menu}>
          {item(<Compass size={16} />, t('app.takeTour'), () => startTour())}
          {item(<Keyboard size={16} />, t('app.keyboardShortcuts'), () => set({ helpOpen: true, helpTab: 'shortcuts' }), '?')}
          {item(<BookOpen size={16} />, t('app.gettingStarted'), () => set({ helpOpen: true, helpTab: 'start' }))}
          {item(<Code2 size={16} />, t('app.syntax'), () => set({ helpOpen: true, helpTab: 'syntax' }))}
          {item(<Lightbulb size={16} />, t('app.tips'), () => set({ helpOpen: true, helpTab: 'tips' }))}
          {item(<Library size={16} />, t('kc.tab'), () => set({ helpOpen: true, helpTab: 'diagrams' }))}
          {item(<ScanSearch size={16} />, t('kc.explainTitle'), () => set({ panel: 'explain' }))}
        </div>
      )}
    </div>
  );
}

export function ZoomControls() {
  const t = useT();
  const zoom = useStore((s) => s.viewport.zoom);
  const undoable = useStore(canUndo);
  const redoable = useStore(canRedo);
  const grid = useStore((s) => s.grid);
  const minimap = useStore((s) => s.minimap);
  const animated = useStore((s) => hasLoopingAnimation(s.elements));
  const paused = useStore((s) => s.animationsPaused);
  const viewOnly = useStore((s) => s.viewOnly);
  // "Animate board" is on when something in its scope (the selection, or the whole board) was set moving
  // by it, and "mixed" when new connections there don't move yet (a press adds them)
  const autoOn = useStore((s) => autoState(autoScope(s.elements, s.selectedIds)));
  const hasSelection = useStore((s) => s.selectedIds.length > 0);
  const connectors = useStore((s) => s.elements.some(isLinear));
  const shapeRecognition = useStore((s) => s.shapeRecognition);
  const s = useStore.getState();
  // the bars above this one (the tool bar on phones, the style sheet) sit on top of it: tell them
  // how tall it is, which is two rows when a narrow screen wraps it
  const bar = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  useScrollFade(strip);
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    const root = document.documentElement;
    const ro = new ResizeObserver(() => root.style.setProperty('--bottom-left-h', `${el.offsetHeight}px`));
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty('--bottom-left-h');
    };
  }, []);
  return (
    <div className="bottom-left" data-tour="bottom-bar" ref={bar}>
      {/* a plain wrapper on wide screens; on phones the strip that swipes sideways */}
      <div className="bar-strip" ref={strip}>
      <div className="island group">
        <button className="icon-btn ghost zoom-step" onClick={() => s.zoomAt(1 / 1.2)} title={t('app.zoomOut', { key: '⌘-' })}>
          <Minus size={16} />
        </button>
        <button className="zoom-label" onClick={() => s.setViewport({ zoom: 1 })} title={t('app.resetZoom', { key: '⌘0' })}>
          {Math.round(zoom * 100)}%
        </button>
        <button className="icon-btn ghost zoom-step" onClick={() => s.zoomAt(1.2)} title={t('app.zoomIn', { key: '⌘+' })}>
          <Plus size={16} />
        </button>
        <button className="icon-btn ghost" onClick={() => zoomToFit()} title={t('app.zoomToFit', { key: '⇧1' })}>
          <Maximize size={15} />
        </button>
      </div>
      <div className="island group view-group">
        <button className={`icon-btn ghost ${grid ? 'on' : ''}`} onClick={() => s.set({ grid: !grid })} title={grid ? t('app.gridOn', { key: 'G' }) : t('app.gridOff', { key: 'G' })} aria-pressed={grid}>
          <Grid3x3 size={16} />
        </button>
        <button className={`icon-btn ghost ${minimap ? 'on' : ''}`} onClick={() => s.set({ minimap: !minimap })} title={minimap ? t('app.minimapOn', { key: 'M' }) : t('app.minimapOff', { key: 'M' })} aria-pressed={minimap}>
          <MapIcon size={16} />
        </button>
      </div>
      {(animated || (connectors && !viewOnly)) && (
        // WCAG 2.2.2: anything moving for more than 5 seconds can be paused. Its own group, so it
        // stays visible on phones, where the view buttons are hidden.
        <div className="island group anim-group">
          {connectors && !viewOnly && (
            <button
              className={`icon-btn ghost auto-anim ${autoOn ? 'on' : ''}`}
              onClick={toggleAutoAnimate}
              title={autoOn === 'mixed' ? t('anim.autoMixedTitle', { key: '⌥⇧M' }) : autoOn ? t('anim.autoOffTitle', { key: '⌥⇧M' }) : hasSelection ? t('anim.autoSelTitle', { key: '⌥⇧M' }) : t('anim.autoOnTitle', { key: '⌥⇧M' })}
              aria-label={t('anim.autoLabel')}
              aria-pressed={autoOn}
              data-testid="auto-animate"
            >
              <Sparkle size={16} />
            </button>
          )}
          {animated && <button className={`icon-btn ghost ${paused ? 'on' : ''}`} onClick={toggleAnimations} title={paused ? t('anim.playTitle', { key: '⌥⇧A' }) : t('anim.pauseTitle', { key: '⌥⇧A' })} aria-label={t('anim.pauseLabel')} aria-pressed={paused} data-testid="anim-toggle">
            {paused ? <Play size={16} /> : <Pause size={16} />}
          </button>}
        </div>
      )}
      {!viewOnly && (
        // drawing helpers, also in the main menu: snapping pen strokes to shapes, and tidying the layout
        <div className="island group assist-group">
          <button
            className={`icon-btn ghost ${shapeRecognition ? 'on' : ''}`}
            onClick={() => {
              s.set({ shapeRecognition: !shapeRecognition });
              s.toast(shapeRecognition ? t('menu.shapeRecognitionOffToast') : t('menu.shapeRecognitionOnToast'));
            }}
            title={t('style.shapeRecognition')}
            data-tip-desc={t('style.shapeRecognitionHint')}
            aria-pressed={shapeRecognition}
            data-testid="shape-recognition-toggle"
          >
            <Shapes size={16} />
          </button>
          <AutoLayoutButton up className="icon-btn ghost bar-layout" testId="bar-auto-layout" />
        </div>
      )}
      <button
        className="island icon-btn theme-btn"
        onClick={() => s.set({ themesOpen: true })}
        title={t('app.themes')}
        data-tip-desc={t('app.themesTip')}
      >
        <Palette size={17} />
      </button>
      <StyleToggle />
      <div className="island group">
        <button className="icon-btn ghost" disabled={!undoable} onClick={() => s.undo()} title={t('app.undo', { key: '⌘Z' })}>
          <Undo2 size={16} />
        </button>
        <button className="icon-btn ghost" disabled={!redoable} onClick={() => s.redo()} title={t('app.redo', { key: '⌘⇧Z' })}>
          <Redo2 size={16} />
        </button>
      </div>
      <HelpMenu />
      </div>
    </div>
  );
}

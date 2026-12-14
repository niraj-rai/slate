import { useEffect, useRef, useState } from 'react';
import {
  AlignHorizontalDistributeCenter,
  Sparkles,
  Wand,
  ChevronLeft,
  ChevronRight,
  Code2,
  Command,
  Compass,
  Download,
  Eraser,
  FilePlus2,
  FolderOpen,
  Grid3x3,
  Hand,
  HelpCircle,
  Image as ImageIcon,
  Import,
  LayoutArrowDown,
  LayoutArrowRight,
  LayoutGrid,
  LayoutTemplate,
  Link2,
  Magnet,
  Map as MapIcon,
  Menu,
  MonitorDown,
  Moon,
  Palette,
  PencilRuler,
  PenTool,
  Presentation as PresentIcon,
  Ruler,
  Save,
  Shapes,
  Share2,
  SquareDashedMousePointer,
  StickyNote,
  Sun,
  SunMoon,
  TextSearch,
  Trash2,
  Workflow,
  Keyboard,
  ListTree,
  PauseCircle,
  Sparkle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { runAction } from '../actions/registry';
import { startTour } from './tourControl';
import { useMediaQuery } from './useMediaQuery';
import { IS_MAC } from '../lib/keys';
import { startPresentation } from '../lib/presentation';
import { useStore } from '../store/store';
import { saveXDraw } from '../lib/export';
import { clearCanvas, openFile, openFind, restyleBoard } from '../lib/boardActions';
import { createBoard } from '../store/boards';
import { cloudMenuItems } from '../cloud/menu';
import { installApp, isIOS, usePwa } from '../pwa';
import { isRTL, useT } from '../i18n';
import { focusFirstItem, onMenuKeyDown } from '../a11y/menu';
import { setSingleKeyShortcuts, singleKeyShortcuts } from '../a11y/prefs';
import { toggleAnimations, toggleAutoAnimate } from '../lib/animationControl';
import { autoScope, autoState } from '../lib/autoAnimate';
import { LanguagePicker } from './LanguagePicker';
import { useFitInViewport } from './fitInViewport';
import { toggleCopilot, useCopilotAvailable } from '../store/copilotDock';

interface Item {
  icon: React.ReactNode;
  label: string;
  hint?: string;
  run: () => void;
  danger?: boolean;
}
interface Group {
  id: string;
  icon: React.ReactNode;
  label: string;
  items: Item[];
}
type Entry = Item | Group | 'divider';
const isGroup = (e: Entry): e is Group => typeof e === 'object' && 'items' in e;

export function MainMenu() {
  const t = useT();
  const [open, setOpen] = useState(false);
  // open submenu, and where its row sits (for the flyout)
  const [sub, setSub] = useState<{ id: string; top: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const hoverTimer = useRef(0);
  const dropdown = useRef<HTMLDivElement>(null);
  const flyout = useRef<HTMLDivElement>(null);
  const theme = useStore((s) => s.theme);
  const grid = useStore((s) => s.grid);
  const snapOn = useStore((s) => s.snap);
  const smartGuides = useStore((s) => s.smartGuides);
  const dragPan = useStore((s) => s.dragPan);
  const shapeRecognition = useStore((s) => s.shapeRecognition);
  const minimap = useStore((s) => s.minimap);
  const animationsPaused = useStore((s) => s.animationsPaused);
  const viewOnly = useStore((s) => s.viewOnly);
  const autoOn = useStore((s) => autoState(autoScope(s.elements, s.selectedIds)) === true);
  const set = useStore((s) => s.set);
  const canInstall = usePwa((s) => s.canInstall);
  const installed = usePwa((s) => s.installed);
  // phones and touch-first devices drill into submenus; wide screens with a mouse get flyouts
  const drill = useMediaQuery('(max-width: 640px), (pointer: coarse)');
  // Copilot, where the AI assistant was (⌘J); on a phone this is the only way to it
  const copilotOffered = useCopilotAvailable();

  const close = () => {
    setOpen(false);
    setSub(null);
  };

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (ref.current?.contains(e.target as Node)) return;
      setOpen(false);
      setSub(null);
    };
    // Esc closes it from anywhere: Safari doesn't focus a button when it is clicked, so after
    // opening the menu with the mouse the key goes to the page, not to the menu
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || ref.current?.contains(document.activeElement)) return;
      setOpen(false);
      setSub(null);
    };
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);

  const toast = (msg: string) => useStore.getState().toast(msg);
  const cloud = (id: string): Item[] => cloudMenuItems.filter((c) => c.id === id).map((c) => ({ icon: <c.icon size={16} />, label: t(c.labelKey), run: c.run }));
  const entries: Entry[] = [
    { icon: <LayoutGrid size={16} />, label: t('menu.myBoards'), run: () => set({ boardsOpen: true }) },
    { icon: <FilePlus2 size={16} />, label: t('menu.newBoard'), run: () => void createBoard() },
    { icon: <LayoutTemplate size={16} />, label: t('menu.templates'), run: () => set({ templatesOpen: true }) },
    { icon: <TextSearch size={16} />, label: t('find.open'), hint: '⌘F', run: openFind },
    { icon: <Command size={16} />, label: t('palette.open'), hint: '⌘⇧P', run: () => set({ paletteOpen: true }) },
    'divider',
    // the everyday file actions sit at the top level; Open and Save each have a file and a cloud choice
    {
      id: 'open',
      icon: <FolderOpen size={16} />,
      label: t('menu.open'),
      items: [
        { icon: <FolderOpen size={16} />, label: t('menu.openFile'), run: () => void openFile() },
        ...cloud('cloud-open'),
      ],
    },
    {
      id: 'save',
      icon: <Save size={16} />,
      label: t('menu.save'),
      items: [
        {
          icon: <Save size={16} />,
          label: t('menu.saveToFile'),
          hint: '⌘S',
          run: () => {
            const s = useStore.getState();
            saveXDraw(s.boardName, s.elements, s.code);
          },
        },
        ...cloud('cloud-save'),
      ],
    },
    { icon: <ImageIcon size={16} />, label: t('menu.exportImage'), hint: '⌘⇧E', run: () => set({ exportOpen: true }) },
    { icon: <Link2 size={16} />, label: t('menu.share'), run: () => set({ shareOpen: true }) },
    'divider',
    {
      id: 'import',
      icon: <Import size={16} />,
      label: t('menu.import'),
      items: [
        { icon: <Workflow size={16} />, label: 'Mermaid…', run: () => set({ mermaidOpen: true }) },
        { icon: <PencilRuler size={16} />, label: 'Excalidraw…', run: () => set({ importOpen: 'excalidraw' }) },
        { icon: <Shapes size={16} />, label: 'draw.io…', run: () => set({ importOpen: 'drawio' }) },
        { icon: <StickyNote size={16} />, label: 'Miro…', run: () => set({ importOpen: 'miro' }) },
        { icon: <Eraser size={16} />, label: 'Eraser.io…', run: () => set({ importOpen: 'eraser' }) },
      ],
    },
    ...(copilotOffered ? [{ icon: <Sparkles size={16} />, label: t('copilot.button'), hint: '⌘J', run: toggleCopilot }] : []),
    { icon: <Code2 size={16} />, label: t('menu.diagramAsCode'), hint: '⌘K', run: () => set({ panel: 'code' }) },
    // tidies the selection, or the whole board with nothing selected
    ...(viewOnly
      ? []
      : [
          {
            id: 'layout',
            icon: <LayoutArrowDown size={16} />,
            label: t('canvas.autoLayout'),
            items: [
              { icon: <Wand size={16} />, label: t('canvas.layoutAuto'), hint: '⌥⇧L', run: () => void runAction('layout.auto') },
              { icon: <LayoutArrowDown size={16} />, label: t('canvas.layoutVertical'), hint: '⌥⇧V', run: () => void runAction('layout.vertical') },
              { icon: <LayoutArrowRight size={16} />, label: t('canvas.layoutHorizontal'), hint: '⌥⇧H', run: () => void runAction('layout.horizontal') },
            ],
          },
        ]),
    {
      id: 'present',
      icon: <PresentIcon size={16} />,
      label: t('menu.present'),
      items: [
        { icon: <PresentIcon size={16} />, label: t('menu.presentSlides'), hint: '⌥⇧P', run: () => startPresentation(0) },
        { icon: <LayoutGrid size={16} />, label: t('menu.framesOrder'), run: () => set({ panel: 'frames' }) },
      ],
    },
    'divider',
    {
      id: 'view',
      icon: <SunMoon size={16} />,
      label: t('menu.view'),
      items: [
        {
          icon: theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />,
          label: theme === 'dark' ? t('menu.lightMode') : t('menu.darkMode'),
          hint: '⌥⇧D',
          run: () => set({ themeMode: theme === 'dark' ? 'light' : 'dark' }),
        },
        { icon: <Grid3x3 size={16} />, label: grid ? t('menu.hideGrid') : t('menu.showGrid'), hint: 'G', run: () => set({ grid: !grid }) },
        { icon: <MapIcon size={16} />, label: minimap ? t('menu.hideMinimap') : t('menu.showMinimap'), hint: 'M', run: () => set({ minimap: !minimap }) },
        // a single-tap alternative to pinching, where the bottom bar has no room for its zoom buttons
        ...(drill
          ? [
              { icon: <ZoomIn size={16} />, label: t('menu.zoomIn'), hint: '⌘+', run: () => useStore.getState().zoomAt(1.2) },
              { icon: <ZoomOut size={16} />, label: t('menu.zoomOut'), hint: '⌘-', run: () => useStore.getState().zoomAt(1 / 1.2) },
            ]
          : []),
        { icon: <Magnet size={16} />, label: snapOn ? t('menu.disableSnap') : t('menu.snapToGrid'), run: () => set({ snap: !snapOn }) },
        {
          icon: <AlignHorizontalDistributeCenter size={16} />,
          label: smartGuides ? t('menu.smartGuidesOff') : t('menu.smartGuidesOn'),
          run: () => {
            set({ smartGuides: !smartGuides });
            toast(smartGuides ? t('menu.smartGuidesOffToast') : t('menu.smartGuidesOnToast', { key: IS_MAC ? '⌘' : 'Ctrl' }));
          },
        },
        { icon: <ListTree size={16} />, label: t('a11y.elementsList'), hint: '⌥⇧E', run: () => set({ panel: 'elements' }) },
        { icon: <PauseCircle size={16} />, label: animationsPaused ? t('anim.playAll') : t('anim.pauseAll'), hint: '⌥⇧A', run: toggleAnimations },
        ...(viewOnly ? [] : [{ icon: <Sparkle size={16} />, label: autoOn ? t('anim.autoOffLabel') : t('anim.autoLabel'), hint: '⌥⇧M', run: toggleAutoAnimate }]),
        {
          icon: <Keyboard size={16} />,
          label: singleKeyShortcuts() ? t('a11y.singleKeysOff') : t('a11y.singleKeysOn'),
          run: () => {
            const on = !singleKeyShortcuts();
            setSingleKeyShortcuts(on);
            toast(on ? t('a11y.singleKeysOnToast') : t('a11y.singleKeysOffToast'));
          },
        },
        {
          icon: dragPan ? <SquareDashedMousePointer size={16} /> : <Hand size={16} />,
          label: dragPan ? t('menu.dragToSelect') : t('menu.dragToPan'),
          run: () => {
            set({ dragPan: !dragPan });
            toast(dragPan ? t('menu.dragSelectsToast') : t('menu.dragPansToast'));
          },
        },
        // also in the Draw tool's options; here too because on touch screens those open only for a selection
        {
          icon: <Shapes size={16} />,
          label: shapeRecognition ? t('menu.shapeRecognitionOff') : t('menu.shapeRecognitionOn'),
          run: () => {
            set({ shapeRecognition: !shapeRecognition });
            toast(shapeRecognition ? t('menu.shapeRecognitionOffToast') : t('menu.shapeRecognitionOnToast'));
          },
        },
      ],
    },
    {
      id: 'style',
      icon: <Palette size={16} />,
      label: t('menu.style'),
      items: [
        { icon: <Palette size={16} />, label: t('menu.canvasTheme'), run: () => set({ themesOpen: true, themesTab: 'canvas' }) },
        { icon: <Palette size={16} />, label: t('menu.appTheme'), run: () => set({ themesOpen: true, themesTab: 'app' }) },
        { icon: <PenTool size={16} />, label: t('menu.makeSketchy'), run: () => restyleBoard(true) },
        { icon: <Ruler size={16} />, label: t('menu.makeClean'), run: () => restyleBoard(false) },
      ],
    },
    {
      id: 'help',
      icon: <HelpCircle size={16} />,
      label: t('menu.help'),
      items: [
        { icon: <HelpCircle size={16} />, label: t('menu.helpShortcuts'), hint: '?', run: () => set({ helpOpen: true, helpTab: 'start' }) },
        { icon: <Compass size={16} />, label: t('menu.takeTour'), run: () => startTour() },
        { icon: <Download size={16} />, label: t('menu.storage'), run: () => toast(t('menu.storageToast')) },
        { icon: <Share2 size={16} />, label: t('menu.collab'), run: () => set({ shareOpen: true }) },
      ],
    },
    'divider',
    // offered when the browser can install it (Chrome, Edge) or on iPhone/iPad, where it's added from Safari's Share menu
    ...(!installed && (canInstall || isIOS()) ? [{ icon: <MonitorDown size={16} />, label: t('menu.installApp'), run: () => void installApp() }] : []),
    {
      icon: <Trash2 size={16} />,
      label: t('menu.clearCanvas'),
      danger: true,
      run: clearCanvas,
    },
  ];

  const itemButton = (it: Item, closesFlyout = false) => (
    <button
      key={it.label}
      className={`menu-item ${it.danger ? 'danger' : ''}`}
      // moving onto a plain row of the main menu closes an open flyout
      onPointerEnter={(e) => {
        if (!closesFlyout || drill || e.pointerType !== 'mouse') return;
        window.clearTimeout(hoverTimer.current);
        hoverTimer.current = window.setTimeout(() => setSub(null), 150);
      }}
      onClick={() => {
        close();
        it.run();
      }}
    >
      {it.icon}
      <span>{it.label}</span>
      {it.hint && <kbd>{it.hint}</kbd>}
    </button>
  );

  // where a flyout opens: level with its row (relative to the menu button), kept inside the window
  const openGroup = (g: Group, row: HTMLElement) => {
    const base = ref.current!.getBoundingClientRect().top;
    const height = g.items.length * 36 + 12;
    const top = Math.min(row.getBoundingClientRect().top - base - 6, window.innerHeight - base - height - 8);
    setSub({ id: g.id, top: Math.max(0, top) });
  };

  const groupButton = (g: Group) => (
    <button
      key={g.id}
      className={`menu-item has-sub ${sub?.id === g.id ? 'active' : ''}`}
      aria-expanded={sub?.id === g.id}
      onClick={(e) => (sub?.id === g.id && !drill ? setSub(null) : openGroup(g, e.currentTarget))}
      onPointerEnter={(e) => {
        if (drill || e.pointerType !== 'mouse') return;
        const row = e.currentTarget;
        window.clearTimeout(hoverTimer.current);
        hoverTimer.current = window.setTimeout(() => openGroup(g, row), 120);
      }}
      onPointerLeave={() => window.clearTimeout(hoverTimer.current)}
      onKeyDown={(e) => {
        const forward = isRTL() ? 'ArrowLeft' : 'ArrowRight';
        if (e.key !== forward && e.key !== 'Enter' && e.key !== ' ') return;
        if (e.key === forward) openGroup(g, e.currentTarget);
        // the flyout takes focus so its items can be reached with the arrow keys
        focusFirstItem(ref.current, drill ? '.main-dropdown' : '.submenu');
      }}
    >
      {g.icon}
      <span>{g.label}</span>
      <ChevronRight size={14} className="menu-chevron" />
    </button>
  );

  const openSub = sub ? entries.find((e): e is Group => isGroup(e) && e.id === sub.id) : undefined;
  useFitInViewport(dropdown, open, [sub?.id, drill]);
  useFitInViewport(flyout, open && !drill && !!openSub, [sub?.id, sub?.top]);

  return (
    <div
      className="main-menu"
      ref={ref}
      onKeyDown={(e) => {
        onMenuKeyDown(e);
        if (e.key !== 'Escape' && !(e.key === (isRTL() ? 'ArrowRight' : 'ArrowLeft') && sub)) return;
        e.stopPropagation();
        const inSub = (e.target as HTMLElement).closest('.submenu');
        if (sub) setSub(null);
        else close();
        // keep keyboard focus where the person was: the group row, or the menu button
        if (inSub) ref.current?.querySelector<HTMLElement>('.menu-item.has-sub.active')?.focus();
        else ref.current?.querySelector<HTMLElement>(':scope > button')?.focus();
      }}
    >
      <button
        className="island icon-btn"
        onClick={(e) => {
          if (open) return close();
          setOpen(true);
          // opened from the keyboard: start on the first item
          if (e.detail === 0) focusFirstItem(ref.current, '.main-dropdown');
        }}
        title={t('menu.menu')}
        aria-label={t('menu.menu')}
        data-tour="menu"
        aria-expanded={open}
      >
        <Menu size={18} />
      </button>
      {open && (
        <div className="dropdown island main-dropdown" ref={dropdown} onPointerLeave={() => window.clearTimeout(hoverTimer.current)}>
          {drill && openSub ? (
            <>
              <button className="menu-item menu-back" onClick={() => setSub(null)}>
                <ChevronLeft size={16} />
                <span>{openSub.label}</span>
              </button>
              <hr />
              {openSub.items.map((it) => itemButton(it))}
            </>
          ) : (
            <>
              {entries.map((e, i) => (e === 'divider' ? <hr key={`hr-${i}`} /> : isGroup(e) ? groupButton(e) : itemButton(e, true)))}
              <hr />
              <LanguagePicker />
            </>
          )}
        </div>
      )}
      {open && !drill && openSub && (
        <div className="dropdown island submenu" ref={flyout} style={{ top: sub!.top }} onPointerEnter={() => window.clearTimeout(hoverTimer.current)}>
          {openSub.items.map((it) => itemButton(it))}
        </div>
      )}
    </div>
  );
}

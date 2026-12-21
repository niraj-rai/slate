import {
  Bold,
  BookOpen,
  ScanSearch,
  Italic,
  Strikethrough,
  Underline,
  Keyboard,
  ListTree,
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
  ArrowRight,
  ArrowUp,
  ArrowUpToLine,
  Circle,
  ClipboardPaste,
  CloudDownload,
  CloudUpload,
  Code2,
  FileCode2,
  Compass,
  Copy,
  CopyPlus,
  Cylinder,
  Diamond,
  Eraser,
  FilePlus2,
  FolderOpen,
  Frame,
  Grid3x3,
  Group,
  Hand,
  HelpCircle,
  Image as ImageIcon,
  LayoutArrowDown,
  Wand,
  LayoutArrowRight,
  LayoutGrid,
  LayoutTemplate,
  Link2,
  Lock,
  Magnet,
  Map as MapIcon,
  Maximize,
  Minus,
  MousePointer2,
  Palette,
  PauseCircle,
  Pencil,
  PenTool,
  PencilLine,
  Presentation,
  Redo2,
  Ruler,
  Save,
  Scan,
  Scissors,
  Shapes,
  Sparkle,
  Sparkles,
  Square,
  SquareMousePointer,
  StickyNote,
  SunMoon,
  TextCursorInput,
  TextSearch,
  Trash2,
  Type,
  Undo2,
  Ungroup,
  Wand2,
  Workflow,
  List,
  ListOrdered,
  Table as TableIcon,
  BookKey,
  BetweenHorizontalEnd,
  BetweenVerticalEnd,
  PanelTop,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from 'lucide-react';
import type { ToolType } from '../types';
import { canRedo, canUndo, useStore, type Store } from '../store/store';
import { saveXDraw } from '../lib/export';
import { zoomToFit } from '../lib/viewport';
import { startPresentation } from '../lib/presentation';
import { toggleAnimations, toggleAutoAnimate } from '../lib/animationControl';
import { isLinear } from '../lib/element';
import { clearCanvas, copySelection, deleteSelection, insertImage, openFile, openFind, restyleBoard } from '../lib/boardActions';
import { createBoard } from '../store/boards';
import { TEMPLATES } from '../templates/templates';
import { insertTemplate } from '../templates/insert';
import { startTour } from '../ui/tourControl';
import { t, type TKey } from '../i18n';
import { setSingleKeyShortcuts, singleKeyShortcuts } from '../a11y/prefs';
import { canEditTable, insertTableIn, placeTable, richTargets, tableAction, textTargets, toggleListOn, toggleTableHeader, toggleTextFlag } from '../lib/textActions';
import { pasteFromClipboard } from '../lib/paste';
import { legendFromDiagram, legendScope, placeLegend, selectedLegend } from '../lib/legendActions';
import { openLegendEditor } from '../ui/legendEditorControl';
import { toggleCopilot } from '../store/copilotDock';
import { autoLayout } from '../lib/autoLayoutRun';
import { convertToCode } from '../lib/convertToCode';

/**
 * Every user action in one list. The command palette lists them, and the keyboard shortcuts
 * run them through {@link runAction}, so a shortcut and its palette row do the same thing.
 */

export type ActionGroup = 'tools' | 'edit' | 'text' | 'arrange' | 'view' | 'panels' | 'file' | 'theme' | 'present' | 'templates' | 'help';

export interface Action {
  id: string;
  label: string;
  group: ActionGroup;
  icon: LucideIcon;
  /** Shortcut, written Mac-style (⌘ ⇧ ⌥) and shown per platform. */
  keys?: string;
  /** Other words the palette matches, e.g. "pan" for the hand tool. */
  keywords?: string;
  /** How many selected elements it needs (greyed out in the palette with fewer). */
  needsSelection?: number;
  /** Extra condition for running it (e.g. something to undo). */
  enabled?: (s: Store) => boolean;
  run: () => void;
}

const st = () => useStore.getState();
const set = (partial: Parameters<Store['set']>[0]) => st().set(partial);
const togglePanel = (panel: NonNullable<Store['panel']>) => set({ panel: st().panel === panel ? null : panel });
const selected = () => {
  const s = st();
  return s.elements.filter((e) => s.selectedIds.includes(e.id));
};

/** Flip direction: a selection of arrows and lines only, with one that isn't locked, on an editable board. */
export const canFlip = (s: Pick<Store, 'elements' | 'selectedIds' | 'viewOnly'>) => {
  if (s.viewOnly) return false;
  const sel = s.elements.filter((e) => s.selectedIds.includes(e.id));
  return sel.length > 0 && sel.every(isLinear) && sel.some((e) => !e.locked);
};

/** Auto-layout needs something on an editable board. */
const canLayout = (s: Store) => !s.viewOnly && s.presenting === null && s.elements.length > 0;

const TOOLS: { tool: ToolType; icon: LucideIcon; keys: string; keywords?: string }[] = [
  { tool: 'selection', icon: MousePointer2, keys: 'V · 1', keywords: 'pointer move' },
  { tool: 'hand', icon: Hand, keys: 'H', keywords: 'pan move' },
  { tool: 'rectangle', icon: Square, keys: 'R · 2', keywords: 'box square shape' },
  { tool: 'diamond', icon: Diamond, keys: 'D · 3', keywords: 'decision rhombus shape' },
  { tool: 'ellipse', icon: Circle, keys: 'O · 4', keywords: 'circle oval shape' },
  { tool: 'cylinder', icon: Cylinder, keys: 'C', keywords: 'database storage shape' },
  { tool: 'arrow', icon: ArrowRight, keys: 'A · 5', keywords: 'connector connect' },
  { tool: 'line', icon: Minus, keys: 'L · 6', keywords: 'connector' },
  { tool: 'freedraw', icon: Pencil, keys: 'P · 7', keywords: 'freehand draw pencil' },
  { tool: 'text', icon: Type, keys: 'T · 8', keywords: 'write label' },
  { tool: 'sticky', icon: StickyNote, keys: 'S', keywords: 'note post-it' },
  { tool: 'table', icon: TableIcon, keys: 'B', keywords: 'grid rows columns cells spreadsheet' },
  { tool: 'legend', icon: BookKey, keys: 'Y', keywords: 'key legend colours shapes symbols meaning diagram' },
  { tool: 'frame', icon: Frame, keys: 'F', keywords: 'slide section' },
  { tool: 'eraser', icon: Eraser, keys: 'E · 0', keywords: 'remove' },
  { tool: 'laser', icon: Wand2, keys: 'K', keywords: 'pointer present' },
];

const ALIGN = [
  ['left', AlignStartVertical],
  ['hcenter', AlignCenterVertical],
  ['right', AlignEndVertical],
  ['top', AlignStartHorizontal],
  ['vcenter', AlignCenterHorizontal],
  ['bottom', AlignEndHorizontal],
] as const;

const IMPORTS = [
  ['mermaid', Workflow],
  ['excalidraw', PenTool],
  ['drawio', Shapes],
  ['miro', StickyNote],
  ['eraser', Eraser],
] as const;

/** Builds an action whose label comes from the strings table (`action.<id>`). */
function a(id: string, group: ActionGroup, icon: LucideIcon, run: () => void, extra: Partial<Action> = {}): Action {
  return withLabel({ id, group, icon, run, ...extra }, () => t(`action.${id}` as TKey));
}

/** The list is built once, so labels are getters that translate into the current language when read. */
function withLabel(action: Omit<Action, 'label'>, label: () => string): Action {
  return Object.defineProperty(action, 'label', { get: label, enumerable: true, configurable: true }) as Action;
}

export const ACTIONS: Action[] = [
  // tools
  ...TOOLS.map(({ tool, icon, keys, keywords }) => a(`tool.${tool}`, 'tools', icon, () => st().setTool(tool), { keys, keywords: `tool ${keywords ?? ''}` })),
  a('penMode', 'tools', PencilLine, () => {
    const on = !st().penMode;
    set({ penMode: on });
    st().toast(t(on ? 'canvas.penModeOn' : 'canvas.penModeOff'));
  }, { keywords: 'stylus apple pencil palm rejection touch finger draw' }),
  a('tool.lock', 'tools', Lock, () => set({ toolLocked: !st().toolLocked }), { keys: 'Q', keywords: 'sticky tool lock' }),
  a('insertImage', 'tools', ImageIcon, () => void insertImage(), { keywords: 'picture photo upload' }),
  a('insertTableShape', 'tools', TableIcon, () => void placeTable(), { keywords: 'table grid rows columns cells spreadsheet', enabled: (s) => !s.viewOnly && s.presenting === null }),
  a('insertLegend', 'tools', BookKey, () => void placeLegend(), { keywords: 'legend key colours shapes lines symbols meaning diagram', enabled: (s) => !s.viewOnly && s.presenting === null }),
  a('legend.generate', 'tools', Sparkles, () => legendFromDiagram(), { keywords: 'legend key generate auto colours shapes lines', enabled: (s) => !s.viewOnly && s.presenting === null && (!!selectedLegend(s) || legendScope(s).length > 0) }),
  a('legend.edit', 'tools', BookKey, () => openLegendEditor(), { enabled: (s) => !!selectedLegend(s), keywords: 'legend key items rename' }),

  // edit
  a('undo', 'edit', Undo2, () => st().undo(), { keys: '⌘Z', enabled: canUndo }),
  a('redo', 'edit', Redo2, () => st().redo(), { keys: '⌘⇧Z', enabled: canRedo }),
  a('selectAll', 'edit', SquareMousePointer, () => set({ selectedIds: st().elements.map((x) => x.id), tool: 'selection' }), { keys: '⌘A', enabled: (s) => s.elements.length > 0 }),
  a('duplicate', 'edit', CopyPlus, () => st().duplicateSelected(), { keys: '⌘D', needsSelection: 1 }),
  a('copy', 'edit', Copy, () => void copySelection(), { keys: '⌘C', needsSelection: 1 }),
  a('cut', 'edit', Scissors, () => void copySelection(true), { keys: '⌘X', needsSelection: 1 }),
  a('paste', 'edit', ClipboardPaste, () => void pasteFromClipboard(), { keys: '⌘V', enabled: (s) => !s.viewOnly && s.presenting === null }),
  a('delete', 'edit', Trash2, deleteSelection, { keys: 'Delete', needsSelection: 1, keywords: 'remove erase' }),
  a('editText', 'edit', TextCursorInput, () => set({ editingId: st().selectedIds[0] }), { keys: 'Enter', enabled: (s) => s.selectedIds.length === 1, keywords: 'label rename' }),
  a('group', 'edit', Group, () => st().group(), { keys: '⌘G', needsSelection: 2 }),
  a('ungroup', 'edit', Ungroup, () => st().ungroup(), { keys: '⌘⇧G', needsSelection: 1, enabled: () => selected().some((e) => e.groupIds.length > 0) }),
  a('lock', 'edit', Lock, () => st().toggleLock(), { keys: '⌘⇧L', needsSelection: 1, keywords: 'unlock pin' }),
  a('flipDirection', 'edit', ArrowLeftRight, () => st().flipDirection(), { keys: '⇧F', enabled: canFlip, keywords: 'reverse swap arrow connector line direction arrowheads' }),

  // text formatting: the selected text boxes and labels, or the text being edited
  a('text.bold', 'text', Bold, () => void toggleTextFlag('bold'), { keys: '⌘B', enabled: (s) => textTargets(s).length > 0, keywords: 'format strong weight' }),
  a('text.italic', 'text', Italic, () => void toggleTextFlag('italic'), { keys: '⌘I', enabled: (s) => textTargets(s).length > 0, keywords: 'format emphasis slant' }),
  a('text.underline', 'text', Underline, () => void toggleTextFlag('underline'), { keys: '⌘U', enabled: (s) => textTargets(s).length > 0, keywords: 'format' }),
  a('text.strikethrough', 'text', Strikethrough, () => void toggleTextFlag('strikethrough'), { keys: '⌘⇧X', enabled: (s) => textTargets(s).length > 0, keywords: 'format strike cross out' }),
  // lists and tables in notes and text boxes, and rows and columns of tables
  a('text.bulletList', 'text', List, () => void toggleListOn('bullet'), { keys: '⌘⇧8', enabled: (s) => richTargets(s).length > 0, keywords: 'bullets unordered list points' }),
  a('text.numberedList', 'text', ListOrdered, () => void toggleListOn('ordered'), { keys: '⌘⇧7', enabled: (s) => richTargets(s).length > 0, keywords: 'numbers ordered list steps' }),
  a('text.insertTable', 'text', TableIcon, () => void insertTableIn(3, 3), { enabled: (s) => richTargets(s).length === 1, keywords: 'grid rows columns cells sticky note' }),
  a('table.rowBelow', 'text', BetweenHorizontalEnd, () => void tableAction('rowBelow'), { enabled: canEditTable, keywords: 'insert add row' }),
  a('table.colRight', 'text', BetweenVerticalEnd, () => void tableAction('colRight'), { enabled: canEditTable, keywords: 'insert add column' }),
  a('table.deleteRow', 'text', Trash2, () => void tableAction('deleteRow'), { enabled: canEditTable, keywords: 'remove row' }),
  a('table.deleteCol', 'text', Trash2, () => void tableAction('deleteCol'), { enabled: canEditTable, keywords: 'remove column' }),
  a('table.header', 'text', PanelTop, () => void toggleTableHeader(), { enabled: canEditTable, keywords: 'heading first row bold' }),

  // arrange: layers, alignment and spacing
  a('bringForward', 'arrange', ArrowUp, () => st().bringForward(false), { keys: '⌘]', needsSelection: 1, keywords: 'layer order raise' }),
  a('bringToFront', 'arrange', ArrowUpToLine, () => st().bringForward(true), { keys: '⌘⇧]', needsSelection: 1, keywords: 'layer order top' }),
  a('sendBackward', 'arrange', ArrowDown, () => st().sendBackward(false), { keys: '⌘[', needsSelection: 1, keywords: 'layer order lower' }),
  a('sendToBack', 'arrange', ArrowDownToLine, () => st().sendBackward(true), { keys: '⌘⇧[', needsSelection: 1, keywords: 'layer order bottom' }),
  ...ALIGN.map(([mode, icon]) => a(`align.${mode}`, 'arrange', icon, () => st().align(mode), { needsSelection: 2 })),
  a('distribute.h', 'arrange', AlignHorizontalDistributeCenter, () => st().distribute('h'), { needsSelection: 3, keywords: 'space evenly' }),
  a('distribute.v', 'arrange', AlignVerticalDistributeCenter, () => st().distribute('v'), { needsSelection: 3, keywords: 'space evenly' }),
  // the selection, or the whole board with nothing selected; Copilot's actions run these too
  a('layout.auto', 'arrange', Wand, () => void autoLayout('auto'), { keys: '⌥⇧L', keywords: 'auto layout tidy organise organize arrange tree flow clean up neaten', enabled: canLayout }),
  a('layout.vertical', 'arrange', LayoutArrowDown, () => void autoLayout('down'), { keys: '⌥⇧V', keywords: 'auto layout tidy organise organize arrange tree flow vertical top bottom down', enabled: canLayout }),
  a('layout.horizontal', 'arrange', LayoutArrowRight, () => void autoLayout('right'), { keys: '⌥⇧H', keywords: 'auto layout tidy organise organize arrange tree flow horizontal left right', enabled: canLayout }),

  // view
  a('zoomIn', 'view', ZoomIn, () => st().zoomAt(1.2), { keys: '⌘=' }),
  a('zoomOut', 'view', ZoomOut, () => st().zoomAt(1 / 1.2), { keys: '⌘-' }),
  a('zoomReset', 'view', Scan, () => st().setViewport({ zoom: 1 }), { keys: '⌘0', keywords: 'actual size' }),
  a('zoomFit', 'view', Maximize, () => zoomToFit(), { keys: '⇧1', keywords: 'whole board' }),
  a('zoomSelection', 'view', Maximize, () => zoomToFit(selected()), { keys: '⇧2', needsSelection: 1 }),
  a('find', 'view', TextSearch, openFind, { keys: '⌘F', keywords: 'search text' }),
  a('grid', 'view', Grid3x3, () => set({ grid: !st().grid }), { keys: 'G' }),
  a('minimap', 'view', MapIcon, () => set({ minimap: !st().minimap }), { keys: 'M', keywords: 'overview' }),
  a('snap', 'view', Magnet, () => set({ snap: !st().snap })),
  a('smartGuides', 'view', AlignHorizontalDistributeCenter, () => set({ smartGuides: !st().smartGuides }), { keywords: 'alignment snap guides spacing distribute smart lines' }),
  a('animations', 'view', PauseCircle, toggleAnimations, { keys: '⌥⇧A', keywords: 'animation motion pause play stop moving' }),
  a('autoAnimate', 'view', Sparkle, toggleAutoAnimate, { keys: '⌥⇧M', keywords: 'animate animation motion flow dots arrows connectors data flow moving', enabled: (s) => !s.viewOnly && s.elements.some(isLinear) }),
  a('darkMode', 'view', SunMoon, () => set({ themeMode: st().theme === 'dark' ? 'light' : 'dark' }), { keys: '⌥⇧D', keywords: 'light theme night' }),

  // panels
  a('panel.code', 'panels', Code2, () => togglePanel('code'), { keys: '⌘K', keywords: 'mermaid dsl diagram code' }),
  // the selection, or the whole board with nothing selected
  a('convertToCode', 'panels', FileCode2, () => void convertToCode(), {
    keywords: 'convert drawing diagram to code dsl mermaid export text hand drawn',
    enabled: (s) => s.elements.length > 0 && s.presenting === null,
  }),
  a('panel.ai', 'panels', Sparkles, toggleCopilot, { keys: '⌘J', keywords: 'copilot generate claude assistant' }),
  a('panel.library', 'panels', Shapes, () => togglePanel('library'), { keywords: 'icons aws azure gcp' }),
  a('panel.frames', 'panels', LayoutGrid, () => togglePanel('frames'), { keywords: 'slides order' }),
  a('panel.elements', 'panels', ListTree, () => togglePanel('elements'), { keys: '⌥⇧E', keywords: 'accessibility screen reader list shapes outline' }),
  a('singleKeys', 'panels', Keyboard, () => {
    const on = !singleKeyShortcuts();
    setSingleKeyShortcuts(on);
    st().toast(t(on ? 'a11y.singleKeysOnToast' : 'a11y.singleKeysOffToast'));
  }, { keywords: 'accessibility speech letter keys' }),
  a('help', 'panels', HelpCircle, () => set({ helpOpen: !st().helpOpen, helpTab: 'shortcuts' }), { keys: '?', keywords: 'keyboard shortcuts' }),

  // file
  a('newBoard', 'file', FilePlus2, () => void createBoard()),
  a('myBoards', 'file', LayoutGrid, () => set({ boardsOpen: true })),
  a('openFile', 'file', FolderOpen, () => void openFile(), { keywords: 'xdraw excalidraw drawio' }),
  a('save', 'file', Save, () => {
    const s = st();
    saveXDraw(s.boardName, s.elements, s.code);
  }, { keys: '⌘S', keywords: 'download xdraw' }),
  a('cloudOpen', 'file', CloudDownload, () => set({ cloudOpen: 'open' }), { keywords: 'google drive onedrive dropbox' }),
  a('cloudSave', 'file', CloudUpload, () => set({ cloudOpen: 'save' }), { keywords: 'google drive onedrive dropbox' }),
  a('export', 'file', ImageIcon, () => set({ exportOpen: true }), { keys: '⌘⇧E', keywords: 'png svg' }),
  a('share', 'file', Link2, () => set({ shareOpen: true }), { keywords: 'link' }),
  ...IMPORTS.map(([src, icon]) => a(`import.${src}`, 'file', icon, () => (src === 'mermaid' ? set({ mermaidOpen: true }) : set({ importOpen: src })), { keywords: 'import' })),
  a('clear', 'file', Trash2, clearCanvas, { enabled: (s) => s.elements.length > 0, keywords: 'empty reset' }),

  // theme
  a('canvasTheme', 'theme', Palette, () => set({ themesOpen: true, themesTab: 'canvas' }), { keywords: 'background colours' }),
  a('appTheme', 'theme', Palette, () => set({ themesOpen: true, themesTab: 'app' }), { keywords: 'accent colours' }),
  a('sketchy', 'theme', PenTool, () => restyleBoard(true), { keywords: 'hand drawn rough' }),
  a('clean', 'theme', Ruler, () => restyleBoard(false), { keywords: 'neat architect' }),

  // present, templates, help
  a('present', 'present', Presentation, () => startPresentation(0), { keys: '⌥⇧P', keywords: 'slides' }),
  a('templates', 'templates', LayoutTemplate, () => set({ templatesOpen: true })),
  ...TEMPLATES.map((tpl) =>
    withLabel(
      {
        id: `template.${tpl.id}`,
        group: 'templates' as const,
        icon: LayoutTemplate,
        keywords: `${tpl.category} ${tpl.tags ?? ''}`,
        run: () => void insertTemplate(tpl),
      },
      () => t('action.template', { name: tpl.name }),
    ),
  ),
  a('tour', 'help', Compass, () => startTour(), { keywords: 'walkthrough onboarding' }),
  a('guide', 'help', BookOpen, () => set({ helpOpen: true, helpTab: 'diagrams' }), { keywords: 'knowledge center diagram types uml notation learn' }),
  a('panel.explain', 'help', ScanSearch, () => togglePanel('explain'), { keywords: 'explain read diagram notation what does this mean' }),
];

const BY_ID = new Map(ACTIONS.map((x) => [x.id, x]));

export const getAction = (id: string) => BY_ID.get(id);

/** Whether the action can run now: enough is selected and its own condition holds. */
export function isEnabled(action: Action, s: Store = st()): boolean {
  if (action.needsSelection && s.selectedIds.length < action.needsSelection) return false;
  return action.enabled ? action.enabled(s) : true;
}

/** Runs an action by id when it is enabled. Returns whether it ran. */
export function runAction(id: string): boolean {
  const action = BY_ID.get(id);
  if (!action || !isEnabled(action)) return false;
  action.run();
  return true;
}

// ---------- recently used (from the palette) ----------

const RECENT_KEY = 'slate:recent-actions';
const RECENT_MAX = 6;

export function loadRecent(): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string' && BY_ID.has(id)).slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

export function pushRecent(id: string) {
  const ids = [id, ...loadRecent().filter((x) => x !== id)].slice(0, RECENT_MAX);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(ids));
  } catch {
    /* storage full or blocked */
  }
}

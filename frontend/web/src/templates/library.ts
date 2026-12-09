import type { StyleDefaults, XElement } from '../types';
import type { TKey } from '../i18n';
import { type Kit, TINT, grouped, mk } from './kit';
import * as ui from './mockups';

/*
 * The built-in shape library: ready-made pieces for process diagrams, device frames and UI
 * widgets, listed in the library panel's Shapes tab. Each item builds ordinary editable elements in
 * the current look; dropped on the board they arrive grouped, so they move as one.
 */

export interface ShapeItem {
  id: string;
  nameKey: TKey;
  /** Extra search words (English). */
  tags?: string;
  build: (h: Kit) => XElement[];
}
export interface ShapeGroup {
  id: string;
  labelKey: TKey;
  items: ShapeItem[];
}

const scr = (w: number, h: number): ui.Screen => ({ x: 0, y: 0, w, h });

/* ---------- BPMN ---------- */

const bpmn: ShapeItem[] = [
  { id: 'bpmn-start', nameKey: 'library.shapeStartEvent', tags: 'bpmn circle', build: (h) => [h.shape('ellipse', 0, 0, 48, 48, '', { bg: TINT.green[1], stroke: TINT.green[0] })] },
  {
    id: 'bpmn-intermediate',
    nameKey: 'library.shapeIntermediateEvent',
    tags: 'bpmn timer message',
    build: (h) => [h.shape('ellipse', 0, 0, 48, 48, '', { bg: TINT.yellow[1], stroke: TINT.yellow[0] }), h.shape('ellipse', 5, 5, 38, 38, '', { stroke: TINT.yellow[0] })],
  },
  { id: 'bpmn-end', nameKey: 'library.shapeEndEvent', tags: 'bpmn circle', build: (h) => [h.shape('ellipse', 0, 0, 48, 48, '', { bg: TINT.red[1], stroke: TINT.red[0], strokeWidth: 4 })] },
  { id: 'bpmn-task', nameKey: 'library.shapeTask', tags: 'bpmn activity process', build: (h) => [h.shape('rectangle', 0, 0, 160, 80, 'Task', { bg: TINT.blue[1], stroke: TINT.blue[0], roundness: true })] },
  {
    id: 'bpmn-gateway',
    nameKey: 'library.shapeExclusiveGateway',
    tags: 'bpmn decision xor',
    build: (h) => [h.shape('diamond', 0, 0, 64, 64, '✕', { bg: TINT.yellow[1], stroke: TINT.yellow[0], fontSize: 22 })],
  },
  {
    id: 'bpmn-parallel',
    nameKey: 'library.shapeParallelGateway',
    tags: 'bpmn fork join and',
    build: (h) => [h.shape('diamond', 0, 0, 64, 64, '+', { bg: TINT.yellow[1], stroke: TINT.yellow[0], fontSize: 28 })],
  },
  {
    id: 'bpmn-pool',
    nameKey: 'library.shapePool',
    tags: 'bpmn lanes participant',
    build: (h) => [
      h.shape('rectangle', 0, 0, 40, 280, 'Pool', { bg: TINT.gray[1], stroke: TINT.gray[0], roundness: false, fontSize: 14 }),
      h.shape('rectangle', 40, 0, 40, 140, 'Lane 1', { bg: TINT.gray[1], stroke: TINT.gray[0], roundness: false, fontSize: 12 }),
      h.shape('rectangle', 40, 140, 40, 140, 'Lane 2', { bg: TINT.gray[1], stroke: TINT.gray[0], roundness: false, fontSize: 12 }),
      h.shape('rectangle', 80, 0, 640, 140, '', { stroke: TINT.gray[0], roundness: false }),
      h.shape('rectangle', 80, 140, 640, 140, '', { stroke: TINT.gray[0], roundness: false }),
    ],
  },
  {
    id: 'bpmn-data',
    nameKey: 'library.shapeDataObject',
    tags: 'bpmn document file',
    build: (h) => [h.shape('rectangle', 0, 0, 56, 72, '', { stroke: TINT.gray[0], roundness: false }), ...h.icon(12, 20, 32, 'lucide:file-text', TINT.gray[0])],
  },
];

/* ---------- business ---------- */

const lanes = (h: Kit, vertical: boolean): XElement[] => {
  const names = ['Customer', 'Sales', 'Operations'];
  const fills = [TINT.blue, TINT.green, TINT.orange];
  return names.flatMap((n, i) => {
    const [stroke, fill] = fills[i];
    return vertical
      ? [h.shape('rectangle', i * 240, 0, 240, 50, n, { bg: fill, stroke, roundness: false, fontSize: 16 }), h.shape('rectangle', i * 240, 50, 240, 550, '', { stroke, roundness: false })]
      : [h.shape('rectangle', 0, i * 160, 140, 160, n, { bg: fill, stroke, roundness: false, fontSize: 16 }), h.shape('rectangle', 140, i * 160, 760, 160, '', { stroke, roundness: false })];
  });
};

const business: ShapeItem[] = [
  { id: 'lanes-h', nameKey: 'library.shapeLanesHorizontal', tags: 'swimlane swim lanes rows', build: (h) => lanes(h, false) },
  { id: 'lanes-v', nameKey: 'library.shapeLanesVertical', tags: 'swimlane swim lanes columns', build: (h) => lanes(h, true) },
  {
    id: 'cross-functional',
    nameKey: 'library.shapeCrossFunctional',
    tags: 'swimlane phases grid',
    build: (h) => [
      h.shape('rectangle', 140, 0, 380, 44, 'Phase 1', { bg: TINT.gray[1], stroke: TINT.gray[0], roundness: false, fontSize: 16 }),
      h.shape('rectangle', 520, 0, 380, 44, 'Phase 2', { bg: TINT.gray[1], stroke: TINT.gray[0], roundness: false, fontSize: 16 }),
      ...lanes(h, false).slice(0, 4).map((e) => ({ ...e, y: e.y + 44 })),
      h.line([[520, 0], [520, 364]], '#868e96', 'none', 1.5, 'dashed'),
    ],
  },
  {
    id: 'fishbone',
    nameKey: 'library.shapeFishbone',
    tags: 'ishikawa cause effect',
    build: (h) => [
      h.line([[0, 150], [520, 150]], '#1e1e1e', 'arrow', 3),
      h.shape('rectangle', 520, 110, 160, 80, 'Problem', { bg: TINT.red[1], stroke: TINT.red[0] }),
      ...[0, 1, 2].flatMap((i) => [h.line([[60 + i * 160, 20], [160 + i * 160, 150]], '#495057'), h.line([[60 + i * 160, 280], [160 + i * 160, 150]], '#495057')]),
      ...['Cause', 'Cause', 'Cause'].flatMap((t, i) => [h.text(30 + i * 160, -10, t, 16, '#1971c2'), h.text(30 + i * 160, 284, t, 16, '#1971c2')]),
    ],
  },
  {
    id: 'funnel',
    nameKey: 'library.shapeFunnel',
    tags: 'sales stages conversion',
    build: (h) => [TINT.blue, TINT.teal, TINT.green, TINT.orange].map(([stroke, fill], i) => h.shape('rectangle', i * 50, i * 70, 500 - i * 100, 62, `Stage ${i + 1}`, { bg: fill, stroke, fontSize: 16 })),
  },
  {
    id: 'pyramid',
    nameKey: 'library.shapePyramid',
    tags: 'levels hierarchy',
    build: (h) => [TINT.purple, TINT.blue, TINT.teal, TINT.green].map(([stroke, fill], i) => h.shape('rectangle', 180 - i * 60, i * 70, 140 + i * 120, 62, `Level ${i + 1}`, { bg: fill, stroke, fontSize: 16 })),
  },
  {
    id: 'timeline',
    nameKey: 'library.shapeTimeline',
    tags: 'milestones dates',
    build: (h) => [
      h.line([[0, 40], [640, 40]], '#495057', 'arrow', 3),
      ...[0, 1, 2, 3].flatMap((i) => [h.shape('ellipse', 60 + i * 150, 30, 20, 20, '', { bg: '#1971c2', stroke: '#1971c2' }), h.text(40 + i * 150, 64, `Milestone ${i + 1}`, 14, '#495057'), h.text(54 + i * 150, 0, `Q${i + 1}`, 16)]),
    ],
  },
  {
    id: 'venn',
    nameKey: 'library.shapeVenn',
    tags: 'overlap circles sets',
    build: (h) => [h.shape('ellipse', 0, 0, 260, 260, '', { bg: TINT.blue[1], stroke: TINT.blue[0], opacity: 70 }), h.shape('ellipse', 160, 0, 260, 260, '', { bg: TINT.orange[1], stroke: TINT.orange[0], opacity: 70 })],
  },
  {
    id: 'matrix',
    nameKey: 'library.shapeMatrix',
    tags: '2x2 quadrant grid priority',
    build: (h) => ['#fff5f5', '#e7f5ff', '#fff9db', '#f8f9fa'].map((bg, i) => h.shape('rectangle', (i % 2) * 260, Math.floor(i / 2) * 200, 250, 190, `Quadrant ${i + 1}`, { bg, stroke: '#495057', fontSize: 16 })),
  },
];

/* ---------- devices ---------- */

const blank = (kind: ui.DeviceKind, o: ui.Orientation) => (h: Kit) => {
  const d = ui.device(h, kind, o);
  return [...d.els, ...ui.statusBar(h, d.screen, kind === 'android' || kind === 'android-tablet' ? 'android' : 'ios')];
};

const devices: ShapeItem[] = [
  { id: 'iphone-portrait', nameKey: 'library.shapeIphonePortrait', tags: 'ios phone mobile', build: blank('iphone', 'portrait') },
  { id: 'iphone-landscape', nameKey: 'library.shapeIphoneLandscape', tags: 'ios phone mobile', build: blank('iphone', 'landscape') },
  { id: 'android-portrait', nameKey: 'library.shapeAndroidPortrait', tags: 'phone mobile', build: blank('android', 'portrait') },
  { id: 'android-landscape', nameKey: 'library.shapeAndroidLandscape', tags: 'phone mobile', build: blank('android', 'landscape') },
  { id: 'ipad-portrait', nameKey: 'library.shapeIpadPortrait', tags: 'ios tablet', build: blank('ipad', 'portrait') },
  { id: 'ipad-landscape', nameKey: 'library.shapeIpadLandscape', tags: 'ios tablet', build: blank('ipad', 'landscape') },
  { id: 'android-tablet-portrait', nameKey: 'library.shapeAndroidTabletPortrait', tags: 'tablet', build: blank('android-tablet', 'portrait') },
  { id: 'android-tablet-landscape', nameKey: 'library.shapeAndroidTabletLandscape', tags: 'tablet', build: blank('android-tablet', 'landscape') },
  { id: 'browser', nameKey: 'library.shapeBrowser', tags: 'web website chrome safari window', build: (h) => ui.browser(h).els },
  { id: 'desktop-window', nameKey: 'library.shapeDesktopWindow', tags: 'app mac windows', build: (h) => ui.desktopWindow(h).els },
];

/* ---------- mobile UI ---------- */

const mobile: ShapeItem[] = [
  { id: 'status-ios', nameKey: 'library.shapeStatusBarIos', tags: 'iphone time battery wifi', build: (h) => ui.statusBar(h, scr(390, 50), 'ios') },
  { id: 'status-android', nameKey: 'library.shapeStatusBarAndroid', tags: 'time battery wifi', build: (h) => ui.statusBar(h, scr(400, 40), 'android') },
  { id: 'nav-ios', nameKey: 'library.shapeNavBarIos', tags: 'iphone header title back', build: (h) => ui.navBar(h, scr(390, 0), 0, 'Title', { back: true, action: 'lucide:plus' }) },
  { id: 'nav-android', nameKey: 'library.shapeTopAppBar', tags: 'header title menu material', build: (h) => ui.navBar(h, scr(400, 0), 0, 'Title', { os: 'android', action: 'lucide:search' }) },
  {
    id: 'tabbar-ios',
    nameKey: 'library.shapeTabBar',
    tags: 'iphone bottom tabs',
    build: (h) => ui.tabBar(h, scr(390, 84), [['lucide:house', 'Home'], ['lucide:search', 'Search'], ['lucide:heart', 'Saved'], ['lucide:user', 'Profile']], 0, 'ios'),
  },
  {
    id: 'tabbar-android',
    nameKey: 'library.shapeBottomNav',
    tags: 'bottom navigation material',
    build: (h) => ui.tabBar(h, scr(400, 80), [['lucide:house', 'Home'], ['lucide:search', 'Search'], ['lucide:bell', 'Alerts'], ['lucide:user', 'Profile']], 0, 'android'),
  },
  { id: 'button-primary', nameKey: 'library.shapeButtonPrimary', tags: 'cta action', build: (h) => [ui.button(h, 0, 0, 200, 'Continue')] },
  { id: 'button-secondary', nameKey: 'library.shapeButtonSecondary', tags: 'outline', build: (h) => [ui.button(h, 0, 0, 200, 'Cancel', 'secondary')] },
  { id: 'input', nameKey: 'library.shapeTextField', tags: 'input form text box', build: (h) => ui.input(h, 0, 0, 300, 'Label', 'Placeholder') },
  { id: 'search', nameKey: 'library.shapeSearchBar', tags: 'find', build: (h) => ui.searchBar(h, 0, 0, 300) },
  { id: 'dropdown', nameKey: 'library.shapeDropdown', tags: 'select menu picker', build: (h) => ui.dropdown(h, 0, 0, 300) },
  { id: 'list-item', nameKey: 'library.shapeListItem', tags: 'row cell table', build: (h) => ui.listItem(h, 0, 0, 390, 'Title', 'Supporting text') },
  { id: 'card', nameKey: 'library.shapeCard', tags: 'tile image', build: (h) => ui.card(h, 0, 0, 300, 280, 'Card title', 'Supporting text') },
  { id: 'toggle', nameKey: 'library.shapeToggle', tags: 'switch on off', build: (h) => ui.toggle(h, 0, 0, true) },
  { id: 'checkbox', nameKey: 'library.shapeCheckbox', tags: 'check tick', build: (h) => ui.checkbox(h, 0, 0, true, 'Option') },
  { id: 'radio', nameKey: 'library.shapeRadio', tags: 'option choice', build: (h) => [...ui.radio(h, 0, 0, true, 'Option A'), ...ui.radio(h, 0, 36, false, 'Option B')] },
  { id: 'slider', nameKey: 'library.shapeSlider', tags: 'range volume', build: (h) => ui.slider(h, 0, 0, 260) },
  { id: 'progress', nameKey: 'library.shapeProgress', tags: 'loading bar', build: (h) => ui.progress(h, 0, 0, 260) },
  { id: 'segmented', nameKey: 'library.shapeSegmented', tags: 'tabs switch', build: (h) => ui.segmented(h, 0, 0, 300, ['One', 'Two', 'Three']) },
  { id: 'tabs', nameKey: 'library.shapeTabs', tags: 'tab strip', build: (h) => ui.tabs(h, 0, 0, 360, ['Tab one', 'Tab two', 'Tab three']) },
  { id: 'modal', nameKey: 'library.shapeDialog', tags: 'modal alert popup', build: (h) => ui.modal(h, scr(368, 190)).slice(1) },
  { id: 'sheet', nameKey: 'library.shapeBottomSheet', tags: 'action sheet drawer', build: (h) => ui.bottomSheet(h, scr(390, 260)).slice(1) },
  { id: 'toast', nameKey: 'library.shapeToast', tags: 'snackbar notification', build: (h) => ui.toast(h, 0, 0, 340) },
  { id: 'fab', nameKey: 'library.shapeFab', tags: 'floating action button', build: (h) => ui.fab(h, 0, 0) },
  { id: 'keyboard', nameKey: 'library.shapeKeyboard', tags: 'keys typing', build: (h) => ui.keyboard(h, scr(390, 300), 'ios') },
  { id: 'avatar', nameKey: 'library.shapeAvatar', tags: 'profile picture user', build: (h) => [ui.avatar(h, 0, 0, 64)] },
  { id: 'image', nameKey: 'library.shapeImage', tags: 'picture photo placeholder', build: (h) => ui.imagePlaceholder(h, 0, 0, 240, 160) },
];

/* ---------- web & desktop ---------- */

const web: ShapeItem[] = [
  {
    id: 'sidebar',
    nameKey: 'library.shapeSidebar',
    tags: 'navigation menu',
    build: (h) => ui.sidebar(h, scr(220, 300), [['lucide:house', 'Home'], ['lucide:inbox', 'Inbox'], ['lucide:folder', 'Projects'], ['lucide:settings', 'Settings']], 0),
  },
  {
    id: 'header',
    nameKey: 'library.shapeWebHeader',
    tags: 'navigation top bar menu website',
    build: (h) => [
      h.shape('rectangle', 0, 0, 1000, 64, '', { bg: ui.UI.surface, stroke: ui.UI.line, roundness: false }),
      h.text(24, 20, 'Logo', 22, ui.UI.ink),
      ...['Product', 'Pricing', 'Docs'].map((t, i) => h.text(560 + i * 100, 22, t, 16, ui.UI.ink)),
      ui.button(h, 860, 12, 120, 'Sign up', 'primary', 40),
    ],
  },
  { id: 'table', nameKey: 'library.shapeTable', tags: 'grid data rows columns', build: (h) => ui.table(h, 0, 0, 480, [['Name', 'Status', 'Owner'], ['Item one', 'Active', 'Priya'], ['Item two', 'Paused', 'Sam']]) },
  { id: 'chart', nameKey: 'library.shapeChart', tags: 'bar graph analytics', build: (h) => ui.chart(h, 0, 0, 360, 240) },
];

export const SHAPE_GROUPS: ShapeGroup[] = [
  { id: 'bpmn', labelKey: 'library.groupBpmn', items: bpmn },
  { id: 'business', labelKey: 'library.groupBusiness', items: business },
  { id: 'devices', labelKey: 'library.groupDevices', items: devices },
  { id: 'mobile', labelKey: 'library.groupMobileUi', items: mobile },
  { id: 'web', labelKey: 'library.groupWebUi', items: web },
];

export const SHAPE_ITEMS: ShapeItem[] = SHAPE_GROUPS.flatMap((g) => g.items);

/** An item's elements in the given look, grouped so they move together. */
export function buildShape(item: ShapeItem, style: StyleDefaults): XElement[] {
  const els = item.build(mk(style));
  return els.length > 1 ? grouped(els) : els;
}

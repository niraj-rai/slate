import type { CanvasStyle, Theme, XElement } from '../types';
import { t, type TKey } from '../i18n';

const T = (fill: string) => fill; // readability marker for tints

export const DEFAULT_CANVAS: CanvasStyle = { background: '#fbf6e9', pattern: 'paper' };

/**
 * Built-in themes. Brand themes use each cloud's public palette for their architecture
 * diagrams so boards match the official icon colours.
 */
const BUILTIN_DEFS: (Omit<Theme, 'description'> & { descriptionKey: TKey })[] = [
  {
    // Default: hand-drawn shapes and handwriting on warm paper, with Slate gold and petrol accents
    id: 'classic',
    name: 'Sketch',
    descriptionKey: 'themes.desc',
    builtIn: true,
    stroke: ['#2b2a28', '#b8860b', '#0e5f73', '#ee7218', '#4f8a3a', '#6c5ce7', '#2d7fbf', '#7d7466'],
    fill: ['transparent', '#f8e7b0', '#d7ecef', '#f6d9cf', '#dcebcd', '#e4defa', '#d6e7f6', '#ece5d6', '#e1e1e1'],
    sticky: ['#fdf0b8', '#f8e1b5', '#f6d3c9', '#dcebcd', '#d6e7f6', '#e4defa', '#efe9dc'],
    font: 'hand',
    roughness: 0.5,
    canvas: { background: '#fbf6e9', pattern: 'paper' },
    diagram: { node: ['#2b2a28', '#fffdf6'], group: ['#b8860b', '#fbf3dc'], edge: '#2b2a28' },
  },
  {
    id: 'slate-chalk',
    name: 'Chalkboard',
    descriptionKey: 'themes.descChalk',
    builtIn: true,
    stroke: ['#f4f1e8', '#f2c14e', '#8fd3c7', '#f2a08c', '#b7e08a', '#c9b6f2', '#9cc9f0', '#b9b3a5'],
    fill: ['transparent', '#3f5a4f', '#2f5560', '#5a4a3a', '#3f5a3a', '#4a4560', '#35506a', '#3a4a44', '#57675d'],
    sticky: ['#fdf0b8', '#f8e1b5', '#f6d3c9', '#dcebcd', '#d6e7f6', '#e4defa', '#efe9dc'],
    font: 'hand',
    roughness: 1.5,
    canvas: { background: '#22392f', pattern: 'none' },
    diagram: { node: ['#f4f1e8', '#2b4639'], group: ['#f2c14e', '#284335'], edge: '#f4f1e8' },
  },
  {
    id: 'slate-ember',
    name: 'Ember sketch',
    descriptionKey: 'themes.descEmber',
    builtIn: true,
    stroke: ['#2b1d14', '#d2622a', '#b8860b', '#a8461a', '#5a7f3a', '#7a4fa0', '#2d6f9f', '#80644f'],
    fill: ['transparent', '#f9dcc8', '#f8e7b0', '#f3cbb8', '#dfe8c9', '#e6dbf1', '#d5e4f1', '#efe3d8', '#e1dfde'],
    sticky: ['#fde6cf', '#fdf0b8', '#f6d3c9', '#dfe8c9', '#d5e4f1', '#e6dbf1', '#efe3d8'],
    font: 'hand',
    roughness: 1,
    canvas: { background: '#fcf3ea', pattern: 'paper' },
    diagram: { node: ['#2b1d14', '#fffaf5'], group: ['#d2622a', '#fdf0e6'], edge: '#2b1d14' },
  },
  {
    id: 'slate-sage',
    name: 'Sage sketch',
    descriptionKey: 'themes.descSage',
    builtIn: true,
    stroke: ['#1f261b', '#5b7f4b', '#2f7d6e', '#b07a2a', '#a04a3a', '#6a5a9a', '#3d6f99', '#66705c'],
    fill: ['transparent', '#dbe8cf', '#cfe7e1', '#f2e2c4', '#efd5cf', '#e1dcf0', '#d3e2ef', '#e8ece1', '#e0e1df'],
    sticky: ['#eef5d6', '#dbe8cf', '#f2e2c4', '#cfe7e1', '#efd5cf', '#e1dcf0', '#eceee6'],
    font: 'hand',
    roughness: 1,
    canvas: { background: '#f4f6f0', pattern: 'grid' },
    diagram: { node: ['#1f261b', '#fbfcf8'], group: ['#5b7f4b', '#eef4e7'], edge: '#1f261b' },
  },
  {
    id: 'slate-midnight',
    name: 'Midnight sketch',
    descriptionKey: 'themes.descMidnight',
    builtIn: true,
    stroke: ['#eef2fa', '#f2c14e', '#7fb8f0', '#f29a8c', '#9fd8a8', '#c4a8f0', '#7fd6e0', '#a0a9bd'],
    fill: ['transparent', '#2a3a66', '#23406b', '#4a3a5a', '#2a4a4a', '#3a3a6a', '#24506a', '#2c3550', '#4a5267'],
    sticky: ['#fdf0b8', '#f8e1b5', '#f6d3c9', '#dcebcd', '#d6e7f6', '#e4defa', '#efe9dc'],
    font: 'hand',
    roughness: 1,
    canvas: { background: '#131c36', pattern: 'dots' },
    diagram: { node: ['#eef2fa', '#1c2848'], group: ['#f2c14e', '#18233f'], edge: '#eef2fa' },
  },
  {
    id: 'slate-clean',
    name: 'Clean',
    descriptionKey: 'themes.descClean',
    builtIn: true,
    stroke: ['#1a242b', '#0e5f73', '#ee7218', '#f2a541', '#177544', '#6e59e2', '#2d9cdb', '#5f6d73'],
    fill: ['transparent', '#dceff2', '#fce3da', '#fdf0d9', '#ddf1e6', '#e7e4fb', '#dceefa', '#eef2f4', '#dfe0e1'],
    sticky: ['#fff4c7', '#dceff2', '#fce3da', '#ddf1e6', '#e7e4fb', '#fdf0d9', '#eef2f4'],
    font: 'sans',
    roughness: 0,
    canvas: { background: '#f7f9fa', pattern: 'dots' },
    diagram: { node: ['#1a242b', '#ffffff'], group: ['#0e5f73', '#eff3f4'], edge: '#1a242b' },
  },
  {
    id: 'default',
    name: 'Excalidraw style',
    descriptionKey: 'themes.descExcalidraw',
    builtIn: true,
    stroke: ['#1e1e1e', '#e03131', '#2f9e44', '#1971c2', '#f08c00', '#9c36b5', '#0c8599', '#868e96'],
    fill: ['transparent', '#ffc9c9', '#b2f2bb', '#a5d8ff', '#ffec99', '#eebefa', '#99e9f2', '#e9ecef', '#e0e0e0'],
    sticky: ['#fff3bf', '#ffd8a8', '#ffc9c9', '#d3f9d8', '#d0ebff', '#e5dbff', '#f1f3f5'],
    font: 'hand',
    roughness: 1,
    canvas: { background: '#ffffff', pattern: 'dots' },
    diagram: { node: ['#1e1e1e', '#ffffff'], group: ['#868e96', '#f8f9fa'], edge: '#1e1e1e' },
  },
  {
    id: 'drawio',
    name: 'draw.io style',
    descriptionKey: 'themes.descDrawio',
    builtIn: true,
    stroke: ['#000000', '#6c8ebf', '#82b366', '#d79b00', '#d6b656', '#b85450', '#9673a6', '#666666'],
    fill: ['transparent', '#dae8fc', '#d5e8d4', '#ffe6cc', '#fff2cc', '#f8cecc', '#e1d5e7', '#f5f5f5', '#dbdbdb'],
    sticky: ['#fff2cc', '#dae8fc', '#d5e8d4', '#ffe6cc', '#f8cecc', '#e1d5e7', '#f5f5f5'],
    font: 'sans',
    roughness: 0,
    canvas: { background: '#ffffff', pattern: 'grid' },
    diagram: { node: ['#6c8ebf', '#dae8fc'], group: ['#666666', '#f5f5f5'], edge: '#000000' },
  },
  {
    id: 'miro',
    name: 'Miro style',
    descriptionKey: 'themes.descMiro',
    builtIn: true,
    stroke: ['#1a1a1a', '#4262ff', '#fa6400', '#12cd7a', '#ffd02f', '#9510ac', '#2d9bf0', '#808080'],
    fill: ['transparent', '#e0e6ff', '#ffe0cc', '#d2f7e6', '#fff6d1', '#f0dcf3', '#d8ecfd', '#f2f2f2', '#dfdfdf'],
    sticky: ['#fff9b1', '#f5d128', '#d5f692', '#a6ccf5', '#ff9d48', '#ea94bb', '#c9df56'],
    font: 'sans',
    roughness: 0,
    canvas: { background: '#fafafa', pattern: 'dots' },
    diagram: { node: ['#1a1a1a', '#ffffff'], group: ['#4262ff', '#f3f5ff'], edge: '#1a1a1a' },
  },
  {
    id: 'paper',
    name: 'Paper sketch',
    descriptionKey: 'themes.descPaper',
    builtIn: true,
    stroke: ['#2b2a28', '#b23a3a', '#4f7a3a', '#2e5c8a', '#b7791f', '#7b4b94', '#2f7f7a', '#7d7466'],
    fill: ['transparent', '#f3d6cf', '#dbe7cc', '#d3e1ee', '#f4e3b8', '#e5d6ea', '#cfe7e4', '#ebe4d6', '#e1e1e1'],
    sticky: ['#fbefb3', '#f8d9b0', '#f5c9c0', '#d9ecc8', '#cfe2f3', '#e2d5ef', '#efe9dc'],
    font: 'hand',
    roughness: 1,
    canvas: { background: '#fbf7ee', pattern: 'paper' },
    diagram: { node: ['#2b2a28', '#fffdf7'], group: ['#7d7466', '#f6f0e2'], edge: '#2b2a28' },
  },
  {
    id: 'notebook',
    name: 'Notebook',
    descriptionKey: 'themes.descNotebook',
    builtIn: true,
    stroke: ['#1f2a44', '#c92a2a', '#2b8a3e', '#1c5bb8', '#e67700', '#862e9c', '#0b7285', '#868e96'],
    fill: ['transparent', '#ffe3e3', '#d3f9d8', '#dbe4ff', '#fff3bf', '#f3d9fa', '#c5f6fa', '#f1f3f5', '#e0e1e5'],
    sticky: ['#fff3bf', '#ffe8cc', '#ffe3e3', '#d3f9d8', '#dbe4ff', '#f3d9fa', '#f1f3f5'],
    font: 'hand',
    roughness: 1,
    canvas: { background: '#fefefa', pattern: 'ruled' },
    diagram: { node: ['#1f2a44', '#ffffff'], group: ['#1c5bb8', '#f1f5ff'], edge: '#1f2a44' },
  },
  {
    id: 'engineering',
    name: 'Engineering',
    descriptionKey: 'themes.descEngineering',
    builtIn: true,
    stroke: ['#212529', '#d6336c', '#2f9e44', '#1c7ed6', '#f76707', '#7048e8', '#1098ad', '#868e96'],
    fill: ['transparent', '#ffdeeb', '#d3f9d8', '#d0ebff', '#ffe8cc', '#e5dbff', '#c5f6fa', '#f1f3f5', '#e0e0e1'],
    sticky: ['#fff3bf', '#ffe8cc', '#ffdeeb', '#d3f9d8', '#d0ebff', '#e5dbff', '#f1f3f5'],
    font: 'sans',
    roughness: 0,
    canvas: { background: '#ffffff', pattern: 'graph' },
    diagram: { node: ['#212529', '#ffffff'], group: ['#1c7ed6', '#f4f9ff'], edge: '#495057' },
  },
  {
    id: 'blueprint',
    name: 'Blueprint',
    descriptionKey: 'themes.descBlueprint',
    builtIn: true,
    stroke: ['#f1f7ff', '#ffd43b', '#8ce99a', '#74c0fc', '#ffa94d', '#da77f2', '#66d9e8', '#a5b4c8'],
    fill: ['transparent', '#2a5f9e', '#2d6a8f', '#235b94', '#3a5f8a', '#3d5a99', '#24688f', '#2c4f7c', '#5276a1'],
    sticky: ['#fff3bf', '#ffd8a8', '#ffc9c9', '#d3f9d8', '#d0ebff', '#e5dbff', '#f1f3f5'],
    font: 'mono',
    roughness: 0.5,
    canvas: { background: '#1d4b82', pattern: 'graph' },
    diagram: { node: ['#f1f7ff', '#22568f'], group: ['#a5b4c8', '#1f5089'], edge: '#f1f7ff' },
  },
  {
    id: 'aws',
    name: 'AWS',
    descriptionKey: 'themes.descAws',
    builtIn: true,
    stroke: ['#232f3e', '#ed7100', '#7aa116', '#c925d1', '#8c4fff', '#dd344c', '#e7157b', '#01a88d'],
    fill: ['transparent', T('#fdebd9'), T('#eef5dc'), T('#f8e1fa'), T('#ede4ff'), T('#fbe1e5'), T('#fce0ee'), T('#d9f4ef'), T('#e0e2e4')],
    sticky: ['#ffe6b3', '#fdebd9', '#eef5dc', '#ede4ff', '#d9f4ef', '#fbe1e5', '#eaeded'],
    font: 'sans',
    roughness: 0,
    canvas: { background: '#ffffff', pattern: 'dots' },
    diagram: { node: ['#232f3e', '#ffffff'], group: ['#ed7100', '#fffaf3'], edge: '#232f3e' },
  },
  {
    id: 'azure',
    name: 'Azure',
    descriptionKey: 'themes.descAzure',
    builtIn: true,
    stroke: ['#243a5e', '#0078d4', '#50e6ff', '#773adc', '#ffb900', '#e81123', '#107c10', '#737373'],
    fill: ['transparent', T('#deecf9'), T('#e0f8fd'), T('#ece3fa'), T('#fff4ce'), T('#fde7e9'), T('#dff6dd'), T('#f3f2f1'), T('#e0e3e8')],
    sticky: ['#fff4ce', '#deecf9', '#dff6dd', '#ece3fa', '#fde7e9', '#e0f8fd', '#f3f2f1'],
    font: 'sans',
    roughness: 0,
    canvas: { background: '#ffffff', pattern: 'grid' },
    diagram: { node: ['#243a5e', '#ffffff'], group: ['#0078d4', '#f3f9fd'], edge: '#243a5e' },
  },
  {
    id: 'gcp',
    name: 'Google Cloud',
    descriptionKey: 'themes.descGcp',
    builtIn: true,
    stroke: ['#202124', '#4285f4', '#ea4335', '#fbbc04', '#34a853', '#a142f4', '#24c1e0', '#5f6368'],
    fill: ['transparent', T('#e8f0fe'), T('#fce8e6'), T('#fef7e0'), T('#e6f4ea'), T('#f3e8fd'), T('#e4f7fb'), T('#f1f3f4'), T('#e0e0e0')],
    sticky: ['#fef7e0', '#e8f0fe', '#e6f4ea', '#fce8e6', '#f3e8fd', '#e4f7fb', '#f1f3f4'],
    font: 'sans',
    roughness: 0,
    canvas: { background: '#ffffff', pattern: 'dots' },
    diagram: { node: ['#202124', '#ffffff'], group: ['#4285f4', '#f8fbff'], edge: '#5f6368' },
  },
  {
    id: 'mono',
    name: 'Monochrome',
    descriptionKey: 'themes.descMono',
    builtIn: true,
    stroke: ['#111111', '#343a40', '#495057', '#868e96', '#adb5bd', '#ced4da', '#dee2e6', '#f1f3f5'],
    fill: ['transparent', '#f8f9fa', '#f1f3f5', '#e9ecef', '#dee2e6', '#ced4da', '#adb5bd', '#868e96', '#ffffff'],
    sticky: ['#f1f3f5', '#e9ecef', '#dee2e6', '#f8f9fa', '#ced4da', '#ffffff', '#e9ecef'],
    font: 'sans',
    roughness: 0.5,
    canvas: { background: '#ffffff', pattern: 'none' },
    diagram: { node: ['#111111', '#ffffff'], group: ['#868e96', '#f8f9fa'], edge: '#343a40' },
  },
  {
    id: 'pastel',
    name: 'Pastel',
    descriptionKey: 'themes.descPastel',
    builtIn: true,
    stroke: ['#3d405b', '#e07a5f', '#81b29a', '#5e81ac', '#f2cc8f', '#b48ead', '#88c0d0', '#8d99ae'],
    fill: ['transparent', '#fbe0d8', '#dcefe6', '#dbe5f1', '#fcf1dc', '#efe1ec', '#e0f1f6', '#eceff4', '#e4e4e8'],
    sticky: ['#fcf1dc', '#fbe0d8', '#dcefe6', '#dbe5f1', '#efe1ec', '#e0f1f6', '#eceff4'],
    font: 'hand',
    roughness: 1,
    canvas: { background: '#fffdf8', pattern: 'dots' },
    diagram: { node: ['#3d405b', '#ffffff'], group: ['#8d99ae', '#f7f8fb'], edge: '#3d405b' },
  },
];

/** Built-in themes; `description` is read in the current language. */
export const BUILTIN_THEMES: Theme[] = BUILTIN_DEFS.map(({ descriptionKey, ...d }) => ({
  ...d,
  get description() {
    return t(descriptionKey);
  },
}));

export const DEFAULT_THEME = BUILTIN_THEMES[0];

export function findTheme(id: string | undefined, custom: Theme[]): Theme {
  return [...BUILTIN_THEMES, ...custom].find((t) => t.id === id) ?? DEFAULT_THEME;
}

/** Relative luminance (0 dark … 1 light) of a #rrggbb colour. */
export function luminance(hex: string): number {
  const m = hex.match(/^#?([0-9a-f]{6})$/i);
  if (!m) return 1;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Re-colours elements from one theme to another by palette position, so e.g. the 2nd
 * stroke colour of the old theme becomes the 2nd stroke colour of the new one.
 * Colours that aren't part of the old palette are left alone.
 */
export function recolorElements(elements: XElement[], from: Theme, to: Theme): XElement[] {
  const map = (palette: string[], target: string[]) => {
    const m = new Map<string, string>();
    palette.forEach((c, i) => target[i] && m.set(c.toLowerCase(), target[i]));
    return m;
  };
  const strokeMap = map(from.stroke, to.stroke);
  const fillMap = map(from.fill, to.fill);
  const stickyMap = map(from.sticky, to.sticky);
  const nodeMap = new Map([
    [from.diagram.node[0].toLowerCase(), to.diagram.node[0]],
    [from.diagram.group[0].toLowerCase(), to.diagram.group[0]],
    [from.diagram.edge.toLowerCase(), to.diagram.edge],
  ]);
  const nodeFill = new Map([
    [from.diagram.node[1].toLowerCase(), to.diagram.node[1]],
    [from.diagram.group[1].toLowerCase(), to.diagram.group[1]],
  ]);
  return elements.map((e) => {
    const s = e.strokeColor.toLowerCase();
    const b = e.backgroundColor.toLowerCase();
    let stroke = strokeMap.get(s) ?? nodeMap.get(s) ?? e.strokeColor;
    const bg = e.type === 'sticky' ? stickyMap.get(b) ?? e.backgroundColor : fillMap.get(b) ?? nodeFill.get(b) ?? e.backgroundColor;
    // sticky notes stay light, so keep their text dark even on dark-canvas themes
    if (e.type === 'sticky' && stroke !== 'transparent' && luminance(stroke) > 0.5) stroke = '#1e1e1e';
    // keep code font only where the shape chose it (not where an earlier theme imposed it)
    const keepMono = e.fontFamily === 'mono' && from.font !== 'mono';
    const font = keepMono ? 'mono' : to.font === 'hand' && to.roughness === 0 ? 'sans' : to.font;
    // switch between the clean and sketchy families, but keep each shape's own sketch level
    const roughness = e.type === 'freedraw' ? e.roughness : to.roughness === 0 ? 0 : e.roughness === 0 ? to.roughness : e.roughness;
    // a legend's items follow the shapes and lines they stand for
    const legend = e.legend && {
      ...e.legend,
      items: e.legend.items.map((i) => {
        const f = i.fill && (i.marker === 'sticky' ? stickyMap : fillMap).get(i.fill.toLowerCase());
        const k = i.stroke && (strokeMap.get(i.stroke.toLowerCase()) ?? nodeMap.get(i.stroke.toLowerCase()));
        // a swatch or dot shows its fill: from the fill palette or, failing that, the stroke one
        const sf = !f && i.fill && (i.marker === 'swatch' || i.marker === 'dot') ? strokeMap.get(i.fill.toLowerCase()) : undefined;
        return f || k || sf ? { ...i, ...(f || sf ? { fill: f || sf } : {}), ...(k ? { stroke: k } : {}) } : i;
      }),
    };
    const legendChanged = !!legend && legend.items.some((i, n) => i !== e.legend!.items[n]);
    if (stroke === e.strokeColor && bg === e.backgroundColor && roughness === e.roughness && e.fontFamily === font && !legendChanged) return e;
    return { ...e, strokeColor: stroke, backgroundColor: bg, roughness, fontFamily: font, ...(legendChanged ? { legend } : {}), version: e.version + 1 };
  });
}

export function newCustomTheme(base: Theme, name: string): Theme {
  return {
    ...structuredClone(base),
    id: `custom-${Date.now().toString(36)}`,
    name,
    builtIn: false,
    description: t('themes.basedOn', { name: base.name }),
  };
}

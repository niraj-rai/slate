export type Point = [number, number];

export type ShapeType = 'rectangle' | 'diamond' | 'ellipse' | 'cylinder' | 'triangle';
export type LinearType = 'arrow' | 'line';
export type ElementType =
  | ShapeType
  | LinearType
  | 'freedraw'
  | 'text'
  | 'sticky'
  | 'frame'
  | 'icon'
  | 'image'
  | 'table'
  | 'legend';

export type ToolType =
  | 'selection'
  | 'hand'
  | ShapeType
  | LinearType
  | 'freedraw'
  | 'text'
  | 'sticky'
  | 'frame'
  | 'table'
  | 'legend'
  | 'eraser'
  | 'laser';

export type FillStyle = 'none' | 'hachure' | 'cross-hatch' | 'solid';
export type StrokeStyle = 'solid' | 'dashed' | 'dotted';
export type FontFamily = 'hand' | 'sans' | 'mono';
export type TextAlign = 'left' | 'center' | 'right';
export type VerticalAlign = 'top' | 'middle' | 'bottom';
export type Arrowhead = 'none' | 'arrow' | 'triangle' | 'triangle-outline' | 'dot' | 'bar' | 'crowfoot' | 'diamond' | 'diamond-outline';
export type Routing = 'straight' | 'elbow' | 'curved';

/** Looping effects: flow and dots are for arrows and lines, the rest for shapes, icons and text. */
export type LoopEffect = 'none' | 'flow' | 'dots' | 'pulse' | 'glow' | 'blink' | 'spin';
/** How an element appears when a presentation reaches it (a "build"). */
export type EntranceEffect = 'none' | 'fade' | 'draw' | 'slide';
export type AnimationSpeed = 'slow' | 'normal' | 'fast';

export interface ElementAnimation {
  effect?: LoopEffect;
  speed?: AnimationSpeed;
  /** Run the effect backwards: flow and dots travel from the end to the start, spin turns anticlockwise. */
  reverse?: boolean;
  /** Set: the element is a build step of the slide (frame) it sits in. */
  entrance?: EntranceEffect;
  /** Position among the slide's builds (lower first); ties keep the drawing order. */
  order?: number;
  /** Set by "Animate board": the effect was added for you, and turning the board's animation off removes it. */
  auto?: boolean;
}

/** Move from one slide to the next. 'zoom' flies the camera out and back in, 'morph' pans smoothly. */
export type SlideTransition = 'none' | 'fade' | 'slide' | 'zoom' | 'morph';

export interface PresentationSettings {
  transition: SlideTransition;
}

/** Self-contained icon description, stored inside the element so boards never depend on a registry lookup. */
export interface IconData {
  id: string; // e.g. "lucide:server" or "si:docker"
  viewBox: string;
  /** stroke/fill: single-colour glyph from `nodes`; svg: full-colour markup in `svg` (cloud provider icons). */
  mode: 'stroke' | 'fill' | 'svg';
  nodes: [string, Record<string, string>][];
  svg?: string;
  /** svg mode: monochrome icons follow the element's stroke colour via currentColor. */
  mono?: boolean;
  brandColor?: string;
}

export interface Binding {
  elementId: string;
  /**
   * Fixed connection point as fractions of the shape's box before rotation: [0.5, 0] is the
   * top middle, [1, 0.5] the right middle… Omitted, the end floats to the side facing the other end.
   */
  anchor?: Point;
}

export type ListKind = 'bullet' | 'ordered';

/** Formatting on part of a text: bold, italic, underline, strikethrough, a colour and a highlight. */
export interface MarkStyle {
  b?: boolean;
  i?: boolean;
  u?: boolean;
  s?: boolean;
  color?: string;
  hl?: string;
  /** A link: a web (http, https) or mail address. */
  href?: string;
}

/** Formatting on the characters [from, to) of a paragraph or cell (lib/marks.ts). */
export interface Mark extends MarkStyle {
  from: number;
  to: number;
}

/** Each cell's marks, row by row, alongside a table's cells; null for a cell without any. */
export type CellMarks = (Mark[] | null)[][];

/** A paragraph of a note or text box: plain, or an item of a bulleted or numbered list. */
export interface RichPara {
  t: 'p';
  text: string;
  list?: ListKind;
  /** How far in it is indented, 0 (omitted) being the outermost level. */
  level?: number;
  /** Formatting on parts of the text; omitted when there is none. */
  marks?: Mark[];
}

/** Where text sits in a table cell taller than it. */
export type VAlign = 'top' | 'middle' | 'bottom';

/** Each cell's vertical alignment, row by row; null for a cell that follows its table's. */
export type CellVAligns = (VAlign | null)[][];

/** Header rows and vertical alignment: the same for a table in a note and a table shape. */
export interface TableLook {
  /** The table starts with header rows, drawn bold on a tint. */
  header?: boolean;
  /** How many rows are headers when more than one (`header` is set too, so an older version still shows the first). */
  headerRows?: number;
  /** Where text sits in its cells; top when omitted. */
  valign?: VAlign;
  /** Cells aligned other than the table, laid out like `rows`; omitted when there are none. */
  cellValign?: CellVAligns;
}

/** A table inside a note or text box: rows of cell text. */
export interface RichTable extends TableLook {
  t: 'table';
  rows: string[][];
  /** Formatting on parts of cells' text, laid out like `rows`; omitted when there is none. */
  marks?: CellMarks;
}

export type RichBlock = RichPara | RichTable;

/** A table shape's cells and the share of its width and height each column and row takes. */
export interface TableData extends TableLook {
  rows: string[][];
  /** Column widths and row heights as weights, scaled to the element's size, so resizing the shape keeps their proportions. */
  cols: number[];
  heights: number[];
  /** Formatting on parts of cells' text, laid out like `rows`; omitted when there is none. */
  marks?: CellMarks;
}

/** What stands for a legend item: a colour, a shape, a line style or an icon. */
export type LegendMarker = 'swatch' | 'dot' | ShapeType | 'sticky' | 'line' | 'icon';

/** One row of a legend: an indicator, its name and an optional description. */
export interface LegendItem {
  id: string;
  marker: LegendMarker;
  name: string;
  desc?: string;
  /** Fill of a swatch, dot or shape. */
  fill?: string;
  /** Outline of a shape, or the colour of a line or icon. */
  stroke?: string;
  /** A line's (or a shape outline's) style. */
  dash?: StrokeStyle;
  /** Lines: an arrowhead at the end. */
  head?: boolean;
  /** Icons: the glyph. */
  icon?: IconData;
}

/** A legend's items and how they are laid out. */
export interface LegendData {
  items: LegendItem[];
  title?: string;
  /** Items one under another, or side by side (wrapping to the legend's width). */
  layout: 'vertical' | 'horizontal';
  /** Compact shows indicator and name; detailed adds each item's description. */
  detail: 'compact' | 'detailed';
  /** A box behind the legend, or none. */
  boxed: boolean;
}

export interface XElement {
  id: string;
  type: ElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number; // radians
  strokeColor: string;
  backgroundColor: string;
  fillStyle: FillStyle;
  strokeWidth: number;
  strokeStyle: StrokeStyle;
  roughness: number; // 0 architect, 1 artist, 2 cartoonist
  opacity: number; // 0..100
  roundness: boolean;
  seed: number;
  version: number;
  locked: boolean;
  groupIds: string[];
  // text / labels
  text: string;
  fontSize: number;
  fontFamily: FontFamily;
  textAlign: TextAlign;
  verticalAlign: VerticalAlign;
  /** Text formatting for the whole label. Optional, so boards saved before it existed load unchanged. */
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  /** Colour of a shape's, sticky note's or connector's label; omitted, the label uses the stroke colour. Text elements use strokeColor. */
  textColor?: string;
  /** Sticky notes and text boxes with lists or tables: the content as blocks, `text` holding the same as plain text (lib/richText.ts). */
  rich?: RichBlock[];
  /** Table shapes: the cells and column and row sizes. */
  table?: TableData;
  /** Legends: the items and the layout. */
  legend?: LegendData;
  // linear & freedraw (points are relative to x/y)
  points?: Point[];
  pressures?: number[];
  startBinding?: Binding | null;
  endBinding?: Binding | null;
  startArrowhead?: Arrowhead;
  endArrowhead?: Arrowhead;
  routing?: Routing;
  // icon / image
  icon?: IconData | null;
  useBrandColor?: boolean;
  imageData?: string;
  // frame
  name?: string;
  /** frame: the move into this slide; omitted, the board's default. */
  transition?: SlideTransition;
  link?: string;
  animation?: ElementAnimation;
  meta?: { source?: 'code'; [key: string]: unknown };
}

export interface Viewport {
  x: number; // screen offset
  y: number;
  zoom: number;
}

export interface StyleDefaults {
  strokeColor: string;
  /** While the stroke is none: the colour it was, which new labels and lines are drawn in. */
  textColor?: string;
  backgroundColor: string;
  fillStyle: FillStyle;
  strokeWidth: number;
  strokeStyle: StrokeStyle;
  roughness: number;
  opacity: number;
  roundness: boolean;
  fontSize: number;
  fontFamily: FontFamily;
  textAlign: TextAlign;
  startArrowhead: Arrowhead;
  endArrowhead: Arrowhead;
  routing: Routing;
}

export interface BoardMeta {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  elementCount: number;
  /** The cloud file this board was last saved to or opened from, so saving again updates it. */
  cloud?: CloudLink;
  /** The live-session room this board is shared in, if any. The key never leaves this browser. */
  room?: LiveRoom;
  /** Kept on Canvas cloud too: which server board this is, and how far it's synced. Not stored with
   *  the board: store/cloudSync.ts keeps the links and adds them to the list. */
  server?: ServerLink;
  /** A cloud board not yet in this browser (from another device): listed, downloaded when opened. */
  cloudOnly?: boolean;
}

/** This browser's copy of a board kept on Canvas cloud (store/cloudSync.ts). */
export interface ServerLink {
  /** The server's id for the board. */
  id: string;
  /** Whose board it is: only synced while they're the one signed in. */
  owner: string;
  /** The server version this copy was last in step with; saves send it as If-Match. */
  version: number;
  /** Changed here since the last sync (offline, signed out, or not sent yet). */
  dirty?: boolean;
  /** The name the server last had, so a rename here is sent too. */
  name?: string;
  /** The workspace it's in on the server. Missing on links made before workspaces: the owner's own. */
  workspace?: string;
  /** Someone else's board, shared with this person: what the share lets them do. */
  role?: 'Viewer' | 'Commenter' | 'Editor';
}

export interface LiveRoom {
  id: string;
  /** base64url AES-128 key, the same as in the room link */
  key: string;
  /** The write secret from an edit link; boards joined with a view-only link don't have it. */
  write?: string;
  joinedAt: number;
}

export interface CloudLink {
  provider: 'gdrive' | 'onedrive' | 'dropbox';
  fileId: string;
  fileName: string;
  savedAt: number;
}

export type CanvasPattern = 'none' | 'dots' | 'grid' | 'graph' | 'ruled' | 'paper';

export interface CanvasStyle {
  background: string;
  pattern: CanvasPattern;
}

/** A theme is a palette plus defaults: swatches, fonts, sloppiness, canvas and diagram colours. */
export interface Theme {
  id: string;
  name: string;
  description?: string;
  builtIn?: boolean;
  /** 8 stroke swatches; [0] is the default ink. */
  stroke: string[];
  /** 9 background swatches: [0] is usually 'transparent', [1–7] tint stroke [1–7] and [8] tints the ink, so with the custom picker the row lines up under the stroke one. */
  fill: string[];
  /** Sticky note colours; [0] is the default. */
  sticky: string[];
  font: FontFamily;
  roughness: number;
  canvas: CanvasStyle;
  /** Defaults for diagrams generated from code. */
  diagram: { node: [string, string]; group: [string, string]; edge: string };
}

export type ThemeMode = 'light' | 'dark' | 'system';

/** The local user's profile. Stored only on this device until accounts exist. */
export interface Profile {
  name: string;
  role: string;
  useCases: string[];
  avatarColor: string;
  /** Canvas theme new boards start with (e.g. sketchy paper or clean). */
  defaultCanvasThemeId: string;
  createdAt: number;
  updatedAt: number;
}

export interface BoardData {
  id: string;
  elements: XElement[];
  viewport: Viewport;
  code: string;
  themeId?: string;
  canvas?: CanvasStyle;
  presentation?: PresentationSettings;
}

export interface LibraryItem {
  id: string;
  name: string;
  createdAt: number;
  elements: XElement[];
}

export interface Prefs {
  theme: 'light' | 'dark';
  themeMode?: ThemeMode;
  appThemeId?: string;
  /** Set once prefs were saved after petrol became the default app theme. */
  appThemeV2?: boolean;
  /** set once the default sloppiness moved from Artist (1) to Architect (0.5) */
  sloppinessV2?: boolean;
  appAccent?: string;
  grid: boolean;
  minimap?: boolean;
  snap: boolean;
  /** Alignment, spacing and size guides while moving, resizing or drawing shapes. On unless turned off. */
  smartGuides?: boolean;
  /** Dragging empty canvas with the Select tool pans (true) or draws a selection box (false). */
  dragPan?: boolean;
  /** The laser pointer's colour and how long its strokes stay. */
  laser?: { color: string; duration: string };
  /** Holding still at the end of a pen stroke snaps it to the shape it looks like. On unless turned off. */
  shapeRecognition?: boolean;
  lastBoardId: string | null;
  style: StyleDefaults;
  /** How the My boards dialog lists boards. */
  boardsView?: BoardsView;
}

export type BoardsView = 'grid' | 'list';

/** File format for save/open (.xdraw) */
export interface XDrawFile {
  type: 'slate';
  version: 1;
  name: string;
  elements: XElement[];
  code?: string;
  themeId?: string;
  canvas?: CanvasStyle;
  presentation?: PresentationSettings;
  /** Name from the sender's local profile, if any. */
  author?: string;
}

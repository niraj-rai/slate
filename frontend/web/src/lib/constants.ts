import type { StyleDefaults } from '../types';

export const GRID_SIZE = 20;
export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 30;
export const HANDLE_SIZE = 8;

export const STROKE_COLORS = ['#1e1e1e', '#e03131', '#2f9e44', '#1971c2', '#f08c00', '#9c36b5', '#0c8599', '#868e96'];
export const BG_COLORS = ['transparent', '#ffc9c9', '#b2f2bb', '#a5d8ff', '#ffec99', '#eebefa', '#99e9f2', '#e9ecef'];
export const STICKY_COLORS = ['#fff3bf', '#ffd8a8', '#ffc9c9', '#d3f9d8', '#d0ebff', '#e5dbff', '#f1f3f5'];

/** Named colors used by diagram-as-code: [stroke, fill]. */
export const NAMED_COLORS: Record<string, [string, string]> = {
  blue: ['#1971c2', '#e7f5ff'],
  green: ['#2f9e44', '#ebfbee'],
  red: ['#e03131', '#fff5f5'],
  orange: ['#e8590c', '#fff4e6'],
  yellow: ['#f08c00', '#fff9db'],
  purple: ['#9c36b5', '#f8f0fc'],
  pink: ['#c2255c', '#fff0f6'],
  teal: ['#0c8599', '#e3fafc'],
  gray: ['#495057', '#f8f9fa'],
  grey: ['#495057', '#f8f9fa'],
  black: ['#1e1e1e', '#f1f3f5'],
};

export const FONT_STACKS = {
  hand: "Kalam, 'Comic Sans MS', cursive",
  sans: "Inter, 'Helvetica Neue', Helvetica, Arial, sans-serif",
  mono: "'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace",
} as const;

export const LINE_HEIGHT = 1.25;

/** Defaults follow the Slate Sketch theme: hand-drawn shapes and handwriting. */
export const DEFAULT_STYLE: StyleDefaults = {
  strokeColor: '#2b2a28',
  backgroundColor: 'transparent',
  fillStyle: 'solid',
  strokeWidth: 2,
  strokeStyle: 'solid',
  roughness: 0.5,
  opacity: 100,
  roundness: true,
  fontSize: 20,
  fontFamily: 'hand',
  textAlign: 'center',
  startArrowhead: 'none',
  endArrowhead: 'arrow',
  routing: 'straight',
};

import type { StyleDefaults, XElement } from '../types';
import { type Kit, grouped, mk } from './kit';

/*
 * Wireframe kit: device frames (phones, tablets, browser and desktop windows) and the UI widgets to
 * sketch screens inside them. Everything is made of ordinary shapes, text and icons, so it is
 * editable and follows the sketch or clean look. Sizes are in points, close to the real devices.
 */

/** Wireframe colours: ink, muted text, lines, surfaces and an accent. */
export const UI = {
  ink: '#212529',
  muted: '#868e96',
  line: '#adb5bd',
  surface: '#ffffff',
  soft: '#f1f3f5',
  accent: '#1971c2',
  accentSoft: '#d0ebff',
  bezel: '#343a40',
};

export type Orientation = 'portrait' | 'landscape';
export type DeviceKind = 'iphone' | 'android' | 'ipad' | 'android-tablet';
export interface Screen {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Device {
  els: XElement[];
  screen: Screen;
}

/** Screen sizes in points (portrait) and the bezel around them. */
const DEVICES: Record<DeviceKind, { w: number; h: number; bezel: number }> = {
  iphone: { w: 390, h: 844, bezel: 14 },
  android: { w: 400, h: 860, bezel: 12 },
  ipad: { w: 820, h: 1180, bezel: 24 },
  'android-tablet': { w: 800, h: 1280, bezel: 22 },
};

/* ---------- device frames ---------- */

export function device(h: Kit, kind: DeviceKind, orientation: Orientation = 'portrait', x = 0, y = 0): Device {
  const d = DEVICES[kind];
  const land = orientation === 'landscape';
  const [w, hh] = land ? [d.h, d.w] : [d.w, d.h];
  const b = d.bezel;
  const screen = { x: x + b, y: y + b, w, h: hh };
  const els: XElement[] = [
    h.shape('rectangle', x, y, w + b * 2, hh + b * 2, '', { bg: UI.bezel, stroke: UI.bezel, roundness: true }),
    h.shape('rectangle', screen.x, screen.y, w, hh, '', { bg: UI.surface, stroke: UI.bezel, roundness: kind === 'iphone' || kind === 'android' }),
  ];
  const cx = screen.x + w / 2;
  const cy = screen.y + hh / 2;
  if (kind === 'iphone') {
    // Dynamic Island and home indicator
    els.push(land ? h.shape('rectangle', screen.x + 10, cy - 60, 34, 120, '', { bg: UI.ink, stroke: UI.ink }) : h.shape('rectangle', cx - 60, screen.y + 11, 120, 34, '', { bg: UI.ink, stroke: UI.ink }));
    els.push(h.shape('rectangle', cx - 67, screen.y + hh - 13, 134, 5, '', { bg: UI.ink, stroke: UI.ink, roundness: false }));
  } else if (kind === 'android') {
    // punch-hole camera and gesture bar
    els.push(land ? h.shape('ellipse', screen.x + 12, cy - 7, 14, 14, '', { bg: UI.ink, stroke: UI.ink }) : h.shape('ellipse', cx - 7, screen.y + 12, 14, 14, '', { bg: UI.ink, stroke: UI.ink }));
    els.push(h.shape('rectangle', cx - 55, screen.y + hh - 12, 110, 4, '', { bg: UI.ink, stroke: UI.ink, roundness: false }));
  } else {
    // front camera in the bezel
    els.push(land ? h.shape('ellipse', x + b / 2 - 4, cy - 4, 8, 8, '', { bg: UI.ink, stroke: UI.ink }) : h.shape('ellipse', cx - 4, y + b / 2 - 4, 8, 8, '', { bg: UI.ink, stroke: UI.ink }));
  }
  return { els, screen };
}

/** A web browser window: tab, address bar and the page area. */
export function browser(h: Kit, x = 0, y = 0, w = 1280, hh = 800, url = 'https://example.com', tab = 'Example'): Device {
  const els: XElement[] = [
    h.shape('rectangle', x, y, w, hh, '', { bg: UI.surface, stroke: UI.ink, roundness: true }),
    h.shape('rectangle', x, y, w, 84, '', { bg: UI.soft, stroke: UI.ink, roundness: false }),
    ...dots(h, x + 18, y + 14),
    h.shape('rectangle', x + 100, y + 8, 220, 32, tab, { bg: UI.surface, stroke: UI.line, fontSize: 14, textAlign: 'left', roundness: true }),
    ...h.icon(x + 330, y + 14, 18, 'lucide:plus', UI.muted),
    ...h.icon(x + 16, y + 52, 20, 'lucide:arrow-left', UI.muted),
    ...h.icon(x + 46, y + 52, 20, 'lucide:arrow-right', UI.muted),
    ...h.icon(x + 76, y + 52, 20, 'lucide:rotate-cw', UI.muted),
    h.shape('rectangle', x + 110, y + 48, w - 180, 28, url, { bg: UI.surface, stroke: UI.line, fontSize: 14, textAlign: 'left', roundness: true }),
    ...h.icon(x + w - 52, y + 52, 20, 'lucide:menu', UI.muted),
  ];
  return { els, screen: { x, y: y + 84, w, h: hh - 84 } };
}

/** A desktop application window with a title bar. */
export function desktopWindow(h: Kit, x = 0, y = 0, w = 1100, hh = 720, title = 'App'): Device {
  const els: XElement[] = [
    h.shape('rectangle', x, y, w, hh, '', { bg: UI.surface, stroke: UI.ink, roundness: true }),
    h.shape('rectangle', x, y, w, 40, title, { bg: UI.soft, stroke: UI.ink, roundness: false, fontSize: 15 }),
    ...dots(h, x + 16, y + 14),
  ];
  return { els, screen: { x, y: y + 40, w, h: hh - 40 } };
}

/** Close, minimise and zoom buttons. */
function dots(h: Kit, x: number, y: number): XElement[] {
  return ['#ff6b6b', '#fcc419', '#51cf66'].map((c, i) => h.shape('ellipse', x + i * 20, y, 12, 12, '', { bg: c, stroke: c }));
}

/* ---------- widgets ---------- */

export function statusBar(h: Kit, s: Screen, os: 'ios' | 'android' = 'ios'): XElement[] {
  const y = s.y + (os === 'ios' ? 16 : 10);
  const time = h.text(s.x + (os === 'ios' ? 34 : 18), y, os === 'ios' ? '9:41' : '12:30', 15, UI.ink);
  const icons = ['lucide:signal', 'lucide:wifi', 'lucide:battery-full'].flatMap((id, i) => h.icon(s.x + s.w - (os === 'ios' ? 96 : 80) + i * 24, y, 18, id, UI.ink));
  return [time, ...icons];
}

/** A title bar with an optional back arrow and action. */
export function navBar(h: Kit, s: Screen, y: number, title: string, opts: { back?: boolean; action?: string; os?: 'ios' | 'android' } = {}): XElement[] {
  const os = opts.os ?? 'ios';
  const out: XElement[] = [h.line([[s.x, y + 52], [s.x + s.w, y + 52]], UI.line, 'none', 1)];
  if (os === 'ios') {
    out.push(h.textAt(s.x + s.w / 2, y + 26, title, 18, UI.ink));
    if (opts.back) out.push(...h.icon(s.x + 12, y + 14, 24, 'lucide:chevron-left', UI.accent));
  } else {
    out.push(...h.icon(s.x + 16, y + 14, 24, opts.back ? 'lucide:arrow-left' : 'lucide:menu', UI.ink), h.text(s.x + 60, y + 14, title, 20, UI.ink));
  }
  if (opts.action) out.push(...h.icon(s.x + s.w - 40, y + 14, 24, opts.action, os === 'ios' ? UI.accent : UI.ink));
  return out;
}

/** Bottom tab bar (iOS) or navigation bar (Android). */
export function tabBar(h: Kit, s: Screen, items: [string, string][], active = 0, os: 'ios' | 'android' = 'ios'): XElement[] {
  const barH = os === 'ios' ? 84 : 80;
  const y = s.y + s.h - barH;
  const out: XElement[] = [h.shape('rectangle', s.x, y, s.w, barH, '', { bg: UI.soft, stroke: UI.line, roundness: false })];
  const step = s.w / items.length;
  items.forEach(([icon, label], i) => {
    const cx = s.x + step * i + step / 2;
    const color = i === active ? UI.accent : UI.muted;
    if (os === 'android' && i === active) out.push(h.shape('rectangle', cx - 30, y + 10, 60, 32, '', { bg: UI.accentSoft, stroke: UI.accentSoft }));
    out.push(...h.icon(cx - 12, y + 14, 24, icon, color), h.textAt(cx, y + 54, label, 12, color));
  });
  return out;
}

export function button(h: Kit, x: number, y: number, w: number, label: string, kind: 'primary' | 'secondary' | 'text' = 'primary', hh = 48): XElement {
  const o = kind === 'primary' ? { bg: UI.accentSoft, stroke: UI.accent } : kind === 'secondary' ? { bg: UI.surface, stroke: UI.ink } : { bg: 'transparent', stroke: UI.accent, strokeWidth: 0 };
  return h.shape('rectangle', x, y, w, hh, label, { ...o, fontSize: 16, roundness: true });
}

export function input(h: Kit, x: number, y: number, w: number, label: string, placeholder: string): XElement[] {
  return [h.text(x, y, label, 14, UI.muted), h.shape('rectangle', x, y + 24, w, 44, placeholder, { bg: UI.surface, stroke: UI.line, fontSize: 15, textAlign: 'left', roundness: true })];
}

export function searchBar(h: Kit, x: number, y: number, w: number, placeholder = 'Search'): XElement[] {
  return [h.shape('rectangle', x, y, w, 40, `      ${placeholder}`, { bg: UI.soft, stroke: UI.muted, strokeWidth: 0, fontSize: 15, textAlign: 'left', roundness: true }), ...h.icon(x + 12, y + 10, 20, 'lucide:search', UI.muted)];
}

export function listItem(h: Kit, x: number, y: number, w: number, title: string, subtitle = '', lead = 'avatar'): XElement[] {
  const out: XElement[] = [];
  if (lead === 'avatar') out.push(h.shape('ellipse', x + 16, y + 12, 44, 44, title[0] ?? '', { bg: UI.accentSoft, stroke: UI.accent, fontSize: 16 }));
  else out.push(...h.icon(x + 24, y + 22, 24, lead, UI.ink));
  out.push(h.text(x + 76, y + (subtitle ? 12 : 22), title, 16, UI.ink));
  if (subtitle) out.push(h.text(x + 76, y + 36, subtitle, 13, UI.muted));
  out.push(...h.icon(x + w - 36, y + 22, 22, 'lucide:chevron-right', UI.line), h.line([[x + 76, y + 68], [x + w, y + 68]], UI.soft, 'none', 1));
  return out;
}

export function card(h: Kit, x: number, y: number, w: number, hh: number, title: string, body: string, image = true): XElement[] {
  const out: XElement[] = [h.shape('rectangle', x, y, w, hh, '', { bg: UI.surface, stroke: UI.line, roundness: true })];
  let ty = y + 16;
  if (image) {
    out.push(...imagePlaceholder(h, x + 12, y + 12, w - 24, Math.min(140, hh * 0.5)));
    ty = y + 24 + Math.min(140, hh * 0.5);
  }
  out.push(h.text(x + 16, ty, title, 17, UI.ink), h.text(x + 16, ty + 28, body, 14, UI.muted));
  return out;
}

export function imagePlaceholder(h: Kit, x: number, y: number, w: number, hh: number): XElement[] {
  const s = Math.min(40, w / 3, hh / 2);
  return [h.shape('rectangle', x, y, w, hh, '', { bg: UI.soft, stroke: UI.line, roundness: true }), ...h.icon(x + w / 2 - s / 2, y + hh / 2 - s / 2, s, 'lucide:image', UI.muted)];
}

export function avatar(h: Kit, x: number, y: number, size = 48, initials = 'AB'): XElement {
  return h.shape('ellipse', x, y, size, size, initials, { bg: UI.accentSoft, stroke: UI.accent, fontSize: Math.round(size / 3) });
}

export function toggle(h: Kit, x: number, y: number, on = true, label = ''): XElement[] {
  const out: XElement[] = [
    h.shape('ellipse', x, y, 52, 30, '', { bg: on ? UI.accentSoft : UI.soft, stroke: on ? UI.accent : UI.line }),
    h.shape('ellipse', on ? x + 25 : x + 3, y + 3, 24, 24, '', { bg: on ? UI.accent : UI.surface, stroke: on ? UI.accent : UI.line }),
  ];
  if (label) out.unshift(h.text(x - 260, y + 5, label, 16, UI.ink));
  return out;
}

export function checkbox(h: Kit, x: number, y: number, checked = true, label = 'Remember me'): XElement[] {
  return [
    h.shape('rectangle', x, y, 22, 22, '', { bg: checked ? UI.accentSoft : UI.surface, stroke: checked ? UI.accent : UI.line, roundness: false }),
    ...(checked ? h.icon(x + 3, y + 3, 16, 'lucide:check', UI.accent) : []),
    h.text(x + 34, y + 1, label, 16, UI.ink),
  ];
}

export function radio(h: Kit, x: number, y: number, selected = true, label = 'Option'): XElement[] {
  return [
    h.shape('ellipse', x, y, 22, 22, '', { bg: UI.surface, stroke: selected ? UI.accent : UI.line }),
    ...(selected ? [h.shape('ellipse', x + 6, y + 6, 10, 10, '', { bg: UI.accent, stroke: UI.accent })] : []),
    h.text(x + 34, y + 1, label, 16, UI.ink),
  ];
}

export function slider(h: Kit, x: number, y: number, w: number, value = 0.6): XElement[] {
  return [
    h.line([[x, y + 12], [x + w, y + 12]], UI.line, 'none', 4),
    h.line([[x, y + 12], [x + w * value, y + 12]], UI.accent, 'none', 4),
    h.shape('ellipse', x + w * value - 12, y, 24, 24, '', { bg: UI.surface, stroke: UI.accent }),
  ];
}

export function progress(h: Kit, x: number, y: number, w: number, value = 0.4): XElement[] {
  return [
    h.shape('rectangle', x, y, w, 8, '', { bg: UI.soft, stroke: UI.soft, roundness: false }),
    h.shape('rectangle', x, y, w * value, 8, '', { bg: UI.accent, stroke: UI.accent, roundness: false }),
  ];
}

export function segmented(h: Kit, x: number, y: number, w: number, items: string[], active = 0): XElement[] {
  const step = w / items.length;
  return [
    h.shape('rectangle', x, y, w, 36, '', { bg: UI.soft, stroke: UI.line, roundness: true }),
    ...items.map((t, i) => h.shape('rectangle', x + i * step + 3, y + 3, step - 6, 30, t, { bg: i === active ? UI.surface : UI.soft, stroke: i === active ? UI.ink : UI.muted, strokeWidth: i === active ? 1 : 0, fontSize: 14 })),
  ];
}

export function tabs(h: Kit, x: number, y: number, w: number, items: string[], active = 0): XElement[] {
  const step = w / items.length;
  const out: XElement[] = [h.line([[x, y + 40], [x + w, y + 40]], UI.line, 'none', 1)];
  items.forEach((t, i) => {
    out.push(h.textAt(x + step * i + step / 2, y + 18, t, 15, i === active ? UI.accent : UI.muted));
    if (i === active) out.push(h.line([[x + step * i + 12, y + 40], [x + step * (i + 1) - 12, y + 40]], UI.accent, 'none', 3));
  });
  return out;
}

export function dropdown(h: Kit, x: number, y: number, w: number, value = 'Select an option'): XElement[] {
  return [h.shape('rectangle', x, y, w, 44, value, { bg: UI.surface, stroke: UI.line, fontSize: 15, textAlign: 'left', roundness: true }), ...h.icon(x + w - 34, y + 11, 22, 'lucide:chevron-down', UI.muted)];
}

/** A dialog over a dimmed screen. */
export function modal(h: Kit, s: Screen, title = 'Delete this item?', body = 'This can’t be undone.', actions: [string, string] = ['Cancel', 'Delete']): XElement[] {
  const w = Math.min(320, s.w - 48);
  const hh = 190;
  const x = s.x + (s.w - w) / 2;
  const y = s.y + (s.h - hh) / 2;
  return [
    h.shape('rectangle', s.x, s.y, s.w, s.h, '', { bg: UI.ink, stroke: UI.ink, opacity: 35, roundness: false }),
    h.shape('rectangle', x, y, w, hh, '', { bg: UI.surface, stroke: UI.line, roundness: true }),
    h.textAt(x + w / 2, y + 40, title, 18, UI.ink),
    h.textAt(x + w / 2, y + 76, body, 14, UI.muted),
    button(h, x + 16, y + 122, (w - 44) / 2, actions[0], 'secondary', 44),
    button(h, x + 28 + (w - 44) / 2, y + 122, (w - 44) / 2, actions[1], 'primary', 44),
  ];
}

/** A bottom sheet with a grabber and a few rows. */
export function bottomSheet(h: Kit, s: Screen, rows = ['Share', 'Duplicate', 'Move to…']): XElement[] {
  const hh = 90 + rows.length * 56;
  const y = s.y + s.h - hh;
  return [
    h.shape('rectangle', s.x, s.y, s.w, s.h, '', { bg: UI.ink, stroke: UI.ink, opacity: 25, roundness: false }),
    h.shape('rectangle', s.x, y, s.w, hh, '', { bg: UI.surface, stroke: UI.line, roundness: true }),
    h.shape('rectangle', s.x + s.w / 2 - 20, y + 10, 40, 5, '', { bg: UI.line, stroke: UI.line, roundness: false }),
    ...rows.map((r, i) => h.text(s.x + 28, y + 40 + i * 56, r, 17, UI.ink)),
  ];
}

export function toast(h: Kit, x: number, y: number, w: number, text = 'Message sent', action = 'Undo'): XElement[] {
  return [h.shape('rectangle', x, y, w, 48, '', { bg: UI.bezel, stroke: UI.bezel, roundness: true }), h.text(x + 16, y + 14, text, 15, '#f8f9fa'), h.text(x + w - 60, y + 14, action, 15, UI.accentSoft)];
}

export function fab(h: Kit, x: number, y: number, icon = 'lucide:plus'): XElement[] {
  return [h.shape('rectangle', x, y, 56, 56, '', { bg: UI.accentSoft, stroke: UI.accent, roundness: true }), ...h.icon(x + 16, y + 16, 24, icon, UI.accent)];
}

/** An on-screen keyboard (letters, shift, delete, space and return). */
export function keyboard(h: Kit, s: Screen, os: 'ios' | 'android' = 'ios'): XElement[] {
  const rows = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  const kbH = 260;
  const y0 = s.y + s.h - kbH - (os === 'ios' ? 30 : 16);
  const gap = 6;
  const keyW = (s.w - gap * 11) / 10;
  const keyH = 42;
  const out: XElement[] = [h.shape('rectangle', s.x, y0, s.w, s.y + s.h - y0, '', { bg: '#dee2e6', stroke: '#dee2e6', roundness: false })];
  const key = (x: number, y: number, w: number, label: string, dark = false) =>
    h.shape('rectangle', x, y, w, keyH, label, { bg: dark ? '#ced4da' : UI.surface, stroke: UI.ink, strokeWidth: 0, fontSize: 16, roundness: true });
  rows.forEach((r, i) => {
    const y = y0 + 10 + i * (keyH + 12);
    const start = s.x + gap + ((10 - r.length) * (keyW + gap)) / 2;
    [...r].forEach((c, j) => out.push(key(start + j * (keyW + gap), y, keyW, c)));
    if (i === 2) {
      const side = start - gap * 2 - s.x;
      out.push(key(s.x + gap, y, side, '⇧', true), key(s.x + s.w - gap - side, y, side, '⌫', true));
    }
  });
  const y = y0 + 10 + 3 * (keyH + 12);
  const side = keyW * 2 + gap;
  out.push(key(s.x + gap, y, side, '123', true), key(s.x + gap * 2 + side, y, s.w - side * 2 - gap * 4, 'space'), key(s.x + s.w - gap - side, y, side, 'return', true));
  return out;
}

/** A sidebar of navigation rows (desktop, web and tablet). */
export function sidebar(h: Kit, s: Screen, items: [string, string][], active = 0, w = 220): XElement[] {
  const out: XElement[] = [h.shape('rectangle', s.x, s.y, w, s.h, '', { bg: UI.soft, stroke: UI.line, roundness: false })];
  items.forEach(([icon, label], i) => {
    const y = s.y + 20 + i * 44;
    if (i === active) out.push(h.shape('rectangle', s.x + 10, y - 6, w - 20, 36, '', { bg: UI.accentSoft, stroke: UI.accentSoft }));
    out.push(...h.icon(s.x + 22, y, 22, icon, i === active ? UI.accent : UI.ink), h.text(s.x + 56, y + 1, label, 15, i === active ? UI.accent : UI.ink));
  });
  return out;
}

/** A simple table with a header row. */
export function table(h: Kit, x: number, y: number, w: number, rows: string[][]): XElement[] {
  const colW = w / rows[0].length;
  const out: XElement[] = [];
  rows.forEach((r, i) =>
    r.forEach((c, j) =>
      out.push(h.shape('rectangle', x + j * colW, y + i * 40, colW, 40, c, { bg: i === 0 ? UI.soft : UI.surface, stroke: UI.line, fontSize: 14, textAlign: 'left', roundness: false })),
    ),
  );
  return out;
}

/** A small bar chart placeholder. */
export function chart(h: Kit, x: number, y: number, w: number, hh: number, title = 'Revenue'): XElement[] {
  const vals = [0.4, 0.65, 0.5, 0.8, 0.7, 0.95];
  const out: XElement[] = [h.shape('rectangle', x, y, w, hh, '', { bg: UI.surface, stroke: UI.line, roundness: true }), h.text(x + 16, y + 14, title, 16, UI.ink)];
  const bw = (w - 32) / vals.length - 10;
  vals.forEach((v, i) => {
    const bh = (hh - 70) * v;
    out.push(h.shape('rectangle', x + 16 + i * (bw + 10), y + hh - 16 - bh, bw, bh, '', { bg: UI.accentSoft, stroke: UI.accent, roundness: false }));
  });
  return out;
}

/* ---------- screens (templates) ---------- */

function iphoneLogin(h: Kit, x = 0, y = 0): XElement[] {
  const d = device(h, 'iphone', 'portrait', x, y);
  const s = d.screen;
  const p = s.x + 24;
  const w = s.w - 48;
  return [
    ...d.els,
    ...statusBar(h, s, 'ios'),
    h.shape('rectangle', s.x + s.w / 2 - 40, s.y + 120, 80, 80, '', { bg: UI.accentSoft, stroke: UI.accent }),
    ...h.icon(s.x + s.w / 2 - 20, s.y + 140, 40, 'lucide:sparkles', UI.accent),
    h.textAt(s.x + s.w / 2, s.y + 240, 'Welcome back', 28, UI.ink),
    h.textAt(s.x + s.w / 2, s.y + 276, 'Sign in to continue', 16, UI.muted),
    ...input(h, p, s.y + 320, w, 'Email', 'you@example.com'),
    ...input(h, p, s.y + 404, w, 'Password', '••••••••'),
    ...checkbox(h, p, s.y + 494, true, 'Remember me'),
    button(h, p, s.y + 548, w, 'Sign in', 'primary', 52),
    button(h, p, s.y + 612, w, 'Forgot password?', 'text', 40),
    h.textAt(s.x + s.w / 2, s.y + s.h - 70, 'New here? Create an account', 15, UI.accent),
  ];
}

function iphoneHome(h: Kit, x = 0, y = 0): XElement[] {
  const d = device(h, 'iphone', 'portrait', x, y);
  const s = d.screen;
  return [
    ...d.els,
    ...statusBar(h, s, 'ios'),
    h.text(s.x + 20, s.y + 60, 'Discover', 32, UI.ink),
    ...searchBar(h, s.x + 20, s.y + 110, s.w - 40),
    ...segmented(h, s.x + 20, s.y + 166, s.w - 40, ['For you', 'Popular', 'New']),
    ...card(h, s.x + 20, s.y + 220, s.w - 40, 250, 'Mountain trail', '12 km · 4 h · moderate'),
    ...listItem(h, s.x, s.y + 490, s.w, 'Lake loop', '5 km · easy'),
    ...listItem(h, s.x, s.y + 560, s.w, 'Forest ridge', '9 km · hard'),
    ...tabBar(h, s, [['lucide:house', 'Home'], ['lucide:search', 'Search'], ['lucide:heart', 'Saved'], ['lucide:user', 'Profile']], 0, 'ios'),
  ];
}

function iphoneProfile(h: Kit, x = 0, y = 0): XElement[] {
  const d = device(h, 'iphone', 'portrait', x, y);
  const s = d.screen;
  const rows: [string, boolean][] = [['Notifications', true], ['Dark mode', false], ['Location', true]];
  return [
    ...d.els,
    ...statusBar(h, s, 'ios'),
    ...navBar(h, s, s.y + 50, 'Profile', { back: true, action: 'lucide:settings' }),
    avatar(h, s.x + s.w / 2 - 44, s.y + 130, 88, 'AR'),
    h.textAt(s.x + s.w / 2, s.y + 246, 'Alex Rivera', 22, UI.ink),
    h.textAt(s.x + s.w / 2, s.y + 276, 'alex@example.com', 15, UI.muted),
    ...rows.flatMap(([label, on], i) => toggle(h, s.x + s.w - 76, s.y + 330 + i * 60, on, label).map((e, k) => (k === 0 ? { ...e, x: s.x + 24 } : e))),
    button(h, s.x + 24, s.y + 530, s.w - 48, 'Edit profile', 'secondary'),
    ...tabBar(h, s, [['lucide:house', 'Home'], ['lucide:search', 'Search'], ['lucide:heart', 'Saved'], ['lucide:user', 'Profile']], 3, 'ios'),
  ];
}

export function iphoneApp(style: StyleDefaults): XElement[] {
  return iphoneLogin(mk(style));
}

export function mobileFlow(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const screens = [iphoneLogin(h, 0, 0), iphoneHome(h, 540, 0), iphoneProfile(h, 1080, 0)].map(grouped);
  const out: XElement[] = [h.text(0, -80, 'Mobile app flow', 32), ...screens.flat()];
  const label = (x: number, t: string) => h.text(x, 890, t, 18, UI.muted);
  out.push(label(0, '1. Sign in'), label(540, '2. Home'), label(1080, '3. Profile'));
  out.push(h.line([[430, 450], [530, 450]], UI.accent, 'arrow', 3), h.line([[970, 450], [1070, 450]], UI.accent, 'arrow', 3));
  return out;
}

export function iphoneLandscape(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const d = device(h, 'iphone', 'landscape');
  const s = d.screen;
  return [
    ...d.els,
    ...imagePlaceholder(h, s.x + 60, s.y + 20, s.w - 120, s.h - 110),
    ...h.icon(s.x + s.w / 2 - 28, s.y + (s.h - 90) / 2 - 8, 56, 'lucide:circle-play', UI.ink),
    ...slider(h, s.x + 60, s.y + s.h - 76, s.w - 120, 0.35),
    h.text(s.x + 60, s.y + s.h - 44, '1:24', 14, UI.muted),
    h.text(s.x + s.w - 100, s.y + s.h - 44, '-2:40', 14, UI.muted),
    ...['lucide:skip-back', 'lucide:pause', 'lucide:skip-forward'].flatMap((id, i) => h.icon(s.x + s.w / 2 - 70 + i * 50, s.y + s.h - 50, 26, id, UI.ink)),
  ];
}

export function androidApp(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const d = device(h, 'android', 'portrait');
  const s = d.screen;
  const rows: [string, string][] = [
    ['Team stand-up', 'Today · 9:30'],
    ['Design review', 'Today · 14:00'],
    ['Sprint planning', 'Tomorrow · 10:00'],
    ['Customer call', 'Thu · 16:30'],
    ['Retro', 'Fri · 11:00'],
  ];
  return [
    ...d.els,
    ...statusBar(h, s, 'android'),
    ...navBar(h, s, s.y + 36, 'Calendar', { os: 'android', action: 'lucide:search' }),
    ...tabs(h, s.x, s.y + 92, s.w, ['Day', 'Week', 'Month'], 0),
    ...rows.flatMap(([t, sub], i) => listItem(h, s.x, s.y + 148 + i * 70, s.w, t, sub, 'lucide:calendar')),
    ...fab(h, s.x + s.w - 80, s.y + s.h - 160),
    ...tabBar(h, s, [['lucide:calendar', 'Events'], ['lucide:bell', 'Alerts'], ['lucide:users', 'People'], ['lucide:settings', 'Settings']], 0, 'android'),
  ];
}

export function androidLandscape(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const d = device(h, 'android', 'landscape');
  const s = d.screen;
  const half = { ...s, w: s.w * 0.45 };
  return [
    ...d.els,
    ...statusBar(h, s, 'android'),
    ...navBar(h, half, s.y + 30, 'Messages', { os: 'android' }),
    ...['Priya', 'Sam', 'Jordan'].flatMap((n, i) => listItem(h, s.x, s.y + 90 + i * 70, half.w, n, 'See you then!')),
    h.line([[s.x + half.w, s.y + 30], [s.x + half.w, s.y + s.h]], UI.line, 'none', 1),
    h.text(s.x + half.w + 24, s.y + 46, 'Priya', 20, UI.ink),
    h.shape('rectangle', s.x + half.w + 24, s.y + 100, 260, 44, 'Are we still on for lunch?', { bg: UI.soft, stroke: UI.ink, strokeWidth: 0, fontSize: 14, textAlign: 'left' }),
    h.shape('rectangle', s.x + s.w - 230, s.y + 160, 206, 44, 'Yes! See you then!', { bg: UI.accentSoft, stroke: UI.ink, strokeWidth: 0, fontSize: 14, textAlign: 'left' }),
    h.shape('rectangle', s.x + half.w + 24, s.y + s.h - 70, s.w - half.w - 110, 44, 'Message', { bg: UI.surface, stroke: UI.line, fontSize: 15, textAlign: 'left' }),
    ...fab(h, s.x + s.w - 76, s.y + s.h - 76, 'lucide:send'),
  ];
}

export function ipadDashboard(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const d = device(h, 'ipad', 'landscape');
  const s = d.screen;
  const content = s.x + 260;
  const cw = s.w - 260 - 40;
  return [
    ...d.els,
    ...sidebar(h, { ...s, y: s.y + 40, h: s.h - 40 }, [['lucide:layout-dashboard', 'Overview'], ['lucide:chart-line', 'Reports'], ['lucide:users', 'Customers'], ['lucide:package', 'Products'], ['lucide:settings', 'Settings']], 0, 240),
    ...statusBar(h, s, 'ios'),
    h.text(content, s.y + 60, 'Overview', 30, UI.ink),
    ...[['Revenue', '$48.2k'], ['Orders', '1,284'], ['Customers', '892']].flatMap(([k, v], i) => {
      const x = content + i * ((cw + 20) / 3);
      const w = (cw + 20) / 3 - 20;
      return [h.shape('rectangle', x, s.y + 120, w, 110, '', { bg: UI.surface, stroke: UI.line }), h.text(x + 16, s.y + 136, k, 15, UI.muted), h.text(x + 16, s.y + 166, v, 30, UI.ink)];
    }),
    ...chart(h, content, s.y + 260, cw * 0.6 - 10, 300),
    ...card(h, content + cw * 0.6 + 10, s.y + 260, cw * 0.4 - 10, 300, 'Top product', 'Trail shoes · 312 sold'),
    ...table(h, content, s.y + 590, cw, [['Order', 'Customer', 'Total'], ['#1042', 'Priya Shah', '$120'], ['#1041', 'Sam Lee', '$86']]),
  ];
}

export function ipadForm(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const d = device(h, 'ipad', 'portrait');
  const s = d.screen;
  const p = s.x + 60;
  const w = s.w - 120;
  return [
    ...d.els,
    ...statusBar(h, s, 'ios'),
    ...navBar(h, s, s.y + 40, 'New booking', { back: true }),
    ...input(h, p, s.y + 140, w, 'Full name', 'Alex Rivera'),
    ...input(h, p, s.y + 230, w / 2 - 10, 'Check-in', '12 Mar 2027'),
    ...input(h, s.x + s.w / 2 + 10, s.y + 230, w / 2 - 10, 'Check-out', '15 Mar 2027'),
    h.text(p, s.y + 330, 'Room type', 14, UI.muted),
    ...dropdown(h, p, s.y + 354, w, 'Double room'),
    h.text(p, s.y + 430, 'Guests', 14, UI.muted),
    ...radio(h, p, s.y + 460, false, '1'),
    ...radio(h, p + 120, s.y + 460, true, '2'),
    ...radio(h, p + 240, s.y + 460, false, '3+'),
    ...toggle(h, s.x + s.w - 112, s.y + 520, true, 'Breakfast included').map((e, k) => (k === 0 ? { ...e, x: p } : e)),
    ...checkbox(h, p, s.y + 590, false, 'I accept the terms'),
    button(h, p, s.y + 660, w, 'Book now', 'primary', 56),
    ...keyboard(h, s, 'ios'),
  ];
}

export function androidTablet(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const d = device(h, 'android-tablet', 'landscape');
  const s = d.screen;
  const listW = 420;
  const mails: [string, string][] = [
    ['Priya Shah', 'Quarterly report'],
    ['Sam Lee', 'Lunch on Friday?'],
    ['Jordan Kim', 'Design feedback'],
    ['Alex Rivera', 'Trip photos'],
  ];
  return [
    ...d.els,
    ...statusBar(h, s, 'android'),
    ...searchBar(h, s.x + 20, s.y + 44, listW - 40, 'Search mail'),
    ...mails.flatMap(([n, sub], i) => listItem(h, s.x, s.y + 104 + i * 74, listW, n, sub)),
    h.line([[s.x + listW, s.y + 36], [s.x + listW, s.y + s.h]], UI.line, 'none', 1),
    h.text(s.x + listW + 32, s.y + 60, 'Quarterly report', 28, UI.ink),
    avatar(h, s.x + listW + 32, s.y + 110, 44, 'PS'),
    h.text(s.x + listW + 90, s.y + 112, 'Priya Shah', 16, UI.ink),
    h.text(s.x + listW + 90, s.y + 136, 'to me · 9:12', 13, UI.muted),
    h.shape('rectangle', s.x + listW + 32, s.y + 180, s.w - listW - 64, 200, 'Hi team,\n\nThe Q3 numbers are in. Revenue is up 18%…', { bg: 'transparent', stroke: UI.ink, strokeWidth: 0, fontSize: 16, textAlign: 'left', verticalAlign: 'top' }),
    ...chart(h, s.x + listW + 32, s.y + 400, 420, 240, 'Q3 revenue'),
    ...fab(h, s.x + s.w - 90, s.y + s.h - 90, 'lucide:pencil'),
  ];
}

export function webLanding(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const d = browser(h, 0, 0, 1280, 860, 'https://acme.example', 'Acme — Home');
  const s = d.screen;
  const features: [string, string, string][] = [
    ['lucide:zap', 'Fast', 'Pages load in under a second.'],
    ['lucide:shield-check', 'Secure', 'Encrypted from end to end.'],
    ['lucide:users', 'Together', 'Invite your whole team.'],
  ];
  return [
    ...d.els,
    h.text(s.x + 40, s.y + 24, 'Acme', 24, UI.ink),
    ...['Product', 'Pricing', 'Docs', 'Blog'].map((t, i) => h.text(s.x + 640 + i * 100, s.y + 28, t, 16, UI.ink)),
    button(h, s.x + s.w - 160, s.y + 18, 120, 'Sign up', 'primary', 40),
    h.line([[s.x, s.y + 76], [s.x + s.w, s.y + 76]], UI.line, 'none', 1),
    h.text(s.x + 80, s.y + 150, 'Build better products,\nfaster.', 48, UI.ink),
    h.text(s.x + 80, s.y + 290, 'Plan, design and ship in one place.', 20, UI.muted),
    ...input(h, s.x + 80, s.y + 330, 300, '', 'Your email').slice(1),
    button(h, s.x + 400, s.y + 354, 160, 'Get started', 'primary', 44),
    ...imagePlaceholder(h, s.x + 680, s.y + 120, 520, 320),
    ...features.flatMap(([icon, title, body], i) => {
      const x = s.x + 80 + i * 380;
      return [...h.icon(x, s.y + 520, 32, icon, UI.accent), h.text(x, s.y + 566, title, 20, UI.ink), h.text(x, s.y + 600, body, 15, UI.muted)];
    }),
    h.shape('rectangle', s.x, s.y + s.h - 70, s.w, 70, '© 2027 Acme · Privacy · Terms', { bg: UI.soft, stroke: UI.muted, strokeWidth: 0, fontSize: 14, roundness: false }),
  ];
}

export function desktopApp(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const d = desktopWindow(h, 0, 0, 1100, 720, 'Notes');
  const s = d.screen;
  const listX = s.x + 220;
  return [
    ...d.els,
    ...sidebar(h, s, [['lucide:inbox', 'All notes'], ['lucide:star', 'Favourites'], ['lucide:folder', 'Projects'], ['lucide:archive', 'Archive'], ['lucide:trash-2', 'Trash']], 0),
    h.shape('rectangle', listX, s.y, 300, s.h, '', { bg: UI.surface, stroke: UI.line, roundness: false }),
    ...searchBar(h, listX + 16, s.y + 16, 268),
    ...['Meeting notes', 'Launch plan', 'Reading list', 'Ideas'].flatMap((t, i) => [
      ...(i === 0 ? [h.shape('rectangle', listX + 8, s.y + 70 + i * 76, 284, 68, '', { bg: UI.accentSoft, stroke: UI.accentSoft })] : []),
      h.text(listX + 20, s.y + 80 + i * 76, t, 16, UI.ink),
      h.text(listX + 20, s.y + 106 + i * 76, 'Edited today', 13, UI.muted),
    ]),
    ...['lucide:bold', 'lucide:italic', 'lucide:list', 'lucide:image', 'lucide:link'].flatMap((id, i) => h.icon(listX + 330 + i * 40, s.y + 18, 20, id, UI.muted)),
    h.line([[listX + 300, s.y + 56], [s.x + s.w, s.y + 56]], UI.line, 'none', 1),
    h.text(listX + 330, s.y + 80, 'Meeting notes', 28, UI.ink),
    h.text(listX + 330, s.y + 130, '• Ship the beta on Friday\n• Collect feedback from 5 teams\n• Decide on pricing', 17, UI.ink),
    ...toast(h, listX + 330, s.y + s.h - 80, 340, 'Note saved', 'Undo'),
  ];
}

export function uiKit(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const col = (x: number, title: string) => h.text(x, 0, title, 22, UI.ink);
  const scr = (x: number, y: number, w: number, hh: number): Screen => ({ x, y, w, h: hh });
  return [
    h.text(0, -70, 'Mobile UI kit', 32),
    col(0, 'Buttons'),
    button(h, 0, 50, 220, 'Primary'),
    button(h, 0, 112, 220, 'Secondary', 'secondary'),
    button(h, 0, 174, 220, 'Text button', 'text'),
    ...fab(h, 0, 240),
    col(300, 'Inputs'),
    ...input(h, 300, 50, 300, 'Label', 'Placeholder'),
    ...searchBar(h, 300, 140, 300),
    ...dropdown(h, 300, 200, 300),
    ...segmented(h, 300, 266, 300, ['One', 'Two', 'Three']),
    col(680, 'Controls'),
    ...toggle(h, 680, 50, true),
    ...toggle(h, 760, 50, false),
    ...checkbox(h, 680, 110, true, 'Checked'),
    ...checkbox(h, 680, 150, false, 'Unchecked'),
    ...radio(h, 680, 190, true, 'Selected'),
    ...radio(h, 680, 230, false, 'Not selected'),
    ...slider(h, 680, 276, 240),
    ...progress(h, 680, 320, 240),
    h.text(0, 380, 'Lists and cards', 22, UI.ink),
    ...listItem(h, 0, 420, 380, 'List item', 'Supporting text'),
    ...listItem(h, 0, 490, 380, 'With an icon', 'Supporting text', 'lucide:folder'),
    ...card(h, 420, 420, 260, 260, 'Card title', 'Supporting text'),
    avatar(h, 720, 420, 56, 'AR'),
    ...imagePlaceholder(h, 800, 420, 160, 110),
    ...tabs(h, 0, 600, 380, ['Tab one', 'Tab two', 'Tab three']),
    ...toast(h, 0, 680, 380),
    h.text(0, 780, 'Bars', 22, UI.ink),
    ...navBar(h, scr(0, 820, 390, 0), 820, 'Title', { back: true, action: 'lucide:plus' }),
    ...navBar(h, scr(440, 820, 400, 0), 820, 'Title', { os: 'android', action: 'lucide:search' }),
    ...tabBar(h, scr(0, 900, 390, 84), [['lucide:house', 'Home'], ['lucide:search', 'Search'], ['lucide:user', 'Profile']], 0, 'ios'),
    ...tabBar(h, scr(440, 900, 400, 80), [['lucide:house', 'Home'], ['lucide:search', 'Search'], ['lucide:user', 'Profile']], 0, 'android'),
  ];
}

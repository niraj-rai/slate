import type { AnimationSpeed, ElementAnimation, EntranceEffect, LoopEffect, Point, SlideTransition, XElement } from '../types';
import { isLinear } from './element';
import { polylineLength, renderedPoints } from './geometry';

/**
 * Element animations. Everything that moves runs as CSS or SVG (SMIL) animation, so the browser
 * animates it off the React render path; React only changes when an element's settings change.
 * The same CSS is embedded in exported SVG files that keep their animation.
 */

export const LINE_EFFECTS: LoopEffect[] = ['none', 'flow', 'dots'];
export const SHAPE_EFFECTS: LoopEffect[] = ['none', 'pulse', 'glow', 'blink', 'spin'];
export const LOOP_EFFECTS: LoopEffect[] = ['none', 'flow', 'dots', 'pulse', 'glow', 'blink', 'spin'];
export const ENTRANCES: EntranceEffect[] = ['none', 'fade', 'draw', 'slide'];
export const SPEEDS: AnimationSpeed[] = ['slow', 'normal', 'fast'];
export const TRANSITIONS: SlideTransition[] = ['none', 'fade', 'slide', 'zoom', 'morph'];

/** Effects that suit an element: travelling effects for arrows and lines, the rest for everything else. */
export const effectsFor = (el: Pick<XElement, 'type'>): LoopEffect[] => (isLinear(el as XElement) ? LINE_EFFECTS : SHAPE_EFFECTS);

/** The looping effect an element shows, or null (also when the effect doesn't suit the element). */
export function loopEffect(el: XElement): Exclude<LoopEffect, 'none'> | null {
  const e = el.animation?.effect;
  if (!e || e === 'none') return null;
  if (el.type === 'frame') return null;
  return effectsFor(el).includes(e) ? e : null;
}

export const entranceOf = (el: XElement): Exclude<EntranceEffect, 'none'> | null => {
  const e = el.animation?.entrance;
  return e && e !== 'none' && ENTRANCES.includes(e) && el.type !== 'frame' ? e : null;
};

/** Seconds per cycle for effects that don't depend on the element's size. */
export const CYCLE: Record<'pulse' | 'glow' | 'blink' | 'spin', Record<AnimationSpeed, number>> = {
  pulse: { slow: 2.4, normal: 1.6, fast: 0.9 },
  glow: { slow: 2.8, normal: 1.8, fast: 1 },
  // WCAG 2.3.1: at most 3 flashes a second; the fastest blink is 1.25 a second, and it only dims
  blink: { slow: 2, normal: 1.3, fast: 0.8 },
  spin: { slow: 8, normal: 4, fast: 2 },
};
/** Pixels per second for things that travel along a line. */
export const FLOW_SPEED: Record<AnimationSpeed, number> = { slow: 18, normal: 36, fast: 72 };
export const DOT_SPEED: Record<AnimationSpeed, number> = { slow: 50, normal: 100, fast: 200 };

/** Most flashes a second any effect can make (for the WCAG 2.3.1 test). */
export const maxFlashesPerSecond = () => Math.max(...SPEEDS.map((s) => 1 / CYCLE.blink[s]));

/** Dash pattern of a flowing line: the element's own dashes, or short dashes for a solid line. */
export function flowDash(el: XElement): [number, number] {
  const w = el.strokeWidth;
  if (el.strokeStyle === 'dotted') return [1.5, 6 + w * 2];
  if (el.strokeStyle === 'dashed') return [8 + w, 8 + w * 2];
  return [6 + w * 2, 4 + w * 2];
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** The centre line an arrow or line is drawn along, as SVG path data (curves follow the drawn curve). */
export function centerline(el: XElement): string {
  const pts = renderedPoints(el);
  if (pts.length < 2) return '';
  if (el.routing === 'curved' && pts.length > 2) {
    // Catmull-Rom through the points, as roughjs draws `curve`
    let d = `M ${r2(pts[0][0])} ${r2(pts[0][1])}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      const c1: Point = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2: Point = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += ` C ${r2(c1[0])} ${r2(c1[1])} ${r2(c2[0])} ${r2(c2[1])} ${r2(p2[0])} ${r2(p2[1])}`;
    }
    return d;
  }
  return pts.map(([x, y], i) => `${i ? 'L' : 'M'} ${r2(x)} ${r2(y)}`).join(' ');
}

export interface LoopStyle {
  /** class names for the element's animation wrapper */
  className: string;
  /** CSS custom properties read by the keyframes */
  vars: Record<string, string>;
  /** dots: path, duration (s) and how many */
  dots?: { path: string; dur: number; count: number; r: number; reverse: boolean };
}

/** Classes, timings and dot paths for an element's looping effect; null when it has none. */
export function loopStyle(el: XElement): LoopStyle | null {
  const effect = loopEffect(el);
  if (!effect) return null;
  const a = el.animation as ElementAnimation;
  // boards come from files and links: only known values reach the styles
  const speed = a.speed && SPEEDS.includes(a.speed) ? a.speed : 'normal';
  const reverse = !!a.reverse;
  const cls = `xd-anim xd-${effect}${reverse ? ' xd-reverse' : ''}`;
  if (effect === 'flow') {
    const [on, off] = flowDash(el);
    const period = on + off;
    return { className: cls, vars: { '--xd-dash': `${on} ${off}`, '--xd-period': `${-period}px`, '--xd-dur': `${r2(period / FLOW_SPEED[speed])}s` } };
  }
  if (effect === 'dots') {
    const len = Math.max(1, polylineLength(renderedPoints(el)));
    const dur = Math.min(30, Math.max(0.6, len / DOT_SPEED[speed]));
    const count = Math.max(1, Math.min(6, Math.round(len / 120)));
    return { className: cls, vars: {}, dots: { path: centerline(el), dur: r2(dur), count, r: Math.max(2.5, el.strokeWidth * 1.6), reverse } };
  }
  return { className: cls, vars: { '--xd-dur': `${CYCLE[effect][speed]}s`, '--xd-glow': SAFE_COLOR.test(el.strokeColor) && el.strokeColor !== 'transparent' ? el.strokeColor : '#fab005' } };
}

const SAFE_COLOR = /^(#[0-9a-f]{3,8}|[a-z]{3,20}|rgba?\([\d.,\s%]+\)|hsla?\([\d.,\s%deg]+\))$/i;

/** Drops empty settings, so an element without animation has no `animation` field at all. */
export function cleanAnimation(a: ElementAnimation): ElementAnimation | undefined {
  const out: ElementAnimation = {};
  if (a.effect && a.effect !== 'none') {
    out.effect = a.effect;
    if (a.speed && a.speed !== 'normal') out.speed = a.speed;
    if (a.reverse) out.reverse = true;
    // still "Animate board"'s own effect (the style panel drops the mark when the effect itself changes)
    if (a.auto) out.auto = true;
  }
  if (a.entrance && a.entrance !== 'none') {
    out.entrance = a.entrance;
    if (a.order !== undefined) out.order = a.order;
  }
  return Object.keys(out).length ? out : undefined;
}

export const hasLoopingAnimation = (elements: XElement[]) => elements.some((e) => loopEffect(e) !== null);

/**
 * Keyframes and rules for every effect. Paused boards (`.xd-paused`) and people who ask their
 * system for less motion see a still picture; dots are hidden then, since SVG motion can't be
 * paused from CSS.
 */
export const ANIMATION_CSS = `
.xd-anim{transform-box:fill-box;transform-origin:center}
.xd-flow .xd-line{stroke-dasharray:var(--xd-dash);animation:xd-march var(--xd-dur) linear infinite}
.xd-flow.xd-reverse .xd-line{animation-direction:reverse}
.xd-pulse{animation:xd-pulse var(--xd-dur) ease-in-out infinite}
.xd-glow{animation:xd-glow var(--xd-dur) ease-in-out infinite}
.xd-blink{animation:xd-blink var(--xd-dur) ease-in-out infinite}
.xd-spin{animation:xd-spin var(--xd-dur) linear infinite}
.xd-spin.xd-reverse{animation-direction:reverse}
@keyframes xd-march{to{stroke-dashoffset:var(--xd-period)}}
@keyframes xd-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.07)}}
@keyframes xd-glow{0%,100%{filter:drop-shadow(0 0 0 transparent)}50%{filter:drop-shadow(0 0 7px var(--xd-glow))}}
@keyframes xd-blink{0%,100%{opacity:1}50%{opacity:.3}}
@keyframes xd-spin{to{transform:rotate(360deg)}}
.xd-paused .xd-anim,.xd-paused .xd-anim .xd-line{animation-play-state:paused}
.xd-paused .xd-dot-run{display:none}
.xd-build-hidden{visibility:hidden}
@media (prefers-reduced-motion:reduce){.xd-anim,.xd-anim .xd-line{animation:none!important}.xd-dot-run{display:none}}
`;

/** Does this person's system ask for less motion? */
export const prefersReducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- builds ---------- */

/** One click of a slide's builds: the elements that appear together. */
export interface BuildStep {
  ids: string[];
  entrance: Exclude<EntranceEffect, 'none'>;
}

/**
 * The builds of a slide, in order: elements with an entrance effect, sorted by `order` (then
 * drawing order). Elements with the same `order`, or in the same group, appear together on one click.
 */
export function buildSteps(members: XElement[]): BuildStep[] {
  const withEntrance = members.map((el, z) => ({ el, z })).filter(({ el }) => entranceOf(el));
  const ord = (el: XElement) => (typeof el.animation?.order === 'number' && Number.isFinite(el.animation.order) ? el.animation.order : Infinity);
  withEntrance.sort((a, b) => ord(a.el) - ord(b.el) || a.z - b.z);
  const steps: BuildStep[] = [];
  const byGroup = new Map<string, BuildStep>();
  const byOrder = new Map<number, BuildStep>();
  for (const { el } of withEntrance) {
    const g = el.groupIds[el.groupIds.length - 1];
    const o = ord(el);
    const existing = (g ? byGroup.get(g) : undefined) ?? (o !== Infinity ? byOrder.get(o) : undefined);
    if (existing) {
      existing.ids.push(el.id);
      if (g) byGroup.set(g, existing);
      continue;
    }
    const step: BuildStep = { ids: [el.id], entrance: entranceOf(el)! };
    if (g) byGroup.set(g, step);
    if (o !== Infinity) byOrder.set(o, step);
    steps.push(step);
  }
  return steps;
}

/** Gives the listed elements orders 1, 2, 3… (used when builds are reordered). */
export function renumber(ids: string[]): Map<string, number> {
  return new Map(ids.map((id, i) => [id, i + 1]));
}

/* ---------- camera paths for slide transitions ---------- */

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Viewport at progress `t` (0…1) of a camera move from `a` to `b` on a w×h screen.
 * 'morph' pans and zooms in one smooth motion; 'zoom' also pulls back mid-way so both slides are
 * in view while the camera travels (zoom is interpolated in log space, the centre linearly).
 */
export function cameraAt(kind: 'morph' | 'zoom', a: Camera, b: Camera, t: number, w: number, h: number): Camera {
  const k = ease(Math.min(1, Math.max(0, t)));
  const c0 = [(w / 2 - a.x) / a.zoom, (h / 2 - a.y) / a.zoom];
  const c1 = [(w / 2 - b.x) / b.zoom, (h / 2 - b.y) / b.zoom];
  let logZ = Math.log(a.zoom) + (Math.log(b.zoom) - Math.log(a.zoom)) * k;
  if (kind === 'zoom') {
    // zoom at which both centres fit on screen, with a margin of half a slide on each side
    const dist = Math.hypot(c1[0] - c0[0], c1[1] - c0[1]);
    const span = dist + Math.min(w / a.zoom, w / b.zoom);
    const outZoom = Math.min(a.zoom, b.zoom, w / Math.max(1, span));
    const dip = Math.max(0, Math.min(Math.log(a.zoom), Math.log(b.zoom)) - Math.log(outZoom));
    logZ -= dip * Math.sin(Math.PI * k);
  }
  const zoom = Math.exp(logZ);
  const cx = c0[0] + (c1[0] - c0[0]) * k;
  const cy = c0[1] + (c1[1] - c0[1]) * k;
  return t >= 1 ? b : { zoom, x: w / 2 - cx * zoom, y: h / 2 - cy * zoom };
}

/* ---------- diagram code and Mermaid ---------- */

const EFFECT_ALIASES: Record<string, LoopEffect> = { ants: 'flow', march: 'flow', marching: 'flow', dash: 'flow', dashes: 'flow', data: 'dots', dot: 'dots', particles: 'dots', flash: 'blink', rotate: 'spin', beat: 'pulse', true: 'flow', yes: 'flow', off: 'none', false: 'none', no: 'none' };

/** Reads a looping effect name from diagram code (`animate: flow`), or undefined if unknown. */
export function parseEffect(v: string | undefined): LoopEffect | undefined {
  if (!v) return undefined;
  const k = v.trim().toLowerCase();
  if ((LOOP_EFFECTS as string[]).includes(k)) return k as LoopEffect;
  return EFFECT_ALIASES[k];
}

/** The animation described by diagram-code properties (`animate`, `speed`, `reverse`, `enter`, `order`). */
export function animationFromAttrs(attrs: Record<string, string>, linear: boolean): ElementAnimation | undefined {
  let effect = parseEffect(attrs.animate);
  // `animate: flow` on a box or `animate: pulse` on an arrow: use the nearest effect that fits
  if (effect && effect !== 'none') {
    const fits = linear ? LINE_EFFECTS : SHAPE_EFFECTS;
    if (!fits.includes(effect)) effect = linear ? 'flow' : 'pulse';
  }
  const speed = SPEEDS.find((s) => s === attrs.speed?.toLowerCase());
  const reverse = /^(true|yes|1)$/i.test(attrs.reverse ?? '');
  const enter = ENTRANCES.find((e) => e === attrs.enter?.toLowerCase());
  const order = attrs.order && /^\d+$/.test(attrs.order) ? Number(attrs.order) : undefined;
  const a: ElementAnimation = {};
  if (effect && effect !== 'none') a.effect = effect;
  // an edge that says `animate: none` stays still, also under `animate auto`
  else if (effect === 'none' && linear) a.effect = 'none';
  // on an edge, speed and direction also apply to the effect `animate auto` gives it
  const keeps = a.effect ? a.effect !== 'none' : linear;
  if (keeps && speed && speed !== 'normal') a.speed = speed;
  if (keeps && reverse) a.reverse = true;
  if (enter && enter !== 'none') a.entrance = enter;
  if (a.entrance && order !== undefined) a.order = order;
  return Object.keys(a).length ? a : undefined;
}

/**
 * Mermaid styling that animates: `animate: true` / `animation: fast` on an edge, or CSS such as
 * `animation: dash 25s linear infinite` in a `linkStyle` or `classDef`. Returns the matching
 * effect and speed, or undefined.
 */
export function animationFromMermaid(opts: { animate?: boolean | string; animation?: string; css?: string[]; linear: boolean }): ElementAnimation | undefined {
  const css = (opts.css ?? []).join(';').toLowerCase();
  const cssAnim = css.match(/(?:^|;)\s*animation(?:-name)?\s*:\s*([^;]+)/)?.[1]?.trim();
  const on = opts.animate === true || opts.animate === 'true' || !!opts.animation || !!cssAnim;
  if (!on) return undefined;
  let speed: AnimationSpeed | undefined = opts.animation === 'fast' ? 'fast' : opts.animation === 'slow' ? 'slow' : undefined;
  const secs = cssAnim?.match(/([\d.]+)(m?s)\b/);
  if (!speed && secs) {
    const s = Number(secs[1]) / (secs[2] === 'ms' ? 1000 : 1);
    // Mermaid's examples use 25s per 900px of dash offset (36px/s, our normal); scale from there
    speed = s >= 40 ? 'slow' : s <= 12 ? 'fast' : undefined;
  }
  let effect: LoopEffect;
  if (opts.linear) effect = /\bdot/.test(cssAnim ?? '') ? 'dots' : 'flow';
  else effect = (['pulse', 'glow', 'blink', 'spin'] as LoopEffect[]).find((e) => (cssAnim ?? '').includes(e)) ?? (/\b(rotate|spin)/.test(cssAnim ?? '') ? 'spin' : 'pulse');
  return { effect, ...(speed ? { speed } : {}) };
}

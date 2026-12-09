import type { SlideTransition, ToolType, Viewport, XElement } from '../types';
import { useStore, type Panel } from '../store/store';
import { boundsContain, getCommonBounds, getElementBounds, type Bounds } from './geometry';
import { animateViewport, cancelViewportAnimation, fitBounds } from './viewport';
import { buildSteps, cameraAt, prefersReducedMotion, TRANSITIONS, type BuildStep } from './animation';
import { t } from '../i18n';

export interface Slide {
  id: string;
  name: string;
  bounds: Bounds;
  /** the frame this slide is (none for a board without frames) */
  frame?: XElement;
}

/** Slides are the board's frames in order; a board without frames is presented as one slide. */
export function getSlides(elements: XElement[], boardName = t('app.board')): Slide[] {
  const frames = elements.filter((e) => e.type === 'frame');
  if (frames.length) return frames.map((f, i) => ({ id: f.id, name: f.name || t('frames.frameN', { n: i + 1 }), bounds: getElementBounds(f), frame: f }));
  const b = getCommonBounds(elements);
  return b ? [{ id: 'board', name: boardName, bounds: b }] : [];
}

/**
 * The elements on each slide: those inside its frame (the smallest frame, when frames are nested),
 * or everything on a board without frames.
 */
export function slideMembers(elements: XElement[], slides: Slide[]): Map<string, XElement[]> {
  const out = new Map<string, XElement[]>(slides.map((s) => [s.id, []]));
  if (slides.length === 1 && !slides[0].frame) {
    out.set(slides[0].id, elements.filter((e) => e.type !== 'frame'));
    return out;
  }
  const area = (b: Bounds) => (b.maxX - b.minX) * (b.maxY - b.minY);
  for (const el of elements) {
    if (el.type === 'frame') continue;
    const eb = getElementBounds(el);
    let best: Slide | null = null;
    for (const s of slides) if (boundsContain(s.bounds, eb) && (!best || area(s.bounds) < area(best.bounds))) best = s;
    if (best) out.get(best.id)!.push(el);
  }
  return out;
}

/** The builds of every slide, in slide order. */
export function slideBuilds(elements: XElement[], slides: Slide[]): BuildStep[][] {
  const members = slideMembers(elements, slides);
  return slides.map((s) => buildSteps(members.get(s.id) ?? []));
}

/** Elements still waiting for their build: all builds of later slides and the unreached ones of this one. */
export function hiddenBuilds(builds: BuildStep[][], index: number, step: number): string[] {
  const out: string[] = [];
  builds.forEach((steps, j) => {
    if (j < index) return;
    steps.slice(j === index ? step : 0).forEach((b) => out.push(...b.ids));
  });
  return out;
}

/** The move into a slide: its frame's own transition, else the board's default. */
export function transitionOf(slide: Slide | undefined, boardDefault: SlideTransition): SlideTransition {
  const own = slide?.frame?.transition;
  return own && TRANSITIONS.includes(own) ? own : boardDefault;
}

interface Saved {
  viewport: Viewport;
  panel: Panel;
  tool: ToolType;
  selectedIds: string[];
}
let saved: Saved | null = null;
const SLIDE_PAD = 28;

function slideViewport(slide: Slide) {
  return fitBounds(slide.bounds, window.innerWidth, window.innerHeight, SLIDE_PAD);
}

/** Screen-space path covering everything except `hole` (world coordinates) seen through `v`. */
export function maskPath(hole: Bounds, v: Viewport, W: number, H: number): string {
  const x = hole.minX * v.zoom + v.x;
  const y = hole.minY * v.zoom + v.y;
  const w = (hole.maxX - hole.minX) * v.zoom;
  const h = (hole.maxY - hole.minY) * v.zoom;
  return `M0 0H${W}V${H}H0Z M${x} ${y}h${w}v${h}h${-w}Z`;
}

/* ---------- the live camera ---------- */

/**
 * While a transition flies the camera, frames are written straight to the DOM (the scene's and
 * overlay's `[data-camera]` groups and the slide mask) rather than through the store, so React
 * doesn't re-render the board 60 times a second. Anything that does render meanwhile reads the
 * live values from here.
 */
let live: { camera: Viewport; hole: Bounds } | null = null;
let token = 0;
const running: Animation[] = [];

export const liveCamera = () => live?.camera ?? null;
export const liveHole = () => live?.hole ?? null;

function applyCamera(camera: Viewport, hole: Bounds) {
  live = { camera, hole };
  const tr = `translate(${camera.x} ${camera.y}) scale(${camera.zoom})`;
  document.querySelectorAll('[data-camera]').forEach((g) => g.setAttribute('transform', tr));
  document.querySelector('.present-mask path')?.setAttribute('d', maskPath(hole, camera, window.innerWidth, window.innerHeight));
}

/** Stops a transition that is still running; the slide it was heading to is shown at once. */
function interrupt() {
  token++;
  cancelViewportAnimation();
  running.splice(0).forEach((a) => a.cancel());
  live = null;
}

const lerpBounds = (a: Bounds, b: Bounds, k: number): Bounds => ({
  minX: a.minX + (b.minX - a.minX) * k,
  minY: a.minY + (b.minY - a.minY) * k,
  maxX: a.maxX + (b.maxX - a.maxX) * k,
  maxY: a.maxY + (b.maxY - a.maxY) * k,
});

function fly(kind: 'morph' | 'zoom', from: Viewport, to: Viewport, fromHole: Bounds, toHole: Bounds, ms: number, my: number): Promise<void> {
  const t0 = performance.now();
  const w = window.innerWidth;
  const h = window.innerHeight;
  return new Promise((resolve) => {
    const step = (now: number) => {
      if (my !== token) return resolve();
      const p = Math.min(1, (now - t0) / ms);
      const k = p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2;
      applyCamera(cameraAt(kind, from, to, p, w, h), lerpBounds(fromHole, toHole, k));
      if (p < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
}

/** Runs a Web Animation and waits for it, unless the transition was interrupted meanwhile. */
async function play(el: Element | null, frames: Keyframe[], opts: KeyframeAnimationOptions): Promise<void> {
  if (!el || typeof (el as HTMLElement).animate !== 'function') return;
  const a = el.animate(frames, opts);
  running.push(a);
  try {
    await a.finished;
  } catch {
    /* cancelled */
  }
}

/* ---------- moving between slides ---------- */

interface GoOptions {
  animate?: boolean;
  /** builds already showing on arrival (default none; going back arrives fully built) */
  step?: number | 'all';
}

export function goToSlide(index: number, opts: GoOptions | boolean = {}) {
  const o: GoOptions = typeof opts === 'boolean' ? { animate: opts } : opts;
  const s = useStore.getState();
  const slides = getSlides(s.elements, s.boardName);
  if (!slides.length) return;
  const from = Math.min(s.presenting ?? 0, slides.length - 1);
  const i = Math.max(0, Math.min(slides.length - 1, index));
  const builds = slideBuilds(s.elements, slides);
  const step = o.step === 'all' ? builds[i].length : Math.max(0, Math.min(builds[i].length, o.step ?? 0));
  const startCamera = liveCamera() ?? s.viewport;
  const startHole = liveHole() ?? slides[from].bounds;
  interrupt();
  const my = token;
  const target = slideViewport(slides[i]);
  const forward = i >= from;
  // going forward plays the transition into the new slide; going back undoes the one into the slide being left
  const kind: SlideTransition = o.animate === false || i === from || prefersReducedMotion() ? 'none' : transitionOf(slides[forward ? i : from], s.presentation.transition);
  const show = () => useStore.getState().set({ presenting: i, presentStep: step, buildHidden: hiddenBuilds(builds, i, step) });
  const arrive = (switchSlide = true) => {
    if (my !== token) return;
    live = null;
    if (switchSlide) show();
    useStore.getState().setViewport(target);
  };

  if (kind === 'none') return arrive();
  if (kind === 'morph' || kind === 'zoom') {
    // the mask and builds switch at once; the camera (and the mask's hole) travel
    show();
    applyCamera(startCamera, startHole);
    // builds clicked in while the camera travels stay revealed when it lands
    void fly(kind, startCamera, target, startHole, slides[i].bounds, kind === 'zoom' ? 1100 : 650, my).then(() => arrive(false));
    return;
  }
  if (kind === 'fade') {
    const curtain = document.querySelector('.present-curtain');
    void (async () => {
      await play(curtain, [{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-in', fill: 'forwards' });
      arrive();
      if (my !== token) return;
      await play(curtain, [{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: 'ease-out', fill: 'forwards' });
    })();
    return;
  }
  // slide: the old slide moves out to one side as the new one comes in from the other
  const rtl = document.documentElement.dir === 'rtl';
  const dir = (forward ? 1 : -1) * (rtl ? -1 : 1);
  const shift = Math.round(window.innerWidth * 0.3);
  const layers = [document.querySelector('.canvas-container'), document.querySelector('.present-mask')];
  void (async () => {
    await Promise.all(layers.map((l) => play(l, [{ transform: 'none', opacity: 1 }, { transform: `translateX(${-dir * shift}px)`, opacity: 0 }], { duration: 200, easing: 'ease-in', fill: 'forwards' })));
    arrive();
    if (my !== token) return;
    await Promise.all(layers.map((l) => play(l, [{ transform: `translateX(${dir * shift}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 280, easing: 'ease-out' })));
    running.splice(0).forEach((a) => a.cancel());
  })();
}

/** Next click: the slide's next build, or the next slide once every build is showing. */
export function nextStep() {
  const s = useStore.getState();
  if (s.presenting === null) return;
  const slides = getSlides(s.elements, s.boardName);
  const i = Math.min(s.presenting, slides.length - 1);
  const builds = slideBuilds(s.elements, slides);
  const steps = builds[i] ?? [];
  if (s.presentStep < steps.length) {
    const step = s.presentStep + 1;
    s.set({ presentStep: step, buildHidden: hiddenBuilds(builds, i, step) });
    playEntrance(steps[step - 1]);
    return;
  }
  if (i < slides.length - 1) goToSlide(i + 1);
}

/** Previous click: hides the last build, or goes back to the previous slide (fully built). */
export function prevStep() {
  const s = useStore.getState();
  if (s.presenting === null) return;
  const slides = getSlides(s.elements, s.boardName);
  const i = Math.min(s.presenting, slides.length - 1);
  if (s.presentStep > 0) {
    const builds = slideBuilds(s.elements, slides);
    const step = s.presentStep - 1;
    s.set({ presentStep: step, buildHidden: hiddenBuilds(builds, i, step) });
    return;
  }
  if (i > 0) goToSlide(i - 1, { step: 'all' });
}

/** Plays a build's entrance on its elements once React has shown them. */
export function playEntrance(step: BuildStep) {
  if (prefersReducedMotion()) return;
  requestAnimationFrame(() => {
    const els = useStore.getState().elements;
    for (const id of step.ids) {
      const node = document.querySelector(`.scene [data-id="${CSS.escape(id)}"]`) as SVGGElement | null;
      const el = els.find((e) => e.id === id);
      if (!node || !el || typeof node.animate !== 'function') continue;
      const opacity = el.opacity / 100;
      if (step.entrance === 'fade') node.animate([{ opacity: 0 }, { opacity }], { duration: 450, easing: 'ease-out' });
      else if (step.entrance === 'slide') node.animate([{ opacity: 0, translate: '0 36px' }, { opacity, translate: '0 0' }], { duration: 480, easing: 'cubic-bezier(.2,.8,.2,1)' });
      else drawIn(node, opacity);
    }
  });
}

/** Strokes draw themselves along their length; fills and text fade in behind them. */
function drawIn(node: SVGGElement, opacity: number) {
  const strokes = [...node.querySelectorAll('path')].filter((p) => p.getAttribute('stroke') && p.getAttribute('stroke') !== 'none');
  const rest = [...node.querySelectorAll('path, text, image, svg')].filter((n) => !strokes.includes(n as SVGPathElement));
  if (!strokes.length) {
    node.animate([{ opacity: 0 }, { opacity }], { duration: 600, easing: 'ease-out' });
    return;
  }
  for (const p of strokes) {
    p.setAttribute('pathLength', '1');
    const a = p.animate([{ strokeDasharray: '1 1', strokeDashoffset: 1 }, { strokeDasharray: '1 1', strokeDashoffset: 0 }], { duration: 800, easing: 'ease-in-out' });
    const done = () => p.removeAttribute('pathLength');
    a.finished.then(done, done);
  }
  for (const n of rest) n.animate([{ opacity: 0 }, { opacity: 0, offset: 0.4 }, { opacity: 1 }], { duration: 900, easing: 'ease-out' });
}

export function startPresentation(index = 0) {
  const s = useStore.getState();
  const slides = getSlides(s.elements, s.boardName);
  if (!slides.length) {
    s.toast(t('app.nothingToPresent', { key: 'F' }));
    return;
  }
  if (!s.elements.some((e) => e.type === 'frame')) s.toast(t('app.noFrames', { key: 'F' }));
  saved = { viewport: s.viewport, panel: s.panel, tool: s.tool, selectedIds: s.selectedIds };
  s.set({ presenting: index, presentStep: 0, panel: null, selectedIds: [], editingId: null, tool: 'laser' });
  document.documentElement.requestFullscreen?.().catch(() => {});
  goToSlide(index, false);
}

export function stopPresentation() {
  const s = useStore.getState();
  if (s.presenting === null) return;
  interrupt();
  s.set({ presenting: null, presentStep: 0, buildHidden: [], ...(saved ? { panel: saved.panel, tool: saved.tool, selectedIds: saved.selectedIds } : {}) });
  if (saved) animateViewport(saved.viewport, 350);
  saved = null;
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
}

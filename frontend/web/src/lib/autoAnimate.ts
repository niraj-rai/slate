import type { ElementAnimation, XElement } from '../types';
import { isLinear } from './element';
import { boundsContain, getElementBounds } from './geometry';

/**
 * "Animate board": one switch that sets every arrow and line moving, and stops them again.
 *
 * - Arrows and lines get flowing dashes in the direction they point; an arrow that ends at a
 *   database, queue or other store gets travelling dots instead, so data is seen going in.
 * - Shapes stay still, and effects someone set by hand are left alone (also an explicit
 *   "no animation" from diagram code, `[animate: none]`).
 * - Effects it adds are marked `auto`, so turning it off removes only those. Changing such an
 *   effect, its speed or direction in the style panel makes it a hand-set one (the mark is dropped).
 * - Pressed while some connections move and new ones don't, it adds the new ones first
 *   (the button shows "mixed"); pressed again, it turns everything it added off.
 */

const STORE_WORDS = /\b(db|database|databases|datastore|data store|warehouse|lake|queue|queues|topic|stream|storage|store|bucket|cache|redis|postgres|postgresql|mysql|mongo|mongodb|dynamo|dynamodb|s3|kafka|sqs|sns|rabbitmq|pubsub|pub\/sub|disk|archive|blob|vector|index)\b/i;

/** A shape that holds data: a cylinder, a database / storage / queue icon, or a box labelled like one. */
export function isDataStore(el: XElement): boolean {
  if (el.type === 'cylinder') return true;
  const id = el.icon?.id ?? '';
  if (/database|storage|queue|bucket|hard-drive|disk|archive|redis|postgres|mysql|mongo|dynamo|kafka|sqs|s3|blob|cosmos|bigquery|snowflake|warehouse/i.test(id)) return true;
  return STORE_WORDS.test(el.text ?? '') || STORE_WORDS.test(el.name ?? '');
}

const hasHead = (h: XElement['endArrowhead']) => !!h && h !== 'none';

/** The effect "Animate board" gives an element, or null for elements it leaves still. */
export function autoEffect(el: XElement, byId: Map<string, XElement>): ElementAnimation | null {
  if (!isLinear(el) || (el.points?.length ?? 0) < 2) return null;
  const end = hasHead(el.endArrowhead);
  const start = hasHead(el.startArrowhead);
  // an arrow drawn backwards (head at the start only) flows towards its head
  const reverse = start && !end;
  const target = reverse ? el.startBinding : end && !start ? el.endBinding : null;
  const into = target ? byId.get(target.elementId) : undefined;
  const effect = into && isDataStore(into) ? 'dots' : 'flow';
  return { effect, ...(reverse ? { reverse: true } : {}), auto: true };
}

export const isAutoAnimated = (el: XElement) => !!el.animation?.auto && !!el.animation.effect && el.animation.effect !== 'none';

/** Could the switch set this element moving? (an arrow or line with no effect of its own, not locked) */
const canAdd = (el: XElement) => isLinear(el) && !el.locked && !el.animation?.effect && (el.points?.length ?? 0) >= 2;

/**
 * What the switch acts on: the selection when there is one (a selected frame brings what sits
 * inside it), otherwise the whole board.
 */
export function autoScope(elements: XElement[], selectedIds: string[]): XElement[] {
  if (!selectedIds.length) return elements;
  const ids = new Set(selectedIds);
  const frames = elements.filter((e) => e.type === 'frame' && ids.has(e.id)).map(getElementBounds);
  if (!frames.length) return elements.filter((e) => ids.has(e.id));
  return elements.filter((e) => ids.has(e.id) || (e.type !== 'frame' && frames.some((f) => boundsContain(f, getElementBounds(e)))));
}

/** The switch's state for these elements: on, off, or 'mixed' (some connections it set moving, some new ones still). */
export function autoState(scope: XElement[]): boolean | 'mixed' {
  if (!scope.some(isAutoAnimated)) return false;
  return scope.some(canAdd) ? 'mixed' : true;
}

/** True when the switch is on for these elements: something in them was set moving by it. */
export const autoAnimateOn = (scope: XElement[]) => scope.some(isAutoAnimated);

export interface AutoPlan {
  /** 'on' adds effects, 'off' removes the ones it added, 'none' finds nothing to do */
  mode: 'on' | 'off' | 'none';
  patches: Map<string, ElementAnimation | undefined>;
}

/** Works out the change for one press of the switch, without making it. */
export function planAutoAnimate(elements: XElement[], selectedIds: string[]): AutoPlan {
  const scope = autoScope(elements, selectedIds);
  const patches = new Map<string, ElementAnimation | undefined>();
  const byId = new Map(elements.map((e) => [e.id, e]));
  // off, or mixed: add the connections that don't move yet
  for (const el of scope) {
    if (!canAdd(el)) continue;
    const add = autoEffect(el, byId);
    // speed or direction written for the edge in diagram code is kept
    if (!add) continue;
    // speed or direction written for the edge in diagram code is kept; `reverse` there flips the way it flows
    const next: ElementAnimation = { ...el.animation, effect: add.effect, auto: true };
    if (!!add.reverse !== !!el.animation?.reverse) next.reverse = true;
    else delete next.reverse;
    patches.set(el.id, next);
  }
  if (patches.size) return { mode: 'on', patches };
  // fully on: remove what it added
  for (const el of scope) {
    if (!el.animation?.auto) continue;
    // keep a presentation entrance; only the looping effect it added goes
    const { effect: _e, speed: _s, reverse: _r, auto: _a, ...rest } = el.animation;
    patches.set(el.id, Object.keys(rest).length ? rest : undefined);
  }
  return { mode: patches.size ? 'off' : 'none', patches };
}

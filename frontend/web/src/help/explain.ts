/**
 * "Explain this diagram": which kind of diagram is on the board, and what one of its objects means
 * in it. All of it is read from the diagram's code and its shapes, with fixed text, so it's free and
 * works offline. Live sessions keep only an element's diagram id and code in `meta` (collab/validate.ts),
 * so the shapes' geometry is what this leans on, with the generator's meta as a help where it's there.
 */
import type { XElement } from '../types';
import { diagramCode, diagramElements, diagramIds, diagramOf } from '../dsl/diagrams';
import { t, type TKey, type TVars } from '../i18n';
import { guideKey, type GuideId } from './guide';
import { TEMPLATES, type Template } from '../templates/templates';

/** A diagram on the board: its id (undefined for shapes drawn by hand), kind and elements. */
export interface BoardDiagram {
  id: string | undefined;
  kind: GuideId;
  elements: XElement[];
  /** Read from the shapes, not from the diagram's code or the template it came from. */
  inferred: boolean;
  /** The gallery template it was made from (templates leave their id in `meta.template`). */
  template?: string;
}

export interface Explanation {
  title: string;
  body: string[];
}

/** The kind of diagram a piece of diagram code draws, from its first meaningful line. */
export function kindOfCode(code: string): GuideId | null {
  const lines = code
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('//') && !l.startsWith('%%') && !l.startsWith('---'));
  if (!lines.length) return null;
  const first = lines[0].toLowerCase();
  const word = first.split(/\s+/)[0];
  if (word === 'sequence' || word === 'sequencediagram') return 'sequence';
  if (word === 'classdiagram') return 'class';
  if (word.startsWith('statediagram')) return 'state';
  if (word === 'erdiagram') return 'erd';
  if (word === 'erd') return /\[[^\]]*kind:\s*class/i.test(code) ? 'class' : 'erd';
  if (word === 'swimlane') return 'swimlane';
  if (word === 'mindmap') return 'mindmap';
  if (word === 'timeline') return 'timeline';
  if (word === 'kanban') return 'kanban';
  if (word === 'gantt') return 'gantt';
  if (word === 'journey') return 'journey';
  if (word === 'quadrantchart') return 'matrix';
  if (word === 'flowchart' || word === 'graph') {
    // a bar (fork/join) or the UML dots make it an activity diagram
    return /shape:\s*(bar|start|end)\b/i.test(code) ? 'activity' : 'flowchart';
  }
  // the diagram code's default: boxes, groups and arrows
  return 'architecture';
}

const isConnector = (e: XElement) => e.type === 'arrow' || e.type === 'line';
const heads = (e: XElement) => [e.startArrowhead ?? 'none', e.endArrowhead ?? 'none'];

/** For shapes drawn by hand: the kind they look most like. */
export function kindOfShapes(elements: XElement[]): GuideId {
  const all = elements.flatMap(heads);
  if (all.includes('crowfoot')) return 'erd';
  if (all.some((h) => h === 'triangle-outline' || h === 'diamond' || h === 'diamond-outline')) return 'class';
  if (elements.some((e) => e.type === 'diamond')) return 'flowchart';
  return 'architecture';
}

const templateId = (e: XElement) => (typeof e.meta?.template === 'string' ? e.meta.template : undefined);
const templateById = (id: string | undefined): Template | undefined => (id ? TEMPLATES.find((x) => x.id === id) : undefined);

/** The template most of these elements came from, if it's one of the gallery's. */
function templateOf(els: XElement[]): Template | undefined {
  const count = new Map<string, number>();
  for (const e of els) {
    const id = templateId(e);
    if (id) count.set(id, (count.get(id) ?? 0) + 1);
  }
  const [best] = [...count].sort((a, b) => b[1] - a[1]);
  return best && best[1] * 2 >= els.length ? templateById(best[0]) : undefined;
}

/** A diagram made from a template that has no entry in the knowledge center: described by the template itself. */
export const templateOnly = (d: BoardDiagram) => !!d.template && !templateById(d.template)?.guide;

/** What the diagram is called: its kind, or the template it came from. */
export function diagramName(d: BoardDiagram): string {
  const tpl = templateOnly(d) ? templateById(d.template) : undefined;
  return tpl ? tpl.name : t(guideKey(d.kind, 'name'));
}

/** The diagrams on the board, each with its kind; the shapes drawn by hand count as one more. */
export function boardDiagrams(elements: XElement[], boardCode: string): BoardDiagram[] {
  const out: BoardDiagram[] = diagramIds(elements).map((id) => {
    const els = diagramElements(elements, id);
    const tpl = templateOf(els);
    const kind = tpl?.guide ?? kindOfCode(diagramCode(elements, id, boardCode) ?? '');
    return { id, kind: kind ?? kindOfShapes(els), elements: els, inferred: !kind && !tpl, template: tpl?.id };
  });
  const loose = elements.filter((e) => !diagramOf(e) && e.type !== 'freedraw');
  // shapes a template drew are a diagram of that template's kind; the rest were drawn by hand
  const byTemplate = new Map<string, XElement[]>();
  const drawn: XElement[] = [];
  for (const e of loose) {
    const id = templateId(e);
    if (id && templateById(id)) byTemplate.set(id, [...(byTemplate.get(id) ?? []), e]);
    else drawn.push(e);
  }
  for (const [id, els] of byTemplate) out.push({ id: undefined, kind: templateById(id)!.guide ?? kindOfShapes(els), elements: els, inferred: false, template: id });
  if (drawn.some(isConnector) || drawn.filter((e) => e.type !== 'text').length > 1) out.push({ id: undefined, kind: kindOfShapes(drawn), elements: drawn, inferred: true });
  return out;
}

/** The diagram an element is part of. */
export function diagramFor(diagrams: BoardDiagram[], el: XElement): BoardDiagram | undefined {
  return diagrams.find((d) => d.elements.some((e) => e.id === el.id));
}

/* ---------- reading the shapes ---------- */

const firstLine = (s: string) => s.split('\n')[0].trim();

/** What an element is called: its text, the frame's name, the icon. */
export function nameOf(el: XElement | undefined, all: XElement[] = []): string {
  if (!el) return '?';
  // a class or table body (code font) is called by its header, the other box of its group
  if (el.fontFamily === 'mono' && el.groupIds.length) {
    const head = all.find((o) => o.id !== el.id && o.fontFamily !== 'mono' && o.text.trim() && o.groupIds.some((g) => el.groupIds.includes(g)));
    if (head) return firstLine(head.text).slice(0, 80);
  }
  const text = firstLine(el.text || el.name || '');
  return (text || el.icon?.id || t(el.type === 'frame' ? 'kc.x.frame' : 'kc.x.shape')).slice(0, 80);
}

const centre = (e: XElement): [number, number] => [e.x + e.width / 2, e.y + e.height / 2];
const ends = (e: XElement): [[number, number], [number, number]] => {
  const pts = e.points?.length ? e.points : [[0, 0] as [number, number], [e.width, e.height] as [number, number]];
  const [a, b] = [pts[0], pts[pts.length - 1]];
  return [
    [e.x + a[0], e.y + a[1]],
    [e.x + b[0], e.y + b[1]],
  ];
};
const inside = (p: [number, number], e: XElement, pad = 2) => p[0] >= e.x - pad && p[0] <= e.x + e.width + pad && p[1] >= e.y - pad && p[1] <= e.y + e.height + pad;
const shapes = (els: XElement[]) => els.filter((e) => !isConnector(e) && e.type !== 'freedraw');

/** The shape a connector's end is on: its binding, or the smallest shape under the end. */
function endShape(e: XElement, all: XElement[], which: 0 | 1): XElement | undefined {
  const bound = which === 0 ? e.startBinding : e.endBinding;
  if (bound) return all.find((o) => o.id === bound.elementId);
  const p = ends(e)[which];
  return shapes(all)
    .filter((o) => o.type !== 'frame' && o.type !== 'text' && inside(p, o, 8))
    .sort((a, b) => a.width * a.height - b.width * b.height)[0];
}

const vertical = (e: XElement) => {
  const [a, b] = ends(e);
  return Math.abs(a[0] - b[0]) < 2 && Math.abs(a[1] - b[1]) > 40;
};

/* ---------- sequence diagrams ---------- */

interface Sequence {
  participants: XElement[];
  messages: XElement[];
}

function readSequence(els: XElement[]): Sequence {
  const boxes = els.filter((e) => e.type === 'rectangle' && e.text && e.backgroundColor !== '#fff3bf');
  const top = Math.min(...boxes.map((b) => b.y));
  const participants = boxes.filter((b) => Math.abs(b.y - top) < 2).sort((a, b) => a.x - b.x);
  const messages = els.filter((e) => e.type === 'arrow').sort((a, b) => a.y - b.y);
  return { participants, messages };
}

const nearestParticipant = (x: number, seq: Sequence) =>
  [...seq.participants].sort((a, b) => Math.abs(centre(a)[0] - x) - Math.abs(centre(b)[0] - x))[0];

const SEQ_BLOCKS = new Set(['alt', 'else', 'opt', 'loop', 'par', 'and', 'critical', 'break', 'rect', 'region']);

/* ---------- the explanation ---------- */

const say = (key: string, vars?: TVars) => t(`kc.x.${key}` as TKey, vars);

/** What one element means in its diagram. */
export function explainElement(el: XElement, diagram: BoardDiagram | undefined, all: XElement[]): Explanation {
  // a template with no guide says nothing about what its shapes mean, so they are described plainly
  const kind: GuideId | null = !diagram ? 'architecture' : templateOnly(diagram) ? null : diagram.kind;
  const els = diagram?.elements ?? all;
  const name = nameOf(el, all);
  const out = (title: string, ...body: (string | false | undefined)[]): Explanation => ({ title, body: body.filter((b): b is string => !!b) });

  if (el.type === 'text') return out(say('text'), say('textDesc'));
  if (el.type === 'sticky') return out(say('sticky'), say('stickyDesc'));
  if (el.type === 'image') return out(say('image'), say('imageDesc'));
  if (el.type === 'freedraw') return out(say('freedraw'), say('freedrawDesc'));
  if (el.type === 'icon') return out(say('icon'), say('iconDesc', { name: el.icon?.id ?? name }));

  if (kind === 'sequence') return explainSequence(el, els, all, out);

  if (isConnector(el)) return explainConnector(el, kind, els, all, out);

  if (el.type === 'frame') return out(say('frame'), say('frameDesc', { name }));

  switch (kind) {
    case 'flowchart':
    case 'activity':
    case 'interaction':
    case 'bpmn': {
      if (el.type === 'ellipse' && !el.text.trim()) return el.strokeWidth >= 3 ? out(say('fcEndDot'), say('fcEndDotDesc')) : out(say('fcStartDot'), say('fcStartDotDesc'));
      if (el.type === 'rectangle' && el.height <= 14 && !el.text.trim()) return out(say('fcBar'), say('fcBarDesc'));
      if (el.type === 'ellipse') return out(say('fcTerminal'), say('fcTerminalDesc', { name }));
      if (el.type === 'diamond') {
        const branches = els
          .filter((c) => isConnector(c) && endShape(c, all, 0)?.id === el.id)
          .map((c) => (c.text.trim() ? `“${firstLine(c.text)}” → ${nameOf(endShape(c, all, 1), all)}` : nameOf(endShape(c, all, 1), all)));
        return out(say('fcDecision'), branches.length ? say('fcDecisionDesc', { name, branches: branches.join('; ') }) : say('fcDecisionBare', { name }));
      }
      if (el.type === 'cylinder') return out(say('fcStore'), say('fcStoreDesc', { name }));
      return out(say('fcStep'), say('fcStepDesc', { name }));
    }
    case 'state': {
      if (el.type === 'ellipse' && !el.text.trim()) {
        const leaving = els.some((c) => isConnector(c) && endShape(c, all, 0)?.id === el.id);
        return leaving ? out(say('stInitial'), say('stInitialDesc')) : out(say('stFinal'), say('stFinalDesc'));
      }
      return out(say('stState'), say('stStateDesc', { name }));
    }
    case 'class':
      return out(say('clsClass'), say('clsClassDesc', { name }));
    case 'erd':
      return out(say('erTable'), say('erTableDesc', { name }));
    case 'swimlane': {
      const lane = laneOf(el, els);
      if (lane?.id === el.id || el.meta?.lane !== undefined) return out(say('slLane'), say('slLaneDesc', { name: laneName(el, els) }));
      if (el.meta?.phase !== undefined) return out(say('slPhase'), say('slPhaseDesc', { name }));
      if (el.type === 'diamond') return out(say('fcDecision'), say('fcDecisionBare', { name }));
      return out(lane ? say('slStep', { lane: laneName(lane, els) }) : say('fcStep'), say('fcStepDesc', { name }));
    }
    default: {
      if (el.type === 'cylinder') return out(say('arStore'), say('arStoreDesc', { name }));
      if (el.type === 'diamond') return out(say('fcDecision'), say('fcDecisionBare', { name }));
      return el.icon || kind === 'architecture' || kind === 'component' ? out(say('arComponent'), say('arComponentDesc', { name })) : out(say('shape'), say('shapeDesc', { name }));
    }
  }
}

const UML_STRUCTURE = new Set<GuideId>(['object', 'package', 'profile', 'composite', 'deployment', 'communication', 'timing']);

type Out = (title: string, ...body: (string | false | undefined)[]) => Explanation;

function explainConnector(el: XElement, kind: GuideId | null, els: XElement[], all: XElement[], out: Out): Explanation {
  const a = endShape(el, all, 0);
  const b = endShape(el, all, 1);
  const from = nameOf(a, all);
  const to = nameOf(b, all);
  const label = firstLine(el.text);
  const dashed = el.strokeStyle !== 'solid';
  const [h0, h1] = heads(el);
  const labelled = label ? say('labelled', { label }) : undefined;
  if (!a && !b) return out(say('loose'), say('looseDesc'));

  if (kind === 'class') {
    const at = (h: string) => (h1 === h ? 1 : h0 === h ? 0 : -1);
    // the symbol is at the parent's (or the whole's) end
    const pick = (end: number) => (end === 1 ? { other: from, it: to } : { other: to, it: from });
    for (const [h, key] of [['triangle-outline', dashed ? 'clsRealize' : 'clsInherit'], ['diamond', 'clsCompose'], ['diamond-outline', 'clsAggregate']] as const) {
      const end = at(h);
      if (end < 0) continue;
      const { other, it } = pick(end);
      return h === 'triangle-outline'
        ? out(say(key), say(`${key}Desc`, { child: other, parent: it }), labelled)
        : out(say(key), say(`${key}Desc`, { whole: it, part: other }), labelled);
    }
    if (dashed) return out(say('clsDepend'), say('clsDependDesc', { from, to }), labelled);
    return out(say('clsAssoc'), say('clsAssocDesc', { from, to }), labelled);
  }

  if (kind === 'erd') {
    // the symbol at each end says how many records are on that side
    const count = (h: string) => say(h === 'crowfoot' ? 'erMany' : 'erOne');
    return out(say('erRelation'), say('erRelationDesc', { a: from, b: to, bCount: count(h1), aCount: count(h0) }), say('erHeads'), dashed && say('erDashed'), labelled);
  }

  if (kind === 'state') return out(say('stTransition'), say('stTransitionDesc', { from, to }), label && say('stEvent', { label }));

  if (kind === 'swimlane') {
    const la = a && laneOf(a, els);
    const lb = b && laneOf(b, els);
    if (la && lb && la.id !== lb.id)
      return out(say('slHandoff'), say('slHandoffDesc', { from, to, fromLane: laneName(la, els), toLane: laneName(lb, els) }), label && say('fcCondition', { label }));
  }

  if (kind === 'flowchart' || kind === 'activity' || kind === 'swimlane' || kind === 'bpmn' || kind === 'interaction') {
    if (dashed) return out(say('fcFlow'), say('fcBack', { from, to }), label && say('fcCondition', { label }));
    return out(say('fcFlow'), say('fcFlowDesc', { from, to }), label && say('fcCondition', { label }));
  }

  // the other UML diagrams: a dashed arrow is a dependency («import», «use», «deploy»…), not an event
  if (kind && UML_STRUCTURE.has(kind) && dashed && (h0 !== 'none' || h1 !== 'none')) {
    const [src, dst] = h1 === 'none' ? [to, from] : [from, to];
    return out(say('clsDepend'), say('clsDependDesc', { from: src, to: dst }), labelled);
  }

  // architecture, and anything drawn by hand
  if (h0 === 'none' && h1 === 'none') return out(say('link'), say('linkDesc', { from, to }), labelled);
  const [src, dst] = h1 === 'none' ? [to, from] : [from, to];
  if (h0 !== 'none' && h1 !== 'none') return out(say('arTwoWay'), say('arTwoWayDesc', { from, to }), labelled);
  if (dashed) return out(say('arAsync'), say('arAsyncDesc', { from: src, to: dst }), labelled);
  return out(kind === 'architecture' ? say('arCall') : say('connector'), say(kind === 'architecture' ? 'arCallDesc' : 'connectorDesc', { from: src, to: dst }), labelled);
}

function explainSequence(el: XElement, els: XElement[], all: XElement[], out: Out): Explanation {
  const seq = readSequence(els);
  const name = nameOf(el, all);
  const fragment = (label: string) => out(label ? say('seqFragment', { label }) : say('seqFragmentPlain'), say('seqFragmentDesc'));
  if (el.type === 'line' && vertical(el)) {
    const p = nearestParticipant(ends(el)[0][0], seq);
    return out(say('seqLifeline'), say('seqLifelineDesc', { name: nameOf(p, all) }));
  }
  if (el.type === 'arrow') {
    const [p0, p1] = ends(el);
    const a = nearestParticipant(p0[0], seq);
    const b = nearestParticipant(p1[0], seq);
    const step = seq.messages.findIndex((m) => m.id === el.id) + 1;
    const order = step > 0 ? say('seqOrder', { step, steps: seq.messages.length }) : undefined;
    const label = firstLine(el.text);
    const labelled = label ? say('labelled', { label }) : undefined;
    if (a && b && a.id === b.id) return out(say('seqSelf'), say('seqSelfDesc', { name: nameOf(a, all) }), labelled, order);
    const vars = { from: nameOf(a, all), to: nameOf(b, all) };
    if (el.strokeStyle !== 'solid') return out(say('seqReply'), say('seqReplyDesc', vars), labelled, order);
    // an open head is asynchronous where calls have filled ones (in the sketch style every head is open)
    const filled = seq.messages.some((m) => m.strokeStyle === 'solid' && m.endArrowhead === 'triangle');
    if (el.endArrowhead === 'arrow' && filled) return out(say('seqAsync'), say('seqAsyncDesc', vars), labelled, order);
    return out(say('seqSync'), say('seqSyncDesc', vars), labelled, order);
  }
  if (el.type === 'line') return fragment('');
  if (seq.participants.some((p) => p.id === el.id) || (el.type === 'rectangle' && el.text && seq.participants.some((p) => p.text === el.text && Math.abs(p.x - el.x) < 2)))
    return out(say('seqParticipant'), say('seqParticipantDesc', { name }));
  if (el.backgroundColor === '#fff3bf' || el.meta?.note) return out(say('seqNote'), say('seqNoteDesc'));
  const word = firstLine(el.text).toLowerCase();
  if (el.meta?.block !== undefined || SEQ_BLOCKS.has(word) || (el.type === 'rectangle' && !el.text.trim())) {
    const label = typeof el.meta?.block === 'string' ? el.meta.block : SEQ_BLOCKS.has(word) ? word : '';
    return fragment(label);
  }
  if (el.type === 'text') return out(say('text'), say('textDesc'));
  return out(say('shape'), say('shapeDesc', { name }));
}

/* ---------- swimlanes ---------- */

/** The lane bodies: the widest boxes, marked by the generator or, without the meta, by their size. */
function lanes(els: XElement[]): XElement[] {
  const marked = els.filter((e) => e.meta?.lane !== undefined);
  if (marked.length) {
    // each lane has a header (with the text) and a body: the body is the bigger one
    const byName = new Map<unknown, XElement>();
    for (const e of marked) {
      const had = byName.get(e.meta!.lane);
      if (!had || e.width * e.height > had.width * had.height) byName.set(e.meta!.lane, e);
    }
    return [...byName.values()];
  }
  const rects = els.filter((e) => e.type === 'rectangle');
  const biggest = Math.max(0, ...rects.map((r) => r.width * r.height));
  return rects.filter((r) => r.width * r.height > biggest * 0.4);
}

function laneOf(el: XElement, els: XElement[]): XElement | undefined {
  const ls = lanes(els);
  const own = ls.find((l) => l.id === el.id);
  if (own) return own;
  if (el.meta?.lane !== undefined) return ls.find((l) => l.meta?.lane === el.meta?.lane);
  return ls.find((l) => inside(centre(el), l, 0));
}

function laneName(lane: XElement, els: XElement[]): string {
  if (typeof lane.meta?.lane === 'string') return lane.meta.lane;
  if (lane.text.trim()) return firstLine(lane.text);
  // the header is the box with text along the lane's start
  const head = els.find((e) => e.id !== lane.id && e.text.trim() && Math.abs(e.y - lane.y) < 2 && Math.abs(e.height - lane.height) < 2);
  return head ? firstLine(head.text) : '?';
}

/* ---------- the whole diagram ---------- */

/** How to read the diagram: the type's own text, and how many shapes and connections it has. */
export function explainDiagram(d: BoardDiagram): Explanation {
  const links = d.elements.filter(isConnector).length;
  const nodes = d.elements.filter((e) => !isConnector(e) && e.type !== 'text' && e.type !== 'freedraw').length;
  const tpl = templateOnly(d) ? templateById(d.template) : undefined;
  if (tpl) return { title: tpl.name, body: [t('kc.explainDetected', { type: tpl.name }), tpl.description, t('kc.explainCounts', { nodes, links })] };
  return {
    title: t(guideKey(d.kind, 'name')),
    body: [t('kc.explainDetected', { type: t(guideKey(d.kind, 'name')) }), t(guideKey(d.kind, 'read')), t('kc.explainCounts', { nodes, links })],
  };
}

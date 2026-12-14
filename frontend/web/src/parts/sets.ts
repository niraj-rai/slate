import type { Arrowhead, Point, Routing, StyleDefaults, XElement } from '../types';
import { t, useI18n, type TKey } from '../i18n';
import { STICKY, TINT, grouped, mk, type Kit } from '../templates/kit';
import { SHAPE_ITEMS } from '../templates/library';
import { UI } from '../templates/mockups';
import { artifact, node3d, pkg } from '../templates/uml';
import { denseLayer, featureStack, neuron } from '../templates/ml';
import { C4, c4Box, c4Boundary, c4Person } from '../templates/arch';
import { createElement, normalizeLinear } from '../lib/element';

/*
 * Diagram parts: for each kind of diagram the app offers (the templates and the knowledge center's
 * guides), the shapes and pieces that kind is built from. The library panel's Shapes tab shows the
 * set for the board's kind (parts/detect.ts) and places them (parts/place.ts). The library's older
 * shape groups (BPMN, business, devices, mobile and web UI) are folded in, so each piece exists once.
 */

export type PartSetId =
  | 'flowchart'
  | 'swimlane'
  | 'bpmn'
  | 'sequence'
  | 'class'
  | 'state'
  | 'usecase'
  | 'component'
  | 'deployment'
  | 'package'
  | 'erd'
  | 'architecture'
  | 'neural'
  | 'agent'
  | 'c4'
  | 'mindmap'
  | 'org'
  | 'kanban'
  | 'wireframe'
  | 'mobile'
  | 'business'
  | 'planning'
  | 'brainstorm'
  | 'slides';

/**
 * What a part does when placed (parts/place.ts):
 * - node: a box; with one shape selected it goes next to it, joined by the set's connector
 * - connector: a line; with two shapes selected it joins them
 * - column, card: kanban columns line up in a row; cards stack in the column they land in
 * - lane, phase: swimlane rows stack below the last; phase headers go after the last
 * - lifeline: sequence participants line up in a row
 * - message, self, activation: go on the lifelines they land between (or on)
 * - slide: slides line up in a row
 */
export type PartRole = 'node' | 'connector' | 'column' | 'card' | 'lane' | 'phase' | 'lifeline' | 'message' | 'self' | 'activation' | 'slide';

export interface PartItem {
  id: string;
  /** The part's name in the current language… */
  nameKey?: TKey;
  /** …or as it is everywhere (product names). */
  name?: string;
  /** Extra search words (English). */
  tags?: string;
  role?: PartRole;
  /** Builds the part's elements at 0,0. A node's first element is the one connectors attach to. */
  build: (h: Kit) => XElement[];
}

/** How a node placed next to a selected one is joined to it. */
export interface Joint {
  start: Arrowhead;
  end: Arrowhead;
  routing: Routing;
  dashed?: boolean;
  /** The side the new node goes on. */
  dir: 'right' | 'down';
}

export interface PartSet {
  id: PartSetId;
  labelKey: TKey;
  /** Words people search with, in English. */
  tags: string;
  items: PartItem[];
  joint: Joint;
  /** The set's own icons continue in the icon library: which group to open there. */
  moreIcons?: 'aws' | 'azure' | 'gcp' | 'all';
}

/* ---------- builders ---------- */

const ARROW: Joint = { start: 'none', end: 'arrow', routing: 'elbow', dir: 'down' };

/** A line (no arrowheads by default) through absolute points. */
function line(h: Kit, pts: Point[], o: { stroke?: string; width?: number; dashed?: boolean; dotted?: boolean; start?: Arrowhead; end?: Arrowhead; type?: 'line' | 'arrow'; routing?: Routing; text?: string } = {}): XElement {
  const el = createElement(o.type ?? 'line', {
    roughness: h.roughness,
    strokeColor: o.stroke ?? '#1e1e1e',
    strokeWidth: o.width ?? 2,
    strokeStyle: o.dashed ? 'dashed' : o.dotted ? 'dotted' : 'solid',
    startArrowhead: o.start ?? 'none',
    endArrowhead: o.end ?? 'none',
    routing: o.routing ?? 'straight',
    text: o.text ?? '',
    fontSize: 14,
  });
  return { ...el, ...normalizeLinear(el, pts) };
}

/** A connector part: a short arrow with the given ends, to be laid between two shapes. */
const connector =
  (start: Arrowhead, end: Arrowhead, o: { dashed?: boolean; dotted?: boolean; routing?: Routing; text?: () => string; stroke?: string } = {}) =>
  (h: Kit) => [line(h, [[0, 0], [180, 0]], { type: 'arrow', start, end, dashed: o.dashed, dotted: o.dotted, routing: o.routing ?? 'straight', text: o.text?.() ?? '', stroke: o.stroke ?? '#495057' })];

/** The library's older shape items, by id. */
const lib = (id: string, role?: PartRole): PartItem => {
  const item = SHAPE_ITEMS.find((i) => i.id === id);
  if (!item) throw new Error(`no library shape ${id}`);
  return { ...item, role };
};

/** A short date a week from now, as people write it in the current language. */
const dueDate = () => new Date(Date.now() + 7 * 864e5).toLocaleDateString(useI18n.getState().lang, { day: 'numeric', month: 'short' });


/** A labelled cloud or tech icon, with its name under it. */
const cloud = (id: string, name: string, label: string): PartItem => ({
  id: `arch-${id.replace(':', '-')}`,
  name,
  tags: `cloud icon ${id.split(':')[0]}`,
  role: 'node',
  build: (h) => {
    const [icon] = h.icon(0, 0, 64, id);
    return icon ? [{ ...icon, text: label, fontSize: 16 }] : [h.shape('rectangle', 0, 0, 140, 70, label, { bg: TINT.orange[1], stroke: TINT.orange[0] })];
  },
});

/* ---------- flowchart (and activity) ---------- */

const flowchart: PartItem[] = [
  { id: 'fc-start', nameKey: 'kc.flowchart.terminal', tags: 'start begin terminal oval', role: 'node', build: (h) => [h.shape('ellipse', 0, 0, 140, 60, t('parts.textStart'), { bg: TINT.green[1], stroke: TINT.green[0] })] },
  { id: 'fc-end', nameKey: 'parts.end', tags: 'end finish stop terminal oval', role: 'node', build: (h) => [h.shape('ellipse', 0, 0, 140, 60, t('parts.textEnd'), { bg: TINT.red[1], stroke: TINT.red[0] })] },
  { id: 'fc-process', nameKey: 'kc.flowchart.step', tags: 'process step action task box rectangle', role: 'node', build: (h) => [h.shape('rectangle', 0, 0, 160, 80, t('parts.textStep'), { bg: TINT.blue[1], stroke: TINT.blue[0], roundness: true })] },
  { id: 'fc-decision', nameKey: 'kc.flowchart.decision', tags: 'decision question if branch diamond', role: 'node', build: (h) => [h.shape('diamond', 0, 0, 160, 110, t('parts.textDecision'), { bg: TINT.yellow[1], stroke: TINT.yellow[0], fontSize: 16 })] },
  {
    id: 'fc-io',
    nameKey: 'kc.flowchart.io',
    tags: 'input output data parallelogram read write',
    role: 'node',
    build: (h) => {
      // a parallelogram drawn round a box without an outline: the box takes the label and the connectors
      const box = h.shape('rectangle', 0, 0, 170, 80, t('parts.textData'), { stroke: 'transparent', roundness: false });
      const s = 24;
      return [box, line(h, [[s, 0], [170, 0], [170 - s, 80], [0, 80], [s, 0]], { stroke: TINT.purple[0] })];
    },
  },
  { id: 'fc-store', nameKey: 'kc.flowchart.store', tags: 'database storage cylinder', role: 'node', build: (h) => [h.shape('cylinder', 0, 0, 110, 110, t('parts.textData'), { bg: TINT.gray[1], stroke: TINT.gray[0] })] },
  { id: 'fc-document', nameKey: 'parts.document', tags: 'document report file paper', role: 'node', build: (h) => [h.shape('rectangle', 0, 0, 150, 90, t('parts.document'), { bg: TINT.teal[1], stroke: TINT.teal[0], roundness: false, verticalAlign: 'middle' }), ...h.icon(120, 6, 22, 'lucide:file-text', TINT.teal[0])] },
  { id: 'fc-flow', nameKey: 'kc.flowchart.flow', tags: 'arrow connector line', role: 'connector', build: connector('none', 'arrow', { routing: 'elbow' }) },
  { id: 'fc-yes', nameKey: 'parts.yesArrow', tags: 'arrow yes label branch', role: 'connector', build: connector('none', 'arrow', { routing: 'elbow', text: () => t('parts.textYes') }) },
  { id: 'fc-no', nameKey: 'parts.noArrow', tags: 'arrow no label branch', role: 'connector', build: connector('none', 'arrow', { routing: 'elbow', text: () => t('parts.textNo') }) },
  { id: 'fc-initial', nameKey: 'kc.activity.initial', tags: 'activity uml start dot', role: 'node', build: (h) => [h.shape('ellipse', 0, 0, 32, 32, '', { bg: '#1e1e1e', stroke: '#1e1e1e' })] },
  { id: 'fc-final', nameKey: 'kc.activity.final', tags: 'activity uml end bullseye', role: 'node', build: (h) => [h.shape('ellipse', 0, 0, 36, 36, '', { stroke: '#1e1e1e', strokeWidth: 2 }), h.shape('ellipse', 7, 7, 22, 22, '', { bg: '#1e1e1e', stroke: '#1e1e1e' })] },
  { id: 'fc-fork', nameKey: 'kc.activity.fork', tags: 'activity uml parallel bar join split', role: 'node', build: (h) => [h.shape('rectangle', 0, 0, 160, 10, '', { bg: '#1e1e1e', stroke: '#1e1e1e', roundness: false })] },
  { id: 'fc-note', nameKey: 'parts.note', tags: 'comment annotation sticky', build: (h) => [h.sticky(0, 0, t('parts.note'), STICKY.yellow, 160, 100)] },
];

/* ---------- swimlane ---------- */

const LANE_W = 900;
const LANE_H = 160;
const swimlane: PartItem[] = [
  {
    id: 'sl-lane',
    nameKey: 'kc.swimlane.lane',
    tags: 'lane row swim pool role team',
    role: 'lane',
    build: (h) => [
      h.shape('rectangle', 0, 0, 140, LANE_H, t('parts.textLane'), { bg: TINT.blue[1], stroke: TINT.blue[0], roundness: false, fontSize: 16 }),
      h.shape('rectangle', 140, 0, LANE_W - 140, LANE_H, '', { stroke: TINT.blue[0], roundness: false }),
    ],
  },
  {
    id: 'sl-phase',
    nameKey: 'kc.swimlane.phase',
    tags: 'phase stage column header',
    role: 'phase',
    build: (h) => [h.shape('rectangle', 0, 0, 300, 44, t('parts.textPhase'), { bg: TINT.gray[1], stroke: TINT.gray[0], roundness: false, fontSize: 16 })],
  },
  { id: 'sl-step', nameKey: 'kc.swimlane.step', tags: 'step task process', role: 'node', build: (h) => [h.shape('rectangle', 0, 0, 150, 70, t('parts.textStep'), { bg: '#ffffff', stroke: TINT.gray[0], roundness: true })] },
  { id: 'sl-decision', nameKey: 'kc.flowchart.decision', tags: 'decision diamond', role: 'node', build: (h) => [h.shape('diamond', 0, 0, 140, 100, t('parts.textDecision'), { bg: TINT.yellow[1], stroke: TINT.yellow[0], fontSize: 15 })] },
  { id: 'sl-handoff', nameKey: 'kc.swimlane.handoff', tags: 'handoff arrow between lanes', role: 'connector', build: connector('none', 'arrow', { routing: 'elbow' }) },
  lib('lanes-h'),
  lib('lanes-v'),
  lib('cross-functional'),
];

/* ---------- BPMN ---------- */

const bpmn: PartItem[] = [
  lib('bpmn-start', 'node'),
  lib('bpmn-intermediate', 'node'),
  lib('bpmn-end', 'node'),
  lib('bpmn-task', 'node'),
  lib('bpmn-gateway', 'node'),
  lib('bpmn-parallel', 'node'),
  lib('bpmn-data', 'node'),
  lib('bpmn-pool'),
  { id: 'bpmn-flow', nameKey: 'kc.bpmn.flow', tags: 'sequence flow arrow', role: 'connector', build: connector('none', 'triangle', { routing: 'elbow' }) },
  { id: 'bpmn-message', nameKey: 'kc.bpmn.message', tags: 'message flow dashed', role: 'connector', build: connector('dot', 'triangle-outline', { dashed: true, routing: 'elbow' }) },
];

/* ---------- sequence ---------- */

export const LIFELINE_H = 360;
const lifeline = (h: Kit, head: XElement[]): XElement[] => [...head, line(h, [[70, 54], [70, 54 + LIFELINE_H]], { stroke: '#868e96', width: 1.5, dashed: true })];

const sequence: PartItem[] = [
  { id: 'seq-participant', nameKey: 'kc.sequence.participant', tags: 'participant object lifeline system service', role: 'lifeline', build: (h) => lifeline(h, [h.shape('rectangle', 0, 0, 140, 54, t('parts.textParticipant'), { bg: TINT.blue[1], stroke: TINT.blue[0], roundness: true, fontSize: 16 })]) },
  {
    id: 'seq-actor',
    nameKey: 'kc.usecase.actor',
    tags: 'actor user person lifeline',
    role: 'lifeline',
    build: (h) => {
      const [icon] = h.icon(50, 0, 40, 'lucide:user-round');
      const label = h.textAt(70, 46, t('parts.textActor'), 15);
      return lifeline(h, [h.shape('rectangle', 0, 0, 140, 54, '', { stroke: 'transparent', roundness: false }), ...(icon ? [icon] : []), label]);
    },
  },
  { id: 'seq-sync', nameKey: 'kc.sequence.sync', tags: 'message call request arrow', role: 'message', build: (h) => [line(h, [[0, 0], [220, 0]], { type: 'arrow', end: 'triangle', text: t('parts.textRequest') })] },
  { id: 'seq-async', nameKey: 'kc.sequence.async', tags: 'message async event open arrow', role: 'message', build: (h) => [line(h, [[0, 0], [220, 0]], { type: 'arrow', end: 'arrow', text: t('parts.textEvent') })] },
  { id: 'seq-reply', nameKey: 'kc.sequence.reply', tags: 'reply return response dashed', role: 'message', build: (h) => [line(h, [[220, 0], [0, 0]], { type: 'arrow', end: 'arrow', dashed: true, text: t('parts.textResponse') })] },
  { id: 'seq-self', nameKey: 'kc.sequence.self', tags: 'self message loop call itself', role: 'self', build: (h) => [line(h, [[0, 0], [60, 0], [60, 40], [0, 40]], { type: 'arrow', end: 'triangle', text: t('parts.textCheck') })] },
  { id: 'seq-activation', nameKey: 'kc.sequence.activation', tags: 'activation bar execution focus', role: 'activation', build: (h) => [h.shape('rectangle', 0, 0, 14, 80, '', { bg: '#ffffff', stroke: '#495057', roundness: false })] },
  {
    id: 'seq-fragment',
    nameKey: 'kc.sequence.fragment',
    tags: 'fragment loop alt opt combined box',
    build: (h) => [h.shape('rectangle', 0, 0, 320, 140, '', { stroke: '#868e96', roundness: false }), h.shape('rectangle', 0, 0, 70, 26, 'loop', { bg: TINT.gray[1], stroke: '#868e96', roundness: false, fontSize: 13 })],
  },
  { id: 'seq-note', nameKey: 'parts.note', tags: 'note comment', build: (h) => [h.sticky(0, 0, t('parts.note'), STICKY.yellow, 150, 80)] },
];

/* ---------- UML class ---------- */

const classBox = (h: Kit, name: string, rows: string[][], o: { stereotype?: string; italic?: boolean; color?: readonly [string, string] } = {}): XElement[] => {
  const [stroke, bg] = o.color ?? TINT.blue;
  const head = o.stereotype ? 52 : 36;
  const heights = rows.map((r) => Math.max(30, r.length * 22 + 12));
  const total = head + heights.reduce((a, b) => a + b, 0);
  const out: XElement[] = [h.shape('rectangle', 0, 0, 200, total, '', { bg: '#ffffff', stroke, roundness: false })];
  out.push(h.shape('rectangle', 0, 0, 200, head, o.stereotype ? `${o.stereotype}\n${name}` : name, { bg, stroke, roundness: false, fontSize: 16 }));
  if (o.italic) out[1] = { ...out[1], italic: true };
  let y = head;
  rows.forEach((r, i) => {
    if (i > 0) out.push(line(h, [[0, y], [200, y]], { stroke, width: 1.5 }));
    if (r.length) out.push(h.text(10, y + 6, r.join('\n'), 14, '#1e1e1e'));
    y += heights[i];
  });
  return out;
};

const umlClass: PartItem[] = [
  { id: 'cls-class', nameKey: 'kc.class.box', tags: 'class uml object attributes methods', role: 'node', build: (h) => classBox(h, 'ClassName', [['+ id: int', '- name: string'], ['+ save(): void']]) },
  { id: 'cls-interface', nameKey: 'parts.interface', tags: 'interface uml contract', role: 'node', build: (h) => classBox(h, 'Name', [['+ run(): void']], { stereotype: '«interface»', color: TINT.teal }) },
  { id: 'cls-abstract', nameKey: 'parts.abstractClass', tags: 'abstract class uml', role: 'node', build: (h) => classBox(h, 'Base', [['# id: int'], ['+ run(): void']], { italic: true, color: TINT.purple }) },
  { id: 'cls-enum', nameKey: 'parts.enumeration', tags: 'enum enumeration values', role: 'node', build: (h) => classBox(h, 'Status', [['ACTIVE', 'PAUSED']], { stereotype: '«enum»', color: TINT.orange }) },
  { id: 'cls-inherit', nameKey: 'kc.class.inherit', tags: 'inheritance generalization extends triangle', role: 'connector', build: connector('none', 'triangle-outline') },
  { id: 'cls-realize', nameKey: 'kc.class.realize', tags: 'realization implements interface dashed triangle', role: 'connector', build: connector('none', 'triangle-outline', { dashed: true }) },
  { id: 'cls-compose', nameKey: 'kc.class.compose', tags: 'composition filled diamond part of', role: 'connector', build: connector('diamond', 'none') },
  { id: 'cls-aggregate', nameKey: 'kc.class.aggregate', tags: 'aggregation hollow diamond has', role: 'connector', build: connector('diamond-outline', 'none') },
  { id: 'cls-assoc', nameKey: 'kc.class.assoc', tags: 'association line uses', role: 'connector', build: connector('none', 'arrow') },
  { id: 'cls-depend', nameKey: 'kc.class.depend', tags: 'dependency dashed arrow', role: 'connector', build: connector('none', 'arrow', { dashed: true }) },
  { id: 'cls-note', nameKey: 'parts.note', tags: 'note comment', build: (h) => [h.sticky(0, 0, t('parts.note'), STICKY.yellow, 160, 90)] },
];

/* ---------- UML state ---------- */

const state: PartItem[] = [
  { id: 'st-initial', nameKey: 'kc.state.initial', tags: 'initial start dot', role: 'node', build: (h) => [h.shape('ellipse', 0, 0, 30, 30, '', { bg: '#1e1e1e', stroke: '#1e1e1e' })] },
  { id: 'st-state', nameKey: 'kc.state.state', tags: 'state rounded box', role: 'node', build: (h) => [h.shape('rectangle', 0, 0, 160, 70, t('parts.textState'), { bg: TINT.blue[1], stroke: TINT.blue[0], roundness: true })] },
  {
    id: 'st-composite',
    nameKey: 'parts.compositeState',
    tags: 'composite nested super state',
    role: 'node',
    build: (h) => [h.shape('rectangle', 0, 0, 340, 200, t('parts.textState'), { bg: '#ffffff', stroke: TINT.blue[0], roundness: true, verticalAlign: 'top', textAlign: 'left' }), line(h, [[0, 36], [340, 36]], { stroke: TINT.blue[0], width: 1.5 })],
  },
  { id: 'st-choice', nameKey: 'parts.choice', tags: 'choice decision diamond guard', role: 'node', build: (h) => [h.shape('diamond', 0, 0, 44, 44, '', { bg: '#ffffff', stroke: '#1e1e1e' })] },
  { id: 'st-fork', nameKey: 'kc.activity.fork', tags: 'fork join bar parallel', role: 'node', build: (h) => [h.shape('rectangle', 0, 0, 140, 10, '', { bg: '#1e1e1e', stroke: '#1e1e1e', roundness: false })] },
  { id: 'st-final', nameKey: 'kc.state.final', tags: 'final end bullseye', role: 'node', build: (h) => [h.shape('ellipse', 0, 0, 36, 36, '', { stroke: '#1e1e1e' }), h.shape('ellipse', 7, 7, 22, 22, '', { bg: '#1e1e1e', stroke: '#1e1e1e' })] },
  { id: 'st-transition', nameKey: 'kc.state.transition', tags: 'transition event arrow', role: 'connector', build: connector('none', 'arrow', { routing: 'curved', text: () => t('parts.textEventName') }) },
];

/* ---------- UML use case ---------- */

const usecase: PartItem[] = [
  {
    id: 'uc-actor',
    nameKey: 'kc.usecase.actor',
    tags: 'actor user person stick',
    role: 'node',
    build: (h) => {
      const [icon] = h.icon(0, 0, 56, 'lucide:user-round');
      return icon ? [{ ...icon, text: t('parts.textActor'), fontSize: 15 }] : [h.shape('ellipse', 0, 0, 56, 56, t('parts.textActor'))];
    },
  },
  { id: 'uc-case', nameKey: 'kc.usecase.case', tags: 'use case oval goal', role: 'node', build: (h) => [h.shape('ellipse', 0, 0, 180, 70, t('parts.textUseCase'), { bg: TINT.blue[1], stroke: TINT.blue[0], fontSize: 16 })] },
  { id: 'uc-boundary', nameKey: 'kc.usecase.boundary', tags: 'system boundary box subject', build: (h) => [h.shape('rectangle', 0, 0, 340, 420, t('parts.textSystem'), { stroke: TINT.gray[0], roundness: false, verticalAlign: 'top', fontSize: 16 })] },
  { id: 'uc-assoc', nameKey: 'kc.usecase.assoc', tags: 'association line', role: 'connector', build: connector('none', 'none') },
  { id: 'uc-include', nameKey: 'kc.usecase.include', tags: 'include dashed', role: 'connector', build: connector('none', 'arrow', { dashed: true, text: () => '«include»' }) },
  { id: 'uc-extend', nameKey: 'kc.usecase.extend', tags: 'extend dashed', role: 'connector', build: connector('none', 'arrow', { dashed: true, text: () => '«extend»' }) },
];

/* ---------- UML component ---------- */

const component: PartItem[] = [
  { id: 'cmp-component', nameKey: 'kc.component.component', tags: 'component module service', role: 'node', build: (h) => [h.shape('rectangle', 0, 0, 180, 80, t('parts.textComponent'), { bg: TINT.blue[1], stroke: TINT.blue[0], roundness: false }), ...h.icon(152, 6, 20, 'lucide:component', TINT.blue[0])] },
  {
    id: 'cmp-provided',
    nameKey: 'kc.component.provided',
    tags: 'provided interface lollipop',
    role: 'node',
    build: (h) => [h.shape('ellipse', 60, 0, 28, 28, '', { bg: '#ffffff', stroke: '#1e1e1e' }), line(h, [[0, 14], [60, 14]]), h.textAt(74, 44, 'IService', 13)],
  },
  { id: 'cmp-package', nameKey: 'kc.component.package', tags: 'package folder namespace', build: (h) => [h.shape('rectangle', 0, 0, 90, 26, t('parts.textPackage'), { bg: TINT.gray[1], stroke: TINT.gray[0], roundness: false, fontSize: 13 }), h.shape('rectangle', 0, 26, 320, 200, '', { stroke: TINT.gray[0], roundness: false })] },
  { id: 'cmp-node', nameKey: 'parts.deploymentNode', tags: 'node server device deployment', role: 'node', build: (h) => [h.shape('rectangle', 0, 0, 180, 90, t('parts.textServer'), { bg: TINT.gray[1], stroke: TINT.gray[0], roundness: false }), ...h.icon(150, 6, 22, 'lucide:server', TINT.gray[0])] },
  { id: 'cmp-depend', nameKey: 'kc.component.depend', tags: 'dependency dashed arrow uses', role: 'connector', build: connector('none', 'arrow', { dashed: true }) },
];

/* ---------- ERD ---------- */

const entity = (h: Kit, name: string, fields: string[][]): XElement[] => {
  const w = 230;
  const head = 38;
  const row = 28;
  const out: XElement[] = [h.shape('rectangle', 0, 0, w, head + fields.length * row + 8, '', { bg: '#ffffff', stroke: TINT.blue[0], roundness: false })];
  out.push(h.shape('rectangle', 0, 0, w, head, name, { bg: TINT.blue[1], stroke: TINT.blue[0], roundness: false, fontSize: 16 }));
  fields.forEach(([field, type, key], i) => {
    const y = head + 6 + i * row;
    out.push(h.text(10, y, field, 14), h.text(120, y, type, 14, '#868e96'));
    if (key) out.push(h.text(w - 34, y, key, 12, TINT.orange[0]));
  });
  return out;
};

const erd: PartItem[] = [
  { id: 'erd-entity', nameKey: 'kc.erd.entity', tags: 'entity table columns fields', role: 'node', build: (h) => entity(h, 'customer', [['id', 'int', 'PK'], ['name', 'text', ''], ['email', 'text', '']]) },
  { id: 'erd-join', nameKey: 'parts.joinTable', tags: 'join table link associative many', role: 'node', build: (h) => entity(h, 'order_item', [['order_id', 'int', 'FK'], ['product_id', 'int', 'FK']]) },
  { id: 'erd-attribute', nameKey: 'parts.attribute', tags: 'attribute chen oval field', role: 'node', build: (h) => [h.shape('ellipse', 0, 0, 130, 56, 'attribute', { bg: '#ffffff', stroke: TINT.blue[0], fontSize: 15 })] },
  { id: 'erd-one-many', nameKey: 'parts.oneToMany', tags: 'one to many crow foot relationship 1:n', role: 'connector', build: connector('bar', 'crowfoot', { routing: 'elbow' }) },
  { id: 'erd-one-one', nameKey: 'parts.oneToOne', tags: 'one to one relationship 1:1', role: 'connector', build: connector('bar', 'bar', { routing: 'elbow' }) },
  { id: 'erd-many-many', nameKey: 'parts.manyToMany', tags: 'many to many crow foot relationship n:m', role: 'connector', build: connector('crowfoot', 'crowfoot', { routing: 'elbow' }) },
  { id: 'erd-optional', nameKey: 'parts.optionalMany', tags: 'optional zero or many dashed non identifying', role: 'connector', build: connector('bar', 'crowfoot', { routing: 'elbow', dashed: true }) },
];

/* ---------- architecture and cloud ---------- */

const architecture: PartItem[] = [
  { id: 'arch-service', nameKey: 'kc.architecture.component', tags: 'service server app api', role: 'node', build: (h) => [h.shape('rectangle', 0, 0, 170, 80, t('parts.textService'), { bg: TINT.blue[1], stroke: TINT.blue[0], roundness: true, icon: 'lucide:server' })] },
  { id: 'arch-db', nameKey: 'kc.architecture.store', tags: 'database store sql cylinder', role: 'node', build: (h) => [h.shape('cylinder', 0, 0, 120, 120, t('parts.textDatabase'), { bg: TINT.green[1], stroke: TINT.green[0] })] },
  { id: 'arch-queue', nameKey: 'parts.queue', tags: 'queue topic broker kafka messages', role: 'node', build: (h) => [h.shape('rectangle', 0, 0, 170, 60, t('parts.queue'), { bg: TINT.orange[1], stroke: TINT.orange[0], roundness: true, icon: 'lucide:list-ordered' })] },
  { id: 'arch-client', nameKey: 'parts.client', tags: 'client browser user web app', role: 'node', build: (h) => [h.shape('rectangle', 0, 0, 160, 80, t('parts.client'), { bg: TINT.purple[1], stroke: TINT.purple[0], roundness: true, icon: 'lucide:monitor-smartphone' })] },
  { id: 'arch-lb', nameKey: 'parts.loadBalancer', tags: 'load balancer gateway proxy', role: 'node', build: (h) => [h.shape('rectangle', 0, 0, 170, 70, t('parts.loadBalancer'), { bg: TINT.teal[1], stroke: TINT.teal[0], roundness: true, icon: 'lucide:split' })] },
  { id: 'arch-boundary', nameKey: 'kc.architecture.group', tags: 'group boundary vpc network region zone', build: (h) => [h.shape('rectangle', 0, 0, 480, 300, t('parts.textNetwork'), { stroke: TINT.gray[0], strokeStyle: 'dashed', roundness: true, verticalAlign: 'top', textAlign: 'left', fontSize: 16 })] },
  { id: 'arch-call', nameKey: 'kc.architecture.call', tags: 'request call arrow http', role: 'connector', build: connector('none', 'arrow') },
  { id: 'arch-async', nameKey: 'kc.architecture.async', tags: 'async event dashed message', role: 'connector', build: connector('none', 'arrow', { dashed: true }) },
  { id: 'arch-two-way', nameKey: 'kc.architecture.twoWay', tags: 'two way both directions', role: 'connector', build: connector('arrow', 'arrow') },
  cloud('aws:lambda', 'AWS Lambda', 'Lambda'),
  cloud('aws:simple-storage-service', 'Amazon S3', 'S3'),
  cloud('aws:api-gateway', 'Amazon API Gateway', 'API Gateway'),
  cloud('aws:rds', 'Amazon RDS', 'RDS'),
  cloud('aws:dynamo-db', 'Amazon DynamoDB', 'DynamoDB'),
  cloud('aws:simple-queue-service', 'Amazon SQS', 'SQS'),
  cloud('azure:function-apps', 'Azure Functions', 'Functions'),
  cloud('azure:app-services', 'Azure App Service', 'App Service'),
  cloud('azure:kubernetes-services', 'Azure Kubernetes Service', 'AKS'),
  cloud('gcp:cloud-run', 'Google Cloud Run', 'Cloud Run'),
  cloud('gcp:cloud-storage', 'Google Cloud Storage', 'Cloud Storage'),
  cloud('gcp:cloud-sql', 'Google Cloud SQL', 'Cloud SQL'),
];

/* ---------- mind map ---------- */

const mindmap: PartItem[] = [
  { id: 'mm-centre', nameKey: 'kc.mindmap.centre', tags: 'central topic main idea', role: 'node', build: (h) => [{ ...h.shape('ellipse', 0, 0, 220, 110, t('parts.textTopic'), { bg: TINT.purple[1], stroke: TINT.purple[0], fontSize: 22 }), bold: true }] },
  { id: 'mm-branch', nameKey: 'kc.mindmap.branch', tags: 'branch topic idea', role: 'node', build: (h) => [h.shape('rectangle', 0, 0, 160, 60, t('parts.textIdea'), { bg: TINT.blue[1], stroke: TINT.blue[0], roundness: true })] },
  { id: 'mm-leaf', nameKey: 'kc.mindmap.leaf', tags: 'sub branch leaf detail', role: 'node', build: (h) => [h.shape('rectangle', 0, 0, 130, 44, t('parts.textDetail'), { stroke: TINT.blue[0], roundness: true, fontSize: 15 })] },
  { id: 'mm-link', nameKey: 'parts.branchLine', tags: 'line curve connect', role: 'connector', build: connector('none', 'none', { routing: 'curved', stroke: TINT.purple[0] }) },
  { id: 'mm-note', nameKey: 'parts.note', tags: 'note sticky', build: (h) => [h.sticky(0, 0, t('parts.note'), STICKY.yellow, 150, 90)] },
];

/* ---------- org chart ---------- */

const person = (h: Kit, initials: string, name: string, role: string): XElement[] => [
  h.shape('rectangle', 0, 0, 220, 76, '', { bg: '#ffffff', stroke: TINT.blue[0], roundness: true }),
  h.shape('ellipse', 12, 14, 48, 48, initials, { bg: TINT.blue[1], stroke: TINT.blue[0], fontSize: 16 }),
  h.text(72, 16, name, 16),
  h.text(72, 42, role, 13, '#868e96'),
];

const org: PartItem[] = [
  { id: 'org-person', nameKey: 'parts.personCard', tags: 'person employee card photo', role: 'node', build: (h) => person(h, 'AB', t('parts.textName'), t('parts.textRole')) },
  { id: 'org-role', nameKey: 'kc.org.role', tags: 'role position box', role: 'node', build: (h) => [h.shape('rectangle', 0, 0, 180, 70, t('parts.textRole'), { bg: TINT.blue[1], stroke: TINT.blue[0], roundness: true })] },
  { id: 'org-vacancy', nameKey: 'parts.vacancy', tags: 'open position hiring vacant', role: 'node', build: (h) => [h.shape('rectangle', 0, 0, 180, 70, t('parts.vacancy'), { stroke: TINT.gray[0], strokeStyle: 'dashed', roundness: true })] },
  { id: 'org-team', nameKey: 'parts.team', tags: 'team department group', build: (h) => [h.shape('rectangle', 0, 0, 520, 220, t('parts.team'), { bg: TINT.gray[1], stroke: TINT.gray[0], strokeStyle: 'dashed', roundness: true, verticalAlign: 'top', textAlign: 'left', fontSize: 16 })] },
  { id: 'org-reports', nameKey: 'kc.org.reports', tags: 'reports to line', role: 'connector', build: connector('none', 'none', { routing: 'elbow' }) },
  { id: 'org-dotted', nameKey: 'kc.org.dotted', tags: 'dotted line matrix', role: 'connector', build: connector('none', 'none', { routing: 'elbow', dotted: true }) },
];

/* ---------- kanban ---------- */

const kanbanCard = (h: Kit): XElement[] => [
  h.shape('rectangle', 0, 0, 180, 124, '', { bg: '#ffffff', stroke: '#ced4da', roundness: true }),
  h.text(12, 10, t('parts.textTask'), 16),
  h.shape('rectangle', 12, 42, 70, 22, t('parts.textTag'), { bg: TINT.blue[1], stroke: TINT.blue[0], fontSize: 12, roundness: true }),
  h.shape('ellipse', 12, 80, 32, 32, 'AB', { bg: TINT.purple[1], stroke: TINT.purple[0], fontSize: 12 }),
  ...h.icon(86, 88, 16, 'lucide:calendar', '#868e96'),
  h.text(106, 87, dueDate(), 13, '#868e96'),
];

const kanban: PartItem[] = [
  { id: 'kb-column', nameKey: 'parts.column', tags: 'column list stage status lane', role: 'column', build: (h) => [h.frame(0, 0, 220, 640, t('parts.textColumn'))] },
  { id: 'kb-card', nameKey: 'parts.card', tags: 'card task ticket sticky', role: 'card', build: (h) => [h.sticky(0, 0, t('parts.textTask'), STICKY.yellow, 180, 110)] },
  { id: 'kb-card-details', nameKey: 'parts.cardDetails', tags: 'card task assignee due date tag label', role: 'card', build: kanbanCard },
  { id: 'kb-bug', nameKey: 'parts.bugCard', tags: 'bug defect card red', role: 'card', build: (h) => [h.sticky(0, 0, t('parts.textBug'), STICKY.red, 180, 110)] },
  { id: 'kb-tag', nameKey: 'parts.tag', tags: 'tag label category', build: (h) => [h.shape('rectangle', 0, 0, 80, 24, t('parts.textTag'), { bg: TINT.blue[1], stroke: TINT.blue[0], fontSize: 12, roundness: true })] },
  { id: 'kb-assignee', nameKey: 'parts.assignee', tags: 'assignee owner avatar person', build: (h) => [h.shape('ellipse', 0, 0, 36, 36, 'AB', { bg: TINT.purple[1], stroke: TINT.purple[0], fontSize: 13 })] },
  { id: 'kb-due', nameKey: 'parts.dueDate', tags: 'due date deadline calendar', build: (h) => [...h.icon(0, 2, 16, 'lucide:calendar', '#868e96'), h.text(20, 0, dueDate(), 14, '#868e96')] },
  { id: 'kb-blocked', nameKey: 'parts.blocked', tags: 'blocked stop waiting', build: (h) => [h.shape('rectangle', 0, 0, 96, 26, t('parts.blocked'), { bg: TINT.red[1], stroke: TINT.red[0], fontSize: 12, roundness: true })] },
];

/* ---------- wireframes (web and desktop) and mockups (phones and tablets) ---------- */

const wireframe: PartItem[] = [
  lib('browser'),
  lib('desktop-window'),
  lib('header'),
  lib('sidebar'),
  { id: 'wf-hero', nameKey: 'parts.hero', tags: 'hero banner headline landing', build: (h) => [h.shape('rectangle', 0, 0, 800, 260, '', { bg: UI.soft, stroke: UI.line, roundness: false }), h.textAt(400, 90, t('parts.textHeadline'), 34, UI.ink), h.textAt(400, 140, t('parts.textSubhead'), 18, UI.muted), h.shape('rectangle', 320, 180, 160, 48, t('parts.textGetStarted'), { bg: UI.accentSoft, stroke: UI.accent, fontSize: 16, roundness: true })] },
  lib('button-primary'),
  lib('button-secondary'),
  lib('input'),
  lib('search'),
  lib('dropdown'),
  lib('checkbox'),
  lib('radio'),
  lib('toggle'),
  lib('tabs'),
  lib('table'),
  lib('chart'),
  lib('card'),
  lib('modal'),
  lib('image'),
  lib('avatar'),
];

const mobile: PartItem[] = [
  lib('iphone-portrait'),
  lib('iphone-landscape'),
  lib('android-portrait'),
  lib('android-landscape'),
  lib('ipad-portrait'),
  lib('ipad-landscape'),
  lib('android-tablet-portrait'),
  lib('android-tablet-landscape'),
  lib('status-ios'),
  lib('status-android'),
  lib('nav-ios'),
  lib('nav-android'),
  lib('tabbar-ios'),
  lib('tabbar-android'),
  lib('list-item'),
  lib('segmented'),
  lib('slider'),
  lib('progress'),
  lib('sheet'),
  lib('toast'),
  lib('fab'),
  lib('keyboard'),
];

/* ---------- process and business, planning ---------- */

const business: PartItem[] = [
  lib('fishbone'),
  lib('funnel'),
  { id: 'biz-process', nameKey: 'parts.processBox', tags: 'value stream process step lean', role: 'node', build: (h) => [h.shape('rectangle', 0, 0, 170, 70, t('parts.textStep'), { bg: TINT.blue[1], stroke: TINT.blue[0], roundness: false }), h.shape('rectangle', 0, 70, 170, 60, 'C/T  ·  W/T', { bg: '#ffffff', stroke: TINT.blue[0], roundness: false, fontSize: 13 })] },
  { id: 'biz-inventory', nameKey: 'parts.inventory', tags: 'inventory stock triangle wait', role: 'node', build: (h) => [h.shape('triangle', 0, 0, 70, 60, 'I', { bg: TINT.yellow[1], stroke: TINT.yellow[0], fontSize: 18 })] },
  { id: 'biz-raci', nameKey: 'parts.raci', tags: 'raci responsibility matrix table roles', build: (h) => [...['R', 'A', 'C', 'I'].map((l, i) => h.shape('rectangle', 160 + i * 60, 0, 60, 40, l, { bg: TINT.gray[1], stroke: TINT.gray[0], roundness: false, fontSize: 16 })), h.shape('rectangle', 0, 0, 160, 40, t('parts.textTask'), { bg: TINT.gray[1], stroke: TINT.gray[0], roundness: false, fontSize: 15 }), h.shape('rectangle', 0, 40, 160, 40, '', { stroke: TINT.gray[0], roundness: false }), ...[0, 1, 2, 3].map((i) => h.shape('rectangle', 160 + i * 60, 40, 60, 40, '', { stroke: TINT.gray[0], roundness: false }))] },
  { id: 'biz-cycle', nameKey: 'parts.cycle', tags: 'pdca cycle loop plan do check act', build: (h) => ['Plan', 'Do', 'Check', 'Act'].map((l, i) => h.shape('ellipse', [100, 200, 100, 0][i], [0, 100, 200, 100][i], 110, 80, l, { bg: [TINT.blue, TINT.green, TINT.orange, TINT.purple][i][1], stroke: [TINT.blue, TINT.green, TINT.orange, TINT.purple][i][0], fontSize: 16 })) },
];

const planning: PartItem[] = [
  lib('timeline'),
  { id: 'plan-milestone', nameKey: 'parts.milestone', tags: 'milestone date diamond', build: (h) => [h.shape('diamond', 0, 0, 28, 28, '', { bg: TINT.orange[0], stroke: TINT.orange[0] }), h.text(36, 2, t('parts.milestone'), 16)] },
  { id: 'plan-bar', nameKey: 'parts.roadmapBar', tags: 'roadmap bar initiative epic gantt', build: (h) => [h.shape('rectangle', 0, 0, 320, 44, t('parts.textInitiative'), { bg: TINT.teal[1], stroke: TINT.teal[0], roundness: true, fontSize: 16 })] },
  { id: 'plan-quarters', nameKey: 'parts.quarters', tags: 'quarters q1 q2 q3 q4 header columns', build: (h) => ['Q1', 'Q2', 'Q3', 'Q4'].map((q, i) => h.shape('rectangle', i * 240, 0, 240, 44, q, { bg: TINT.gray[1], stroke: TINT.gray[0], roundness: false, fontSize: 16 })) },
  lib('matrix'),
  {
    id: 'plan-swot',
    nameKey: 'templates.swotName',
    tags: 'swot strengths weaknesses opportunities threats',
    build: (h) =>
      ([['S', TINT.green], ['W', TINT.red], ['O', TINT.blue], ['T', TINT.orange]] as const).map(([l, [stroke, bg]], i) =>
        h.shape('rectangle', (i % 2) * 260, Math.floor(i / 2) * 200, 250, 190, l, { bg, stroke, fontSize: 28, verticalAlign: 'top' }),
      ),
  },
  lib('pyramid'),
  lib('venn'),
];

/* ---------- brainstorming, slides ---------- */

const brainstorm: PartItem[] = [
  { id: 'bs-sticky-yellow', nameKey: 'parts.stickyYellow', tags: 'sticky note idea yellow', build: (h) => [h.sticky(0, 0, t('parts.textIdea'), STICKY.yellow)] },
  { id: 'bs-sticky-blue', nameKey: 'parts.stickyBlue', tags: 'sticky note idea blue', build: (h) => [h.sticky(0, 0, t('parts.textIdea'), STICKY.blue)] },
  { id: 'bs-sticky-green', nameKey: 'parts.stickyGreen', tags: 'sticky note idea green', build: (h) => [h.sticky(0, 0, t('parts.textIdea'), STICKY.green)] },
  { id: 'bs-sticky-pink', nameKey: 'parts.stickyPink', tags: 'sticky note idea pink red', build: (h) => [h.sticky(0, 0, t('parts.textIdea'), STICKY.red)] },
  { id: 'bs-cluster', nameKey: 'parts.cluster', tags: 'cluster group theme frame affinity', build: (h) => [h.shape('rectangle', 0, 0, 420, 320, t('parts.textTheme'), { bg: '#f8f9fa', stroke: '#adb5bd', strokeStyle: 'dashed', roundness: true, verticalAlign: 'top', textAlign: 'left', fontSize: 18 })] },
  { id: 'bs-heading', nameKey: 'parts.heading', tags: 'heading title text', build: (h) => [{ ...h.text(0, 0, t('parts.textQuestion'), 32), bold: true }] },
  { id: 'bs-votes', nameKey: 'parts.votes', tags: 'dot vote dots voting', build: (h) => [0, 1, 2].map((i) => h.shape('ellipse', i * 26, 0, 20, 20, '', { bg: TINT.red[0], stroke: TINT.red[0] })) },
  { id: 'bs-arrow', nameKey: 'kc.flowchart.flow', tags: 'arrow link connect', role: 'connector', build: connector('none', 'arrow', { routing: 'curved' }) },
];

const slides: PartItem[] = [
  { id: 'sl-slide', nameKey: 'parts.slide', tags: 'slide frame page 16:9', role: 'slide', build: (h) => [h.frame(0, 0, 960, 540, t('parts.slide'))] },
  { id: 'sl-title', nameKey: 'parts.titleText', tags: 'title heading text', build: (h) => [{ ...h.text(0, 0, t('parts.textSlideTitle'), 44), bold: true }] },
  { id: 'sl-bullets', nameKey: 'parts.bullets', tags: 'bullets list points text', build: (h) => [h.text(0, 0, ['•', '•', '•'].map((b) => `${b} ${t('parts.textPoint')}`).join('\n'), 24)] },
  lib('image'),
  lib('chart'),
];

/* ---------- the sets ---------- */

/* ---------- UML deployment and package ---------- */

const deploymentParts: PartItem[] = [
  { id: 'dep-node', nameKey: 'kc.deployment.node', tags: 'node server machine hardware 3d box', role: 'node', build: (h) => node3d(h, 0, 0, 220, 140, '«node»\nServer') },
  { id: 'dep-device', nameKey: 'kc.deployment.device', tags: 'device phone mobile client hardware', role: 'node', build: (h) => node3d(h, 0, 0, 180, 120, '«device»\nPhone', TINT.teal) },
  { id: 'dep-env', nameKey: 'kc.deployment.environment', tags: 'execution environment runtime container jvm os', role: 'node', build: (h) => [h.shape('rectangle', 0, 0, 200, 90, '«executionEnvironment»\nRuntime', { bg: '#ffffff', stroke: TINT.blue[0], roundness: false, fontSize: 14, verticalAlign: 'top' })] },
  { id: 'dep-artifact', nameKey: 'kc.deployment.artifact', tags: 'artifact file jar binary deployed', role: 'node', build: (h) => artifact(h, 0, 0, 'app.jar') },
  { id: 'dep-db', nameKey: 'kc.flowchart.store', tags: 'database storage cylinder', role: 'node', build: (h) => [h.shape('cylinder', 0, 0, 120, 100, 'Database', { bg: TINT.green[1], stroke: TINT.green[0] })] },
  { id: 'dep-path', nameKey: 'kc.deployment.path', tags: 'communication path link protocol', role: 'connector', build: connector('none', 'none', { text: () => 'HTTPS' }) },
  { id: 'dep-deploy', nameKey: 'kc.deployment.deploy', tags: 'deploy dependency dashed', role: 'connector', build: connector('none', 'arrow', { dashed: true, text: () => '«deploy»' }) },
];

const packageParts: PartItem[] = [
  { id: 'pkg-package', nameKey: 'kc.package.package', tags: 'package folder namespace module', role: 'node', build: (h) => pkg(h, 0, 0, 220, 140, 'package') },
  { id: 'pkg-model', nameKey: 'kc.package.nested', tags: 'nested package subsystem', role: 'node', build: (h) => [...pkg(h, 0, 0, 300, 200, 'outer', TINT.blue), ...pkg(h, 20, 70, 120, 110, 'inner', TINT.blue)] },
  { id: 'pkg-import', nameKey: 'kc.package.import', tags: 'import dependency dashed', role: 'connector', build: connector('none', 'arrow', { dashed: true, text: () => '«import»' }) },
  { id: 'pkg-access', nameKey: 'kc.package.access', tags: 'access private import dashed', role: 'connector', build: connector('none', 'arrow', { dashed: true, text: () => '«access»' }) },
  { id: 'pkg-merge', nameKey: 'kc.package.merge', tags: 'merge package dashed', role: 'connector', build: connector('none', 'arrow', { dashed: true, text: () => '«merge»' }) },
];

/* ---------- neural networks ---------- */

const neuralParts: PartItem[] = [
  { id: 'nn-neuron', nameKey: 'kc.neural.neuron', tags: 'neuron node unit perceptron circle', role: 'node', build: (h) => [neuron(h, 26, 26, TINT.blue, '', 26)] },
  { id: 'nn-layer', nameKey: 'kc.neural.layer', tags: 'layer dense fully connected neurons column', role: 'node', build: (h) => denseLayer(h, 4) },
  { id: 'nn-weight', nameKey: 'kc.neural.weight', tags: 'weight connection edge synapse', role: 'connector', build: connector('none', 'none', { stroke: '#adb5bd' }) },
  { id: 'nn-conv', nameKey: 'kc.neural.conv', tags: 'convolution feature maps cnn filters stack', role: 'node', build: (h) => { const s = featureStack(h, 0, 30, 90, 90, 4, 'Conv', TINT.blue); return [s.front, ...s.els.filter((e) => e.id !== s.front.id)]; } },
  { id: 'nn-attention', nameKey: 'kc.transformer.attention', tags: 'attention self-attention multi-head transformer', role: 'node', build: (h) => [h.shape('rectangle', 0, 0, 220, 50, 'Multi-head attention', { bg: TINT.orange[1], stroke: TINT.orange[0], fontSize: 15, roundness: true })] },
  { id: 'nn-norm', nameKey: 'kc.transformer.norm', tags: 'add norm layer normalization residual', role: 'node', build: (h) => [h.shape('rectangle', 0, 0, 220, 44, 'Add & norm', { bg: TINT.yellow[1], stroke: TINT.yellow[0], fontSize: 15, roundness: true })] },
  { id: 'nn-ffn', nameKey: 'kc.neural.ffn', tags: 'feed forward mlp dense block', role: 'node', build: (h) => [h.shape('rectangle', 0, 0, 220, 44, 'Feed forward', { bg: TINT.blue[1], stroke: TINT.blue[0], fontSize: 15, roundness: true })] },
  { id: 'nn-softmax', nameKey: 'kc.neural.softmax', tags: 'softmax output probabilities classifier', role: 'node', build: (h) => [h.shape('rectangle', 0, 0, 160, 44, 'Softmax', { bg: TINT.purple[1], stroke: TINT.purple[0], fontSize: 15, roundness: true })] },
  { id: 'nn-flow', nameKey: 'kc.neural.flow', tags: 'arrow data flow forward', role: 'connector', build: connector('none', 'arrow') },
  { id: 'nn-residual', nameKey: 'kc.transformer.residual', tags: 'residual skip connection dashed', role: 'connector', build: connector('none', 'arrow', { dashed: true }) },
];

/** Boxes for agentic AI: tinted, with an icon where it helps to tell them apart. */
const agentBox = (text: string, tint: readonly [string, string], icon?: string) => (h: Kit) => [
  h.shape('rectangle', 0, 0, 180, 70, text, { bg: tint[1], stroke: tint[0], fontSize: 15, roundness: true, ...(icon && { icon }) }),
];
const agentParts: PartItem[] = [
  { id: 'ag-agent', nameKey: 'kc.agent.agentBox', tags: 'agent ai bot assistant', role: 'node', build: agentBox('Agent', TINT.blue, 'lucide:bot') },
  { id: 'ag-model', nameKey: 'kc.agent.model', tags: 'model llm think reason', role: 'node', build: agentBox('Model', TINT.purple, 'lucide:brain') },
  { id: 'ag-tool', nameKey: 'kc.agent.tool', tags: 'tool function call api', role: 'node', build: agentBox('Tool', TINT.gray, 'lucide:wrench') },
  { id: 'ag-memory', nameKey: 'kc.agent.memory', tags: 'memory store vector database', role: 'node', build: (h) => [h.shape('cylinder', 0, 0, 120, 100, 'Memory', { bg: TINT.yellow[1], stroke: TINT.yellow[0], fontSize: 15 })] },
  { id: 'ag-human', nameKey: 'kc.agent.human', tags: 'human person reviewer approval hitl', role: 'node', build: agentBox('Human review', TINT.orange, 'lucide:user-check') },
  { id: 'ag-guardrail', nameKey: 'kc.agent.guardrail', tags: 'guardrail safety filter check policy', role: 'node', build: agentBox('Guardrail', TINT.red, 'lucide:shield-check') },
  { id: 'ag-decision', nameKey: 'kc.agent.decision', tags: 'decision done check router', role: 'node', build: (h) => [h.shape('diamond', 0, 0, 150, 100, 'Done?', { bg: TINT.yellow[1], stroke: TINT.yellow[0], fontSize: 15 })] },
  { id: 'ag-flow', nameKey: 'kc.neural.flow', tags: 'arrow flow step', role: 'connector', build: connector('none', 'arrow') },
  { id: 'ag-handoff', nameKey: 'kc.agent.handoff', tags: 'handoff dashed feedback', role: 'connector', build: connector('none', 'arrow', { dashed: true }) },
];

const c4Parts: PartItem[] = [
  { id: 'c4-person', nameKey: 'kc.c4.person', tags: 'person user actor customer', role: 'node', build: (h) => c4Person(h, 0, 0, 'Person', 'Description').els },
  { id: 'c4-system', nameKey: 'kc.c4.system', tags: 'software system', role: 'node', build: (h) => [c4Box(h, 0, 0, 240, 110, 'System', 'Software System', 'What it does', C4.system)] },
  { id: 'c4-container', nameKey: 'kc.c4.container', tags: 'container app service', role: 'node', build: (h) => [c4Box(h, 0, 0, 240, 110, 'Container', 'Container: technology', 'What it does', C4.container)] },
  { id: 'c4-database', nameKey: 'kc.c4.database', tags: 'database store container cylinder', role: 'node', build: (h) => [c4Box(h, 0, 0, 240, 120, 'Database', 'Container: technology', 'What it stores', C4.container, 'cylinder')] },
  { id: 'c4-component', nameKey: 'kc.c4.component', tags: 'component module controller', role: 'node', build: (h) => [c4Box(h, 0, 0, 240, 110, 'Component', 'Component', 'What it does', C4.component)] },
  { id: 'c4-external', nameKey: 'kc.c4.external', tags: 'external system third party', role: 'node', build: (h) => [c4Box(h, 0, 0, 240, 110, 'External system', 'External System', 'What it does', C4.external)] },
  { id: 'c4-boundary', nameKey: 'kc.c4.boundary', tags: 'boundary group system scope', build: (h) => c4Boundary(h, 0, 0, 420, 280, 'System', 'Software System') },
  { id: 'c4-rel', nameKey: 'kc.c4.relationship', tags: 'relationship uses arrow dashed', role: 'connector', build: connector('none', 'arrow', { dashed: true, text: () => 'Uses' }) },
];

export const PART_SETS: PartSet[] = [
  { id: 'flowchart', labelKey: 'kc.flowchart.name', tags: 'flowchart process activity decision tree user flow', items: flowchart, joint: ARROW },
  { id: 'swimlane', labelKey: 'kc.swimlane.name', tags: 'swimlane cross functional lanes phases', items: swimlane, joint: { ...ARROW, dir: 'right' } },
  { id: 'bpmn', labelKey: 'kc.bpmn.name', tags: 'bpmn business process model', items: bpmn, joint: { start: 'none', end: 'triangle', routing: 'elbow', dir: 'right' } },
  { id: 'sequence', labelKey: 'kc.sequence.name', tags: 'sequence interaction lifeline messages', items: sequence, joint: { start: 'none', end: 'triangle', routing: 'straight', dir: 'right' } },
  { id: 'class', labelKey: 'kc.class.name', tags: 'uml class object oriented', items: umlClass, joint: { start: 'none', end: 'triangle-outline', routing: 'elbow', dir: 'down' } },
  { id: 'state', labelKey: 'kc.state.name', tags: 'uml state machine', items: state, joint: { start: 'none', end: 'arrow', routing: 'curved', dir: 'right' } },
  { id: 'usecase', labelKey: 'kc.usecase.name', tags: 'uml use case actors', items: usecase, joint: { start: 'none', end: 'none', routing: 'straight', dir: 'right' } },
  { id: 'component', labelKey: 'kc.component.name', tags: 'uml component interfaces', items: component, joint: { start: 'none', end: 'arrow', routing: 'elbow', dashed: true, dir: 'right' } },
  { id: 'deployment', labelKey: 'kc.deployment.name', tags: 'uml deployment nodes servers devices artifacts', items: deploymentParts, joint: { start: 'none', end: 'none', routing: 'straight', dir: 'right' } },
  { id: 'package', labelKey: 'kc.package.name', tags: 'uml package namespaces modules dependencies', items: packageParts, joint: { start: 'none', end: 'arrow', routing: 'straight', dashed: true, dir: 'right' } },
  { id: 'erd', labelKey: 'kc.erd.name', tags: 'erd entity relationship database schema tables', items: erd, joint: { start: 'bar', end: 'crowfoot', routing: 'elbow', dir: 'right' } },
  { id: 'architecture', labelKey: 'kc.architecture.name', tags: 'architecture cloud aws azure gcp system design ai agents', items: architecture, joint: { start: 'none', end: 'arrow', routing: 'elbow', dir: 'right' }, moreIcons: 'all' },
  { id: 'c4', labelKey: 'kc.c4.name', tags: 'c4 model context container component software architecture', items: c4Parts, joint: { start: 'none', end: 'arrow', routing: 'straight', dashed: true, dir: 'down' } },
  { id: 'neural', labelKey: 'kc.neural.name', tags: 'neural network deep learning layers transformer attention cnn', items: neuralParts, joint: { start: 'none', end: 'arrow', routing: 'straight', dir: 'right' } },
  { id: 'agent', labelKey: 'kc.agent.name', tags: 'ai agent agentic tools memory planner guardrails human loop', items: agentParts, joint: { start: 'none', end: 'arrow', routing: 'elbow', dir: 'right' } },
  { id: 'mindmap', labelKey: 'kc.mindmap.name', tags: 'mind map ideas tree', items: mindmap, joint: { start: 'none', end: 'none', routing: 'curved', dir: 'right' } },
  { id: 'org', labelKey: 'kc.org.name', tags: 'org chart organisation hierarchy people team', items: org, joint: { start: 'none', end: 'none', routing: 'elbow', dir: 'down' } },
  { id: 'kanban', labelKey: 'templates.kanbanName', tags: 'kanban project board agile scrum tasks retro', items: kanban, joint: ARROW },
  { id: 'wireframe', labelKey: 'parts.setWireframe', tags: 'wireframe web website desktop ui controls', items: wireframe, joint: ARROW },
  { id: 'mobile', labelKey: 'parts.setMobile', tags: 'mockup device phone tablet iphone android ipad mobile', items: mobile, joint: { ...ARROW, dir: 'right' } },
  { id: 'business', labelKey: 'templates.catProcess', tags: 'business process lean six sigma', items: business, joint: { ...ARROW, dir: 'right' } },
  { id: 'planning', labelKey: 'templates.catPlanning', tags: 'planning strategy roadmap timeline', items: planning, joint: { ...ARROW, dir: 'right' } },
  { id: 'brainstorm', labelKey: 'templates.catBrainstorming', tags: 'brainstorm ideas stickies workshop', items: brainstorm, joint: { start: 'none', end: 'arrow', routing: 'curved', dir: 'right' } },
  { id: 'slides', labelKey: 'templates.catPresentations', tags: 'slides presentation deck', items: slides, joint: { ...ARROW, dir: 'right' } },
];

export const partSet = (id: PartSetId): PartSet => PART_SETS.find((s) => s.id === id)!;

/** Every part once (a few appear in more than one set), with the first set that lists it. */
export const ALL_PARTS: { set: PartSet; item: PartItem }[] = (() => {
  const seen = new Set<string>();
  const out: { set: PartSet; item: PartItem }[] = [];
  for (const set of PART_SETS)
    for (const item of set.items)
      if (!seen.has(item.id)) {
        seen.add(item.id);
        out.push({ set, item });
      }
  return out;
})();

export const findPart = (id: string) => ALL_PARTS.find((p) => p.item.id === id);

/** A part's name in the current language. */
export const partName = (item: PartItem) => (item.nameKey ? t(item.nameKey) : item.name ?? item.id);

/**
 * A part's elements in the current look, tagged with the part's id (`meta.part`, read by
 * detect.ts and place.ts); grouped when there is more than one, so they move together.
 */
export function buildPart(item: PartItem, style: StyleDefaults): XElement[] {
  const els = item.build(mk(style)).map((e) => ({ ...e, meta: { ...e.meta, part: item.id } }));
  return els.length > 1 ? grouped(els) : els;
}

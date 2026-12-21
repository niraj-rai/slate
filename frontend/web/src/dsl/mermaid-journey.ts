import type { StyleDefaults, XElement } from '../types';
import { grouped, mk, TINT } from '../templates/kit';

/**
 * Mermaid user journeys as editable shapes: each section a band over its tasks, each task a card
 * with a dot for every actor in it, and under them the mood line, a face per task as high as its
 * score (1 to 5), joined left to right.
 */

export interface JourneyTask {
  section: string;
  task: string;
  /** 1 (bad) to 5 (good) */
  score: number;
  people: string[];
}

export interface Journey {
  title?: string;
  sections: string[];
  tasks: JourneyTask[];
  actors: string[];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function journeyFromDb(db: any, clean: (s: unknown) => string): Journey {
  const title = db.getDiagramTitle?.() as string | undefined;
  const tasks = ((db.getTasks?.() ?? []) as JourneyTask[]).map((x) => ({
    section: clean(x.section),
    task: clean(x.task),
    score: Math.max(1, Math.min(5, Math.round(Number(x.score) || 3))),
    people: (x.people ?? []).map(clean).filter(Boolean),
  }));
  // actors in the order they first appear, not Mermaid's alphabetical order
  const actors: string[] = [];
  for (const x of tasks) for (const p of x.people) if (!actors.includes(p)) actors.push(p);
  return { title: title ? clean(title) : undefined, sections: ((db.getSections?.() ?? []) as string[]).map(clean), tasks, actors };
}

const SECTION = [TINT.blue, TINT.purple, TINT.teal, TINT.orange, TINT.green, TINT.yellow, TINT.red];
const ACTOR = ['#1971c2', '#e8590c', '#2f9e44', '#6741d9', '#c2255c', '#0c8599', '#f08c00', '#495057'];
/** A face for each score, from unhappy to delighted, and its colour. */
export const MOOD: Record<number, { icon: string; color: string; fill: string }> = {
  1: { icon: 'lucide:frown', color: '#e03131', fill: '#ffe3e3' },
  2: { icon: 'lucide:frown', color: '#f76707', fill: '#ffe8cc' },
  3: { icon: 'lucide:meh', color: '#f08c00', fill: '#fff3bf' },
  4: { icon: 'lucide:smile', color: '#66a80f', fill: '#e9fac8' },
  5: { icon: 'lucide:laugh', color: '#2f9e44', fill: '#d3f9d8' },
};

export function journeyElements(j: Journey, style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [];
  const W = 180;
  const STEP = W + 20;
  const G = j.actors.length ? Math.min(220, Math.max(120, ...j.actors.map((a) => a.length * 9 + 44))) : 40;
  const top = j.title ? 70 : 0;
  const CARD = top + 62;
  const CARD_H = 84;
  const MOOD_TOP = CARD + CARD_H + 60;
  const MOOD_STEP = 52;
  const FACE = 62;
  const xOf = (i: number) => G + i * STEP;
  const yOf = (score: number) => MOOD_TOP + (5 - score) * MOOD_STEP;
  if (j.title) out.push(h.text(0, 0, j.title, 28));

  // sections: a band over their tasks, in the order the tasks come
  let i = 0;
  const order: string[] = [];
  for (const x of j.tasks) if (!order.includes(x.section)) order.push(x.section);
  while (i < j.tasks.length) {
    const s = j.tasks[i].section;
    let k = i;
    while (k < j.tasks.length && j.tasks[k].section === s) k++;
    const [stroke, fill] = SECTION[order.indexOf(s) % SECTION.length];
    if (s) out.push(h.shape('rectangle', xOf(i), top, (k - i) * STEP - 20, 46, s, { bg: fill, stroke, fontSize: 18, roundness: true }));
    i = k;
  }

  // the mood scale behind the faces
  const right = xOf(j.tasks.length) - 20;
  for (let s = 1; s <= 5; s++) out.push(h.line([[G, yOf(s)], [Math.max(right, G + W), yOf(s)]], '#e9ecef', 'none', 1, s === 3 ? 'dashed' : 'solid'));

  const faces: XElement[] = [];
  j.tasks.forEach((x, n) => {
    const [stroke] = SECTION[order.indexOf(x.section) % SECTION.length];
    const card = h.shape('rectangle', xOf(n), CARD, W, CARD_H, x.task, { bg: '#ffffff', stroke, fontSize: 16, roundness: true });
    // a dot per actor along the bottom of the card, moved with it
    const dots = x.people.map((p, k) => h.shape('ellipse', xOf(n) + 12 + k * 20, CARD + CARD_H - 22, 14, 14, '', { bg: ACTOR[j.actors.indexOf(p) % ACTOR.length], stroke: ACTOR[j.actors.indexOf(p) % ACTOR.length], strokeWidth: 1 }));
    out.push(...(dots.length ? grouped([card, ...dots]) : [card]));
    const mood = MOOD[x.score];
    const face = h.shape('ellipse', xOf(n) + W / 2 - FACE / 2, yOf(x.score) - FACE / 2, FACE, FACE, '', { bg: mood.fill, stroke: mood.color, icon: mood.icon });
    faces.push(face);
  });
  for (let n = 1; n < faces.length; n++) out.push(h.link(faces[n - 1], faces[n], 'none', '#adb5bd', '', 'straight'));
  out.push(...faces);

  // who's who: the actors' colours, down the left
  j.actors.forEach((a, k) => {
    const y = CARD + k * 26;
    const c = ACTOR[k % ACTOR.length];
    out.push(...grouped([h.shape('ellipse', 0, y + 4, 14, 14, '', { bg: c, stroke: c, strokeWidth: 1 }), h.text(22, y, a, 15, '#495057')]));
  });
  return out;
}

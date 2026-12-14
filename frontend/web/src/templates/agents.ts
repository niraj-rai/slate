import type { StyleDefaults, XElement } from '../types';
import { STICKY, TINT, mk, type Kit } from './kit';
import { INK, MUTED, block, dashed, flow, neuron, title } from './ml';

/*
 * Agentic AI patterns (agent loop, planner and executor, memory, routing, human approval, self-critique,
 * guardrails) and evolutionary / hybrid learning (genetic algorithm, neuroevolution, neuro-symbolic).
 * Each is built from ordinary editable elements so loops and decisions sit exactly where a reader expects.
 */

type Tint = readonly [string, string];

const decision = (h: Kit, x: number, y: number, w: number, ht: number, text: string, color: Tint = TINT.yellow) =>
  h.shape('diamond', x, y, w, ht, text, { bg: color[1], stroke: color[0], fontSize: 14 });
/** A box with an icon beside its text. */
const iconBlock = (h: Kit, x: number, y: number, w: number, ht: number, text: string, color: Tint, icon: string, fontSize = 15) =>
  h.shape('rectangle', x, y, w, ht, text, { bg: color[1], stroke: color[0], fontSize, roundness: true, icon });
/** A labelled path through fixed points: for loops that go around other boxes. */
const path = (h: Kit, pts: [number, number][], text: string, stroke = INK, style: XElement['strokeStyle'] = 'solid') => ({
  ...h.line(pts, stroke, 'arrow', 2, style),
  text,
  fontSize: 14,
});
/** A container: a large tinted box with its name at the top. */
const container = (h: Kit, x: number, y: number, w: number, ht: number, name: string, color: Tint) => [
  h.shape('rectangle', x, y, w, ht, '', { bg: color[1], stroke: color[0], roundness: true, strokeStyle: 'dashed' }),
  h.text(x + 14, y + 10, name, 15, color[0]),
];

/* ---------- agent loop ---------- */

export function agentLoop(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'AI agent loop: think, act, observe', 'The model decides the next step, calls a tool, reads the result, and repeats until the goal is met.')];
  const goal = iconBlock(h, 0, 140, 150, 70, 'Goal\nfrom the user', TINT.gray, 'lucide:target');
  const think = block(h, 240, 120, 210, 110, 'Think\nthe model reasons and\npicks the next step', TINT.purple);
  const done = decision(h, 540, 125, 150, 100, 'Done?');
  const answer = block(h, 780, 140, 160, 70, 'Answer', TINT.green, 18);
  const act = block(h, 520, 330, 190, 90, 'Act\ncall a tool', TINT.orange);
  const observe = block(h, 240, 330, 210, 90, 'Observe\nread the tool result', TINT.teal);
  const tools = iconBlock(h, 780, 330, 190, 90, 'Tools\nsearch · code · APIs', TINT.gray, 'lucide:wrench');
  const memory = block(h, 0, 330, 150, 90, 'Memory\nnotes and history', TINT.yellow);
  out.push(goal, think, done, answer, act, observe, tools, memory);
  out.push(flow(h, goal, think), flow(h, think, done), flow(h, done, answer, 'yes'), flow(h, done, act, 'no'));
  out.push(flow(h, act, tools, 'tool call'), flow(h, act, observe, 'result'), flow(h, observe, think, 'loop'));
  out.push(dashed(h.link(memory, think, 'arrow', MUTED, 'recall')), dashed(h.link(observe, memory, 'arrow', MUTED)));
  out.push(h.sticky(1020, 120, 'Also called ReAct. Set a step limit so a confused agent stops instead of looping forever.', STICKY.yellow, 240, 140));
  return out;
}

/* ---------- planner and executor ---------- */

export function plannerExecutor(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Planner and executor agents', 'One model writes a plan; another carries it out step by step; the plan is revised when results surprise.')];
  const goal = block(h, 0, 60, 150, 70, 'Goal', TINT.gray, 18);
  const planner = block(h, 210, 50, 180, 90, 'Planner\nbreaks the goal\ninto steps', TINT.purple);
  const plan = h.shape('rectangle', 450, 10, 230, 170, 'Plan\n✓ 1. Find sources\n✓ 2. Summarise each\n→ 3. Compare findings\n○ 4. Write the report', {
    bg: STICKY.yellow,
    stroke: TINT.yellow[0],
    fontSize: 15,
    textAlign: 'left',
    roundness: false,
  });
  const executor = block(h, 740, 50, 180, 90, 'Executor\ndoes one step\nat a time', TINT.blue);
  const tools = block(h, 740, 230, 180, 70, 'Tools', TINT.gray);
  const check = decision(h, 980, 40, 160, 110, 'Goal met?');
  const answer = block(h, 1200, 60, 150, 70, 'Result', TINT.green, 18);
  out.push(goal, planner, plan, executor, tools, check, answer);
  out.push(flow(h, goal, planner), flow(h, planner, plan, 'writes'), flow(h, plan, executor, 'next step'), h.link(executor, tools, 'arrow', '#495057', 'calls'));
  out.push(flow(h, executor, check, 'step results'), flow(h, check, answer, 'yes'));
  out.push(path(h, [[1060, 150], [1060, 360], [300, 360], [300, 140]], 'no: replan with what was learned', TINT.orange[0], 'dashed'));
  out.push(h.sticky(1200, 200, 'Planning once keeps each step cheap; replanning keeps the agent honest when a step fails.', STICKY.yellow, 220, 140));
  return out;
}

/* ---------- agent memory ---------- */

export function agentMemory(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Agent memory', 'Short-term memory lives in the prompt. Long-term memory is stored outside the model and brought back when it is relevant.')];
  const agent = block(h, 380, 190, 220, 110, 'Agent\nmodel + loop', TINT.blue, 18);
  const working = block(h, 380, 0, 220, 100, 'Working memory\nthe context window: task,\nrecent turns, scratchpad', TINT.yellow, 14);
  const episodic = block(h, 0, 190, 260, 110, 'Episodic memory\npast conversations\nand what happened', TINT.orange, 14);
  const semantic = block(h, 720, 190, 260, 110, 'Semantic memory\nfacts, documents,\nuser preferences', TINT.green, 14);
  const procedural = block(h, 380, 400, 220, 100, 'Procedural memory\nskills, instructions, tools', TINT.purple, 14);
  const store = h.shape('cylinder', 790, 380, 120, 110, 'Vector\nstore', { bg: TINT.green[1], stroke: TINT.green[0], fontSize: 14 });
  const log = h.shape('cylinder', 70, 380, 120, 110, 'Event\nlog', { bg: TINT.orange[1], stroke: TINT.orange[0], fontSize: 14 });
  out.push(agent, working, episodic, semantic, procedural, store, log);
  out.push(h.link(agent, working, 'arrow', '#495057', 'read / write'), h.link(agent, episodic, 'arrow', '#495057', 'recall'), h.link(agent, semantic, 'arrow', '#495057', 'retrieve'), h.link(agent, procedural, 'arrow', '#495057', 'use'));
  out.push(dashed(h.link(semantic, store, 'none', MUTED)), dashed(h.link(episodic, log, 'none', MUTED)));
  out.push(h.textAt(490, 130, 'short-term', 13, MUTED), h.textAt(130, 160, 'long-term', 13, MUTED), h.textAt(850, 160, 'long-term', 13, MUTED));
  out.push(h.sticky(1040, 180, 'After each session, summarise what mattered and write it to long-term memory. Retrieve only what fits the current task.', STICKY.yellow, 250, 160));
  return out;
}

/* ---------- router and handoff ---------- */

export function routerHandoff(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Router and handoff between agents', 'A triage agent sends each request to the right specialist; specialists can hand the conversation on.')];
  const user = block(h, 0, 170, 140, 70, 'Customer\nrequest', TINT.gray);
  const router = decision(h, 210, 145, 190, 120, 'Router\n(triage agent)', TINT.yellow);
  const billing = block(h, 520, 0, 210, 80, 'Billing agent\ninvoices, refunds', TINT.blue, 14);
  const support = block(h, 520, 165, 210, 80, 'Support agent\nbugs, how-to', TINT.teal, 14);
  const sales = block(h, 520, 330, 210, 80, 'Sales agent\nplans, pricing', TINT.purple, 14);
  const human = iconBlock(h, 880, 165, 170, 80, 'Human agent', TINT.orange, 'lucide:user', 16);
  out.push(user, router, billing, support, sales, human);
  out.push(flow(h, user, router), flow(h, router, billing, 'billing'), flow(h, router, support, 'problem'), flow(h, router, sales, 'buying'));
  out.push(path(h, [[730, 185], [790, 185], [790, 40], [730, 40]], 'handoff + context', TINT.blue[0], 'dashed'));
  out.push(dashed(h.link(support, human, 'arrow', TINT.orange[0], 'escalate')), dashed(h.link(sales, human, 'arrow', TINT.orange[0])));
  out.push(h.sticky(880, 320, 'Pass the conversation so far with every handoff, so the customer never repeats themselves.', STICKY.yellow, 240, 130));
  return out;
}

/* ---------- human in the loop ---------- */

export function humanInTheLoop(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Human-in-the-loop approval', 'The agent proposes; a person approves anything risky before it happens.')];
  const agent = block(h, 0, 80, 160, 80, 'Agent', TINT.blue, 18);
  const proposal = block(h, 220, 80, 190, 80, 'Proposed action\ne.g. refund $120', TINT.gray, 14);
  const risky = decision(h, 470, 60, 170, 120, 'Risky or\nirreversible?');
  const review = iconBlock(h, 470, 290, 170, 90, 'Human review\napprove · edit · reject', TINT.orange, 'lucide:user-check', 14);
  const approved = decision(h, 730, 275, 160, 120, 'Approved?');
  const execute = block(h, 980, 80, 170, 80, 'Execute', TINT.green, 18);
  const audit = h.shape('cylinder', 1000, 290, 130, 100, 'Audit log', { bg: TINT.gray[1], stroke: TINT.gray[0], fontSize: 14 });
  out.push(agent, proposal, risky, review, approved, execute, audit);
  out.push(flow(h, agent, proposal), flow(h, proposal, risky), flow(h, risky, execute, 'no'), flow(h, risky, review, 'yes'), flow(h, review, approved));
  out.push(flow(h, approved, execute, 'yes'), dashed(h.link(execute, audit, 'arrow', MUTED, 'record')));
  out.push(path(h, [[810, 395], [810, 460], [80, 460], [80, 160]], 'no: feedback to the agent', TINT.red[0], 'dashed'));
  return out;
}

/* ---------- evaluator and optimiser (self-critique) ---------- */

export function evalLoop(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Self-critique loop (evaluator and optimiser)', 'One model drafts, another checks the draft against a rubric, and the draft is revised until it passes.')];
  const task = block(h, 0, 100, 140, 70, 'Task', TINT.gray, 18);
  const gen = block(h, 200, 90, 180, 90, 'Generator\nwrites a draft', TINT.purple);
  const draft = h.shape('rectangle', 440, 100, 140, 70, 'Draft', { bg: '#ffffff', stroke: TINT.gray[0], fontSize: 16 });
  const evaluator = block(h, 640, 85, 200, 100, 'Evaluator\nrubric, tests or a\njudge model', TINT.orange, 14);
  const passes = decision(h, 900, 75, 150, 120, 'Passes?');
  const output = block(h, 1110, 100, 150, 70, 'Output', TINT.green, 18);
  out.push(task, gen, draft, evaluator, passes, output, ...h.icon(452, 117, 22, 'lucide:file-text', TINT.gray[0]));
  out.push(flow(h, task, gen), flow(h, gen, draft), flow(h, draft, evaluator), flow(h, evaluator, passes, 'score'), flow(h, passes, output, 'yes'));
  out.push(path(h, [[975, 195], [975, 300], [290, 300], [290, 180]], 'no: feedback on what to fix (at most 3 rounds)', TINT.red[0], 'dashed'));
  out.push(h.sticky(640, 340, 'Rubric\n• answers the question\n• cites its sources\n• no made-up facts', STICKY.yellow, 220, 150));
  return out;
}

/* ---------- guardrails ---------- */

export function guardrails(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Guardrails around a model', 'Checks run before the prompt reaches the model and before the answer reaches the user.')];
  const user = block(h, 0, 150, 130, 70, 'User', TINT.gray, 18);
  const inBox = container(h, 180, 20, 250, 330, 'Input guardrails', TINT.red);
  const inChecks = ['Personal data filter', 'Prompt injection check', 'Topic policy'].map((t, i) => block(h, 200, 70 + i * 90, 210, 64, t, TINT.red, 14));
  const model = block(h, 490, 145, 170, 80, 'Model', TINT.purple, 18);
  const outBox = container(h, 720, 20, 250, 330, 'Output guardrails', TINT.red);
  const outChecks = ['Harmful content filter', 'Grounding check', 'Format / schema check'].map((t, i) => block(h, 740, 70 + i * 90, 210, 64, t, TINT.red, 14));
  const response = iconBlock(h, 1030, 150, 150, 70, 'Response', TINT.green, 'lucide:shield-check', 18);
  const refusal = block(h, 490, 420, 170, 70, 'Safe refusal\nor retry', TINT.gray, 14);
  out.push(...inBox, ...inChecks, model, ...outBox, ...outChecks, user, response, refusal);
  out.push(flow(h, user, inBox[0]), flow(h, inBox[0], model, 'pass'), flow(h, model, outBox[0]), flow(h, outBox[0], response, 'pass'));
  out.push(dashed(h.link(inBox[0], refusal, 'arrow', TINT.red[0], 'blocked')), dashed(h.link(outBox[0], refusal, 'arrow', TINT.red[0], 'blocked')));
  return out;
}

/* ---------- genetic algorithm ---------- */

/** A chromosome: a row of genes, each a small square showing 0 or 1. */
function chromosome(h: Kit, x: number, y: number, bits: string, colors: Tint[], label: string): XElement[] {
  const cells = [...bits].map((b, i) => h.shape('rectangle', x + i * 34, y, 34, 34, b, { bg: colors[i][1], stroke: colors[i][0], fontSize: 15, roundness: false }));
  return [h.text(x - 110, y + 6, label, 15, '#495057'), ...cells];
}

export function geneticAlgorithm(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Genetic algorithm', 'A population of candidate solutions evolves: the fittest breed, children mix and mutate, and the best improve over generations.')];
  const init = block(h, 0, 120, 170, 70, 'Random initial\npopulation', TINT.gray, 14);
  const evaluate = block(h, 240, 120, 170, 70, 'Evaluate fitness', TINT.blue);
  const enough = decision(h, 480, 100, 160, 110, 'Good enough?');
  const best = block(h, 710, 120, 170, 70, 'Best solution', TINT.green);
  const select = block(h, 480, 300, 160, 70, 'Select parents', TINT.purple);
  const cross = block(h, 240, 300, 170, 70, 'Crossover', TINT.orange);
  const mutate = block(h, 0, 300, 170, 70, 'Mutation', TINT.red);
  out.push(init, evaluate, enough, best, select, cross, mutate);
  out.push(flow(h, init, evaluate), flow(h, evaluate, enough), flow(h, enough, best, 'yes'), flow(h, enough, select, 'no'), flow(h, select, cross), flow(h, cross, mutate));
  out.push(h.link(mutate, evaluate, 'arrow', INK, 'next generation'));
  // how crossover and mutation change the genes
  const A = Array<Tint>(8).fill(TINT.blue);
  const B = Array<Tint>(8).fill(TINT.orange);
  const child: Tint[] = [...A.slice(0, 5), ...B.slice(5)];
  child[2] = TINT.red;
  const Y = 470;
  out.push(h.text(0, Y - 40, 'Inside one step', 18));
  out.push(...chromosome(h, 130, Y, '10110010', A, 'Parent A'), ...chromosome(h, 130, Y + 50, '01101101', B, 'Parent B'), ...chromosome(h, 130, Y + 120, '10010101', child, 'Child'));
  out.push(h.line([[130 + 5 * 34, Y - 12], [130 + 5 * 34, Y + 96]], TINT.red[0], 'none', 2, 'dashed'), h.text(130 + 5 * 34 + 8, Y - 30, 'crossover point', 13, TINT.red[0]));
  out.push(h.text(130 + 8 * 34 + 20, Y + 126, '← gene 3 mutated (1 → 0)', 13, TINT.red[0]));
  out.push(h.sticky(710, 300, 'Fitness = how well a candidate solves the problem. Mutation keeps variety, so the search does not get stuck.', STICKY.yellow, 250, 150));
  return out;
}

/* ---------- neuroevolution ---------- */

/** A small network: 2 inputs, some hidden neurons and 1 output, with every layer joined to the next. */
function miniNet(h: Kit, x: number, y: number, hidden: number, color: Tint, extra?: 'node' | 'link'): XElement[] {
  const ins = [neuron(h, x, y + 30, TINT.green, '', 12), neuron(h, x, y + 90, TINT.green, '', 12)];
  const hid = Array.from({ length: hidden }, (_, i) => neuron(h, x + 70, y + 60 + (i - (hidden - 1) / 2) * 44, color, '', 12));
  const outN = neuron(h, x + 140, y + 60, TINT.orange, '', 12);
  const lines: XElement[] = [];
  const join = (a: XElement, b: XElement, stroke = '#adb5bd', style: XElement['strokeStyle'] = 'solid') =>
    lines.push(h.line([[a.x + a.width, a.y + a.height / 2], [b.x, b.y + b.height / 2]], stroke, 'none', stroke === '#adb5bd' ? 1.5 : 2, style));
  for (const a of ins) for (const b of hid) join(a, b);
  for (const a of hid) join(a, outN);
  const added: XElement[] = [];
  if (extra === 'node') {
    const n = neuron(h, x + 105, y + 120, TINT.red, '', 12);
    added.push(n);
    join(hid[hid.length - 1], n, TINT.red[0], 'dashed');
    join(n, outN, TINT.red[0], 'dashed');
  }
  if (extra === 'link') join(ins[0], outN, TINT.red[0], 'dashed');
  return [...lines, ...ins, ...hid, outN, ...added];
}

export function neuroevolution(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Neuroevolution (NEAT-style)', 'Evolution searches over networks: both the weights and the shape of each network change from one generation to the next.')];
  const popBox = container(h, 0, 0, 780, 230, 'Population of networks (generation g)', TINT.blue);
  out.push(...popBox);
  const scores = ['0.42', '0.87', '0.15'];
  scores.forEach((s, i) => {
    const x = 60 + i * 250;
    out.push(...miniNet(h, x, 50, i + 1, TINT.blue), h.textAt(x + 70, 205, `fitness ${s}`, 14, i === 1 ? TINT.green[0] : MUTED));
  });
  const evaluate = block(h, 0, 320, 170, 80, 'Evaluate\nrun each network\non the task', TINT.teal, 14);
  const speciate = block(h, 210, 320, 170, 80, 'Group into species\nby similar shape', TINT.purple, 14);
  const select = block(h, 420, 320, 170, 80, 'Keep the fittest\nof each species', TINT.blue, 14);
  const mutate = block(h, 630, 320, 170, 80, 'Mutate and\ncross over', TINT.orange, 14);
  out.push(evaluate, speciate, select, mutate);
  out.push(path(h, [[85, 230], [85, 320]], ''), flow(h, evaluate, speciate), flow(h, speciate, select), flow(h, select, mutate));
  out.push(path(h, [[715, 320], [715, 230]], 'generation g + 1'));
  out.push(h.text(880, 0, 'Mutations', 18));
  out.push(h.text(880, 40, 'Add a node', 14, '#495057'), ...miniNet(h, 900, 60, 2, TINT.blue, 'node'));
  out.push(h.text(880, 230, 'Add a connection', 14, '#495057'), ...miniNet(h, 900, 250, 2, TINT.blue, 'link'));
  out.push(h.text(880, 400, 'Change a weight', 14, '#495057'), h.text(880, 425, 'w = 0.3 → 0.8', 14, TINT.red[0]));
  return out;
}

/* ---------- neuro-symbolic ---------- */

export function neuroSymbolic(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Neuro-symbolic AI', 'A neural network turns raw input into symbols; a symbolic reasoner applies rules to them and can explain its answer.')];
  const input = block(h, 0, 140, 150, 80, 'Raw input\nimage, text', TINT.gray, 14);
  const neural = container(h, 210, 90, 240, 180, 'Neural perception', TINT.blue);
  const layers = [[[250, 165], [250, 225]], [[330, 145], [330, 195], [330, 245]], [[410, 195]]].map((l) => l.map(([cx, cy]) => neuron(h, cx, cy, TINT.blue, '', 13)));
  for (let i = 1; i < layers.length; i++)
    for (const a of layers[i - 1]) for (const b of layers[i]) out.push(h.line([[a.x + a.width, a.y + a.height / 2], [b.x, b.y + b.height / 2]], '#adb5bd', 'none', 1.5));
  out.push(...layers.flat());
  const symbols = h.shape('rectangle', 510, 130, 200, 100, 'Symbols\ncat(a)\non(a, mat)', { bg: STICKY.yellow, stroke: TINT.yellow[0], fontSize: 15, fontFamily: 'mono' });
  const reasoner = container(h, 770, 90, 260, 180, 'Symbolic reasoner', TINT.purple);
  const rules = h.text(790, 140, 'rules · logic · search\n\nIF on(x, mat) AND cat(x)\nTHEN resting(x)', 14, TINT.purple[0]);
  const kb = h.shape('cylinder', 830, 340, 140, 110, 'Knowledge\nbase', { bg: TINT.green[1], stroke: TINT.green[0], fontSize: 14 });
  const answer = block(h, 1090, 135, 180, 90, 'Answer\n+ explanation', TINT.green, 16);
  out.unshift(...neural, ...reasoner);
  out.push(input, symbols, rules, kb, answer);
  out.push(flow(h, input, neural[0]), flow(h, neural[0], symbols, 'perceive'), flow(h, symbols, reasoner[0]), flow(h, reasoner[0], answer, 'infer'), h.link(kb, reasoner[0], 'arrow', '#495057', 'facts'));
  out.push(path(h, [[900, 90], [900, 30], [330, 30], [330, 90]], 'rules constrain what the network learns', TINT.purple[0], 'dashed'));
  out.push(h.sticky(1090, 300, 'Neural: learns patterns from data. Symbolic: exact, checkable reasoning. Together: learns and explains.', STICKY.yellow, 240, 150));
  return out;
}

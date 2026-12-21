import type { StyleDefaults, XElement } from '../types';
import { STICKY, TINT, mk, type Kit } from './kit';
import { INK, MUTED, block, flow, neuron, title } from './ml';

/*
 * Agentic AI patterns (agent loop, planner and executor, memory, routing, human approval, self-critique,
 * guardrails) and evolutionary / hybrid learning (genetic algorithm, neuroevolution, neuro-symbolic).
 * Each is built from ordinary editable elements so loops and decisions sit exactly where a reader expects.
 */

type Tint = readonly [string, string];

const decision = (h: Kit, x: number, y: number, w: number, ht: number, text: string, color: Tint = TINT.yellow) =>
  h.shape('diamond', x, y, w, ht, text, { bg: color[1], stroke: color[0], fontSize: 14 });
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

export const AGENT_LOOP = `// AI agent loop (ReAct): think, act, observe
title AI agent loop: think, act, observe
subtitle The model decides the next step, calls a tool, reads the result, and repeats until the goal is met.
direction right

Goal [icon: target, label: "Goal\\nfrom the user"]
Think [color: purple, label: "Think\\nthe model reasons and\\npicks the next step"]
Done? [shape: diamond, color: yellow]
Answer [color: green]
Act [color: orange, label: "Act\\ncall a tool"]
Observe [color: teal, label: "Observe\\nread the tool result"]
Tools [icon: wrench, color: gray, label: "Tools\\nsearch · code · APIs"]
Memory [color: yellow, label: "Memory\\nnotes and history"]
Note [shape: sticky, label: "Also called ReAct. Set a step limit so a confused agent stops instead of looping forever."]

Goal > Think > Done?
Done? > Answer: yes
Done? > Act: no
Act > Tools: tool call
Observe < Act: result
Think < Observe: loop
Memory --> Think: recall
Memory <-- Observe
`;

/* ---------- planner and executor ---------- */

export const PLANNER_EXECUTOR = `// Planner and executor agents
title Planner and executor agents
subtitle One model writes a plan; another carries it out step by step; the plan is revised when results surprise.
direction right

Goal
Planner [color: purple, icon: planner, label: "Planner\\nbreaks the goal into steps"]
Plan [shape: sticky, label: "Plan\\n✓ 1. Find sources\\n✓ 2. Summarise each\\n→ 3. Compare findings\\n○ 4. Write the report"]
Executor [color: blue, label: "Executor\\ndoes one step at a time"]
Tools [icon: wrench, color: gray]
Goal met? [shape: diamond, color: yellow]
Result [color: green]
Note [shape: sticky, label: "Planning once keeps each step cheap; replanning keeps the agent honest when a step fails."]

Goal > Planner
Planner > Plan: writes
Plan > Executor: next step
Executor > Tools: calls
Executor > Goal met?: step results
Goal met? > Result: yes
Planner <-- Goal met?: no: replan with what was learned [color: orange]
`;

/* ---------- agent memory ---------- */

export const AGENT_MEMORY = `// Agent memory: short-term and long-term
title Agent memory
subtitle Short-term memory lives in the prompt. Long-term memory is stored outside the model and brought back when it is relevant.
direction down

Agent [color: blue, icon: bot, label: "Agent\\nmodel + loop"]
group Short-term [color: yellow] {
  Working memory [color: yellow, label: "Working memory\\nthe context window: task,\\nrecent turns, scratchpad"]
}
group Long-term [color: gray] {
  Episodic memory [color: orange, label: "Episodic memory\\npast conversations\\nand what happened"]
  Semantic memory [color: green, label: "Semantic memory\\nfacts, documents,\\nuser preferences"]
  Procedural memory [color: purple, label: "Procedural memory\\nskills, instructions, tools"]
  Event log [shape: cylinder, color: orange]
  Vector store [shape: cylinder, color: green]
}
Note [shape: sticky, label: "After each session, summarise what mattered and write it to long-term memory. Retrieve only what fits the current task."]

Agent <> Working memory: read / write
Agent > Episodic memory: recall
Agent > Semantic memory: retrieve
Agent > Procedural memory: use
Episodic memory -- Event log
Semantic memory -- Vector store
`;

/* ---------- router and handoff ---------- */

export const ROUTER_HANDOFF = `// Router and handoff between agents
title Router and handoff between agents
subtitle A triage agent sends each request to the right specialist; specialists can hand the conversation on.
direction right

Customer request [icon: user, color: gray]
Router [shape: diamond, color: yellow, label: "Router\\n(triage agent)"]
Billing agent [color: blue, label: "Billing agent\\ninvoices, refunds"]
Support agent [color: teal, label: "Support agent\\nbugs, how-to"]
Sales agent [color: purple, label: "Sales agent\\nplans, pricing"]
Human agent [icon: user, color: orange]
Note [shape: sticky, label: "Pass the conversation so far with every handoff, so the customer never repeats themselves."]

Customer request > Router
Router > Billing agent: billing
Router > Support agent: problem
Router > Sales agent: buying
Support agent --> Billing agent: handoff + context [color: blue]
Support agent --> Human agent: escalate [color: orange]
Sales agent --> Human agent: [color: orange]
`;

/* ---------- human in the loop ---------- */

export const HUMAN_IN_THE_LOOP = `// Human-in-the-loop approval
title Human-in-the-loop approval
subtitle The agent proposes; a person approves anything risky before it happens.
direction right

Agent [color: blue, icon: bot]
Proposed action [color: gray, label: "Proposed action\\ne.g. refund $120"]
Risky? [shape: diamond, color: yellow, label: "Risky or\\nirreversible?"]
Human review [color: orange, icon: user-check, label: "Human review\\napprove · edit · reject"]
Approved? [shape: diamond, color: yellow]
Execute [color: green]
Audit log [shape: cylinder, color: gray]

Agent > Proposed action > Risky?
Risky? > Execute: no
Risky? > Human review: yes
Human review > Approved?
Approved? > Execute: yes
Agent <-- Approved?: no: feedback to the agent [color: red]
Execute --> Audit log: record
`;

/* ---------- evaluator and optimiser (self-critique) ---------- */

export const EVAL_LOOP = `// Self-critique loop (evaluator and optimiser)
title Self-critique loop (evaluator and optimiser)
subtitle One model drafts, another checks the draft against a rubric, and the draft is revised until it passes.
direction right

Task [color: gray]
Generator [color: purple, label: "Generator\\nwrites a draft"]
Draft [icon: file-text]
Evaluator [color: orange, icon: evaluator, label: "Evaluator\\nrubric, tests or a\\njudge model"]
Passes? [shape: diamond, color: yellow]
Output [color: green]
Rubric [shape: sticky, label: "Rubric\\n• answers the question\\n• cites its sources\\n• no made-up facts"]

Task > Generator > Draft > Evaluator
Evaluator > Passes?: score
Passes? > Output: yes
Generator <-- Passes?: no: feedback on what to fix (at most 3 rounds) [color: red]
`;

/* ---------- guardrails ---------- */

export const GUARDRAILS = `// Guardrails around a model
title Guardrails around a model
subtitle Checks run before the prompt reaches the model and before the answer reaches the user.
direction right

User [icon: user, color: gray]
group Input guardrails [color: red] {
  Personal data filter [color: red]
  Prompt injection check [color: red]
  Topic policy [color: red]
}
Model [color: purple, icon: llm]
group Output guardrails [color: red] {
  Harmful content filter [color: red]
  Grounding check [color: red]
  Format / schema check [color: red]
}
Response [color: green, icon: shield-check]
Safe refusal [color: gray, label: "Safe refusal\\nor retry"]

User > Personal data filter, Prompt injection check, Topic policy
Personal data filter, Prompt injection check, Topic policy > Model
Model > Harmful content filter, Grounding check, Format / schema check
Harmful content filter, Grounding check, Format / schema check > Response
Topic policy --> Safe refusal: blocked [color: red]
Safe refusal <-- Format / schema check: blocked [color: red]
`;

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

export const NEURO_SYMBOLIC = `// Neuro-symbolic AI
title Neuro-symbolic AI
subtitle A neural network turns raw input into symbols; a symbolic reasoner applies rules to them and can explain its answer.
direction right

Raw input [color: gray, label: "Raw input\\nimage, text"]
group Neural perception [color: blue] {
  Neural network [color: blue, icon: brain-circuit]
}
Symbols [shape: sticky, label: "Symbols\\ncat(a)\\non(a, mat)"]
group Symbolic reasoner [color: purple] {
  Rules [color: purple, label: "rules · logic · search\\nIF on(x, mat) AND cat(x)\\nTHEN resting(x)"]
}
Knowledge base [shape: cylinder, color: green]
Answer [color: green, label: "Answer\\n+ explanation"]
Note [shape: sticky, label: "Neural: learns patterns from data. Symbolic: exact, checkable reasoning. Together: learns and explains."]

Raw input > Neural network
Neural network > Symbols: perceive
Symbols > Rules
Rules > Answer: infer
Knowledge base > Rules: facts
Neural network <-- Rules: rules constrain what the network learns [color: purple]
`;

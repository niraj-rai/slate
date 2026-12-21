import type { StyleDefaults, XElement } from '../types';
import { STICKY, TINT, mk, type Kit } from './kit';
import { INK, MUTED, block, dashed, flow, neuron, title } from './ml';

/*
 * AGI, ASI and AI safety. The AGI and ASI diagrams are conceptual: they draw ideas as the research
 * literature usually explains them, and each carries a note saying it is not a design of a real system.
 * The safety diagrams (alignment, oversight, defence in depth, interpretability, risk management) draw
 * practices that exist today.
 */

type Tint = readonly [string, string];

const decision = (h: Kit, x: number, y: number, w: number, ht: number, text: string, color: Tint = TINT.yellow) =>
  h.shape('diamond', x, y, w, ht, text, { bg: color[1], stroke: color[0], fontSize: 14 });
const path = (h: Kit, pts: [number, number][], text: string, stroke = INK, style: XElement['strokeStyle'] = 'solid') => ({
  ...h.line(pts, stroke, 'arrow', 2, style),
  text,
  fontSize: 14,
});
/** The note every speculative diagram carries. */
const speculative = (h: Kit, x: number, y: number, w = 250) =>
  h.sticky(x, y, 'Conceptual: how the idea is usually explained, not a design of a real system.', STICKY.gray, w, 110);

/* ---------- cognitive architecture ---------- */

export const COGNITIVE_ARCHITECTURE = `// Cognitive architecture of a general agent (conceptual)
title Cognitive architecture of a general agent
subtitle The parts a general intelligence is often described as needing, and how information moves between them.
direction down

Environment [color: green, icon: globe]
Perception [color: blue, label: "Perception\\nsee, hear, read"]
World model [color: purple, label: "World model\\npredicts what happens next"]
Memory [color: yellow, label: "Memory\\nshort and long term"]
Reasoning and planning [color: orange]
Goals and values [color: teal]
Action [color: red, label: "Action\\nspeak, move, use tools"]
Learning [color: gray, label: "Learning\\nupdates every part"]
Note [shape: sticky, color: gray, label: "Conceptual: how the idea is usually explained, not a design of a real system."]

Environment > Perception: senses
Perception > World model
Perception > Memory: store
World model > Reasoning and planning: imagine
Memory > Reasoning and planning: recall
Goals and values > Reasoning and planning: priorities
Reasoning and planning > Action: decide
Environment < Action: acts
Learning --> World model
`;

/* ---------- recursive self-improvement ---------- */

export function selfImprovement(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Recursive self-improvement (hypothetical)', 'An AI that improves the next version of itself, which is then better at improving the one after.')];
  const sys = block(h, 0, 160, 200, 80, 'AI system\nversion n', TINT.blue, 16);
  const research = block(h, 300, 20, 200, 80, 'Does AI research', TINT.purple);
  const design = block(h, 600, 160, 200, 80, 'Designs a better\nsystem', TINT.orange);
  const check = decision(h, 310, 290, 180, 120, 'Passes safety\nchecks?', TINT.red);
  out.push(sys, research, design, check);
  out.push(flow(h, sys, research), flow(h, research, design), flow(h, design, check, 'candidate'), flow(h, check, sys, 'yes: becomes version n + 1'));
  out.push(path(h, [[490, 350], [700, 350], [700, 240]], 'no: rework', TINT.red[0], 'dashed'));
  // capability over versions: steps that may grow faster each time, or level off
  const X = 920;
  const Y = 400;
  out.push(h.line([[X, Y], [X + 320, Y]], INK, 'arrow', 1.5), h.line([[X, Y], [X, Y - 300]], INK, 'arrow', 1.5));
  out.push(h.text(X + 220, Y + 8, 'versions', 13, MUTED), h.text(X - 10, Y - 330, 'capability', 13, MUTED));
  out.push(h.line([[X, Y - 20], [X + 80, Y - 40], [X + 150, Y - 80], [X + 210, Y - 150], [X + 250, Y - 260]], TINT.red[0], 'none', 2.5));
  out.push(h.line([[X, Y - 20], [X + 80, Y - 50], [X + 160, Y - 80], [X + 300, Y - 100]], TINT.blue[0], 'none', 2.5, 'dashed'));
  out.push(h.text(X + 150, Y - 290, 'speeds up?', 13, TINT.red[0]), h.text(X + 230, Y - 130, 'levels off?', 13, TINT.blue[0]));
  out.push(speculative(h, 920, 460, 300));
  return out;
}

/* ---------- capability levels ---------- */

export function capabilityLevels(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'AI capability levels', 'From systems that do one task, to the hypothetical systems that would match or exceed people at almost everything.')];
  const levels: [string, string, string, Tint, boolean][] = [
    ['Narrow AI', 'One task, often better\nthan people', 'chess engines, image\nclassifiers, spam filters', TINT.green, true],
    ['Broad AI', 'Many tasks, unevenly;\nneeds people to steer it', 'general-purpose language\nand vision models', TINT.blue, true],
    ['AGI', 'Artificial general intelligence:\nas capable as people at\nmost thinking work', 'hypothetical', TINT.purple, false],
    ['ASI', 'Artificial superintelligence:\nfar beyond people in\nalmost every field', 'hypothetical', TINT.red, false],
  ];
  levels.forEach(([name, desc, ex, color, exists], i) => {
    const x = i * 260;
    const y = 300 - i * 90;
    out.push(h.shape('rectangle', x, y, 240, 400 - y, '', { bg: color[1], stroke: color[0], roundness: true, strokeStyle: exists ? 'solid' : 'dashed' }));
    out.push(h.text(x + 16, y + 12, name, 24, color[0]), h.text(x + 16, y + 52, desc, 14, INK), h.text(x + 16, 420, ex, 13, MUTED));
    out.push(h.text(x + 150, y + 16, exists ? 'exists' : 'not built', 13, exists ? TINT.green[0] : TINT.red[0]));
  });
  out.push(h.line([[0, 500], [1020, 500]], INK, 'arrow', 2), h.text(760, 510, 'more general and more capable', 14, MUTED));
  out.push(speculative(h, 1060, 30, 230));
  return out;
}

/* ---------- takeoff scenarios ---------- */

export function takeoff(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Takeoff scenarios', 'How quickly AI might move from human level to far beyond it: two positions from the debate, not forecasts.')];
  const X = 60;
  const Y = 440;
  out.push(h.line([[X, Y], [X + 820, Y]], INK, 'arrow', 2), h.line([[X, Y], [X, 0]], INK, 'arrow', 2));
  out.push(h.text(X + 760, Y + 12, 'time', 14, MUTED), h.text(X + 12, 0, 'capability', 14, MUTED));
  out.push(h.line([[X, 240], [X + 800, 240]], MUTED, 'none', 1.5, 'dashed'), h.text(X + 640, 210, 'human level', 14, MUTED));
  // slow: steady growth over years; fast: little change, then a sudden jump
  out.push(h.line([[X, 420], [X + 150, 390], [X + 300, 340], [X + 450, 270], [X + 600, 200], [X + 780, 120]], TINT.blue[0], 'none', 3));
  out.push(h.line([[X, 425], [X + 250, 410], [X + 420, 380], [X + 470, 300], [X + 500, 150], [X + 520, 30]], TINT.red[0], 'none', 3));
  out.push(h.text(X + 570, 290, 'Slow takeoff: years or decades;\ntime to notice and adjust', 14, TINT.blue[0]));
  out.push(h.text(X + 540, 20, 'Fast takeoff: days to months;\nlittle warning', 14, TINT.red[0]));
  out.push(h.sticky(940, 40, 'What would decide the speed: how much better AI makes AI research, and how much compute and data are needed.', STICKY.yellow, 260, 150));
  out.push(speculative(h, 940, 230, 260));
  return out;
}

/* ---------- alignment overview ---------- */

export const ALIGNMENT = `// AI alignment: the parts of the problem
title AI alignment: the parts of the problem
subtitle An AI system is aligned when it reliably does what its developers and users intend. Each branch can fail in its own way.
direction down

Aligned AI system [color: green]
Outer alignment [color: blue, label: "Outer alignment\\nThe objective we train on\\nmatches what we intend"]
Inner alignment [color: purple, label: "Inner alignment\\nThe goals the model learns\\nmatch the objective"]
Robustness [color: orange, label: "Robustness\\nStays safe in new situations\\nand under attack"]
Assurance [color: teal, label: "Assurance\\nWe can check and correct\\nwhat it does"]
Reward hacking [color: red, label: "Reward hacking: scores well,\\nmisses the point"]
Goal misgeneralisation [color: red, label: "Goal misgeneralisation:\\nlearned the wrong goal"]
Jailbreaks [color: red, label: "Jailbreaks, distribution\\nshift"]
Hidden behaviour [color: red, label: "Hidden behaviour we\\ncannot detect"]
Note [shape: sticky, label: "Tools that help: careful objectives, RLHF and constitutions, adversarial testing, interpretability, oversight."]

Aligned AI system > Outer alignment, Inner alignment, Robustness, Assurance
Outer alignment --> Reward hacking: can fail as [color: red]
Inner alignment --> Goal misgeneralisation: can fail as [color: red]
Robustness --> Jailbreaks: can fail as [color: red]
Assurance --> Hidden behaviour: can fail as [color: red]
`;

/* ---------- AI debate (scalable oversight) ---------- */

export const AI_DEBATE = `// Scalable oversight: AI debate
title Scalable oversight: AI debate
subtitle Two AI systems argue opposite sides; a person who could not answer the question alone judges which argument holds up.
direction right

Hard question [color: gray]
Debater A [color: blue, icon: bot, label: "Debater A\\nargues yes"]
Debater B [color: orange, icon: bot, label: "Debater B\\nargues no"]
Transcript [label: "Transcript\\nA: claim + evidence\\nB: points out a flaw\\nA: answers the flaw\\n…"]
Human judge [color: green, icon: user]
Reward [color: yellow, label: "Reward the more\\nhonest debater"]
Note [shape: sticky, label: "The bet: spotting a flaw in an argument is easier than finding the answer, so honesty wins the debate."]

Hard question > Debater A, Debater B
Debater A, Debater B > Transcript
Transcript > Human judge: reads
Human judge > Reward: verdict
Debater A, Debater B <-- Reward: training signal [color: yellow]
`;

/* ---------- constitutional feedback ---------- */

export const CONSTITUTIONAL = `// Training with written principles (constitutional AI)
title Training with written principles (constitutional AI)
subtitle The model critiques and revises its own answers against a list of principles; an AI then labels preferences for training.
direction right

Principles [shape: sticky, label: "Principles\\n• be helpful\\n• be honest\\n• avoid harm\\n• explain refusals"]
Prompt [color: gray]
Model drafts [color: blue, label: "Model drafts\\nan answer"]
Critique [color: orange, label: "Critiques it\\nagainst a principle"]
Revise [color: green, label: "Revises the\\nanswer"]
AI labels [color: purple, label: "AI picks the better\\nof two answers"]
Train [color: blue, label: "Train with RL from\\nAI feedback"]
Updated model [color: green]

Prompt > Model drafts > Critique > Revise
Revise > AI labels: revised answers
Train < AI labels: preference data
Updated model < Train
Model drafts <-- Updated model: next round [color: gray]
Principles --> Critique: guides the critique [color: yellow]
Principles --> AI labels: guides the labels [color: yellow]
`;

/* ---------- defence in depth (Swiss cheese) ---------- */

export function swissCheese(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Defence in depth for AI safety (Swiss cheese model)', 'Every safeguard has holes. Stacking independent layers means a failure must line up through all of them to cause harm.')];
  const layers: [string, number[]][] = [
    ['Training and\nalignment', [60, 190]],
    ['Evaluations and\nred-teaming', [60, 190]],
    ['Usage policies and\naccess control', [120, 190]],
    ['Runtime\nmonitoring', [40, 110]],
    ['Human\noversight', [210, 90]],
    ['Incident\nresponse', [130]],
  ];
  layers.forEach(([name, holes], i) => {
    const x = 140 + i * 160;
    out.push(h.shape('rectangle', x, 0, 70, 300, '', { bg: '#ffe8a1', stroke: TINT.yellow[0], roundness: true }));
    for (const y of holes) out.push(h.shape('ellipse', x + 17, y, 36, 44, '', { bg: '#ffffff', stroke: TINT.yellow[0] }));
    out.push(h.textAt(x + 35, 340, name, 13, '#495057'));
  });
  // one hazard is stopped at the third layer; another slips through two before monitoring catches it
  out.push({ ...h.line([[0, 82], [455, 82]], TINT.orange[0], 'arrow', 2.5), text: 'hazard', fontSize: 14 });
  out.push({ ...h.line([[0, 212], [615, 212]], TINT.red[0], 'arrow', 2.5), text: 'hazard', fontSize: 14 });
  out.push(h.text(470, 40, 'stopped', 13, TINT.orange[0]), h.text(630, 236, 'caught', 13, TINT.red[0]));
  out.push(h.sticky(1120, 20, 'Layers work best when they fail for different reasons. One clever trick should not get past them all.', STICKY.yellow, 230, 150));
  return out;
}

/* ---------- interpretability ---------- */

export function interpretability(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Interpretability: from activations to features and circuits', 'Looking inside a model to find the concepts it represents and the paths that produce an answer.')];
  const input = block(h, 0, 160, 190, 80, 'The Eiffel Tower\nis in the city of…', TINT.gray, 14);
  out.push(input);
  // activations: three layers of neurons, a few of them lit
  const lit = new Set(['0-1', '1-3', '2-0', '2-2']);
  const cols = [0, 1, 2].map((c) =>
    Array.from({ length: 5 }, (_, r) => neuron(h, 260 + c * 60, 100 + r * 50, lit.has(`${c}-${r}`) ? TINT.orange : TINT.gray, '', 12)),
  );
  for (let c = 1; c < 3; c++) for (const a of cols[c - 1]) for (const b of cols[c]) out.push(h.line([[a.x + a.width, a.y + a.height / 2], [b.x, b.y + b.height / 2]], '#dee2e6', 'none', 1));
  out.push(...cols.flat(), h.textAt(320, 50, 'Activations', 15, '#495057'));
  const sae = block(h, 460, 160, 200, 80, 'Sparse autoencoder\nsplits activations\ninto features', TINT.purple, 13);
  out.push(sae, path(h, [[190, 200], [240, 200]], ''), path(h, [[400, 200], [460, 200]], ''));
  const feats = ['Eiffel Tower', 'Paris', 'famous landmark', 'capital city'].map((t, i) => block(h, 740, 60 + i * 80, 180, 54, t, TINT.blue, 14));
  out.push(...feats, h.textAt(830, 20, 'Features', 15, '#495057'));
  const outBox = block(h, 1020, 160, 160, 80, 'Output:\nParis', TINT.green, 16);
  out.push(outBox, h.textAt(1100, 120, 'Circuit', 15, '#495057'));
  for (const f of feats) out.push(dashed(h.link(sae, f, 'arrow', MUTED)));
  out.push(h.link(feats[0], feats[1], 'arrow', TINT.orange[0]), h.link(feats[1], outBox, 'arrow', TINT.orange[0], 'predicts'), h.link(feats[3], outBox, 'arrow', TINT.orange[0]));
  out.push(h.sticky(1020, 330, 'Why: to check what a model knows and why it answers, instead of trusting its outputs alone.', STICKY.yellow, 240, 130));
  return out;
}

/* ---------- AI risk management ---------- */

export function riskManagement(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'AI risk management cycle', 'Find the risks of an AI system, judge how bad they are, reduce them, and keep watching: under clear ownership.')];
  const identify = block(h, 300, 0, 220, 80, 'Identify\nuses, misuses, harms', TINT.blue, 14);
  const assess = block(h, 600, 170, 220, 80, 'Assess\nlikelihood × impact', TINT.orange, 14);
  const mitigate = block(h, 300, 340, 220, 80, 'Mitigate\nsafeguards, limits, fixes', TINT.green, 14);
  const monitor = block(h, 0, 170, 220, 80, 'Monitor\nincidents, drift, reports', TINT.purple, 14);
  const govern = h.shape('ellipse', 310, 160, 200, 100, 'Govern\nowners, policies', { bg: TINT.gray[1], stroke: TINT.gray[0], fontSize: 15 });
  out.push(identify, assess, mitigate, monitor, govern);
  out.push(path(h, [[520, 40], [710, 40], [710, 170]], ''), path(h, [[710, 250], [710, 380], [520, 380]], ''), path(h, [[300, 380], [110, 380], [110, 250]], ''), path(h, [[110, 170], [110, 40], [300, 40]], ''));
  // a small risk matrix
  const X = 920;
  const colors = [
    [TINT.yellow, TINT.red, TINT.red],
    [TINT.green, TINT.yellow, TINT.red],
    [TINT.green, TINT.green, TINT.yellow],
  ];
  colors.forEach((row, r) => row.forEach((c, k) => out.push(h.shape('rectangle', X + k * 70, 60 + r * 70, 70, 70, '', { bg: c[1], stroke: c[0], roundness: false }))));
  out.push(h.text(X, 20, 'Risk matrix', 16), h.textAt(X + 105, 290, 'impact →', 13, MUTED), h.text(X - 90, 150, 'likelihood\n↑', 13, MUTED));
  return out;
}

import type { StyleDefaults, XElement } from '../types';
import { STICKY, TINT, grouped, mk, type Kit } from './kit';

/*
 * Machine learning and neural network diagrams. Pipelines (fine-tuning, RLHF, embeddings, diffusion)
 * are drawn by the diagram language; model architectures need layers of neurons, stacked feature
 * maps and residual paths placed exactly, so they are built here from ordinary editable elements.
 */

type Tint = readonly [string, string];
export const INK = '#1e1e1e';
export const MUTED = '#868e96';

export const title = (h: Kit, text: string, sub: string) => [h.text(0, -80, text, 32), h.text(0, -36, sub, 16, MUTED)];
export const block = (h: Kit, x: number, y: number, w: number, ht: number, text: string, color: Tint, fontSize = 15) =>
  h.shape('rectangle', x, y, w, ht, text, { bg: color[1], stroke: color[0], fontSize, roundness: true });
export const flow = (h: Kit, a: XElement, b: XElement, text = '', stroke = '#495057') => h.link(a, b, 'arrow', stroke, text);
export const dashed = (el: XElement): XElement => ({ ...el, strokeStyle: 'dashed' });

/** A neuron: a small circle. */
export const neuron = (h: Kit, cx: number, cy: number, color: Tint = TINT.blue, label = '', r = 22) =>
  h.shape('ellipse', cx - r, cy - r, r * 2, r * 2, label, { bg: color[1], stroke: color[0], fontSize: 14 });

/** A stack of feature maps: offset rectangles, the farthest drawn first and the front one on top. */
export function featureStack(h: Kit, x: number, y: number, w: number, ht: number, depth: number, label: string, color: Tint): { els: XElement[]; front: XElement } {
  const step = 10;
  const back = Array.from({ length: depth - 1 }, (_, i) => {
    const k = depth - 1 - i;
    return h.shape('rectangle', x + k * step, y - k * step, w, ht, '', { bg: color[1], stroke: color[0], roundness: false });
  });
  const front = h.shape('rectangle', x, y, w, ht, '', { bg: color[1], stroke: color[0], roundness: false });
  return { els: [...back, front, h.textAt(x + w / 2, y + ht + 22, label, 14, '#495057')], front };
}

/* ---------- neural network (multilayer perceptron) ---------- */

export function neuralNetwork(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Neural network (multilayer perceptron)', 'Each circle is a neuron. Every neuron feeds every neuron in the next layer, through a weight.')];
  const layers: { name: string; n: number; color: Tint; label: (i: number) => string }[] = [
    { name: 'Input layer', n: 3, color: TINT.green, label: (i) => `x${i + 1}` },
    { name: 'Hidden layer 1', n: 4, color: TINT.blue, label: () => '' },
    { name: 'Hidden layer 2', n: 4, color: TINT.blue, label: () => '' },
    { name: 'Output layer', n: 2, color: TINT.orange, label: (i) => `ŷ${i + 1}` },
  ];
  const GAP_X = 240;
  const GAP_Y = 90;
  const H = 4 * GAP_Y;
  const cols = layers.map((l, li) => {
    const x = li * GAP_X + 40;
    const top = (H - (l.n - 1) * GAP_Y) / 2;
    return Array.from({ length: l.n }, (_, i) => neuron(h, x, top + i * GAP_Y + 40, l.color, l.label(i), 26));
  });
  // weights first, so they sit under the neurons
  cols.slice(1).forEach((col, li) => {
    for (const a of cols[li]) for (const b of col) out.push(h.line([[a.x + a.width, a.y + a.height / 2], [b.x, b.y + b.height / 2]], '#adb5bd', 'none', 1));
  });
  cols.forEach((col, li) => {
    out.push(...col, h.textAt(li * GAP_X + 40, H + 90, layers[li].name, 15, '#495057'));
  });
  out.push(h.textAt(GAP_X / 2 + 40, -6, 'weights w', 14, MUTED), h.textAt(GAP_X * 1.5 + 40, -6, 'activation: ReLU', 14, MUTED), h.textAt(GAP_X * 2.5 + 40, -6, 'softmax', 14, MUTED));
  out.push(h.sticky(GAP_X * 3 + 140, 40, 'Forward pass: each neuron sums its weighted inputs, adds a bias and applies an activation. Training adjusts the weights by backpropagation.', STICKY.yellow, 260, 160));
  return out;
}

/* ---------- convolutional neural network ---------- */

export function cnn(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Convolutional neural network (CNN)', 'Filters slide over the image to find features; pooling shrinks them; dense layers classify.')];
  const input = h.shape('rectangle', 0, 60, 140, 140, 'Input image\n224 × 224 × 3', { bg: TINT.gray[1], stroke: TINT.gray[0], roundness: false, fontSize: 14 });
  out.push(input, ...h.icon(50, 140, 40, 'lucide:image', TINT.gray[0]));
  const stages: [string, number, number, number, Tint][] = [
    ['Conv + ReLU\n32 filters', 120, 120, 4, TINT.blue],
    ['Max pool', 80, 80, 4, TINT.teal],
    ['Conv + ReLU\n64 filters', 70, 70, 6, TINT.blue],
    ['Max pool', 46, 46, 6, TINT.teal],
  ];
  let x = 220;
  const fronts: XElement[] = [input];
  for (const [label, w, ht, depth, color] of stages) {
    const stack = featureStack(h, x, 130 - ht / 2, w, ht, depth, label, color);
    out.push(...stack.els);
    fronts.push(stack.front);
    x += w + depth * 10 + 70;
  }
  const flat = h.shape('rectangle', x, 30, 30, 200, '', { bg: TINT.purple[1], stroke: TINT.purple[0], roundness: false });
  const dense = h.shape('rectangle', x + 90, 60, 30, 140, '', { bg: TINT.purple[1], stroke: TINT.purple[0], roundness: false });
  const soft = block(h, x + 180, 95, 150, 70, 'Softmax\ncat 0.92', TINT.orange, 14);
  out.push(flat, dense, soft, h.textAt(x + 15, 262, 'Flatten', 14, '#495057'), h.textAt(x + 105, 230, 'Dense', 14, '#495057'));
  fronts.push(flat, dense, soft);
  fronts.slice(1).forEach((b, i) => out.push(flow(h, fronts[i], b)));
  out.push(h.text(0, 320, 'Feature extraction', 18, TINT.blue[0]), h.line([[0, 350], [x - 40, 350]], TINT.blue[0], 'none', 2), h.text(x, 320, 'Classification', 18, TINT.purple[0]), h.line([[x, 350], [x + 330, 350]], TINT.purple[0], 'none', 2));
  return out;
}

/* ---------- RNN and LSTM ---------- */

export function rnnLstm(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Recurrent network and LSTM cell', 'An RNN reuses one cell at every step, passing a hidden state along. An LSTM cell adds gates that decide what to keep.')];
  // unrolled RNN
  out.push(h.text(0, 0, 'Unrolled over time', 20));
  const cells = [['t − 1', 'ₜ₋₁'], ['t', 'ₜ'], ['t + 1', 'ₜ₊₁']].map(([step, sub], i) => {
    const x = 40 + i * 220;
    const cell = block(h, x, 140, 120, 80, 'RNN cell', TINT.blue);
    const xin = neuron(h, x + 60, 300, TINT.green, `x${sub}`, 26);
    const hout = neuron(h, x + 60, 70, TINT.orange, `h${sub}`, 26);
    out.push(cell, xin, hout, flow(h, xin, cell), flow(h, cell, hout), h.textAt(x + 60, 350, step, 14, MUTED));
    return cell;
  });
  cells.slice(1).forEach((c, i) => out.push(flow(h, cells[i], c, 'h')));
  // LSTM cell
  const X = 760;
  out.push(h.text(X, 0, 'Inside an LSTM cell', 20));
  const cellBox = h.shape('rectangle', X, 40, 560, 320, '', { bg: TINT.gray[1], stroke: TINT.gray[0], roundness: true });
  out.push(cellBox);
  // the cell state runs along the top
  out.push(h.line([[X - 40, 90], [X + 600, 90]], INK, 'arrow', 3), h.text(X - 40, 60, 'cₜ₋₁', 16), h.text(X + 570, 60, 'cₜ', 16));
  // the previous output and the new input feed every gate
  out.push(h.line([[X - 40, 320], [X + 420, 320]], INK, 'none', 2), h.text(X - 40, 330, 'hₜ₋₁, xₜ', 14));
  for (const gx of [X + 80, X + 200, X + 310, X + 420]) out.push(h.line([[gx, 320], [gx, 272]], INK, 'arrow', 1.5));
  const gate = (gx: number, label: string, color: Tint) => block(h, gx, 220, 80, 50, label, color, 16);
  const forget = gate(X + 40, 'σ forget', TINT.red);
  const inputG = gate(X + 160, 'σ input', TINT.green);
  const cand = gate(X + 270, 'tanh', TINT.purple);
  const outG = gate(X + 380, 'σ output', TINT.orange);
  const op = (cx: number, cy: number, sign: string) => h.shape('ellipse', cx - 18, cy - 18, 36, 36, sign, { bg: '#ffffff', stroke: INK, fontSize: 18 });
  const mulF = op(X + 80, 90, '×');
  const mulI = op(X + 260, 150, '×');
  const add = op(X + 260, 90, '+');
  const tanhC = h.shape('ellipse', X + 430, 120, 70, 36, 'tanh', { bg: TINT.purple[1], stroke: TINT.purple[0], fontSize: 14 });
  const mulO = op(X + 490, 245, '×');
  out.push(forget, inputG, cand, outG, mulF, mulI, add, tanhC, mulO);
  out.push(flow(h, forget, mulF), flow(h, inputG, mulI), flow(h, cand, mulI), flow(h, mulI, add), flow(h, outG, mulO), flow(h, tanhC, mulO));
  out.push(h.line([[X + 465, 90], [X + 465, 120]], INK, 'arrow', 1.5), h.line([[X + 508, 245], [X + 600, 245]], INK, 'arrow', 2), h.text(X + 570, 255, 'hₜ', 16));
  return out;
}

/* ---------- transformer ---------- */

export function transformer(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Transformer architecture', 'Encoder (left) and decoder (right), each a stack of N identical blocks. Read from the bottom up.')];
  const W = 240;
  const col = (x: number, rows: [string, Tint][], top: number) => {
    const els = rows.map(([text, color], i) => block(h, x, top + i * 64, W, 44, text, color, 14));
    return els;
  };
  // encoder, top to bottom so it reads upward
  const enc = col(40, [
    ['Add & norm', TINT.yellow],
    ['Feed forward', TINT.blue],
    ['Add & norm', TINT.yellow],
    ['Multi-head self-attention', TINT.orange],
  ], 120);
  const encFrame = h.shape('rectangle', 20, 100, W + 40, 4 * 64 + 20, '', { bg: 'transparent', stroke: TINT.gray[0], strokeStyle: 'dashed', roundness: true });
  const encIn = block(h, 40, 460, W, 50, 'Input embedding\n+ positional encoding', TINT.green, 14);
  const inputs = h.textAt(160, 560, 'Inputs (tokens)', 15, '#495057');
  // decoder
  const dec = col(420, [
    ['Add & norm', TINT.yellow],
    ['Feed forward', TINT.blue],
    ['Add & norm', TINT.yellow],
    ['Cross-attention', TINT.orange],
    ['Add & norm', TINT.yellow],
    ['Masked self-attention', TINT.orange],
  ], -8);
  const decFrame = h.shape('rectangle', 400, -28, W + 40, 6 * 64 + 20, '', { bg: 'transparent', stroke: TINT.gray[0], strokeStyle: 'dashed', roundness: true });
  const decIn = block(h, 420, 460, W, 50, 'Output embedding\n+ positional encoding', TINT.green, 14);
  const outputs = h.textAt(540, 560, 'Outputs so far (shifted right)', 15, '#495057');
  const linear = block(h, 420, -110, W, 40, 'Linear', TINT.purple, 14);
  const softmax = block(h, 420, -170, W, 40, 'Softmax → next-token probabilities', TINT.purple, 13);
  out.push(encFrame, decFrame, ...enc, encIn, inputs, ...dec, decIn, outputs, linear, softmax);
  out.push(h.text(-20, 100, 'N×', 20, TINT.gray[0]), h.text(690, -28, 'N×', 20, TINT.gray[0]));
  // the main path upward
  const up = (a: XElement, b: XElement) => flow(h, a, b, '', INK);
  out.push(up(encIn, enc[3]), up(enc[3], enc[2]), up(enc[2], enc[1]), up(enc[1], enc[0]));
  out.push(up(decIn, dec[5]), up(dec[5], dec[4]), up(dec[4], dec[3]), up(dec[3], dec[2]), up(dec[2], dec[1]), up(dec[1], dec[0]), up(dec[0], linear), up(linear, softmax));
  // the encoder's output is the keys and values of the decoder's cross-attention
  out.push({ ...h.line([[40 + W, 142], [340, 142], [340, 3 * 64 - 8 + 22], [420, 3 * 64 - 8 + 22]], TINT.orange[0], 'arrow', 2), text: 'K, V', fontSize: 13 });
  // residual connections skip each sub-layer
  const skip = (x: number, from: XElement, to: XElement) => dashed(h.line([[x, from.y + from.height / 2], [x - 26, from.y + from.height / 2], [x - 26, to.y + to.height / 2], [x, to.y + to.height / 2]], MUTED, 'arrow', 1.5));
  out.push(skip(40, enc[3], enc[2]), skip(40, enc[1], enc[0]), skip(420, dec[5], dec[4]), skip(420, dec[3], dec[2]), skip(420, dec[1], dec[0]));
  out.push(h.text(760, 120, 'Dashed: residual connections\nOrange: attention\nYellow: layer normalisation', 14, MUTED));
  return out;
}

/* ---------- attention ---------- */

export function attention(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Attention', 'Scaled dot-product attention (left) and multi-head attention (right): Attention(Q, K, V) = softmax(QKᵀ / √dₖ) V')];
  // scaled dot-product, bottom to top
  const q = block(h, 0, 520, 80, 44, 'Q', TINT.blue, 16);
  const k = block(h, 110, 520, 80, 44, 'K', TINT.green, 16);
  const v = block(h, 250, 520, 80, 44, 'V', TINT.purple, 16);
  const mm1 = block(h, 40, 420, 150, 44, 'MatMul  QKᵀ', TINT.gray, 14);
  const scale = block(h, 40, 330, 150, 44, 'Scale  ÷ √dₖ', TINT.yellow, 14);
  const mask = h.shape('rectangle', 40, 240, 150, 44, 'Mask (optional)', { bg: '#ffffff', stroke: TINT.gray[0], strokeStyle: 'dashed', fontSize: 14 });
  const soft = block(h, 40, 150, 150, 44, 'Softmax', TINT.orange, 14);
  const mm2 = block(h, 140, 60, 150, 44, 'MatMul  · V', TINT.gray, 14);
  const res = h.textAt(215, 10, 'Weighted values', 15, '#495057');
  out.push(q, k, v, mm1, scale, mask, soft, mm2, res);
  out.push(flow(h, q, mm1), flow(h, k, mm1), flow(h, mm1, scale), flow(h, scale, mask), flow(h, mask, soft), flow(h, soft, mm2, 'attention weights'), flow(h, v, mm2));
  // multi-head
  const X = 520;
  const lin = (x: number, label: string, color: Tint) => block(h, x, 470, 100, 40, `Linear ${label}`, color, 13);
  const lq = lin(X, 'Q', TINT.blue);
  const lk = lin(X + 130, 'K', TINT.green);
  const lv = lin(X + 260, 'V', TINT.purple);
  const heads = [0, 1, 2].map((i) => h.shape('rectangle', X + 40 + i * 12, 300 - i * 12, 300, 70, i === 2 ? 'Scaled dot-product attention\n× h heads' : '', { bg: TINT.orange[1], stroke: TINT.orange[0], fontSize: 14, roundness: true }));
  const concat = block(h, X + 80, 170, 260, 44, 'Concat', TINT.gray, 14);
  const outLin = block(h, X + 80, 80, 260, 44, 'Linear', TINT.purple, 14);
  out.push(lq, lk, lv, ...heads, concat, outLin);
  const top = heads[2];
  out.push(flow(h, lq, top), flow(h, lk, top), flow(h, lv, top), flow(h, top, concat), flow(h, concat, outLin));
  out.push(h.textAt(X + 210, 560, 'Q, K, V from the input', 14, MUTED));
  out.push(h.sticky(X + 420, 140, 'Each head looks at the sequence in its own learned way; their outputs are joined and mixed.', STICKY.yellow, 220, 140));
  return out;
}

/* ---------- mixture of experts ---------- */

export function moe(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Mixture of experts (MoE) layer', 'A router sends each token to a few experts only (here the top 2), so the model is large but each step stays cheap.')];
  const token = block(h, 0, 240, 150, 60, 'Token\nhidden state', TINT.green, 14);
  const router = h.shape('diamond', 210, 210, 170, 120, 'Router\n(gating)', { bg: TINT.yellow[1], stroke: TINT.yellow[0], fontSize: 15 });
  const scores = [0.62, 0.05, 0.31, 0.02];
  const experts = scores.map((s, i) => {
    const picked = s > 0.1;
    return h.shape('rectangle', 480, 40 + i * 120, 190, 70, `Expert ${i + 1}\nfeed forward`, { bg: picked ? TINT.blue[1] : '#ffffff', stroke: picked ? TINT.blue[0] : '#ced4da', fontSize: 14, opacity: picked ? 100 : 60 });
  });
  const sum = h.shape('ellipse', 770, 230, 90, 80, 'Σ', { bg: '#ffffff', stroke: INK, fontSize: 24 });
  const output = block(h, 920, 240, 150, 60, 'Output', TINT.orange, 15);
  out.push(token, router, ...experts, sum, output, flow(h, token, router), flow(h, sum, output));
  experts.forEach((e, i) => {
    const picked = scores[i] > 0.1;
    const toE = flow(h, router, e, `${scores[i]}`, picked ? TINT.blue[0] : '#ced4da');
    out.push(picked ? toE : dashed(toE));
    if (picked) out.push(flow(h, e, sum, '', TINT.blue[0]));
  });
  out.push(h.text(0, 560, 'Weighted sum of the chosen experts’ outputs, by the router’s scores. Unchosen experts (grey) do no work for this token.', 14, MUTED));
  return out;
}

/* ---------- reinforcement learning ---------- */

export function rlLoop(style: StyleDefaults): XElement[] {
  const h = mk(style);
  const out: XElement[] = [...title(h, 'Reinforcement learning loop', 'The agent acts, the environment answers with a new state and a reward, and the agent learns to get more reward over time.')];
  const agent = h.shape('rectangle', 300, 0, 300, 200, '', { bg: TINT.blue[1], stroke: TINT.blue[0], roundness: true });
  const name = h.textAt(450, 24, 'Agent', 20, TINT.blue[0]);
  const policy = block(h, 320, 60, 120, 56, 'Policy π(a | s)', TINT.purple, 13);
  const value = block(h, 460, 60, 120, 56, 'Value V(s)', TINT.teal, 13);
  const learn = block(h, 380, 136, 140, 44, 'Learn (update)', TINT.yellow, 13);
  const env = h.shape('rectangle', 300, 380, 300, 140, 'Environment', { bg: TINT.green[1], stroke: TINT.green[0], roundness: true, fontSize: 20 });
  out.push(agent, name, policy, value, learn, env, ...h.icon(430, 470, 36, 'lucide:globe', TINT.green[0]));
  // action down the right, state and reward up the left
  out.push({ ...h.line([[600, 100], [760, 100], [760, 450], [600, 450]], INK, 'arrow', 2.5), text: 'action aₜ', fontSize: 16 });
  out.push({ ...h.line([[300, 420], [160, 420], [160, 80], [300, 80]], INK, 'arrow', 2.5), text: 'state sₜ₊₁', fontSize: 16 });
  out.push(dashed({ ...h.line([[300, 490], [80, 490], [80, 160], [300, 160]], TINT.orange[0], 'arrow', 2.5), text: 'reward rₜ₊₁', fontSize: 16 }));
  out.push(flow(h, value, learn), flow(h, learn, policy));
  out.push(h.sticky(840, 60, 'Goal: a policy that maximises the expected sum of future rewards, discounted by γ.\nExplore new actions vs exploit what works.', STICKY.yellow, 260, 170));
  return out;
}

/* ---------- pipelines in the diagram language ---------- */

export const FINE_TUNING = `// Fine-tuning a language model
title Fine-tuning pipeline (SFT with LoRA)
direction right

group Data [color: gray] {
  Raw examples [icon: documents]
  Clean and deduplicate [icon: scissors]
  Instruction dataset [icon: database, shape: cylinder]
}
group Training [color: blue] {
  Base model [icon: llm]
  LoRA adapters [icon: layers]
  Trainer [icon: training]
}
group Release [color: green] {
  Evaluation [icon: evals]
  Model registry [icon: package]
  Serving [icon: inference]
}

Raw examples > Clean and deduplicate > Instruction dataset
Instruction dataset > Trainer: batches
Base model > Trainer: frozen weights
Trainer > LoRA adapters: learns small updates
LoRA adapters > Evaluation
Evaluation > Model registry: passes
Evaluation --> Instruction dataset: fix failures
Model registry > Serving: base + adapters
`;

export const RLHF = `// Reinforcement learning from human feedback (RLHF)
title RLHF: training a model on human preferences
direction right

group 1. Supervised fine-tuning [color: gray] {
  Pretrained model [icon: llm]
  Demonstrations [icon: documents]
  SFT model [icon: training]
}
group 2. Reward model [color: orange] {
  Sampled answers [icon: chat]
  Human rankings [icon: hitl]
  Reward model [icon: evaluator]
}
group 3. Policy optimisation [color: blue] {
  Policy [icon: llm]
  PPO update [icon: cog]
  Reference model [icon: llm]
}

Pretrained model > SFT model
Demonstrations > SFT model: imitate
SFT model > Sampled answers: several per prompt
Sampled answers > Human rankings > Reward model: learn preferences
SFT model > Policy: start from
Policy > Reward model: score
Reward model > PPO update: reward
Reference model --> PPO update: KL penalty
PPO update > Policy: improve
`;

export const EMBEDDINGS = `// Embeddings and vector search
title Semantic search with embeddings
direction right

group Indexing [color: gray] {
  Content [icon: documents]
  Embedding model [icon: embeddings]
  Vector index [icon: vector-db, shape: cylinder]
}
group Query [color: blue] {
  User query [icon: user]
  Query embedding [icon: embeddings]
  Nearest neighbours [icon: retriever]
}
Results [icon: search]

Content > Embedding model: text, images
Embedding model > Vector index: vectors + ids
User query > Query embedding
Query embedding > Nearest neighbours: vector
Nearest neighbours <> Vector index: cosine similarity (ANN)
Nearest neighbours > Results: top-k by meaning
`;

export const DIFFUSION = `// Diffusion model
title Diffusion: learn to remove noise, then generate from noise
direction right

group Forward process: add noise [color: gray] {
  Clean image x0 [icon: image]
  Noisy xt [icon: image]
  Pure noise xT [icon: sparkles]
}
group Reverse process: denoise [color: blue] {
  Denoiser U-Net [icon: layers]
  Less noisy xt-1 [icon: image]
  Generated image [icon: image]
}
Text prompt [icon: chat]
Text encoder [icon: embeddings]

Clean image x0 > Noisy xt: + noise
Noisy xt > Pure noise xT: + noise, T steps
Pure noise xT > Denoiser U-Net
Text prompt > Text encoder > Denoiser U-Net: condition
Denoiser U-Net > Less noisy xt-1: predict noise, subtract
Less noisy xt-1 --> Denoiser U-Net: repeat T times
Less noisy xt-1 > Generated image
`;

/** Elements of a template, for the parts panel: a dense layer of neurons. */
export function denseLayer(h: Kit, n: number, color: Tint = TINT.blue): XElement[] {
  return grouped(Array.from({ length: n }, (_, i) => neuron(h, 26, 26 + i * 70, color)));
}


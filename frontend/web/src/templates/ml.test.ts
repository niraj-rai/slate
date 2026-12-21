import { beforeAll, describe, expect, it } from 'vitest';
import { TEMPLATES } from './templates';
import { templateElements } from './insert';
import { loadIcons } from '../icons/registry';
import { DEFAULT_STYLE } from '../lib/constants';
import { boardDiagrams, explainDiagram } from '../help/explain';
import { GUIDE } from '../help/guide';
import { TEMPLATE_SETS } from '../parts/detect';
import type { XElement } from '../types';

beforeAll(() => loadIcons(), 60_000);

const ML = ['neural-network', 'cnn', 'rnn-lstm', 'transformer', 'attention', 'moe', 'diffusion', 'fine-tuning', 'embeddings', 'rl-loop', 'rlhf'];
const els = (id: string) => templateElements(TEMPLATES.find((x) => x.id === id)!, DEFAULT_STYLE);
const texts = (all: XElement[]) => all.map((e) => e.text);

describe('machine learning templates', () => {
  it('are in their own category, each with a guide and a part set', () => {
    for (const id of ML) {
      const tpl = TEMPLATES.find((x) => x.id === id);
      expect(tpl, id).toBeDefined();
      expect(tpl!.category, id).toBe('Machine learning');
      expect(GUIDE.some((g) => g.id === tpl!.guide), id).toBe(true);
      expect(TEMPLATE_SETS[id], id).toBeDefined();
    }
  });

  it('draw a fully connected network: every neuron joined to every neuron of the next layer', async () => {
    const all = await els('neural-network');
    const neurons = all.filter((e) => e.type === 'ellipse');
    expect(neurons).toHaveLength(3 + 4 + 4 + 2);
    const weights = all.filter((e) => e.type === 'arrow' && e.strokeColor === '#adb5bd');
    expect(weights).toHaveLength(3 * 4 + 4 * 4 + 4 * 2);
  });

  it('draw the transformer’s blocks, residuals and the encoder’s keys and values', async () => {
    const all = await els('transformer');
    expect(texts(all).filter((t) => t === 'Add & norm')).toHaveLength(5);
    expect(texts(all)).toEqual(expect.arrayContaining(['Multi-head self-attention', 'Masked self-attention', 'Cross-attention', 'K, V']));
    expect(all.filter((e) => e.type === 'arrow' && e.strokeStyle === 'dashed')).toHaveLength(5);
  });

  it('draw attention, the RL loop and a sparse mixture of experts', async () => {
    expect(texts(await els('attention'))).toEqual(expect.arrayContaining(['Scale ÷ √dₖ', 'Softmax', 'Concat']));
    const rl = await els('rl-loop');
    expect(texts(rl)).toEqual(expect.arrayContaining(['action aₜ', 'state sₜ₊₁', 'reward rₜ₊₁']));
    const moe = await els('moe');
    const experts = moe.filter((e) => e.text.startsWith('Expert'));
    expect(experts).toHaveLength(4);
    // the two chosen experts are blue, with solid arrows; the others grey, with dashed ones
    expect(experts.filter((e) => e.strokeColor === '#1971c2')).toHaveLength(2);
    expect(moe.filter((e) => e.type === 'arrow' && e.strokeStyle === 'dashed')).toHaveLength(2);
  });

  it('are named by Explain after their knowledge-center type', async () => {
    const want: Record<string, string> = { 'neural-network': 'Neural network diagram', cnn: 'Neural network diagram', transformer: 'Transformer diagram', attention: 'Transformer diagram', 'rl-loop': 'Reinforcement learning diagram' };
    for (const [id, name] of Object.entries(want)) {
      const [d] = boardDiagrams(await els(id), '');
      expect(explainDiagram(d).title, id).toBe(name);
    }
  });
});

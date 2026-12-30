import { describe, expect, it } from 'vitest';
import { TEMPLATES } from './templates';
import { generateFromCode } from '../dsl/generate';

const IDS = ['knowledge-graph', 'enterprise-knowledge-graph', 'graph-rag', 'itops-knowledge-graph', 'product-knowledge-graph', 'incident-knowledge-graph', 'aiops-agents', 'predictive-remediation'];
const tpl = (id: string) => TEMPLATES.find((x) => x.id === id)!;
const texts = async (id: string) => (await generateFromCode(tpl(id).code!)).elements.map((e) => e.text ?? '').join('\n');

describe('knowledge graph templates', () => {
  it('are diagram code in AI & agents', () => {
    for (const id of IDS) {
      expect(tpl(id), id).toBeDefined();
      expect(tpl(id).category, id).toBe('AI & agents');
      expect(tpl(id).code, id).toBeTruthy();
    }
  });

  it('GraphRAG shows its sources, ingest steps, retrieval strategies and evaluation pipeline', async () => {
    const all = await texts('graph-rag');
    for (const t of ['Docs and wikis', 'Tickets', 'CMDB', '1 Connect and sync', '4 Resolve entities', 'Local search', 'Global search', 'Text to Cypher', 'Golden Q&A set', 'LLM judge', 'Better than'])
      expect(all, t).toContain(t);
  });

  it('agentic AIOps graph has an evaluation pipeline that gates agent changes', async () => {
    const all = await texts('aiops-agents');
    for (const t of ['Replay set', 'Replay through the agents', 'root-cause accuracy', 'SRE review', 'Better than', 'Promote agents', 'autonomy limits']) expect(all, t).toContain(t);
  });

  it('IT operations graph links CIs and assets to incidents, changes, runbooks and on-call contacts', async () => {
    const all = await texts('itops-knowledge-graph');
    for (const t of ['Configuration item', 'Asset', 'Incident', 'Change', 'Problem', 'Runbook', 'Knowledge article', 'On-call']) expect(all, t).toContain(t);
  });
});

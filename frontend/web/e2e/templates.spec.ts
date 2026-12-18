import { test, expect, openMenu, menuRow } from './fixtures';

/** Opens the templates gallery from the main menu. */
async function openGallery(page: import('@playwright/test').Page) {
  await openMenu(page);
  await menuRow(page, 'Templates').click();
  await expect(page.locator('.modal.templates')).toBeVisible();
}

test.describe('templates gallery', () => {
  test('lists the diagram categories with their templates', async ({ app }) => {
    test.skip(app.viewportSize()!.width < 600, 'phones show the gallery without the category list');
    await openGallery(app);
    const cats = app.locator('.tpl-cats button');
    await expect(cats).toContainText(['All', 'AI & agents', 'Machine learning', 'AGI & AI safety', 'Data engineering', 'AI data engineering', 'Data science & ML', 'Software architecture', 'Flowcharts', 'UML & data', 'Process & business', 'Planning & strategy', 'Brainstorming', 'Agile', 'Wireframes & mockups', 'Presentations']);

    await cats.filter({ hasText: 'Flowcharts' }).click();
    const names = app.locator('.tpl-card .tpl-info strong');
    await expect(names.filter({ hasText: 'Swimlane diagram' })).toBeVisible();
    await expect(names.filter({ hasText: 'Cross-functional flowchart' })).toBeVisible();
    await expect(names.filter({ hasText: 'BPMN process' })).toBeVisible();

    await cats.filter({ hasText: 'Process & business' }).click();
    await expect(names.filter({ hasText: 'Fishbone diagram' })).toBeVisible();
    await expect(names.filter({ hasText: 'RACI matrix' })).toBeVisible();
    // UML now has its own category
    await expect(names.filter({ hasText: 'Sequence diagram' })).toHaveCount(0);

    await cats.filter({ hasText: 'Wireframes & mockups' }).click();
    await expect(names.filter({ hasText: 'iPhone app screen' })).toBeVisible();
    await expect(names.filter({ hasText: 'Android tablet' })).toBeVisible();
    await expect(names.filter({ hasText: 'Web page in a browser' })).toBeVisible();
  });

  test('finds templates by their other names and inserts them', async ({ app }) => {
    test.setTimeout(60_000);
    await openGallery(app);
    await app.locator('.tpl-search input').fill('ishikawa');
    const cards = app.locator('.tpl-card');
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText('Fishbone diagram');
    await cards.first().locator('.tpl-actions .primary').click();
    await expect(app.locator('.modal.templates')).toHaveCount(0);
    // the icon sets load first
    await expect(app.locator('.scene [data-id]').first()).toBeAttached({ timeout: 45_000 });
    expect(await app.locator('.scene [data-id]').count()).toBeGreaterThan(20);
  });

  test('a swimlane template opens on a new board with its code', async ({ app }) => {
    test.setTimeout(60_000);
    await openGallery(app);
    await app.locator('.tpl-search input').fill('swimlane');
    // on phones the first card's tooltip can sit over the button
    await app.locator('.tpl-card', { hasText: 'Swimlane diagram' }).getByRole('button', { name: 'New board' }).dispatchEvent('click');
    // phones hide the board title
    if (app.viewportSize()!.width >= 600) await expect(app.locator('.board-title input')).toHaveValue('Swimlane diagram');
    await expect(app.locator('.scene [data-id]').first()).toBeAttached({ timeout: 45_000 });
    await expect(app.locator('.scene text', { hasText: 'Warehouse' }).first()).toBeAttached();
  });
});

test.describe('shape library', () => {
  /** Opens the library panel on its Shapes tab. */
  async function openShapes(page: import('@playwright/test').Page) {
    // narrow screens keep the library button in the toolbar's overflow menu
    const button = page.locator('[data-tour="library"]');
    if (await button.isVisible()) await button.click();
    else {
      await page.locator('.toolbar-more > button').click();
      await page.locator('.toolbar-more-menu .menu-item', { hasText: 'Icons & library' }).click();
    }
    await page.locator('.library-panel .tabs button', { hasText: 'Shapes' }).click();
    await expect(page.locator('.library-panel .shapes-tab')).toBeVisible();
  }

  test('lists device frames and UI widgets, and searches every diagram type’s parts', async ({ app }) => {
    test.setTimeout(60_000);
    await openShapes(app);
    const panel = app.locator('.library-panel');
    await panel.locator('.parts-type select').selectOption('mobile');
    await expect(panel.locator('[data-shape="ipad-landscape"]')).toBeVisible({ timeout: 45_000 });
    await expect(panel.locator('[data-shape="nav-ios"]')).toBeVisible();

    await panel.locator('.search input').fill('keyboard');
    await expect(panel.locator('.lib-item')).toHaveCount(1);
    await expect(panel.locator('.lib-item')).toContainText('Keyboard');
    await expect(panel.locator('h4', { hasText: 'Phone & tablet mockup' })).toBeVisible();
    await panel.locator('.search input').fill('nothing like this');
    await expect(panel.locator('.hint', { hasText: 'No parts match “nothing like this”' })).toBeVisible();
  });

  test('clicking a shape adds it to the board as one group', async ({ app }) => {
    test.setTimeout(60_000);
    test.skip(app.viewportSize()!.width < 600, 'on phones the panel covers the board');
    await openShapes(app);
    const panel = app.locator('.library-panel');
    await panel.locator('.search input').fill('iphone landscape');
    await panel.locator('[data-shape="iphone-landscape"]').click({ timeout: 45_000 });
    await expect(app.locator('.scene [data-id]').first()).toBeAttached();
    expect(await app.locator('.scene [data-id]').count()).toBeGreaterThan(5);
    // grouped: the parts arrive selected and share one group
    const groups = await app.evaluate(async (path) => {
      type Store = { useStore: { getState(): { elements: { id: string; groupIds: string[] }[]; selectedIds: string[] } } };
      const { useStore } = (await import(/* @vite-ignore */ path)) as Store;
      const s = useStore.getState();
      return new Set(s.elements.filter((e) => s.selectedIds.includes(e.id)).map((e) => e.groupIds.at(-1))).size;
    }, '/src/store/store.ts');
    expect(groups).toBe(1);
  });
});

test.describe('UML templates', () => {
  // the name each card shows, and a text the board shows once it's drawn
  const UML: [string, string][] = [
    ['UML activity diagram', 'Pack items'],
    ['UML use case diagram', 'Place order'],
    ['UML component diagram', 'Orders API'],
    ['UML deployment diagram', 'orders-service.jar'],
    ['UML object diagram', 'order42 : Order'],
    ['UML package diagram', 'infrastructure'],
    ['UML timing diagram', 'red()'],
    ['UML communication diagram', '1.3: charge(total)'],
    ['UML interaction overview', 'Reset password'],
    ['UML composite structure', 'g : Gearbox'],
    ['UML profile diagram', 'Microservice'],
  ];

  test('each UML template inserts and draws', async ({ app }) => {
    test.setTimeout(240_000);
    for (const [name, text] of UML) {
      await openGallery(app);
      await app.locator('.tpl-search input').fill(name);
      const card = app.locator('.tpl-card').filter({ has: app.locator('.tpl-info strong', { hasText: name }) }).first();
      await card.locator('.tpl-actions .primary').click();
      await expect(app.locator('.modal.templates')).toHaveCount(0);
      await expect.poll(() => app.locator('.canvas-container').innerText(), { timeout: 45_000, message: name }).toContain(text);
    }
  });
});

test.describe('machine learning templates', () => {
  const ML: [string, string][] = [
    ['Neural network (MLP)', 'Hidden layer 1'],
    ['Convolutional neural network', 'Classification'],
    ['RNN and LSTM cell', 'Inside an LSTM cell'],
    ['Transformer architecture', 'Cross-attention'],
    ['Attention mechanism', 'Concat'],
    ['Mixture of experts', 'Output'],
    ['Diffusion model', 'Denoiser U-Net'],
    ['Fine-tuning pipeline', 'LoRA adapters'],
    ['Embeddings and vector search', 'Vector index'],
    ['Reinforcement learning loop', 'Environment'],
    ['RLHF pipeline', 'Reward model'],
  ];

  test('each machine learning template inserts and draws', async ({ app }) => {
    test.setTimeout(240_000);
    for (const [name, text] of ML) {
      await openGallery(app);
      await app.locator('.tpl-search input').fill(name);
      await app.locator('.tpl-card').filter({ has: app.locator('.tpl-info strong', { hasText: name }) }).first().locator('.tpl-actions .primary').click();
      await expect(app.locator('.modal.templates')).toHaveCount(0);
      await expect.poll(() => app.locator('.canvas-container').innerText(), { timeout: 45_000, message: name }).toContain(text);
    }
  });
});

test.describe('agentic AI and evolutionary templates', () => {
  const ITEMS: [string, string][] = [
    ['AI agent loop', 'Observe'],
    ['Planner and executor', 'Goal met?'],
    ['Agent memory', 'Procedural memory'],
    ['Router and agent handoff', 'Billing agent'],
    ['Human-in-the-loop approval', 'Approved?'],
    ['Self-critique loop', 'Evaluator'],
    ['Guardrails', 'Grounding check'],
    ['Genetic algorithm', 'Crossover'],
    ['Neuroevolution (NEAT)', 'Add a node'],
    ['Neuro-symbolic AI', 'Symbolic reasoner'],
  ];

  test('each agentic and evolutionary template inserts and draws', async ({ app }) => {
    test.setTimeout(240_000);
    for (const [name, text] of ITEMS) {
      await openGallery(app);
      await app.locator('.tpl-search input').fill(name);
      await app.locator('.tpl-card').filter({ has: app.locator('.tpl-info strong', { hasText: name }) }).first().locator('.tpl-actions .primary').click();
      await expect(app.locator('.modal.templates')).toHaveCount(0);
      await expect.poll(() => app.locator('.canvas-container').innerText(), { timeout: 45_000, message: name }).toContain(text);
    }
  });
});

test.describe('AGI and AI safety templates', () => {
  const ITEMS: [string, string][] = [
    ['Cognitive architecture (AGI)', 'World model'],
    ['Recursive self-improvement', 'Does AI research'],
    ['AI capability levels', 'Narrow AI'],
    ['Takeoff scenarios', 'human level'],
    ['AI alignment overview', 'Inner alignment'],
    ['Scalable oversight: AI debate', 'Human judge'],
    ['Constitutional AI feedback', 'Principles'],
    ['Defence in depth', 'Runtime'],
    ['Interpretability: features and circuits', 'Features'],
    ['AI risk management cycle', 'Risk matrix'],
  ];

  test('each AGI and AI safety template inserts and draws', async ({ app }) => {
    test.setTimeout(240_000);
    for (const [name, text] of ITEMS) {
      await openGallery(app);
      await app.locator('.tpl-search input').fill(name);
      await app.locator('.tpl-card').filter({ has: app.locator('.tpl-info strong', { hasText: name }) }).first().locator('.tpl-actions .primary').click();
      await expect(app.locator('.modal.templates')).toHaveCount(0);
      await expect.poll(() => app.locator('.canvas-container').innerText(), { timeout: 45_000, message: name }).toContain(text);
    }
  });
});

test.describe('software architecture and data templates', () => {
  const ITEMS: [string, string][] = [
    ['C4 system context', 'Online bookshop'],
    ['C4 containers', 'Order worker'],
    ['C4 components', 'Payment adapter'],
    ['Kubernetes deployment', 'Deployment: web'],
    ['Zero-trust architecture', 'Policy decision point'],
    ['Threat model (STRIDE)', 'STRIDE'],
    ['Data pipeline (lakehouse)', 'Lakehouse'],
    ['Data flow diagram', 'Take payment'],
    ['Star schema', 'fact_sales'],
    ['ER diagram (Chen notation)', 'Enrols in'],
  ];

  test('each architecture and data template inserts and draws', async ({ app }) => {
    test.setTimeout(240_000);
    for (const [name, text] of ITEMS) {
      await openGallery(app);
      await app.locator('.tpl-search input').fill(name);
      await app.locator('.tpl-card').filter({ has: app.locator('.tpl-info strong', { hasText: name }) }).first().locator('.tpl-actions .primary').click();
      await expect(app.locator('.modal.templates')).toHaveCount(0);
      await expect.poll(() => app.locator('.canvas-container').innerText(), { timeout: 45_000, message: name }).toContain(text);
    }
  });
});

test.describe('business, planning and process templates', () => {
  const ITEMS: [string, string][] = [
    ['Gantt chart', 'Wireframes'],
    ['PERT chart', 'Critical path'],
    ['OKR tree', 'Key results'],
    ['Impact / effort matrix', 'Quick wins'],
    ['BCG growth-share matrix', 'Cash cows'],
    ['PESTLE analysis', 'Environmental'],
    ['Five forces', 'Competitive rivalry'],
    ['Decision matrix', 'Weighted total'],
    ['Business model canvas', 'Value propositions'],
    ['Flywheel', 'Attract'],
    ['Service blueprint', 'line of visibility'],
    ['Fault tree', 'not analysed further'],
    ['Causal loop diagram', 'Balancing'],
    ['Empathy map', 'Thinks'],
    ['Affinity diagram', 'Not sorted yet'],
    ['User story map', 'Release 1 (MVP)'],
    ['Sitemap', 'Careers'],
    ['Concept map', 'Photosynthesis'],
  ];

  test('each business, planning and process template inserts and draws', async ({ app }) => {
    test.setTimeout(360_000);
    for (const [name, text] of ITEMS) {
      await openGallery(app);
      await app.locator('.tpl-search input').fill(name);
      await app.locator('.tpl-card').filter({ has: app.locator('.tpl-info strong', { hasText: name }) }).first().locator('.tpl-actions .primary').click();
      await expect(app.locator('.modal.templates')).toHaveCount(0);
      await expect.poll(() => app.locator('.canvas-container').innerText(), { timeout: 45_000, message: name }).toContain(text);
    }
  });
});

test.describe('data engineering, AI data and data science templates', () => {
  // the name each card shows, and a text the board shows once it's drawn
  const GROUPS: [string, [string, string][]][] = [
    [
      'Data engineering',
      [
        ['Batch ETL / ELT pipeline', 'Raw landing zone'],
        ['Streaming pipeline', 'Dead-letter queue'],
        ['Lambda architecture', 'Speed layer'],
        ['Kappa architecture', 'Immutable log'],
        ['Medallion lakehouse', 'Silver tables'],
        ['Modern data stack', 'Semantic layer'],
        ['Change data capture (CDC)', 'Write-ahead log'],
        ['Data mesh', 'Federated governance'],
        ['Orchestration DAG', 'Quality gate'],
        ['Data quality and observability', 'Circuit breaker'],
        ['Reverse ETL', 'Sync engine'],
        ['Data catalog and lineage', 'fct_revenue'],
        ['Snowflake schema', 'dim_subcategory'],
      ],
    ],
    [
      'AI data engineering',
      [
        ['RAG ingestion and indexing', 'Keyword index'],
        ['Embedding pipeline and vector database', 'Live alias'],
        ['Feature store (offline and online)', 'Point-in-time join'],
        ['LLM fine-tuning data pipeline', 'Decontaminate vs evals'],
        ['Labeling and annotation loop', 'Uncertainty sampling'],
        ['Synthetic data generation', 'Tabular synthesiser'],
        ['LLM evaluation pipeline', 'Red-team prompts'],
        ['Agent memory and data flow', 'Episodic memory'],
        ['Guardrails and PII redaction', 'Token vault'],
      ],
    ],
    [
      'Data science & ML',
      [
        ['CRISP-DM', 'Business understanding'],
        ['Machine learning lifecycle', 'Clean and label'],
        ['Feature engineering pipeline', 'Fitted pipeline'],
        ['Training, validation and test split', 'Mean score'],
        ['Experiment tracking', 'Tracking server'],
        ['Model registry, deployment and monitoring', 'Canary 5%'],
        ['A/B testing', 'Random assignment'],
        ['Drift detection and retraining', 'Champion vs challenger'],
        ['Batch vs real-time inference', 'Predictions table'],
        ['From notebook to production', 'Notebook prototype'],
      ],
    ],
  ];

  test('the new categories list their templates', async ({ app }) => {
    test.skip(app.viewportSize()!.width < 600, 'phones show the gallery without the category list');
    await openGallery(app);
    const cats = app.locator('.tpl-cats button');
    const names = app.locator('.tpl-card .tpl-info strong');
    for (const [cat, items] of GROUPS) {
      await cats.filter({ hasText: new RegExp(`^${cat}\\s*\\d*$`) }).click();
      for (const [name] of items) await expect(names.filter({ hasText: name }).first(), name).toBeAttached();
    }
  });

  for (const [cat, items] of GROUPS) {
    test(`each ${cat} template inserts and draws`, async ({ app }) => {
      test.setTimeout(60_000 * items.length);
      for (const [name, text] of items) {
        await openGallery(app);
        await app.locator('.tpl-search input').fill(name);
        await app.locator('.tpl-card').filter({ has: app.locator('.tpl-info strong', { hasText: name }) }).first().locator('.tpl-actions .primary').click();
        await expect(app.locator('.modal.templates')).toHaveCount(0);
        await expect.poll(() => app.locator('.canvas-container').innerText(), { timeout: 45_000, message: name }).toContain(text);
      }
    });
  }
});

/**
 * How to draw a good diagram in the language: the icons there are, and the rules of thumb. Copilot
 * in the browser (copilot/browser/turn.ts) and on the server (served by the diagram engine with the
 * reference, GET /v1/reference) read the same words.
 */
export const DIAGRAM_ICONS = `- AI & agents: llm, agent, assistant, chat, tool, memory, vector-db, embeddings, prompt, guardrails, rag, retriever, reranker, orchestrator, planner, router, evals, observability, hitl, knowledge-base, documents, mcp, gpu, inference, training, sandbox, code-interpreter, web-search, scheduler
- AI vendors: claude, anthropic, openai, gemini, mistral, llama, huggingface, langchain, pinecone, weaviate, qdrant
- General: user, users, server, database, cloud, globe, lock, shield, mail, bell, smartphone, monitor, app-window, cog, webhook, api, cache, queue, storage, cdn, search, chart-bar, file-text, package, credit-card, shopping-cart, truck, git-branch, folder-open
- Tech: docker, kubernetes, postgresql, mysql, redis, mongodb, kafka, rabbitmq, nginx, react, nodejs, python, go, graphql, terraform, github, gitlab, stripe, slack, grafana, prometheus, elasticsearch, cloudflare, vercel, supabase, firebase
- Cloud: aws-<service> (aws-lambda, aws-s3, aws-dynamodb, aws-sqs, aws-eks, aws-bedrock is not available — use claude or llm), azure-<service> (azure-functions, azure-aks, azure-sql, azure-openai, azure-cosmos), gcp-<service> (gcp-run, gcp-bigquery, gcp-pubsub, gcp-gke, gcp-vertex)`;

export const DIAGRAM_RULES = `- Prefer a flowchart/architecture diagram unless the request is clearly about message order over time (use sequence) or data tables (use erd).
- Use groups for tiers, boundaries and clouds; give important nodes an icon; keep labels short (1–4 words); put protocols or data on edge labels.
- Use direction right for pipelines and request flows, direction down for hierarchies.
- For a loop, write the arrow that goes back as \`A < B\` (B points back to A), so the layout keeps the loop compact instead of stretching it into one long row.
- A \`subtitle\` line says what the diagram shows in one sentence; \`label: "Name\\nwhat it does"\` puts a short description under a node's name; a \`[shape: sticky]\` node holds a note.
- Keep it readable: usually 6–20 nodes. Do not invent icon names outside the lists above; leave the icon off if nothing fits.
- When you are given existing diagram code to change, return the full updated code, keeping node names stable where possible.`;

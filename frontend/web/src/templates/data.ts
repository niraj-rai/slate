/*
 * Data engineering, AI data engineering and data science templates. Each is diagram code, so it
 * lays itself out, follows the board's look and stays editable as code. Brand and cloud icons
 * (Kafka, Spark, dbt, Snowflake, BigQuery, SageMaker…) mark the usual tool for each step; swap
 * them for your own stack. Templates with `enter`/`order` build up one click at a time when
 * presented, and each group is a slide.
 */

/* ---------- data engineering ---------- */

export const BATCH_ETL = `// Batch ETL / ELT: extract on a schedule, land raw, transform inside the warehouse.
// ELT loads first and transforms with SQL in the warehouse; classic ETL transforms before loading.
title Batch ETL / ELT pipeline
direction right

group Sources [color: gray] {
  App database [icon: postgresql, shape: cylinder]
  SaaS APIs [icon: salesforce]
  File drops [icon: file-spreadsheet]
}
group Extract and load [color: blue] {
  Scheduler [icon: apacheairflow]
  Extract jobs [icon: aws-glue]
  Raw landing zone [icon: aws-s3]
}
group Transform [color: purple] {
  Staging tables [icon: sheet]
  SQL models [icon: dbt]
  Data tests [icon: list-checks]
}
group Serve [color: green] {
  Warehouse marts [icon: logos:snowflake-icon, shape: cylinder]
  BI dashboards [icon: tableau]
}
Alerts [icon: bell, color: red]

App database, SaaS APIs, File drops > Extract jobs
Scheduler > Extract jobs: nightly
Extract jobs > Raw landing zone: Parquet, partitioned by date
Raw landing zone > Staging tables: load as-is (ELT)
Staging tables > SQL models: clean, join, conform
SQL models > Data tests
Data tests > Warehouse marts: pass
Data tests --> Alerts: fail [color: red]
Warehouse marts > BI dashboards
`;

export const STREAMING = `// Streaming pipeline: events flow through a durable log into stream processors and on to sinks.
// Kafka here; Kinesis, Event Hubs or Pub/Sub play the same part. Press play to watch events move.
title Streaming pipeline
direction right

group Producers [color: gray] {
  Mobile apps [icon: smartphone]
  Web clickstream [icon: mouse-pointer-click]
  IoT sensors [icon: radio]
  Service events [icon: server]
}
group Event backbone [color: orange] {
  Kafka topics [icon: apachekafka, color: orange, animate: glow, speed: slow]
  Schema registry [icon: file-json]
}
group Stream processing [color: blue] {
  Flink jobs [icon: apacheflink]
  Windowed aggregates [icon: timer]
  Dead-letter queue [icon: inbox, color: red]
}
group Sinks [color: green] {
  Lakehouse tables [icon: delta, color: teal, shape: cylinder]
  Real-time store [icon: clickhouse, color: orange, shape: cylinder]
  Search index [icon: elasticsearch]
  Alerting [icon: bell]
}
Live dashboard [icon: layout-dashboard]

Mobile apps, Web clickstream, IoT sensors, Service events > Kafka topics: events [animate: dots]
Kafka topics <> Schema registry: validate schema
Kafka topics > Flink jobs: consume [animate: dots, speed: fast]
Flink jobs > Windowed aggregates: 1-minute windows [animate: flow]
Flink jobs --> Dead-letter queue: bad records [color: red]
Flink jobs > Lakehouse tables: exactly-once [animate: flow]
Flink jobs > Search index
Windowed aggregates > Real-time store: [animate: flow]
Windowed aggregates > Alerting: thresholds
Real-time store > Live dashboard: sub-second queries [animate: dots]
`;

export const LAMBDA_ARCH = `// Lambda architecture: a batch layer for accurate views, a speed layer for fresh ones,
// and a serving layer that merges both at query time.
title Lambda architecture
direction right

Event stream [icon: apachekafka, color: orange]
group Batch layer [color: blue] {
  Master dataset [icon: aws-s3, shape: cylinder]
  Batch recompute [icon: apachespark]
  Batch views [icon: layers, shape: cylinder]
}
group Speed layer [color: orange] {
  Stream processor [icon: apacheflink]
  Real-time views [icon: zap, shape: cylinder]
}
group Serving layer [color: green] {
  Query merge [icon: combine]
}
Analysts and apps [icon: users]

Event stream > Master dataset: append immutable events
Event stream > Stream processor: the same events
Master dataset > Batch recompute: every few hours
Batch recompute > Batch views: complete, hours old
Stream processor > Real-time views: approximate, seconds old
Batch views, Real-time views > Query merge
Query merge > Analysts and apps: batch + recent
Batch recompute --> Real-time views: expire what batch covers
`;

export const KAPPA_ARCH = `// Kappa architecture: one streaming path. To change logic, replay the log into a new job
// and switch readers over when it has caught up; there is no separate batch layer.
title Kappa architecture
direction right

Producers [icon: server]
Immutable log [icon: apachekafka, color: orange, animate: glow, speed: slow]
group Stream processing [color: blue] {
  Job v1 [icon: apacheflink]
  Job v2 [icon: apacheflink, color: purple]
}
group Serving [color: green] {
  Table v1 [icon: table, shape: cylinder]
  Table v2 [icon: table, shape: cylinder]
}
Apps and BI [icon: layout-dashboard]

Producers > Immutable log: events, long retention [animate: dots]
Immutable log > Job v1: live [animate: dots]
Immutable log --> Job v2: replay from the start
Job v1 > Table v1
Job v2 > Table v2: rebuilt view
Table v1 > Apps and BI: today
Table v2 --> Apps and BI: switch when caught up
`;

export const MEDALLION = `// Medallion lakehouse: bronze keeps data as landed, silver cleans and conforms it,
// gold shapes it for the business. Present it to build the layers one at a time.
title Medallion lakehouse (bronze, silver, gold)
direction right

group Ingest [color: gray] {
  Batch files [icon: files, enter: fade, order: 1]
  CDC streams [icon: git-compare, enter: fade, order: 1]
  Event streams [icon: apachekafka, color: orange, enter: fade, order: 1]
}
group Bronze (raw, as landed) [color: orange] {
  Auto-ingest [icon: databricks, enter: slide, order: 2]
  Bronze tables [icon: delta, color: teal, shape: cylinder, enter: slide, order: 2]
}
group Silver (cleaned, conformed) [color: gray] {
  Validate and dedupe [icon: filter, enter: slide, order: 3]
  Silver tables [icon: delta, color: teal, shape: cylinder, enter: slide, order: 3]
}
group Gold (business-level) [color: yellow] {
  Aggregates [icon: chart-bar, enter: slide, order: 4]
  Gold marts [icon: delta, color: teal, shape: cylinder, enter: slide, order: 4]
}
group Consumers [color: green] {
  BI [icon: powerbi, enter: fade, order: 5]
  ML features [icon: brain-circuit, enter: fade, order: 5]
  Data apps [icon: app-window, enter: fade, order: 5]
}
Catalog and governance [icon: shield-check, color: purple]

Batch files, CDC streams, Event streams > Auto-ingest
Auto-ingest > Bronze tables: append, keep history
Bronze tables > Validate and dedupe: types, rules, quarantine
Validate and dedupe > Silver tables: merge (upsert)
Silver tables > Aggregates: join, aggregate
Aggregates > Gold marts
Gold marts > BI, ML features, Data apps
Catalog and governance -- Bronze tables, Silver tables, Gold marts: access, lineage
`;

export const MODERN_DATA_STACK = `// Modern data stack: managed connectors load raw data into a cloud warehouse,
// dbt transforms it in SQL, and BI, notebooks and reverse ETL use the results.
title Modern data stack
direction right

group Sources [color: gray] {
  Product database [icon: postgresql, shape: cylinder]
  Billing [icon: stripe]
  CRM [icon: hubspot]
  Event tracking [icon: segment]
}
EL connectors [icon: airbyte, color: blue]
Cloud warehouse [icon: logos:snowflake-icon, shape: cylinder, color: blue]
group Transformation (dbt) [color: orange] {
  Staging models [icon: dbt]
  Intermediate models [icon: dbt]
  Mart models [icon: dbt]
  Tests and docs [icon: list-checks]
}
Semantic layer [icon: layers, color: purple]
group Consumption [color: green] {
  BI dashboards [icon: looker]
  Notebooks [icon: jupyter]
  Reverse ETL [icon: refresh-cw]
}
Orchestrator [icon: apacheairflow]
Data observability [icon: activity]

Product database, Billing, CRM, Event tracking > EL connectors
EL connectors > Cloud warehouse: raw schemas
Cloud warehouse > Staging models: rename, cast
Staging models > Intermediate models > Mart models
Tests and docs -- Staging models, Mart models
Mart models > Semantic layer: metrics
Semantic layer > BI dashboards, Notebooks
Mart models > Reverse ETL: to business tools
Orchestrator --> Staging models, EL connectors: schedule
Data observability --> Cloud warehouse: freshness, volume
`;

export const CDC = `// Change data capture: read the database's own change log and replay every insert,
// update and delete elsewhere, in order, without querying the source tables.
title Change data capture (CDC) replication
direction right

App [icon: app-window]
group Source database [color: blue] {
  Orders DB [icon: postgresql, shape: cylinder]
  Write-ahead log [icon: scroll-text]
}
group Capture [color: orange] {
  CDC connector [icon: plug]
  Change topics [icon: apachekafka, color: orange]
  Schema registry [icon: file-json]
}
group Apply [color: purple] {
  Initial snapshot [icon: database-backup]
  Merge job [icon: git-merge]
}
group Targets [color: green] {
  Warehouse replica [icon: googlebigquery, shape: cylinder]
  Search index [icon: elasticsearch]
  Cache [icon: redis]
}

App > Orders DB: insert, update, delete
Orders DB > Write-ahead log: commits
Write-ahead log > CDC connector: tail the log
CDC connector > Change topics: before, after, op, position [animate: dots]
Change topics <> Schema registry
Orders DB --> Initial snapshot: once, at start
Initial snapshot > Warehouse replica: backfill
Change topics > Merge job: in order per key
Merge job > Warehouse replica: upsert, soft delete
Change topics > Search index, Cache: keep in sync
`;

export const DATA_MESH = `// Data mesh: each business domain owns its data as a product, built on a shared
// self-serve platform and held together by federated governance.
title Data mesh
direction right

group Orders domain [color: blue] {
  Orders team [icon: users]
  Orders data product [icon: package]
}
group Payments domain [color: green] {
  Payments team [icon: users]
  Payments data product [icon: package]
}
group Marketing domain [color: orange] {
  Marketing team [icon: users]
  Marketing data product [icon: package]
}
group Self-serve data platform [color: purple] {
  Pipeline blueprints [icon: workflow]
  Storage and compute [icon: cloud]
  Data product catalog [icon: book-open]
  Access policies [icon: lock]
}
group Federated governance [color: gray] {
  Global standards [icon: scale]
  Data contracts [icon: file-check]
}
Analysts and data scientists [icon: chart-bar]

Orders team > Orders data product: owns
Payments team > Payments data product: owns
Marketing team > Marketing data product: owns
Orders data product --> Marketing team: consumed by
Orders data product, Payments data product, Marketing data product > Data product catalog
Pipeline blueprints > Storage and compute: provision
Global standards > Data contracts
Data contracts --> Data product catalog: checked on publish
Access policies -- Data product catalog
Analysts and data scientists < Data product catalog: discover, request access
`;

export const ORCHESTRATION_DAG = `// Orchestration DAG: tasks run when their upstream tasks succeed. The same shape in
// Airflow (tasks and operators), Dagster (assets) or Prefect (flows).
title Orchestration DAG (daily_sales)
direction right

Daily schedule [icon: apacheairflow, shape: ellipse]
Wait for files [icon: hourglass]
group Extract in parallel [color: blue] {
  extract_orders [icon: download]
  extract_customers [icon: download]
  extract_products [icon: download]
}
group Transform [color: purple] {
  dbt staging [icon: dbt]
  dbt marts [icon: dbt]
}
Quality gate [shape: diamond, color: yellow]
Publish dashboards [icon: layout-dashboard, color: green]
Retry and page on-call [icon: siren, color: red]
Backfill [icon: history]

Daily schedule > Wait for files: 06:00 UTC
Wait for files > extract_orders, extract_customers, extract_products: sensor met
extract_orders, extract_customers, extract_products > dbt staging
dbt staging > dbt marts > Quality gate
Quality gate > Publish dashboards: pass
Quality gate > Retry and page on-call: fail [color: red]
extract_orders <-- Retry and page on-call: retry 3 times
Backfill --> Daily schedule: re-run past dates
`;

export const DATA_OBSERVABILITY = `// Data quality and observability: tests stop bad data in the pipeline; monitors watch
// freshness, volume, schema and distributions; lineage shows what an incident touches.
title Data quality and observability
direction right

group Pipeline [color: gray] {
  Ingest [icon: download]
  Transform [icon: dbt]
  Warehouse [icon: database, shape: cylinder]
  Dashboards [icon: layout-dashboard]
}
group Tests in the pipeline [color: blue] {
  Data contracts [icon: file-check]
  Expectation tests [icon: list-checks]
  Circuit breaker [icon: octagon-x, color: red]
}
group Monitors [color: purple] {
  Freshness [icon: clock]
  Volume [icon: chart-bar]
  Schema changes [icon: file-json]
  Distributions [icon: chart-line]
}
group Response [color: orange] {
  Anomaly alert [icon: bell]
  Lineage impact [icon: waypoints]
  Incident triage [icon: siren]
}

Ingest > Transform > Warehouse > Dashboards
Data contracts -- Ingest: schema and SLAs
Expectation tests -- Transform: nulls, ranges, uniqueness
Expectation tests > Circuit breaker: fail
Circuit breaker --> Dashboards: hold, flag as stale [color: red]
Warehouse --> Freshness, Volume, Schema changes, Distributions: metadata
Freshness, Volume, Schema changes, Distributions > Anomaly alert
Anomaly alert > Lineage impact: what is downstream
Lineage impact > Incident triage: owners, blast radius
`;

export const REVERSE_ETL = `// Reverse ETL: sync modelled data from the warehouse back into the tools teams work in,
// so sales, support and marketing act on the same numbers as the dashboards.
title Reverse ETL
direction right

Cloud warehouse [icon: logos:snowflake-icon, shape: cylinder, color: blue]
group Models [color: purple] {
  Customer 360 [icon: users]
  Lead score [icon: gauge]
  Churn risk [icon: trending-down]
}
Sync engine [icon: refresh-cw, color: orange]
Field mapping [icon: arrow-left-right]
group Business tools [color: green] {
  Salesforce [icon: salesforce]
  HubSpot [icon: hubspot]
  Support desk [icon: zendesk, color: green]
  Ad audiences [icon: megaphone]
}
Sync log [icon: scroll-text]

Cloud warehouse > Customer 360, Lead score, Churn risk: SQL models
Customer 360, Lead score, Churn risk > Sync engine: changed rows only
Sync engine <> Field mapping: match keys, map fields
Sync engine > Salesforce, HubSpot, Support desk, Ad audiences: upsert by API [animate: dots]
Sync engine --> Sync log: rejects, retries
`;

export const CATALOG_LINEAGE = `// Data catalog and lineage: a crawler reads metadata from every system, so people can
// search for data, see who owns it, and trace each column from source to dashboard.
title Data catalog and lineage
direction right

group Lineage [color: blue] {
  raw orders [icon: table, shape: cylinder]
  raw customers [icon: table, shape: cylinder]
  stg_orders [icon: dbt]
  stg_customers [icon: dbt]
  fct_revenue [icon: dbt]
  Revenue dashboard [icon: tableau]
  Churn model [icon: brain-circuit]
}
group Catalog [color: purple] {
  Metadata crawler [icon: scan-search]
  Search and discovery [icon: search]
  Owners and glossary [icon: book-open]
  Tags and PII flags [icon: tags]
}
Analyst [icon: user]

Analyst > Search and discovery: find a trusted table
Owners and glossary, Tags and PII flags -- Search and discovery
Metadata crawler > Search and discovery
Metadata crawler --> Revenue dashboard, fct_revenue, raw orders
raw orders > stg_orders > fct_revenue
raw customers > stg_customers > fct_revenue
fct_revenue > Churn model, Revenue dashboard
`;

export const SNOWFLAKE_SCHEMA = `// Snowflake schema: a star schema whose dimensions are normalised into further tables.
// Less duplication than a star; more joins per query.
erd
title Snowflake schema

fact_sales [icon: chart-bar, color: orange] {
  sale_id bigint pk
  date_key int fk
  product_key int fk
  store_key int fk
  customer_key int fk
  quantity int
  revenue decimal
}

dim_date [icon: calendar, color: blue] {
  date_key int pk
  date date
  month int
  quarter int
  year int
}

dim_product [icon: package, color: green] {
  product_key int pk
  name string
  subcategory_key int fk
}

dim_subcategory [color: green] {
  subcategory_key int pk
  name string
  category_key int fk
}

dim_category [color: green] {
  category_key int pk
  name string
}

dim_store [icon: store, color: purple] {
  store_key int pk
  name string
  city_key int fk
}

dim_city [color: purple] {
  city_key int pk
  city string
  region_key int fk
}

dim_region [color: purple] {
  region_key int pk
  region string
  country string
}

dim_customer [icon: user, color: teal] {
  customer_key int pk
  name string
  segment string
}

dim_date.date_key < fact_sales.date_key
dim_product.product_key < fact_sales.product_key
dim_store.store_key < fact_sales.store_key
dim_customer.customer_key < fact_sales.customer_key
dim_subcategory.subcategory_key < dim_product.subcategory_key
dim_category.category_key < dim_subcategory.category_key
dim_city.city_key < dim_store.city_key
dim_region.region_key < dim_city.region_key
`;

/* ---------- AI data engineering ---------- */

export const RAG_INGESTION = `// RAG ingestion and indexing: turn documents into searchable chunks with embeddings and
// metadata, and keep the index in step as sources change. Present it to build each stage.
title RAG ingestion and indexing
direction right

group Sources [color: gray] {
  Docs and wikis [icon: book-open, enter: fade, order: 1]
  PDFs and scans [icon: file-text, enter: fade, order: 1]
  Tickets and chat [icon: messages-square, enter: fade, order: 1]
}
group Parse [color: blue] {
  Change detector [icon: git-compare, enter: slide, order: 2]
  Parse and OCR [icon: scan-text, enter: slide, order: 2]
  Clean and strip PII [icon: eraser, enter: slide, order: 2]
}
group Chunk and enrich [color: purple] {
  Chunker [icon: scissors, enter: slide, order: 3]
  Metadata and ACLs [icon: tags, enter: slide, order: 3]
  Embedding model [icon: embeddings, enter: slide, order: 3]
}
group Index [color: green] {
  Vector index [icon: vector-db, shape: cylinder, enter: draw, order: 4]
  Keyword index [icon: elasticsearch, enter: draw, order: 4]
  Document store [icon: aws-s3, enter: draw, order: 4]
}
Retrieval evals [icon: evals, color: orange]

Docs and wikis, PDFs and scans, Tickets and chat > Change detector: new or changed only
Change detector > Parse and OCR > Clean and strip PII
Clean and strip PII > Chunker: by heading, ~500 tokens, overlap
Chunker > Metadata and ACLs: source, date, permissions
Metadata and ACLs > Embedding model
Embedding model > Vector index: upsert by chunk id
Chunker > Keyword index: BM25 for hybrid search
Parse and OCR > Document store: originals for citations
Change detector --> Vector index: delete removed docs
Vector index --> Retrieval evals: recall@k on golden questions
`;

export const EMBEDDING_PIPELINE = `// Embedding pipeline: batch-embed the backlog, stream-embed new records, version the
// model so a new one can be backfilled and swapped in behind an alias.
title Embedding pipeline and vector database
direction right

group Inputs [color: gray] {
  Product catalogue [icon: package]
  Support articles [icon: file-text]
  User events [icon: apachekafka, color: orange]
}
group Embedding jobs [color: blue] {
  Batch backfill [icon: apachespark]
  Streaming updates [icon: zap]
  Embedding model v2 [icon: embeddings]
  GPU workers [icon: gpu]
}
group Vector database [color: purple] {
  Collection v1 [icon: pinecone, shape: cylinder]
  Collection v2 [icon: pinecone, shape: cylinder]
  Live alias [icon: tag]
  ANN index (HNSW) [icon: network]
}
group Consumers [color: green] {
  Semantic search [icon: search]
  Recommendations [icon: sparkles]
  RAG retriever [icon: retriever]
}
Embedding cache [icon: redis]

Product catalogue, Support articles > Batch backfill: full re-embed
User events > Streaming updates: new and changed rows
Batch backfill, Streaming updates > Embedding model v2
Embedding model v2 <> GPU workers
Embedding model v2 <> Embedding cache: skip unchanged text
Embedding model v2 > Collection v2: vectors + metadata
Collection v2 > ANN index (HNSW)
Live alias --> Collection v1: today
Live alias > Collection v2: switch after evals
Semantic search, Recommendations, RAG retriever > Live alias: query
`;

export const FEATURE_STORE = `// Feature store: one definition per feature, computed once, served offline for training
// (point-in-time correct) and online for low-latency inference.
title Feature store (offline and online)
direction right

group Sources [color: gray] {
  Warehouse tables [icon: googlebigquery, shape: cylinder]
  Event stream [icon: apachekafka, color: orange]
}
group Feature pipelines [color: blue] {
  Feature definitions [icon: file-code]
  Batch transforms [icon: apachespark]
  Streaming transforms [icon: apacheflink]
}
group Feature store [color: purple] {
  Feature registry [icon: book-open]
  Offline store [icon: aws-s3, shape: cylinder]
  Online store [icon: redis, shape: cylinder]
}
group Training [color: orange] {
  Point-in-time join [icon: history]
  Training job [icon: training]
}
group Serving [color: green] {
  Model endpoint [icon: inference]
  App request [icon: smartphone]
}

Feature definitions > Feature registry: name, owner, version
Feature definitions > Batch transforms, Streaming transforms
Warehouse tables > Batch transforms
Event stream > Streaming transforms
Batch transforms > Offline store: history
Batch transforms > Online store: materialise latest
Streaming transforms > Online store: fresh in seconds
Streaming transforms > Offline store: log
Offline store > Point-in-time join: as of each label time
Point-in-time join > Training job: no leakage
App request > Model endpoint
Model endpoint <> Online store: get features by entity id
`;

export const LLM_FINETUNE_DATA = `// LLM fine-tuning data pipeline: collect, filter, deduplicate, decontaminate and format
// examples, with human review and a held-out set kept apart from training.
title LLM fine-tuning data pipeline
direction right

group Collect [color: gray] {
  Production logs [icon: scroll-text]
  Expert demonstrations [icon: user-check]
  Public datasets [icon: huggingface, color: yellow]
  Synthetic examples [icon: sparkles]
}
group Filter and clean [color: blue] {
  Consent and licence check [icon: scale]
  PII redaction [icon: eraser]
  Near-dup removal [icon: filter]
  Quality classifier [icon: gauge]
}
group Curate [color: purple] {
  Decontaminate vs evals [icon: shield-check]
  Human review [icon: hitl]
  Mix and balance [icon: sliders-horizontal]
}
group Format [color: orange] {
  Chat template [icon: messages-square]
  Train split [icon: file-json]
  Held-out split [icon: lock]
}
Versioned dataset [icon: dvc, shape: cylinder, color: green]

Production logs, Expert demonstrations, Public datasets, Synthetic examples > Consent and licence check
Consent and licence check > PII redaction > Near-dup removal > Quality classifier
Quality classifier > Decontaminate vs evals: drop overlap with test sets
Decontaminate vs evals > Human review: sample and fix
Human review > Mix and balance: by task and language
Mix and balance > Chat template
Chat template > Train split, Held-out split
Train split, Held-out split > Versioned dataset: hash, datasheet, to the trainer
`;

export const LABELING_LOOP = `// Labeling and annotation loop with active learning: the model picks the examples it is
// least sure of, people label them, agreement is checked, and the model retrains.
title Labeling and annotation loop
direction right

Unlabelled pool [icon: inbox, shape: cylinder]
group Select [color: blue] {
  Current model [icon: brain-circuit]
  Uncertainty sampling [icon: target]
}
group Annotate [color: orange] {
  Guidelines [icon: book-open]
  Pre-labels [icon: wand-sparkles]
  Annotators [icon: users]
}
group Quality [color: purple] {
  Agreement check [icon: check-check]
  Adjudication [icon: hitl]
  Gold questions [icon: star]
}
Labelled dataset [icon: database, shape: cylinder, color: green]
Retrain [icon: training, color: green]

Unlabelled pool > Current model: score
Current model > Uncertainty sampling: least confident first
Uncertainty sampling > Pre-labels: batch to label
Guidelines -- Annotators
Pre-labels > Annotators: correct, not start from blank
Gold questions --> Annotators: spot-check accuracy
Annotators > Agreement check: two labels per item
Agreement check > Adjudication: disagree
Agreement check > Labelled dataset: agree
Adjudication > Labelled dataset
Guidelines <-- Adjudication: clarify edge cases
Current model <-- Retrain: new version
Labelled dataset > Retrain
`;

export const SYNTHETIC_DATA = `// Synthetic data generation: seed examples and a schema steer a generator model;
// filters and a judge keep only realistic, varied, private and correct examples.
title Synthetic data generation
direction right

group Seeds [color: gray] {
  Seed examples [icon: file-text]
  Schema and constraints [icon: file-json]
  Personas and topics [icon: users]
}
group Generate [color: blue] {
  Prompt templates [icon: prompt]
  Generator LLM [icon: claude]
  Tabular synthesiser [icon: table]
}
group Filter [color: purple] {
  Schema validation [icon: list-checks]
  Dedupe and diversity [icon: shuffle]
  Privacy check [icon: fingerprint]
  LLM judge [icon: evaluator]
}
group Use [color: green] {
  Synthetic dataset [icon: database, shape: cylinder]
  Train or eval [icon: training]
}
Real held-out data [icon: lock, color: orange]

Seed examples, Personas and topics > Prompt templates
Prompt templates > Generator LLM: varied prompts
Schema and constraints > Tabular synthesiser: column distributions
Generator LLM, Tabular synthesiser > Schema validation
Schema validation > Dedupe and diversity > Privacy check: no memorised records
Privacy check > LLM judge: realism, correctness
LLM judge > Synthetic dataset: keep
Prompt templates <-- LLM judge: weak areas, regenerate
Synthetic dataset > Train or eval
Real held-out data --> Train or eval: always test on real data
`;

export const LLM_EVAL_PIPELINE = `// LLM evaluation pipeline: run every prompt, model or retrieval change against a
// versioned test set; score with code, a judge model and people; gate the release.
title LLM evaluation pipeline
direction right

group Test sets [color: gray] {
  Golden questions [icon: star]
  Production samples [icon: scroll-text]
  Red-team prompts [icon: shield-alert]
}
group Candidate [color: blue] {
  Prompt and model config [icon: file-code]
  RAG pipeline [icon: retriever]
  LLM under test [icon: llm]
}
group Scoring [color: purple] {
  Code checks [icon: code]
  LLM judge [icon: evaluator]
  Human ratings [icon: hitl]
}
group Decide [color: green] {
  Eval report [icon: chart-bar]
  Release gate [shape: diamond]
  Deploy [icon: rocket]
}
Regression tracker [icon: chart-line, color: orange]
Fix and re-run [icon: wrench, color: red]

Golden questions, Production samples, Red-team prompts > LLM under test: run
Prompt and model config, RAG pipeline > LLM under test
LLM under test > Code checks: format, exact match
LLM under test > LLM judge: faithfulness, relevance, tone
LLM under test > Human ratings: sampled
Code checks, LLM judge, Human ratings > Eval report
Eval report > Release gate
Release gate > Deploy: beats baseline
Release gate > Fix and re-run: regressions [color: red]
Eval report > Regression tracker: score per version
`;

export const AGENT_DATA_FLOW = `// Agent memory and data flow: what an agent reads and writes on each turn, from the
// short-term context to long-term stores, with traces kept for evals and fine-tuning.
title Agent memory and data flow
direction right

User [icon: user]
group Context window [color: blue] {
  System prompt [icon: prompt]
  Conversation buffer [icon: messages-square]
  Retrieved context [icon: file-search]
  Agent LLM [icon: claude, animate: glow, speed: slow]
}
group Long-term memory [color: purple] {
  Episodic memory [icon: history, shape: cylinder]
  Semantic memory [icon: vector-db, shape: cylinder]
  User profile [icon: id-card, shape: cylinder]
}
group Tools and data [color: orange] {
  SQL warehouse [icon: database]
  Business APIs [icon: api]
  Document search [icon: search]
}
group Write path [color: green] {
  Summariser [icon: notebook-pen]
  Memory extractor [icon: brain]
  Trace store [icon: observability, shape: cylinder]
}

User > Conversation buffer: message [animate: dots]
Retrieved context, Conversation buffer, System prompt > Agent LLM
Agent LLM <> SQL warehouse, Business APIs, Document search: tool calls
Semantic memory, Episodic memory, User profile > Retrieved context: recall by relevance
User < Agent LLM: answer
Conversation buffer > Summariser: when the window fills
Episodic memory < Summariser
Agent LLM > Memory extractor: facts, preferences
Semantic memory, User profile < Memory extractor
Agent LLM --> Trace store: prompts, tool calls, outcomes
`;

export const PII_GUARDRAILS = `// Guardrails and PII redaction around an LLM: detect and mask personal data on the way
// in, check policy and grounding on the way out, and keep only redacted logs.
title Guardrails and PII redaction
direction right

User [icon: user]
group Input guardrails [color: blue] {
  PII detection [icon: scan-search]
  Redact or tokenise [icon: eraser]
  Prompt-injection filter [icon: shield-alert]
  Topic and policy check [icon: scale]
}
Token vault [icon: key, shape: cylinder, color: purple]
LLM [icon: llm, color: orange]
group Output guardrails [color: green] {
  Grounding check [icon: file-check]
  Toxicity and policy [icon: shield-check]
  PII leak scan [icon: fingerprint]
  Re-identify allowed fields [icon: unlock]
}
Safe answer [icon: message-circle-check, color: green]
Blocked [icon: octagon-x, color: red]
Redacted logs [icon: scroll-text, shape: cylinder]

User > PII detection: prompt
PII detection > Redact or tokenise: names, emails, card numbers
Redact or tokenise <> Token vault: placeholder per value
Redact or tokenise > Prompt-injection filter, Topic and policy check
Prompt-injection filter, Topic and policy check > LLM: safe prompt
Topic and policy check --> Blocked: refuse [color: red]
LLM > Grounding check, Toxicity and policy, PII leak scan: in parallel
Grounding check, Toxicity and policy, PII leak scan > Re-identify allowed fields
Re-identify allowed fields <> Token vault
Re-identify allowed fields > Safe answer
PII leak scan --> Blocked: leak [color: red]
Redact or tokenise --> Redacted logs: no raw PII stored
`;

/* ---------- data science and ML ---------- */

export const CRISP_DM = `// CRISP-DM: the cross-industry standard process for data mining. Six phases, with
// loops back whenever what you learn changes the question.
title CRISP-DM
direction right

Business understanding [icon: target, color: blue]
Data understanding [icon: search, color: teal]
Data preparation [icon: wrench, color: purple]
Modelling [icon: brain-circuit, color: orange]
Evaluation [icon: clipboard-check, color: yellow]
Deployment [icon: rocket, color: green]
Data [icon: database, shape: cylinder, color: gray]

Business understanding <> Data understanding: questions, data needed
Data understanding > Data preparation: quality report
Data preparation <> Modelling: features, rework
Modelling > Evaluation: candidate models
Business understanding <-- Evaluation: does it meet the goal?
Evaluation > Deployment: approved
Business understanding <-- Deployment: next iteration
Data -- Modelling, Data preparation, Data understanding
`;

export const ML_LIFECYCLE = `// The machine learning lifecycle, from framing the problem to monitoring in production.
// Present it to walk through the phases one click at a time.
title Machine learning lifecycle
direction right

group Frame [color: gray] {
  Business problem [icon: target, enter: fade, order: 1]
  Success metric [icon: gauge, enter: fade, order: 1]
}
group Data [color: blue] {
  Collect [icon: download, enter: slide, order: 2]
  Clean and label [icon: tag, enter: slide, order: 2]
  Features [icon: layers, enter: slide, order: 2]
}
group Model [color: purple] {
  Train [icon: training, enter: slide, order: 3]
  Tune [icon: sliders-horizontal, enter: slide, order: 3]
  Evaluate [icon: evals, enter: slide, order: 3]
}
group Production [color: green] {
  Deploy [icon: rocket, enter: slide, order: 4]
  Serve [icon: inference, enter: slide, order: 4]
  Monitor [icon: observability, enter: slide, order: 4]
}

Business problem > Success metric > Collect
Collect > Clean and label > Features
Features > Train > Tune > Evaluate
Features <-- Evaluate: not good enough
Evaluate > Deploy: meets the metric
Deploy > Serve > Monitor
Collect <-- Monitor: drift, new data [enter: draw, order: 5]
`;

export const FEATURE_ENGINEERING = `// Feature engineering pipeline: impute, encode, scale and derive features, fitting every
// step on training data only and reusing the fitted pipeline at prediction time.
title Feature engineering pipeline
direction right

Raw data [icon: database, shape: cylinder]
group Clean [color: gray] {
  Fix types [icon: wrench]
  Impute missing [icon: puzzle]
  Clip outliers [icon: scissors]
}
group Transform [color: blue] {
  Encode categories [icon: binary]
  Scale numbers [icon: ruler]
  Text to vectors [icon: embeddings]
}
group Derive [color: purple] {
  Date parts [icon: calendar]
  Aggregates per user [icon: sigma]
  Interactions [icon: combine]
}
group Select [color: orange] {
  Correlation filter [icon: filter]
  Importance ranking [icon: chart-bar]
}
Fitted pipeline [icon: package, color: green]
Model training [icon: training, color: green]
Prediction time [icon: inference, color: green]

Raw data > Fix types > Impute missing > Clip outliers
Clip outliers > Encode categories, Scale numbers, Text to vectors
Encode categories, Scale numbers, Text to vectors > Date parts, Aggregates per user, Interactions
Date parts, Aggregates per user, Interactions > Correlation filter > Importance ranking
Importance ranking > Fitted pipeline: fit on train split only
Fitted pipeline > Model training: transform
Fitted pipeline > Prediction time: same transform, no refit
`;

export const DATA_SPLIT = `// Training, validation and test split: tune on validation, report once on test,
// and use k-fold cross-validation when data is scarce.
title Training, validation and test split
direction right

Full dataset [icon: database, shape: cylinder]
Shuffle and stratify [icon: shuffle]
group Hold out [color: red] {
  Test set 15% [icon: lock]
}
group Develop [color: blue] {
  Training set 70% [icon: training]
  Validation set 15% [icon: clipboard-check]
}
group K-fold cross-validation [color: purple] {
  Split into 5 folds [icon: layers]
  Train on 4 folds and score the 5th [icon: repeat]
  Mean score [icon: sigma]
}
Fit model [icon: brain-circuit, color: orange]
Tune hyperparameters [icon: sliders-horizontal, color: orange]
Final score [icon: chart-bar, color: green]

Full dataset > Shuffle and stratify: by class (time series: by date)
Shuffle and stratify > Test set 15%: set aside first
Shuffle and stratify > Training set 70%, Validation set 15%
Training set 70% > Fit model
Fit model > Validation set 15%: score
Validation set 15% > Tune hyperparameters
Fit model <-- Tune hyperparameters: try again
Training set 70% --> Split into 5 folds: when data is scarce
Split into 5 folds > Train on 4 folds and score the 5th: each fold once
Train on 4 folds and score the 5th > Mean score
Mean score > Tune hyperparameters
Tune hyperparameters > Final score: best model, retrained
Test set 15% > Final score: evaluate once
`;

export const EXPERIMENT_TRACKING = `// Experiment tracking: every run logs its code version, data version, parameters,
// metrics and artefacts, so results can be compared and reproduced.
title Experiment tracking
direction right

group Runs [color: blue] {
  Notebook run [icon: jupyter]
  Training script [icon: python]
  Hyperparameter sweep [icon: optuna, color: blue]
}
Tracking SDK [icon: code]
group Logged per run [color: purple] {
  Git commit [icon: git-commit-horizontal]
  Data version [icon: dvc]
  Parameters [icon: sliders-horizontal]
  Metrics [icon: chart-line]
  Artefacts [icon: package]
}
Tracking server [icon: mlflow, color: orange]
Artefact store [icon: aws-s3, shape: cylinder]
group Compare [color: green] {
  Runs table [icon: table]
  Charts [icon: weightsandbiases]
  Best run [icon: trophy]
}
Model registry [icon: package, color: green]

Notebook run, Training script, Hyperparameter sweep > Tracking SDK: log
Tracking SDK > Git commit, Data version, Parameters, Metrics, Artefacts
Git commit, Data version, Parameters, Metrics > Tracking server
Artefacts > Artefact store: model files, plots
Artefact store -- Tracking server
Tracking server > Runs table, Charts
Runs table, Charts > Best run: sort by validation metric
Best run > Model registry: register
`;

export const MLOPS_PLATFORM = `// MLOps: continuous training, a model registry with stages, safe rollout and
// monitoring that feeds back into the next training run.
title Model registry, deployment and monitoring (MLOps)
direction right

group Continuous training [color: blue] {
  Training pipeline [icon: aws-sagemaker]
  Validation checks [icon: list-checks]
}
group Model registry [color: purple] {
  Version 7 staging [icon: package]
  Version 6 production [icon: package]
  Model card [icon: file-text]
}
group Deployment [color: orange] {
  CI/CD [icon: githubactions]
  Canary 5% [icon: split]
  Full rollout [icon: rocket]
  Rollback [icon: undo-2, color: red]
}
group Serving [color: green] {
  Online endpoint [icon: inference]
  Batch scoring [icon: calendar-clock]
}
group Monitoring [color: teal] {
  Latency and errors [icon: activity]
  Data drift [icon: chart-line]
  Business KPIs [icon: trending-up]
}

Training pipeline > Validation checks
Validation checks > Version 7 staging: register
Version 7 staging -- Model card
Version 7 staging > CI/CD: approve to promote
CI/CD > Canary 5%
Canary 5% > Full rollout: metrics hold
Canary 5% --> Rollback: metrics drop [color: red]
Rollback --> Version 6 production
Full rollout > Online endpoint, Batch scoring
Online endpoint, Batch scoring > Latency and errors, Data drift, Business KPIs
Training pipeline <-- Data drift: retrain trigger
`;

export const AB_TESTING = `// A/B testing: randomly split traffic, measure the primary metric and guardrails,
// and decide only once the planned sample size is reached.
title A/B testing
direction right

Hypothesis [icon: lightbulb, color: blue]
Sample size and duration [icon: calculator]
Random assignment [icon: shuffle, color: purple]
group Control A [color: gray] {
  Current checkout [icon: shopping-cart]
}
group Variant B [color: green] {
  One-page checkout [icon: shopping-cart]
}
Event logging [icon: apachekafka, color: orange]
group Analysis [color: orange] {
  Conversion rate [icon: target]
  Guardrail metrics [icon: shield-check]
  Significance test [icon: sigma]
}
Significant and safe? [shape: diamond, color: yellow]
Ship B [icon: rocket, color: green]
Keep A and learn [icon: notebook-pen]

Hypothesis > Sample size and duration: minimum detectable effect, power
Sample size and duration > Random assignment: 50 / 50 by user id
Random assignment > Current checkout, One-page checkout
Current checkout, One-page checkout > Event logging: exposures, conversions
Event logging > Conversion rate, Guardrail metrics
Conversion rate, Guardrail metrics > Significance test
Significance test > Significant and safe?: at planned sample size
Significant and safe? > Ship B: yes
Significant and safe? > Keep A and learn: no
`;

export const DRIFT_RETRAINING = `// Drift detection and retraining: compare live inputs and predictions with the training
// baseline; when drift or a quality drop passes a threshold, retrain and redeploy.
title Drift detection and retraining loop
direction right

group Production [color: green] {
  Live traffic [icon: users]
  Deployed model [icon: inference]
  Prediction log [icon: scroll-text, shape: cylinder]
}
group Monitor [color: blue] {
  Training baseline [icon: chart-bar]
  Data drift test [icon: chart-line]
  Prediction drift [icon: chart-scatter]
  Delayed labels [icon: tag]
  Accuracy over time [icon: trending-down]
}
Drift over threshold? [shape: diamond, color: yellow]
group Retrain [color: purple] {
  Fresh training window [icon: calendar]
  Retraining pipeline [icon: training]
  Champion vs challenger [icon: scale]
}
Alert owner [icon: bell, color: red]

Live traffic > Deployed model > Prediction log
Prediction log > Data drift test: feature distributions (PSI, KS)
Prediction log > Prediction drift
Training baseline --> Data drift test, Prediction drift: compare
Delayed labels > Accuracy over time: ground truth arrives later
Prediction log > Accuracy over time
Data drift test, Prediction drift, Accuracy over time > Drift over threshold?
Drift over threshold? > Alert owner: yes
Drift over threshold? > Fresh training window: yes
Deployed model < Champion vs challenger: challenger wins
Fresh training window > Retraining pipeline > Champion vs challenger
`;

export const BATCH_VS_REALTIME = `// Batch vs real-time inference: score everything on a schedule and look results up,
// or compute a prediction per request within a latency budget.
title Batch vs real-time inference
direction right

Model registry [icon: package, color: purple]
group Batch inference [color: blue] {
  Nightly job [icon: calendar-clock]
  Feature snapshot [icon: googlebigquery, shape: cylinder]
  Spark scoring [icon: apachespark]
  Predictions table [icon: table, shape: cylinder]
  Lookup by id [icon: search]
}
group Real-time inference [color: green] {
  App request [icon: smartphone]
  API gateway [icon: api]
  Online features [icon: redis]
  Model server [icon: inference]
  Response under 100 ms [icon: timer]
}
group Trade-offs [color: gray] {
  Batch is cheap but hours old [shape: sticky]
  Real-time is fresh but costs per call [shape: sticky]
}

Model registry > Spark scoring, Model server: same model version
Nightly job > Spark scoring
Feature snapshot > Spark scoring: millions of rows
Spark scoring > Predictions table
Predictions table > Lookup by id: CRM, email, apps
App request > API gateway > Model server
Model server <> Online features: by user id
Model server > Response under 100 ms
`;

export const NOTEBOOK_TO_PROD = `swimlane
// Notebook to production: an exploratory notebook becomes functions with config and no
// hidden state, then tested, packaged, reviewed and deployed code, owned by each lane.
title From notebook to production
direction right
phases Explore, Engineer, Ship, Operate

lane Data scientist [color: blue] {
  Notebook prototype [phase: Explore]
  Refactor into modules [phase: Engineer]
}
lane ML engineer [color: purple] {
  Unit and data tests [phase: Engineer]
  Training pipeline [phase: Engineer]
  Package as container [phase: Ship]
}
lane CI/CD [color: orange] {
  Code review [phase: Ship]
  Checks pass? [shape: diamond, phase: Ship]
  Deploy to staging [phase: Ship]
}
lane Production [color: green] {
  Serve and schedule [phase: Operate]
  Monitor and alert [phase: Operate]
}

Notebook prototype > Refactor into modules
Refactor into modules > Unit and data tests > Training pipeline
Training pipeline > Package as container
Package as container > Code review > Checks pass?
Checks pass? > Deploy to staging: yes
Refactor into modules <-- Checks pass?: no
Deploy to staging > Serve and schedule: promote
Serve and schedule > Monitor and alert
`;

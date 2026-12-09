import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { IconData } from '../types';

export type CloudProvider = 'aws' | 'azure' | 'gcp';
export type IconifySet = 'tabler' | 'mdi' | 'carbon' | 'logos' | 'devicon';
export type IconSet = 'lucide' | 'si' | IconifySet | CloudProvider;
export const CLOUD_PROVIDERS: CloudProvider[] = ['aws', 'azure', 'gcp'];

/** How icon sets are grouped in the library: General (monochrome) and Brands (logos). */
export const SET_GROUPS = {
  general: ['lucide', 'tabler', 'mdi', 'carbon'] as IconSet[],
  brands: ['si', 'logos', 'devicon'] as IconSet[],
};
export const SET_LABELS: Record<IconSet, string> = {
  lucide: 'Lucide',
  tabler: 'Tabler',
  mdi: 'Material Design',
  carbon: 'IBM Carbon',
  si: 'Simple Icons',
  logos: 'Logos (colour)',
  devicon: 'Devicon',
  aws: 'AWS',
  azure: 'Azure',
  gcp: 'Google Cloud',
};

interface IconifyIcon {
  body: string;
  width?: number;
  height?: number;
  left?: number;
  top?: number;
}
interface IconifyJSON {
  prefix: string;
  icons: Record<string, IconifyIcon>;
  aliases?: Record<string, { parent: string }>;
  width?: number;
  height?: number;
}

/** Iconify JSON collections, each lazy-loaded as its own chunk. */
const ICONIFY: Record<IconifySet, { mono: boolean; load: () => Promise<{ default: unknown }> }> = {
  tabler: { mono: true, load: () => import('@iconify-json/tabler/icons.json') },
  mdi: { mono: true, load: () => import('@iconify-json/mdi/icons.json') },
  carbon: { mono: true, load: () => import('@iconify-json/carbon/icons.json') },
  logos: { mono: false, load: () => import('@iconify-json/logos/icons.json') },
  devicon: { mono: false, load: () => import('@iconify-json/devicon/icons.json') },
};
const ICONIFY_SETS = Object.keys(ICONIFY) as IconifySet[];
const iconify: Partial<Record<IconifySet, IconifyJSON>> = {};

export interface IconEntry {
  id: string; // lucide:server | si:docker | aws:lambda | azure:function-apps | gcp:cloud-run
  name: string;
  set: IconSet;
  search: string;
  brandColor?: string;
}

type LucideNode = [string, Record<string, string | number>][];

let entries: IconEntry[] | null = null;
let loading: Promise<IconEntry[]> | null = null;
/** Entries available so far while sets are still loading (the library shows them progressively). */
let partial: IconEntry[] = [];
const listeners = new Set<(list: IconEntry[]) => void>();
function publish(list: IconEntry[]) {
  partial = [...partial, ...list];
  listeners.forEach((l) => l(partial));
}
/** Subscribe to icon entries as each set finishes loading. Returns an unsubscribe function. */
export function subscribeIcons(fn: (list: IconEntry[]) => void) {
  listeners.add(fn);
  if (partial.length) fn(partial);
  return () => listeners.delete(fn);
}
const data = new Map<string, IconData>();

/** Friendly aliases for diagram-as-code (`icon: db`). */
const ALIASES: Record<string, string> = {
  aws: 'aws:logo',
  amazon: 'aws:logo',
  azure: 'azure:logo',
  microsoftazure: 'azure:logo',
  gcp: 'gcp:logo',
  googlecloud: 'gcp:logo',
  db: 'lucide:database',
  database: 'lucide:database',
  sql: 'lucide:database',
  postgres: 'si:postgresql',
  mongo: 'si:mongodb',
  k8s: 'si:kubernetes',
  kafka: 'si:apachekafka',
  node: 'si:nodedotjs',
  nodejs: 'si:nodedotjs',
  next: 'si:nextdotjs',
  vue: 'si:vuedotjs',
  queue: 'lucide:list-ordered',
  cache: 'lucide:zap',
  api: 'lucide:webhook',
  gateway: 'lucide:door-open',
  lambda: 'aws:lambda',
  function: 'lucide:square-function',
  storage: 'lucide:hard-drive',
  bucket: 'lucide:archive',
  cdn: 'lucide:globe',
  browser: 'lucide:app-window',
  mobile: 'lucide:smartphone',
  phone: 'lucide:smartphone',
  web: 'lucide:monitor',
  client: 'lucide:monitor',
  service: 'lucide:server',
  worker: 'lucide:cog',
  auth: 'lucide:lock',
  security: 'lucide:shield',
  email: 'lucide:mail',
  monitoring: 'lucide:activity',
  logs: 'lucide:scroll-text',
  search: 'lucide:search',
  ai: 'lucide:brain',
  ml: 'lucide:brain-circuit',
  load_balancer: 'lucide:split',
  loadbalancer: 'lucide:split',
  lb: 'lucide:split',
  // AI & agents vocabulary for diagram-as-code
  llm: 'lucide:brain-circuit',
  model: 'lucide:brain-circuit',
  foundationmodel: 'lucide:brain-circuit',
  agent: 'lucide:bot',
  aiagent: 'lucide:bot',
  subagent: 'lucide:bot',
  assistant: 'lucide:bot-message-square',
  chatbot: 'lucide:bot-message-square',
  copilot: 'lucide:bot-message-square',
  chat: 'lucide:messages-square',
  tool: 'lucide:wrench',
  tools: 'lucide:wrench',
  functioncall: 'lucide:wrench',
  memory: 'lucide:memory-stick',
  vectordb: 'lucide:database-zap',
  vectorstore: 'lucide:database-zap',
  vectorindex: 'lucide:database-zap',
  embedding: 'tabler:vector',
  embeddings: 'tabler:vector',
  prompt: 'tabler:prompt',
  prompts: 'tabler:prompt',
  guardrail: 'lucide:shield-check',
  guardrails: 'lucide:shield-check',
  rag: 'lucide:file-search',
  retriever: 'lucide:file-search',
  retrieval: 'lucide:file-search',
  reranker: 'lucide:list-filter',
  orchestrator: 'lucide:workflow',
  planner: 'lucide:list-checks',
  router: 'lucide:route',
  eval: 'lucide:clipboard-check',
  evals: 'lucide:clipboard-check',
  evaluator: 'lucide:clipboard-check',
  judge: 'lucide:clipboard-check',
  observability: 'lucide:activity',
  tracing: 'lucide:activity',
  hitl: 'lucide:user-check',
  human: 'lucide:user-check',
  reviewer: 'lucide:user-check',
  knowledgebase: 'lucide:library',
  knowledge: 'lucide:library',
  documents: 'lucide:file-text',
  docs: 'lucide:file-text',
  mcp: 'si:modelcontextprotocol',
  mcpserver: 'si:modelcontextprotocol',
  gpu: 'lucide:cpu',
  inference: 'lucide:server-cog',
  finetuning: 'lucide:graduation-cap',
  training: 'lucide:graduation-cap',
  sandbox: 'lucide:box',
  codeinterpreter: 'lucide:square-terminal',
  websearch: 'lucide:globe',
  scheduler: 'lucide:calendar-clock',
  claude: 'logos:claude-icon',
  anthropic: 'logos:anthropic-icon',
  openai: 'logos:openai-icon',
  gemini: 'logos:google-gemini',
  mistral: 'logos:mistral-ai-icon',
  llama: 'logos:meta-icon',
  huggingface: 'si:huggingface',
  langchain: 'logos:langchain-icon',
  pinecone: 'logos:pinecone-icon',
  weaviate: 'logos:weaviate',
  qdrant: 'logos:qdrant-icon',
};

/** Short names people actually type, mapped to normalised icon names, per provider. */
const CLOUD_ALIASES: Record<CloudProvider, Record<string, string>> = {
  aws: {
    s3: 'simplestorageservice',
    glacier: 'simplestorageserviceglacier',
    sqs: 'simplequeueservice',
    sns: 'simplenotificationservice',
    elb: 'elasticloadbalancing',
    alb: 'elasticloadbalancing',
    nlb: 'elasticloadbalancing',
    loadbalancer: 'elasticloadbalancing',
    ecs: 'elasticcontainerservice',
    eks: 'elastickubernetesservice',
    ecr: 'elasticcontainerregistry',
    ebs: 'elasticblockstore',
    vpc: 'virtualprivatecloud',
    iam: 'identityandaccessmanagement',
    elasticache: 'elasticache',
    redis: 'elasticache',
    apigw: 'apigateway',
    cdn: 'cloudfront',
    dns: 'route53',
    eventbus: 'eventbridge',
    kms: 'keymanagementservice',
    ses: 'simpleemailservice',
    msk: 'managedstreamingforapachekafka',
    kafka: 'managedstreamingforapachekafka',
    opensearch: 'opensearchservice',
    secrets: 'secretsmanager',
    waf: 'waf',
  },
  azure: {
    aks: 'kubernetesservices',
    kubernetes: 'kubernetesservices',
    k8s: 'kubernetesservices',
    functions: 'functionapps',
    function: 'functionapps',
    vm: 'virtualmachine',
    vms: 'virtualmachine',
    storage: 'storageaccounts',
    blob: 'storageaccounts',
    sql: 'sqldatabase',
    cosmos: 'azurecosmosdb',
    cosmosdb: 'azurecosmosdb',
    servicebus: 'azureservicebus',
    redis: 'cacheredis',
    appservice: 'appservices',
    webapp: 'appservices',
    apim: 'apimanagementservices',
    apimanagement: 'apimanagementservices',
    keyvault: 'keyvaults',
    vnet: 'virtualnetworks',
    frontdoor: 'frontdoorandcdnprofiles',
    cdn: 'frontdoorandcdnprofiles',
    openai: 'azureopenai',
    postgres: 'azuredatabasepostgresqlserver',
    postgresql: 'azuredatabasepostgresqlserver',
    mysql: 'azuredatabasemysqlserver',
    acr: 'containerregistries',
    aci: 'containerinstances',
    containerapps: 'containerappsenvironments',
    eventhub: 'eventhubs',
    devops: 'azuredevops',
    loadbalancer: 'loadbalancers',
    lb: 'loadbalancers',
    appgateway: 'applicationgateways',
    logicapp: 'logicapps',
    synapse: 'azuresynapseanalytics',
    search: 'cognitivesearch',
    entra: 'entramanagedidentities',
  },
  gcp: {
    gke: 'googlekubernetesengine',
    kubernetes: 'googlekubernetesengine',
    k8s: 'googlekubernetesengine',
    gcs: 'cloudstorage',
    storage: 'cloudstorage',
    gce: 'computeengine',
    compute: 'computeengine',
    vm: 'computeengine',
    functions: 'cloudfunctions',
    function: 'cloudfunctions',
    run: 'cloudrun',
    sql: 'cloudsql',
    spanner: 'cloudspanner',
    lb: 'cloudloadbalancing',
    loadbalancer: 'cloudloadbalancing',
    cdn: 'cloudcdn',
    dns: 'clouddns',
    armor: 'cloudarmor',
    redis: 'memorystore',
    vertex: 'vertexai',
    logging: 'cloudlogging',
    monitoring: 'cloudmonitoring',
    apigateway: 'cloudapigateway',
  },
};

const PROVIDER_LABEL: Record<CloudProvider, string> = { aws: 'AWS', azure: 'Azure', gcp: 'Google Cloud' };
/** Prefixes accepted in diagram-as-code, e.g. `icon: aws-lambda`, `icon: google-cloud-run`. */
const PROVIDER_PREFIXES: [string, CloudProvider][] = [
  ['amazon-', 'aws'],
  ['aws-', 'aws'],
  ['azure-', 'azure'],
  ['google-cloud-', 'gcp'],
  ['gcp-', 'gcp'],
];

const kebab = (s: string) =>
  s
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
    .replace(/([a-zA-Z])(\d)/g, '$1-$2')
    .toLowerCase();
const cloudKebab = (s: string) =>
  s
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
    .toLowerCase();
const words = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z])([A-Z][a-z])/g, '$1 $2');
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

let lucideIcons: Record<string, LucideNode> = {};
let siIcons: Record<string, { title: string; slug: string; hex: string; path: string }> = {};
const cloudIcons: Record<CloudProvider, Map<string, ComponentType>> = { aws: new Map(), azure: new Map(), gcp: new Map() };
const cloudNorm: Record<CloudProvider, Map<string, string>> = { aws: new Map(), azure: new Map(), gcp: new Map() };

async function loadCloud(): Promise<IconEntry[]> {
  const [aws, azure, gcp, awsLogo, azureLogo, gcpLogo] = await Promise.all([
    import('@likec4/icons/aws'),
    import('@likec4/icons/azure'),
    import('@likec4/icons/gcp'),
    import('@likec4/icons/tech/aws'),
    import('@likec4/icons/tech/microsoft-azure'),
    import('@likec4/icons/tech/google-cloud'),
  ]);
  const mods: Record<CloudProvider, [Record<string, unknown>, ComponentType]> = {
    aws: [aws, awsLogo.default as ComponentType],
    azure: [azure, azureLogo.default as ComponentType],
    gcp: [gcp, gcpLogo.default as ComponentType],
  };
  const list: IconEntry[] = [];
  for (const p of CLOUD_PROVIDERS) {
    const [mod, logo] = mods[p];
    cloudIcons[p].set('logo', logo);
    cloudNorm[p].set('logo', 'logo');
    list.push({ id: `${p}:logo`, name: `${PROVIDER_LABEL[p]} logo`, set: p, search: `${p} ${PROVIDER_LABEL[p].toLowerCase()} logo` });
    for (const [pascal, comp] of Object.entries(mod)) {
      if (typeof comp !== 'function' && typeof comp !== 'object') continue;
      const name = cloudKebab(pascal);
      cloudIcons[p].set(name, comp as ComponentType);
      cloudNorm[p].set(norm(pascal), name);
      const label = words(pascal);
      list.push({ id: `${p}:${name}`, name: `${PROVIDER_LABEL[p]} ${label}`, set: p, search: `${p} ${PROVIDER_LABEL[p].toLowerCase()} ${label.toLowerCase()} ${name}` });
    }
  }
  return list;
}

async function loadIconifySet(set: IconifySet): Promise<IconEntry[]> {
  const mod = await ICONIFY[set].load();
  const json = ((mod as { default?: IconifyJSON }).default ?? mod) as IconifyJSON;
  iconify[set] = json;
  // fold alias names into the parent's search text so "user-circle" also finds "account-circle"
  const aliasNames: Record<string, string[]> = {};
  for (const [alias, { parent }] of Object.entries(json.aliases ?? {})) (aliasNames[parent] ??= []).push(alias.replace(/-/g, ' '));
  const label = SET_LABELS[set].toLowerCase();
  const list = Object.keys(json.icons).map((name) => ({
    id: `${set}:${name}`,
    name,
    set,
    search: `${name.replace(/-/g, ' ')} ${aliasNames[name]?.join(' ') ?? ''} ${label}`.toLowerCase(),
  }));
  publish(list);
  return list;
}

function loadCore(): Promise<IconEntry[]> {
  return Promise.all([import('lucide'), import('simple-icons')]).then(([l, s]) => {
      const list: IconEntry[] = [];
      lucideIcons = {};
      for (const [pascal, node] of Object.entries(l.icons as unknown as Record<string, LucideNode>)) {
        const name = kebab(pascal);
        lucideIcons[name] = node;
        list.push({ id: `lucide:${name}`, name, set: 'lucide', search: name.replace(/-/g, ' ') });
      }
      siIcons = {};
      for (const v of Object.values(s) as unknown[]) {
        const icon = v as { title?: string; slug?: string; hex?: string; path?: string };
        if (!icon?.slug || !icon.path) continue;
        siIcons[icon.slug] = icon as (typeof siIcons)[string];
        list.push({ id: `si:${icon.slug}`, name: icon.title!, set: 'si', search: `${icon.title} ${icon.slug} simple icons brand`.toLowerCase(), brandColor: `#${icon.hex}` });
      }
      publish(list);
      return list;
  });
}

/** Loads every icon set (core, cloud and Iconify collections) in parallel. */
export function loadIcons(): Promise<IconEntry[]> {
  if (entries) return Promise.resolve(entries);
  if (!loading) {
    loading = Promise.all([
      loadCore(),
      loadCloud().then((l) => (publish(l), l)),
      ...ICONIFY_SETS.map((set) => loadIconifySet(set).catch(() => [] as IconEntry[])),
    ]).then((lists) => {
      entries = lists.flat();
      return entries;
    });
  }
  return loading;
}

/** Converts an Iconify icon (resolving aliases) into self-contained IconData. */
function iconifyIconData(set: IconifySet, name: string): IconData | null {
  const json = iconify[set];
  if (!json) return null;
  let n = name;
  for (let i = 0; i < 5 && !json.icons[n] && json.aliases?.[n]; i++) n = json.aliases[n].parent;
  const icon = json.icons[n];
  if (!icon) return null;
  const w = icon.width ?? json.width ?? 16;
  const h = icon.height ?? json.height ?? 16;
  const mono = ICONIFY[set].mono || (icon.body.includes('currentColor') && !/#[0-9a-f]{3,8}\b/i.test(icon.body));
  return { id: `${set}:${n}`, viewBox: `${icon.left ?? 0} ${icon.top ?? 0} ${w} ${h}`, mode: 'svg', nodes: [], svg: icon.body, mono };
}

/** Finds an unprefixed name in the Iconify sets (brands first, then general sets). */
function findIconify(k: string): string | null {
  const tries: [IconifySet, string[]][] = [
    ['logos', [k, `${k}-icon`]],
    ['devicon', [k, `${k}-original`, `${k}-plain`]],
    ['tabler', [k]],
    ['mdi', [k]],
    ['carbon', [k]],
  ];
  for (const [set, names] of tries) {
    const json = iconify[set];
    if (!json) continue;
    const hit = names.find((n) => json.icons[n] || json.aliases?.[n]);
    if (hit) return `${set}:${hit}`;
  }
  return null;
}

export const iconsLoaded = () => entries !== null;

/** Fuzzy lookup of a cloud provider icon by a loose name (e.g. "Function_Apps", "storage queue"). */
export function findCloudIcon(p: CloudProvider, name: string): IconData | null {
  const id = resolveCloud(p, name);
  return id ? getIcon(`${p}:${id}`) : null;
}

/** Finds a provider icon by exact, aliased or fuzzy (prefix / substring) name. */
function resolveCloud(p: CloudProvider, query: string): string | null {
  let q = norm(query);
  if (!q) return null;
  q = CLOUD_ALIASES[p][q] ?? q;
  const map = cloudNorm[p];
  if (map.has(q)) return map.get(q)!;
  for (const [k, v] of map) if (k.startsWith(q)) return v;
  for (const [k, v] of map) if (k.includes(q)) return v;
  return null;
}

/** Renders a provider React icon once into a self-contained SVG fragment. */
function cloudIconData(p: CloudProvider, name: string): IconData | null {
  const comp = cloudIcons[p].get(name);
  if (!comp) return null;
  const markup = renderToStaticMarkup(createElement(comp));
  const m = markup.match(/^<svg([^>]*)>([\s\S]*)<\/svg>$/);
  if (!m) return null;
  const attrs = m[1];
  const viewBox = attrs.match(/viewBox="([^"]+)"/)?.[1] ?? '0 0 24 24';
  const rest = attrs.replace(/\s(xmlns(:\w+)?|viewBox|width|height|class|style)="[^"]*"/g, '').trim();
  return { id: `${p}:${name}`, viewBox, mode: 'svg', nodes: [], svg: rest ? `<g ${rest}>${m[2]}</g>` : m[2] };
}

/** Resolves an icon id or a friendly name to IconData. Icons must be loaded (see loadIcons). */
export function getIcon(idOrName: string): IconData | null {
  let id = idOrName.trim();
  if (!id) return null;
  if (data.has(id)) return data.get(id)!;
  const lower = id.toLowerCase();
  if (!id.includes(':')) {
    const slug = lower.replace(/[\s_.-]+/g, '');
    const k = lower.replace(/[\s_]+/g, '-');
    const prefixed = PROVIDER_PREFIXES.find(([pre]) => k.startsWith(pre) && k.length > pre.length);
    if (ALIASES[slug] || ALIASES[lower]) id = ALIASES[slug] ?? ALIASES[lower];
    else if (prefixed) id = `${prefixed[1]}:${k.slice(prefixed[0].length)}`;
    else if (lucideIcons[k]) id = `lucide:${k}`;
    else if (siIcons[slug]) id = `si:${slug}`;
    else if (findIconify(k)) id = findIconify(k)!;
    else {
      const p = CLOUD_PROVIDERS.find((pr) => cloudNorm[pr].has(slug));
      if (!p) return null;
      id = `${p}:${cloudNorm[p].get(slug)}`;
    }
  }
  const [set, name] = id.split(':');
  let result: IconData | null = null;
  if (set === 'lucide' && lucideIcons[name]) {
    result = {
      id,
      viewBox: '0 0 24 24',
      mode: 'stroke',
      nodes: lucideIcons[name].map(([tag, attrs]) => [tag, Object.fromEntries(Object.entries(attrs).map(([k, v]) => [k, String(v)]))]),
    };
  } else if (set === 'si' && siIcons[name]) {
    const icon = siIcons[name];
    result = { id, viewBox: '0 0 24 24', mode: 'fill', nodes: [['path', { d: icon.path }]], brandColor: `#${icon.hex}` };
  } else if (set in ICONIFY) {
    result = iconifyIconData(set as IconifySet, name);
  } else if (CLOUD_PROVIDERS.includes(set as CloudProvider)) {
    const p = set as CloudProvider;
    const resolved = resolveCloud(p, name);
    result = resolved ? cloudIconData(p, resolved) : null;
  }
  if (result) data.set(idOrName.trim(), result);
  return result;
}

export const ICON_CATEGORIES: { name: string; set: IconSet; ids: string[] }[] = [
  {
    name: 'Architecture',
    set: 'lucide',
    ids: ['server', 'database', 'cloud', 'hard-drive', 'cpu', 'network', 'globe', 'router', 'webhook', 'shield', 'lock', 'key-round', 'user', 'users', 'monitor', 'smartphone', 'app-window', 'container', 'boxes', 'layers', 'workflow', 'git-branch', 'zap', 'mail', 'bell', 'activity', 'file-code', 'terminal', 'cog', 'split', 'archive', 'brain'].map((n) => `lucide:${n}`),
  },
  {
    name: 'Tech',
    set: 'si',
    ids: ['docker', 'kubernetes', 'postgresql', 'mysql', 'redis', 'mongodb', 'apachekafka', 'rabbitmq', 'nginx', 'react', 'nodedotjs', 'python', 'go', 'typescript', 'graphql', 'terraform', 'github', 'gitlab', 'elasticsearch', 'googlecloud', 'cloudflare', 'vercel', 'firebase', 'supabase', 'grafana', 'prometheus', 'stripe', 'rust', 'springboot', 'django', 'fastapi', 'nextdotjs'].map((n) => `si:${n}`),
  },
  {
    name: 'AI & agents',
    set: 'lucide',
    ids: ['bot', 'bot-message-square', 'brain-circuit', 'sparkles', 'messages-square', 'wrench', 'memory-stick', 'database-zap', 'file-search', 'list-filter', 'workflow', 'list-checks', 'route', 'shield-check', 'user-check', 'clipboard-check', 'activity', 'library', 'file-text', 'server-cog', 'cpu', 'box', 'square-terminal', 'globe', 'plug', 'calendar-clock'].map((n) => `lucide:${n}`),
  },
  {
    name: 'AI models & tooling',
    set: 'logos',
    ids: ['claude-icon', 'anthropic-icon', 'openai-icon', 'google-gemini', 'mistral-ai-icon', 'meta-icon', 'deepseek-icon', 'perplexity-icon', 'langchain-icon', 'ollama', 'pinecone-icon', 'weaviate', 'qdrant-icon', 'nvidia', 'pytorch-icon', 'tensorflow', 'jupyter', 'streamlit', 'gradio', 'databricks-icon', 'n8n', 'cursor'].map((n) => `logos:${n}`),
  },
  {
    name: 'People & collaboration',
    set: 'lucide',
    ids: ['user', 'users', 'user-round-check', 'user-plus', 'contact', 'handshake', 'message-square', 'messages-square', 'phone', 'video', 'calendar', 'clock', 'thumbs-up', 'heart', 'star', 'smile', 'hand', 'megaphone', 'presentation', 'graduation-cap'].map((n) => `lucide:${n}`),
  },
  {
    name: 'Data & analytics',
    set: 'tabler',
    ids: ['chart-bar', 'chart-line', 'chart-pie', 'chart-dots', 'chart-area', 'table', 'database', 'database-export', 'database-import', 'filter', 'sort-ascending', 'report-analytics', 'trending-up', 'trending-down', 'math-function', 'binary-tree', 'hierarchy', 'sitemap', 'topology-star', 'topology-ring'].map((n) => `tabler:${n}`),
  },
  {
    name: 'Devices & infrastructure',
    set: 'mdi',
    ids: ['server', 'server-network', 'server-security', 'database', 'harddisk', 'memory', 'chip', 'router-wireless', 'switch', 'lan', 'wan', 'cloud-outline', 'cloud-sync', 'monitor', 'laptop', 'cellphone', 'tablet', 'printer', 'printer-3d', 'robot-industrial', 'ip-network', 'web'].map((n) => `mdi:${n}`),
  },
  {
    name: 'Enterprise & IBM Carbon',
    set: 'carbon',
    ids: ['cloud-services', 'data-base', 'api', 'application', 'flow', 'microservices-1', 'kubernetes', 'container-software', 'virtual-machine', 'load-balancer-vpc', 'firewall', 'security', 'identification', 'gateway', 'data-share', 'event-schedule', 'model-alt', 'ibm-cloud', 'bot', 'dashboard'].map((n) => `carbon:${n}`),
  },
  {
    name: 'Logos (full colour)',
    set: 'logos',
    ids: ['aws', 'google-cloud', 'microsoft-azure', 'kubernetes', 'docker-icon', 'postgresql', 'mysql-icon', 'mongodb-icon', 'redis', 'kafka-icon', 'rabbitmq-icon', 'elasticsearch', 'nginx', 'graphql', 'react', 'vue', 'angular-icon', 'nextjs-icon', 'nodejs-icon', 'python', 'go', 'rust', 'java', 'typescript-icon', 'terraform-icon', 'github-icon', 'gitlab', 'jenkins', 'github-actions', 'grafana', 'prometheus', 'datadog', 'sentry-icon', 'stripe', 'auth0-icon', 'okta-icon', 'openai-icon', 'anthropic-icon', 'slack-icon', 'figma', 'notion-icon', 'jira', 'vercel-icon', 'netlify-icon', 'cloudflare-icon', 'supabase-icon', 'firebase', 'snowflake-icon', 'databricks-icon', 'airflow-icon', 'apache-spark', 'neo4j'].map((n) => `logos:${n}`),
  },
  {
    name: 'AWS',
    set: 'aws',
    ids: ['logo', 'lambda', 'ec2', 's3', 'rds', 'aurora', 'dynamodb', 'apigateway', 'sqs', 'sns', 'eventbridge', 'stepfunctions', 'cloudfront', 'route53', 'elb', 'vpc', 'ecs', 'eks', 'fargate', 'ecr', 'elasticache', 'cognito', 'iam', 'secrets', 'cloudwatch', 'kinesis', 'sagemaker'].map((n) => `aws:${n}`),
  },
  {
    name: 'Azure',
    set: 'azure',
    ids: ['logo', 'functions', 'appservice', 'vm', 'aks', 'containerapps', 'acr', 'storage', 'sql', 'cosmos', 'postgres', 'redis', 'servicebus', 'eventhub', 'apim', 'frontdoor', 'vnet', 'appgateway', 'lb', 'keyvault', 'entra', 'monitor', 'openai', 'devops', 'logicapp', 'synapse'].map((n) => `azure:${n}`),
  },
  {
    name: 'Google Cloud',
    set: 'gcp',
    ids: ['logo', 'run', 'functions', 'gke', 'compute', 'appengine', 'gcs', 'sql', 'spanner', 'firestore', 'bigtable', 'bigquery', 'pubsub', 'dataflow', 'memorystore', 'lb', 'cdn', 'dns', 'armor', 'apigateway', 'vertex', 'logging', 'monitoring'].map((n) => `gcp:${n}`),
  },
];

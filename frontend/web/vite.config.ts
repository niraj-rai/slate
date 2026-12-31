import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv, type Plugin, type Rollup } from 'vite'

// icon packs are big (≈28 MB together), and each person needs one interface language, so these are
// cached the first time they're used instead
const LAZY_ONLY = /^assets\/(icons|simple-icons|azure|aws|gcp|lucide|locale)-/
// …and so is each lucide icon the UI kit loads by name (one small file per icon, ~1,500 of them,
// named after the icon rather than a pack)
const ONE_LUCIDE_ICON = /\/lucide-react\/dist\/esm\/icons\/[^/]+\.js$/
const onDemand = (c: Rollup.OutputChunk) => LAZY_ONLY.test(c.fileName) || ONE_LUCIDE_ICON.test(c.facadeModuleId ?? '')

// public files the installed app needs offline, from where it's served
const PUBLIC_SHELL = ['', 'index.html', 'favicon.svg', 'favicon.ico', 'icons/favicon-32.png', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-192.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png']

interface Brand {
  name: string
  title: string
  description: string
  themeColor: string
  backgroundColor: string
}
const BRAND: Brand = JSON.parse(readFileSync(new URL('./brand.json', import.meta.url), 'utf8'))

/** The install manifest, from brand.json, for an app served from `base` ('/' or a folder such as '/slate/'). */
export function manifest(brand: Brand, base: string) {
  const icon = (file: string, sizes: string, purpose: string, type = 'image/png') => ({ src: `${base}${file}`, sizes, type, purpose })
  return {
    name: brand.title,
    short_name: brand.name,
    description: brand.description,
    id: base,
    start_url: base,
    scope: base,
    display: 'standalone',
    display_override: ['window-controls-overlay', 'standalone'],
    background_color: brand.backgroundColor,
    theme_color: brand.themeColor,
    categories: ['productivity', 'graphics', 'design'],
    icons: [
      icon('icons/icon-192.png', '192x192', 'any'),
      icon('icons/icon-512.png', '512x512', 'any'),
      icon('icons/maskable-192.png', '192x192', 'maskable'),
      icon('icons/maskable-512.png', '512x512', 'maskable'),
      icon('favicon.svg', 'any', 'any', 'image/svg+xml'),
    ],
    shortcuts: [{ name: 'New board', url: `${base}?new`, icons: [{ src: `${base}icons/icon-192.png`, sizes: '192x192' }] }],
  }
}

/**
 * The product's name on every page (`%BRAND_NAME%`, `%BRAND_TITLE%`, …) and its install manifest,
 * both from brand.json, so an edition under another name changes one file.
 */
function brandPages(): Plugin {
  let base = '/'
  const fill = (html: string) =>
    html
      .replaceAll('%BRAND_NAME%', BRAND.name)
      .replaceAll('%BRAND_TITLE%', BRAND.title)
      .replaceAll('%BRAND_DESCRIPTION%', BRAND.description)
      .replaceAll('%BRAND_THEME_COLOR%', BRAND.themeColor)
  const serve = (req: { url?: string }, res: { setHeader(k: string, v: string): void; end(s: string): void }, next: () => void) => {
    if (req.url?.split('?')[0] !== `${base}manifest.webmanifest`) return next()
    res.setHeader('Content-Type', 'application/manifest+json')
    res.end(JSON.stringify(manifest(BRAND, base), null, 2))
  }
  return {
    name: 'brand-pages',
    configResolved: (config) => void (base = config.base),
    transformIndexHtml: fill,
    configureServer: (server) => void server.middlewares.use(serve),
    configurePreviewServer: (server) => void server.middlewares.use(serve),
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: JSON.stringify(manifest(BRAND, base), null, 2) })
    },
  }
}

/**
 * Content-Security-Policy for the built app. Scripts load only from this site (and Google sign-in),
 * so even markup that slipped into a board can't run code. Network access stays open to https
 * because imports fetch from links people paste (draw.io, Excalidraw, Miro images).
 * Added at build time only: the dev server injects inline scripts for hot reload.
 *
 * WebSockets are allowed only to the live-session relay this build is set up for (VITE_COLLAB_URL),
 * not to any host. (CSP Level 3 browsers also let `https:` match `wss:` on any host, which the open
 * https access above implies; naming the relay keeps older browsers working and states the intent.)
 */
const csp = (relayOrigin: string | null) => [
  "default-src 'self'",
  "script-src 'self' https://accounts.google.com",
  "style-src 'self' 'unsafe-inline' https://accounts.google.com",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' data: blob: https:${relayOrigin ? ` ${relayOrigin}` : ''}`,
  // the Copilot panel is a frame of this app's own (copilot.html) over the board
  "frame-src 'self' https://accounts.google.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ')

/** The relay's origin (`wss://host[:port]`) from VITE_COLLAB_URL, or null when the build has none. */
export function relayOrigin(url: string | undefined): string | null {
  if (!url) return null
  try {
    const u = new URL(url)
    return u.protocol === 'wss:' || u.protocol === 'ws:' ? `${u.protocol}//${u.host}` : null
  } catch {
    return null
  }
}

function contentSecurityPolicy(relay: string | null): Plugin {
  const content = csp(relay)
  return {
    name: 'slate-csp',
    apply: 'build',
    transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content }, injectTo: 'head-prepend' }],
  }
}

/**
 * Writes `sw.js` for the installable app. It precaches the app and its on-demand pieces (diagram
 * layout, Mermaid, dialogs) with their CSS and fonts, so everything opens offline after the first
 * visit. Icons (the packs, and each lucide icon) are cached the first time they're used.
 */
function serviceWorker(): Plugin {
  let base = '/'
  return {
    name: 'slate-service-worker',
    apply: 'build',
    configResolved: (config) => void (base = config.base),
    generateBundle(_options, bundle: Rollup.OutputBundle) {
      const chunks = Object.values(bundle).filter((f): f is Rollup.OutputChunk => f.type === 'chunk')
      const byName = new Map(chunks.map((c) => [c.fileName, c]))
      const shell = new Set<string>()
      const visit = (c: Rollup.OutputChunk) => {
        if (shell.has(c.fileName)) return
        shell.add(c.fileName)
        c.viteMetadata?.importedCss.forEach((css) => shell.add(css))
        c.imports.forEach((i) => byName.get(i) && visit(byName.get(i)!))
      }
      // the editor is precached; the account pages and Copilot need the network to do anything, so they aren't
      const account = (c: Rollup.OutputChunk) =>
        c.name === 'account' || c.name === 'copilot' || !!c.facadeModuleId?.match(/\/(account|copilot)\.html$|\/src\/(account|copilot)\//)
      chunks.filter((c) => c.isEntry && !account(c)).forEach(visit)
      chunks.filter((c) => !onDemand(c) && !account(c)).forEach(visit)
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map'))
      files.filter((f) => f.endsWith('.woff2')).forEach((f) => shell.add(f))
      const at = (f: string) => `${base}${f}`
      const precache = [...PUBLIC_SHELL.map(at), ...[...shell].map(at)]
      const all = [...PUBLIC_SHELL.map(at), ...files.map(at)]
      const version = createHash('sha256').update(all.join('\n')).digest('hex').slice(0, 12)
      const source = readFileSync(new URL('./sw-template.js', import.meta.url), 'utf8')
        .replace('__VERSION__', version)
        .replace('__BASE__', base)
        .replace('__PRECACHE__', JSON.stringify(precache))
        .replace('__ALL__', JSON.stringify(all))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

/**
 * The dev server adds a source map to every module that has none, made again for each request. For the
 * icon sets that turns 20 MB into 140 MB and holds up every other file, so they carry an empty one.
 */
function noIconSourceMaps(): Plugin {
  return {
    name: 'slate-no-icon-source-maps',
    apply: 'serve',
    enforce: 'post',
    transform: (code, id) => (/\/@iconify-json\/[^/]+\/icons\.json/.test(id) ? `${code}\n//# sourceMappingURL=data:application/json;base64,e30=` : null),
  }
}

/** `.env`, `.env.local` and `.env.example` live at the repository root, next to the backend's settings. */
const ENV_DIR = fileURLToPath(new URL('../..', import.meta.url))

/**
 * The account pages (sign in, sign up, …) are their own page, account.html, at /account/<page>.
 * The dev and preview servers serve it for those addresses; a deployment does the same
 * (deploy/images/nginx.conf).
 */
function accountPages(): Plugin {
  const rewrite = (req: { url?: string }, _res: unknown, next: () => void) => {
    if (req.url && /^\/account(\/|\?|$)/.test(req.url) && !req.url.startsWith('/account.html')) req.url = '/account.html'
    next()
  }
  return {
    name: 'slate-account-pages',
    configureServer: (server) => void server.middlewares.use(rewrite),
    configurePreviewServer: (server) => void server.middlewares.use(rewrite),
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  envDir: ENV_DIR,
  // where the app is served from: '/' unless VITE_BASE names a folder (a GitHub Pages project site)
  base: loadEnv(mode, ENV_DIR, 'VITE_').VITE_BASE || '/',
  // Tailwind only touches CSS that imports it: the account pages' and the Copilot frame's, never the editor's
  plugins: [react(), tailwindcss(), noIconSourceMaps(), brandPages(), accountPages(), contentSecurityPolicy(relayOrigin(loadEnv(mode, ENV_DIR, 'VITE_').VITE_COLLAB_URL)), serviceWorker()],
  build: {
    rollupOptions: {
      // three pages: the editor, and the account pages and the Copilot frame, which use the platform's design system
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        // an edition without accounts leaves account.html out
        ...(existsSync(new URL('./account.html', import.meta.url)) ? { account: fileURLToPath(new URL('./account.html', import.meta.url)) } : {}),
        copilot: fileURLToPath(new URL('./copilot.html', import.meta.url)),
      },
      output: {
        // interface languages: one `locale-<code>` chunk each, loaded when picked
        chunkFileNames: (chunk) => (chunk.facadeModuleId?.includes('/src/i18n/locales/') ? 'assets/locale-[name]-[hash].js' : 'assets/[name]-[hash].js'),
      },
    },
  },
}))

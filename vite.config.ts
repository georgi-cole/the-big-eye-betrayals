import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { defineConfig, type ViteUserConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { excludeBetrayalsUnusedAssets } from './scripts/lib/betrayals-unused-assets.mjs'
import { excludeMobileCinematicAssets } from './scripts/lib/mobile-cinematic-assets.mjs'
import { excludeMobileBetrayalsSoundtrack } from './scripts/lib/mobile-betrayals-soundtrack.mjs'
import { betrayalsMinigameCss } from './scripts/lib/betrayals-minigame-css'
import cinematicPack from './src/cinematic/media/vipCinematicPackManifest.json'

const { version: appVersion } = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8')
) as { version: string }

// https://vite.dev/config/
//
// Base-path strategy
//   npm run build             →  the VITE_BASE_PATH value (GitHub Pages deployment)
//   npm run build:capacitor   →  "./"             (passed via --base ./ CLI flag,
//                                                   required for Capacitor/WKWebView)
const mobileModes = new Set(['capacitor', 'ios', 'android'])
const isBetrayalsBuild = (mode: string) =>
  mode === 'betrayals-qa' || process.env.VITE_BETRAYALS_EDITION === 'true'
const isNativeBuild = (mode: string) =>
  mobileModes.has(mode) ||
  (mode === 'betrayals-qa' && process.env.BETRAYALS_NATIVE_BUILD === 'true')
const normalizeWatchPath = (path: string) => {
  const normalized = path.replaceAll('\\', '/')
  return process.platform === 'win32' ? normalized.toLowerCase() : normalized
}
const ignoredDevelopmentRoots = [
  '.worktrees',
  '.codex-worktrees',
  'renders',
  'test-results',
  'playwright-report',
  'coverage',
  'artifacts',
].map((directory) => normalizeWatchPath(resolve(process.cwd(), directory)))

const configFor = (mode: string, localLive: boolean): ViteUserConfig => ({
  base:
    mode === 'betrayals-qa'
      ? '/'
      : isNativeBuild(mode)
        ? './'
        : process.env.VITE_BASE_PATH || '/the-big-eye-betrayals/',
  ...(mode === 'betrayals-qa' && {
    envPrefix: [],
    build: { outDir: 'dist-betrayals-qa' },
    preview: { host: '127.0.0.1', port: 4392, strictPort: true },
  }),
  define: {
    ...(isBetrayalsBuild(mode) && { 'import.meta.env.VITE_BETRAYALS_EDITION': '"true"' }),
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(appVersion),
    'import.meta.env.VITE_BETRAYALS_LIVE_LOCAL': JSON.stringify(localLive ? 'true' : 'false'),
    'import.meta.env.VITE_NATIVE_BUILD': JSON.stringify(isNativeBuild(mode) ? 'true' : 'false'),
    'import.meta.env.VITE_CINEMATIC_PACK_EXTERNAL': JSON.stringify(
      isNativeBuild(mode) && !isBetrayalsBuild(mode) ? 'true' : 'false'
    ),
  },
  assetsInclude: ['**/*.wp2'],
  css: { postcss: { plugins: [betrayalsMinigameCss] } },
  plugins: [
    react(),
    ...(localLive
      ? [
          {
            name: 'betrayals-live-loopback',
            configureServer(server: import('vite').ViteDevServer) {
              server.middlewares.use('/api/betrayals-live', (request, response, next) => {
                if (request.socket.remoteAddress === '127.0.0.1') {
                  next()
                  return
                }
                response.writeHead(403)
                response.end()
              })
            },
          },
        ]
      : []),
    {
      name: 'check-vip-cinematic-pack',
      apply: 'build',
      buildStart() {
        execFileSync(process.execPath, ['scripts/export-vip-cinematic-pack.mjs', '--check'], {
          cwd: process.cwd(),
          stdio: 'inherit',
          windowsHide: true,
        })
      },
      async writeBundle(options) {
        const root = process.cwd()
        const output = resolve(options.dir ?? 'dist')
        if (isBetrayalsBuild(mode)) {
          const unused = await excludeBetrayalsUnusedAssets(root, output, {
            excludeStreamedMedia: isNativeBuild(mode),
          })
          console.log(
            `Betrayals media: excluded ${unused.excludedPaths.length} unused files (${unused.excludedBytes} bytes).`
          )
          if (isNativeBuild(mode)) {
            const soundtrack = await excludeMobileBetrayalsSoundtrack(
              root,
              output,
              unused.excludedPaths
            )
            console.log(
              `Betrayals media: excluded ${soundtrack.excludedFiles} streamed tracks (${soundtrack.excludedBytes} bytes); verified ${soundtrack.retainedFiles} bundled public files.`
            )
          }
          return
        }
        if (!isNativeBuild(mode)) return
        const result = await excludeMobileCinematicAssets(root, output, cinematicPack)
        const soundtrack = await excludeMobileBetrayalsSoundtrack(
          root,
          output,
          cinematicPack.files.map((file) => file.path)
        )
        console.log(
          `Mobile media: excluded ${result.excludedFiles} cinematic images (${result.excludedBytes} bytes) and ${soundtrack.excludedFiles} full Betrayals tracks (${soundtrack.excludedBytes} bytes); verified ${soundtrack.retainedFiles} bundled public files.`
        )
      },
    },
  ],
  // Local device packages and report pages are not additional game entries.
  optimizeDeps: { entries: ['index.html'] },
  server: {
    ...(mode === 'betrayals-qa' && { host: '127.0.0.1', port: 4392, strictPort: true }),
    watch: {
      // Git worktrees live inside this checkout and contain full copies of the
      // app. Watching them causes a reload storm that can prevent the real app
      // entry module from ever being served during local development. Resolve
      // exclusions from the active Vite root so a preview running inside a
      // managed worktree still watches its own source files. Generated reports
      // and renders are not app inputs: report rewrites can reload the game or
      // fail with EBUSY on Windows while the report writer holds a file open.
      ignored: (path) => {
        const normalized = normalizeWatchPath(path)
        return ignoredDevelopmentRoots.some(
          (root) => normalized === root || normalized.startsWith(`${root}/`)
        )
      },
    },
    proxy: {
      ...(localLive && {
        '/api/betrayals-live': {
          target: 'http://127.0.0.1:8782',
          changeOrigin: false,
        },
      }),
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}', 'src/**/*.test.{ts,tsx}'],
    testTimeout: 15000,
    // Bound concurrency so dynamic minigame imports remain reliable in the full suite.
    maxWorkers: 4,
    typecheck: {
      tsconfig: './tsconfig.test.json',
    },
  },
})

export default defineConfig(({ mode, command, isPreview }) =>
  configFor(
    mode,
    command === 'serve' &&
      !isPreview &&
      mode === 'betrayals-qa' &&
      process.env.BETRAYALS_LIVE_LOCAL === 'true'
  )
)

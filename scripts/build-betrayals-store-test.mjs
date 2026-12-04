import { execFileSync } from 'node:child_process'
import { build } from 'vite'

const platform = process.argv[2]
if (!['ios', 'android'].includes(platform)) {
  throw new Error('Expected platform: ios or android')
}

// Native beta builds use the real store checkout path and Google demo ads.
// StoreKit or the Google Play license tester account selects sandbox billing.
Object.assign(process.env, {
  VITE_BETRAYALS_EDITION: 'true',
  VITE_BUILD_TARGET: 'release',
  VITE_ADMOB_MODE: 'test',
  VITE_SUPABASE_ENABLED: 'false',
  VITE_PLAYER_ACCOUNTS_ENABLED: 'false',
  VITE_PLAYER_SIGN_IN_ENABLED: 'false',
})

const run = (...args) => execFileSync(process.execPath, args, { stdio: 'inherit' })
run('scripts/generate-audio-manifest.mjs')
run('scripts/generate-after-the-eye-config.mjs')
await build({ mode: platform, base: './', build: { outDir: 'dist' } })
run('scripts/check-production-debug-globals.mjs')
run('scripts/configure-admob.mjs', platform)

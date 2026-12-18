import { execFileSync } from 'node:child_process'
import { build, loadEnv } from 'vite'

const platform = process.argv[2]
if (!['ios', 'android'].includes(platform)) {
  throw new Error('Expected platform: ios or android')
}

const env = loadEnv(platform, process.cwd(), 'VITE_')
const publishableKey = env.VITE_SUPABASE_PUBLISHABLE_KEY ?? ''
if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey) || /REPLACE_ME/i.test(publishableKey)) {
  throw new Error('Set VITE_SUPABASE_PUBLISHABLE_KEY to the Betrayals publishable key.')
}

// Native beta builds use the real store checkout path and Google demo ads.
// StoreKit or the Google Play license tester account selects sandbox billing.
Object.assign(process.env, {
  VITE_BETRAYALS_EDITION: 'true',
  VITE_BUILD_TARGET: 'release',
  VITE_ADMOB_MODE: 'test',
  VITE_SUPABASE_ENABLED: 'true',
  VITE_SUPABASE_URL: 'https://cdmimfqlytkdqiryzeat.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey,
  VITE_APP_ENVIRONMENT: 'production',
  VITE_PLAYER_ACCOUNTS_ENABLED: 'false',
  VITE_PLAYER_SIGN_IN_ENABLED: 'true',
  VITE_BETRAYALS_LIVE_HOSTED: String(
    (platform === 'ios' && process.env.BETRAYALS_TESTFLIGHT_LIVE === 'true') ||
      (platform === 'android' && process.env.BETRAYALS_LIVE_INTERNAL_ANDROID === 'true')
  ),
})

const run = (...args) => execFileSync(process.execPath, args, { stdio: 'inherit' })
run('scripts/generate-audio-manifest.mjs')
run('scripts/generate-after-the-eye-config.mjs')
await build({ mode: platform, base: './', build: { outDir: 'dist' } })
run('scripts/check-production-debug-globals.mjs')
run('scripts/configure-admob.mjs', platform)

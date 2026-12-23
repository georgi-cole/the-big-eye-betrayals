import { createAppleVipVerifier } from '../_shared/appleLiveVip.ts'
import { createLiveVipVerifier, liveVipProductIds } from '../_shared/liveVip.mjs'
import { createBetrayalsLiveHandler } from './handler.mjs'
import { createBetrayalsAdVerifier } from './admobReward.ts'

function projectKey(mapName: string, prefix: string, legacyName: string) {
  try {
    const keys: Record<string, unknown> = JSON.parse(Deno.env.get(mapName) ?? '{}')
    const active = Object.values(keys).find(
      (key): key is string => typeof key === 'string' && key.startsWith(prefix)
    )
    if (active) return active
  } catch {
    // Older projects can still be configured with the legacy JWT key.
  }
  return Deno.env.get(legacyName)
}

const replyAdUnits = (Deno.env.get('LIVE_CHAT_REWARDED_AD_UNITS') ?? '')
  .split(',')
  .map((unit) => unit.trim())
  .filter((unit) => /^\d{10}$/.test(unit))

Deno.serve(
  createBetrayalsLiveHandler({
    url: Deno.env.get('SUPABASE_URL'),
    publishableKey: projectKey('SUPABASE_PUBLISHABLE_KEYS', 'sb_publishable_', 'SUPABASE_ANON_KEY'),
    serviceKey: projectKey('SUPABASE_SECRET_KEYS', 'sb_secret_', 'SUPABASE_SERVICE_ROLE_KEY'),
    openaiPromoKey:
      Deno.env.get('LIVE_OPENAI_PROMO_API_KEY')?.trim() ||
      (Deno.env.get('LIVE_OPENAI_SUBSCRIPTION_FALLBACK') === 'true'
        ? Deno.env.get('OPENAI_API_KEY')?.trim()
        : undefined),
    geminiPromoKey: Deno.env.get('LIVE_GEMINI_PROMO_API_KEY')?.trim(),
    geminiKey:
      Deno.env.get('BETRAYALS_LIVE_FREE_GEMINI') === 'true'
        ? Deno.env.get('BETRAYALS_GEMINI_API_KEY')?.trim()
        : undefined,
    replyAdUnits,
    verifyReplyAd: createBetrayalsAdVerifier(replyAdUnits),
    verifyVip: createLiveVipVerifier({
      bundleId: 'com.georgicole.thebigeye.betrayals',
      productIds: liveVipProductIds(Deno.env.get('LIVE_VIP_PRODUCT_ID')),
      verifyApple: createAppleVipVerifier('com.georgicole.thebigeye.betrayals'),
      googleKey: Deno.env.get('LIVE_VIP_GOOGLE_PLAY_KEY'),
    }),
  })
)

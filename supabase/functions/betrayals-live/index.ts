import { createBetrayalsLiveHandler } from './handler.mjs'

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

Deno.serve(
  createBetrayalsLiveHandler({
    url: Deno.env.get('SUPABASE_URL'),
    publishableKey: projectKey('SUPABASE_PUBLISHABLE_KEYS', 'sb_publishable_', 'SUPABASE_ANON_KEY'),
    serviceKey: projectKey('SUPABASE_SECRET_KEYS', 'sb_secret_', 'SUPABASE_SERVICE_ROLE_KEY'),
    geminiKey: Deno.env.get('BETRAYALS_GEMINI_API_KEY')?.trim(),
  })
)

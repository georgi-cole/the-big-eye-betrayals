import { prepareDialogueAttempt } from './dialogue.mjs'
import { liveChatSafetyParams } from './liveChatSafety.mjs'
import {
  maxRequestBytes,
  parseBetrayalsDialogueRequest,
  parseBetrayalsUsageQuery,
} from './protocol.mjs'

const appOrigins = new Set([
  'capacitor://localhost',
  'https://localhost',
  'https://georgi-cole.github.io',
])
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

async function readBody(request, limit = maxRequestBytes) {
  if (
    Number(request.headers.get('content-length')) > limit ||
    request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !==
      'application/json' ||
    !request.body
  ) {
    return null
  }
  const reader = request.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0
  let body = ''
  try {
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      bytes += chunk.value.byteLength
      if (bytes > limit) {
        await reader.cancel()
        return null
      }
      body += decoder.decode(chunk.value, { stream: true })
    }
    return JSON.parse(body + decoder.decode())
  } catch {
    return null
  } finally {
    reader.releaseLock()
  }
}

export function createBetrayalsLiveHandler({
  url,
  publishableKey,
  serviceKey,
  geminiKey,
  openaiPromoKey,
  geminiPromoKey,
  replyAdUnits = [],
  verifyReplyAd,
  verifyVip,
  fetchBackend = fetch,
  fetchProvider = fetch,
}) {
  const ready = url && publishableKey && serviceKey
  const adRewardsEnabled = !!verifyReplyAd && replyAdUnits.length > 0
  const promoKeys = { openai: openaiPromoKey, gemini: geminiPromoKey }

  async function getFundedRoutes() {
    if (!openaiPromoKey && !geminiPromoKey) return geminiKey ? ['freeGemini'] : []
    const funded = await rpc('betrayals_live_funded_providers', {})
    return [
      ...(openaiPromoKey && funded?.includes('openai') ? ['openai'] : []),
      ...(geminiPromoKey && funded?.includes('gemini') ? ['gemini', 'flashLite', 'flash'] : []),
      ...(geminiKey ? ['freeGemini'] : []),
    ]
  }

  async function generate(scope, routes) {
    const deadline = AbortSignal.timeout(25_000)
    async function attempt(route, recovery = false) {
      if (deadline.aborted) return {}
      const free = route === 'freeGemini'
      const family = route === 'openai' ? 'openai' : 'gemini'
      const planned = prepareDialogueAttempt(scope, free ? 'gemini' : route, recovery)
      const reservation = free
        ? null
        : await rpc('betrayals_live_reserve_provider', {
            p_provider: family,
            p_amount: planned.reservation,
          })
      if (!free && !reservation?.id) return { budget: true }
      const result = await planned.generate({
        apiKey: free ? geminiKey : promoKeys[family],
        projectId: reservation?.projectId,
        fetchProvider,
        signal: AbortSignal.any([deadline, AbortSignal.timeout(7500)]),
      })
      let paused = !!result.pause
      if (reservation) {
        paused ||= result.cost > planned.reservation
        const recorded = await rpc('betrayals_live_settle_provider', {
          p_attempt: reservation.id,
          p_cost: result.cost ?? null,
          p_pause: paused,
        })
        if (recorded !== true) return { budget: true }
      }
      return { ...result, paused }
    }

    let recovery
    let funded = false
    for (const route of routes) {
      const result = await attempt(route)
      funded ||= !result.budget
      if (result.reply || result.filtered) return result
      if (result.incomplete && !result.paused && !recovery) recovery = route
      if (
        result.paused &&
        recovery &&
        route !== 'openai' &&
        route !== 'freeGemini' &&
        ['gemini', 'flashLite', 'flash'].includes(recovery)
      )
        recovery = undefined
    }
    if (recovery) return attempt(recovery, true)
    return { budget: !funded }
  }

  async function getPlayer(authorization) {
    if (!/^Bearer [\w.-]{16,8192}$/.test(authorization ?? '')) return null
    const response = await fetchBackend(`${url}/auth/v1/user`, {
      headers: { apikey: publishableKey, Authorization: authorization },
      redirect: 'error',
      signal: AbortSignal.timeout(3500),
    })
    if (!response.ok) return null
    const { id, role } = await response.json()
    return role === 'authenticated' && typeof id === 'string' && uuid.test(id) ? id : null
  }

  async function rpc(name, body) {
    const response = await fetchBackend(`${url}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        ...(serviceKey.startsWith('eyJ') && { Authorization: `Bearer ${serviceKey}` }),
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(3500),
    })
    return response.ok ? response.json() : null
  }

  async function checkAllowance(player, scope, adUnit = null) {
    // A request ID can only replay the exact same room, speakers and message.
    const fingerprint = scope.requestId
      ? Array.from(
          new Uint8Array(
            await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(scope)))
          ),
          (byte) => byte.toString(16).padStart(2, '0')
        ).join('')
      : null
    return rpc('betrayals_live_reply_allowance', {
      p_player: player,
      p_season: scope.seasonId,
      p_day: scope.day,
      p_room: scope.room,
      p_after_vote: scope.afterVote ?? false,
      p_initiative: scope.initiative ?? false,
      p_active_guests: scope.activeGuests,
      p_can_spend_energy: scope.canSpendEnergy,
      p_request: scope.requestId ?? null,
      p_fingerprint: fingerprint,
      p_ad_unit: adUnit,
    })
  }

  function publicUsage(usage) {
    if (!usage) return undefined
    const { replyAdAvailable, ...limits } = usage
    return { ...limits, ...(adRewardsEnabled && replyAdAvailable && { replyAdAvailable }) }
  }

  function settle(player, scope, reply) {
    return rpc('betrayals_live_settle_reply', {
      p_player: player,
      p_season: scope.seasonId,
      p_request: scope.requestId,
      p_reply: reply ?? null,
    })
  }

  return async (request) => {
    const origin = request.headers.get('origin')
    const headers = {
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      vary: 'Origin',
      ...(appOrigins.has(origin) && {
        'access-control-allow-origin': origin,
        'access-control-allow-headers': 'authorization, apikey, content-type',
        'access-control-allow-methods': 'GET, POST, OPTIONS',
      }),
    }
    const json = (body, status = 200) => Response.json(body, { status, headers })
    if (origin && !appOrigins.has(origin)) return json({ error: 'invalid' }, 403)
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })

    const url = new URL(request.url)
    const { pathname, searchParams } = url
    const status = request.method === 'GET' && pathname.endsWith('/betrayals-live/status')
    const chat = request.method === 'POST' && pathname.endsWith('/betrayals-live/chat')
    const screenOnly = request.method === 'POST' && pathname.endsWith('/betrayals-live/screen')
    const vipSync = request.method === 'POST' && pathname.endsWith('/betrayals-live/vip')
    const beginAd = request.method === 'POST' && pathname.endsWith('/betrayals-live/reply-ad')
    const confirmAd = request.method === 'GET' && pathname.endsWith('/betrayals-live/admob-reward')
    if (!status && !chat && !screenOnly && !vipSync && !beginAd && !confirmAd)
      return json({ error: 'invalid' }, 404)
    if (!ready) return status ? json({ available: false }) : json({ error: 'unavailable' }, 503)

    try {
      if (confirmAd) {
        const claim = await verifyReplyAd?.(url)
        if (claim?.verificationOnly) return json({ verified: true, credited: false })
        if (!adRewardsEnabled || !claim) return json({ error: 'invalid' }, 400)
        const credited = await rpc('betrayals_live_confirm_ad', {
          p_claim: claim.claim,
          p_transaction: claim.transactionId,
          p_ad_unit: claim.adUnit,
        })
        return typeof credited === 'boolean'
          ? json({ credited })
          : json({ error: 'unavailable' }, 503)
      }
      const player = await getPlayer(request.headers.get('authorization'))
      if (!player) return json({ error: 'unavailable' }, 401)
      if (vipSync) {
        if ((await rpc('live_chat_has_vip', { p_player: player })) === true)
          return json({ active: true })
        const body = await readBody(request, 24_000)
        const purchaseHash = body ? await verifyVip?.(player, body) : null
        const active =
          purchaseHash &&
          (await rpc('live_chat_record_vip', {
            p_player: player,
            p_purchase_hash: purchaseHash,
          })) === true
        return json({ active: !!active }, active ? 200 : 403)
      }
      const scope =
        status || beginAd
          ? parseBetrayalsUsageQuery(searchParams)
          : parseBetrayalsDialogueRequest(await readBody(request))
      if (!scope) return json({ error: 'invalid' }, 400)
      const safety = await rpc(
        'live_chat_moderate',
        await liveChatSafetyParams(
          player,
          status || beginAd || scope.initiative
            ? undefined
            : {
                seasonId: scope.seasonId,
                requestId: scope.requestId,
                text: scope.message,
                conversation: scope.room === 'private' ? scope.speakers[0].id : scope.room,
              }
        )
      )
      if (safety === 3)
        return status
          ? json({ available: false, reason: 'live-chat-revoked' })
          : json({ error: 'live-chat-revoked' }, 403)
      if (safety === 1) return json({ error: 'live-chat-warning' }, 422)
      if (safety === 2) return json({ error: 'live-chat-final-warning' }, 422)
      if (safety === 4) return json({ error: 'invalid' }, 409)
      if (safety !== 0) return json({ error: 'unavailable' }, 503)
      if (screenOnly) return json({ cleared: true })
      if (beginAd) {
        const adUnit = searchParams.get('adUnit')
        if (!adRewardsEnabled || !replyAdUnits.includes(adUnit))
          return json({ error: 'invalid' }, 400)
        const claim = await checkAllowance(player, scope, adUnit)
        return claim?.kind === 'claim' ? json({ claim: claim.id }) : json({ error: 'limit' }, 429)
      }
      const routes = await getFundedRoutes()
      if (status && routes.length === 0)
        return json({
          available: false,
          ...(openaiPromoKey || geminiPromoKey ? { reason: 'funding' } : {}),
        })
      const allowance = await checkAllowance(player, scope)
      if (!allowance) return json({ error: 'unavailable', uncertain: true }, 503)
      if (status) return json({ available: true, usage: publicUsage(allowance.usage) })
      if (allowance.kind === 'limit')
        return json({ error: 'limit', usage: publicUsage(allowance.usage) }, 429)
      if (allowance.kind === 'invalid') return json({ error: 'invalid' }, 409)
      if (allowance.kind === 'busy') return json({ error: 'busy' }, 409)
      if (allowance.kind === 'completed' && allowance.reply) return json(allowance.reply)
      if (allowance.kind !== 'admitted') return json({ error: 'unavailable' }, 503)

      const result = await generate(scope, routes).catch(() => ({}))
      const receipt = await settle(player, scope, result.reply)
      if (receipt) return json(receipt)
      return json(
        {
          error: result.reply
            ? 'unavailable'
            : result.filtered
              ? 'invalid'
              : result.budget
                ? 'funding'
                : 'unavailable',
          ...(result.reply && { uncertain: true }),
        },
        result.filtered ? 422 : 503
      )
    } catch {
      return json({ error: 'unavailable', ...(chat && { uncertain: true }) }, 503)
    }
  }
}

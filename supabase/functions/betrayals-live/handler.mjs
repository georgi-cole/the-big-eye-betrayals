import { generateBetrayalsDialogue } from './dialogue.mjs'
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
  verifyVip,
  fetchBackend = fetch,
  fetchProvider = fetch,
}) {
  const ready = url && publishableKey && serviceKey && geminiKey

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

  function checkAllowance(player, scope, requestId) {
    return rpc('betrayals_live_vip_allowance', {
      p_player: player,
      p_season: scope.seasonId,
      p_day: scope.day,
      p_room: scope.room,
      p_after_vote: scope.afterVote ?? false,
      p_initiative: scope.initiative ?? false,
      p_request: requestId ?? null,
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

    const { pathname, searchParams } = new URL(request.url)
    const status = request.method === 'GET' && pathname.endsWith('/betrayals-live/status')
    const chat = request.method === 'POST' && pathname.endsWith('/betrayals-live/chat')
    const screenOnly = request.method === 'POST' && pathname.endsWith('/betrayals-live/screen')
    const vipSync = request.method === 'POST' && pathname.endsWith('/betrayals-live/vip')
    if (!status && !chat && !screenOnly && !vipSync) return json({ error: 'invalid' }, 404)
    if (!ready) return status ? json({ available: false }) : json({ error: 'unavailable' }, 503)

    try {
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
      const scope = status
        ? parseBetrayalsUsageQuery(searchParams)
        : parseBetrayalsDialogueRequest(await readBody(request))
      if (!scope) return json({ error: 'invalid' }, 400)
      const safety = await rpc(
        'live_chat_moderate',
        await liveChatSafetyParams(
          player,
          status || scope.initiative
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
      const allowance = await checkAllowance(player, scope, scope.requestId)
      if (!allowance) return json({ error: 'unavailable' }, 503)
      if (status) return json({ available: true, usage: allowance.usage })
      if (allowance.kind === 'limit') return json({ error: 'limit', usage: allowance.usage }, 429)
      if (allowance.kind === 'busy') return json({ error: 'busy' }, 409)
      if (allowance.kind !== 'admitted') return json({ error: 'unavailable' }, 503)

      const reply = await generateBetrayalsDialogue(scope, {
        apiKey: geminiKey,
        signal: AbortSignal.timeout(9000),
        fetchProvider,
      })
      return reply ? json(reply) : json({ error: 'unavailable' }, 503)
    } catch {
      return json({ error: 'unavailable' }, 503)
    }
  }
}

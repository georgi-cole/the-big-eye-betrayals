import { generateBetrayalsDialogue } from './dialogue.mjs'
import {
  maxRequestBytes,
  parseBetrayalsDialogueRequest,
  parseBetrayalsUsageQuery,
} from './protocol.mjs'

const nativeOrigin = 'capacitor://localhost'
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

async function readTurn(request) {
  if (
    Number(request.headers.get('content-length')) > maxRequestBytes ||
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
      if (bytes > maxRequestBytes) {
        await reader.cancel()
        return null
      }
      body += decoder.decode(chunk.value, { stream: true })
    }
    return parseBetrayalsDialogueRequest(JSON.parse(body + decoder.decode()))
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

  async function checkAllowance(player, scope, requestId) {
    const response = await fetchBackend(`${url}/rest/v1/rpc/betrayals_live_allowance`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        ...(serviceKey.startsWith('eyJ') && { Authorization: `Bearer ${serviceKey}` }),
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        p_player: player,
        p_season: scope.seasonId,
        p_day: scope.day,
        p_room: scope.room,
        p_after_vote: scope.afterVote ?? false,
        p_initiative: scope.initiative ?? false,
        p_request: requestId ?? null,
      }),
      redirect: 'error',
      signal: AbortSignal.timeout(3500),
    })
    return response.ok ? response.json() : null
  }

  return async (request) => {
    const origin = request.headers.get('origin')
    const headers = {
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      vary: 'Origin',
      ...(origin === nativeOrigin && {
        'access-control-allow-origin': nativeOrigin,
        'access-control-allow-headers': 'authorization, apikey, content-type',
        'access-control-allow-methods': 'GET, POST, OPTIONS',
      }),
    }
    const json = (body, status = 200) => Response.json(body, { status, headers })
    if (origin && origin !== nativeOrigin) return json({ error: 'invalid' }, 403)
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })

    const { pathname, searchParams } = new URL(request.url)
    const status = request.method === 'GET' && pathname.endsWith('/betrayals-live/status')
    const chat = request.method === 'POST' && pathname.endsWith('/betrayals-live/chat')
    if (!status && !chat) return json({ error: 'invalid' }, 404)
    if (!ready) return status ? json({ available: false }) : json({ error: 'unavailable' }, 503)

    try {
      const player = await getPlayer(request.headers.get('authorization'))
      if (!player) return json({ error: 'unavailable' }, 401)
      const scope = status ? parseBetrayalsUsageQuery(searchParams) : await readTurn(request)
      if (!scope) return json({ error: 'invalid' }, 400)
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
